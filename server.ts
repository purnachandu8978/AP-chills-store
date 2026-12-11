import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  assignInitialAdminClaimByEmail,
  getAuthorizedBootstrapEmail,
  getFirebaseProjectId,
  isDecodedAdminToken,
  requireAdminAuth,
  verifyBearerIdToken,
  type AuthenticatedAdminRequest,
} from './server/firebaseAdmin.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const UPLOADS_ROOT = path.resolve(__dirname, 'uploads');

function detectImageExtension(buf: Buffer): 'jpg' | 'png' | 'webp' | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'png';
  }
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

app.use(
  '/uploads',
  express.static(UPLOADS_ROOT, {
    fallthrough: true,
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    },
  })
);

// Authenticated storage facility photo upload fallback (used when Firebase Storage bucket is not provisioned yet)
app.post(
  '/api/uploads/storage-photo',
  express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '5mb' }),
  async (req, res) => {
    try {
      const decoded = await verifyBearerIdToken(req.headers.authorization);
      if (decoded.email_verified !== true || !/^[a-zA-Z0-9_-]{1,128}$/.test(decoded.uid)) {
        res.status(403).json({ ok: false, error: 'Verified Firebase account required to upload photos.' });
        return;
      }

      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        res.status(400).json({ ok: false, error: 'Empty image payload. Upload a JPG, PNG, or WebP image under 5MB.' });
        return;
      }
      if (req.body.length > 5 * 1024 * 1024) {
        res.status(413).json({ ok: false, error: 'Image exceeds 5MB limit.' });
        return;
      }

      const ext = detectImageExtension(req.body);
      if (!ext) {
        res.status(400).json({ ok: false, error: 'Invalid image file signature. Only JPG, PNG, and WebP images are allowed.' });
        return;
      }

      const ownerDir = path.resolve(UPLOADS_ROOT, 'storage_photos', decoded.uid);
      if (!ownerDir.startsWith(UPLOADS_ROOT + path.sep)) {
        res.status(400).json({ ok: false, error: 'Invalid storage path.' });
        return;
      }
      await fs.promises.mkdir(ownerDir, { recursive: true });

      const fileName = `${Date.now()}_${crypto.randomUUID()}.${ext}`;
      const targetPath = path.resolve(ownerDir, fileName);
      if (!targetPath.startsWith(ownerDir + path.sep)) {
        res.status(400).json({ ok: false, error: 'Invalid file destination.' });
        return;
      }

      await fs.promises.writeFile(targetPath, req.body);
      const url = `/uploads/storage_photos/${decoded.uid}/${fileName}`;
      res.status(201).json({ ok: true, url, provider: 'server-fallback' });
    } catch (err) {
      const code = err instanceof Error ? err.message : 'UPLOAD_FAILED';
      if (code === 'MISSING_OR_MALFORMED_TOKEN') {
        res.status(401).json({ ok: false, error: 'Authentication required to upload storage photos.' });
        return;
      }
      res.status(401).json({ ok: false, error: 'Invalid or expired Firebase ID token.' });
    }
  }
);

app.use(express.json({ limit: '1mb' }));

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'ap-chilli-storage-network',
    firebaseProjectId: getFirebaseProjectId(),
    adminBootstrapConfigured: Boolean(getAuthorizedBootstrapEmail()),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    mapsConfigured: Boolean(process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY),
  });
});

// Verify Firebase ID token & server-side admin authorization (never trusts frontend roles)
app.get('/api/admin/verify', async (req, res) => {
  try {
    const decoded = await verifyBearerIdToken(req.headers.authorization);
    const hasAdminAccess = isDecodedAdminToken(decoded);
    if (!hasAdminAccess) {
      res.status(403).json({
        ok: false,
        isAdmin: false,
        error: 'Administrator Access Required. Your account does not have administrator privileges.',
      });
      return;
    }
    res.json({
      ok: true,
      isAdmin: true,
      uid: decoded.uid,
      email: decoded.email ?? '',
      emailVerified: true,
      claims: { admin: decoded.admin === true },
    });
  } catch (err) {
    const code = err instanceof Error ? err.message : 'UNAUTHORIZED';
    res.status(401).json({
      ok: false,
      isAdmin: false,
      error:
        code === 'MISSING_OR_MALFORMED_TOKEN'
          ? 'Authentication required. Sign in with Firebase Authentication.'
          : 'Invalid or expired Firebase ID token.',
    });
  }
});

// Protected admin API health check (verifies requireAdminAuth middleware)
app.get('/api/admin/health', requireAdminAuth, (req: AuthenticatedAdminRequest, res) => {
  res.json({
    ok: true,
    adminClaimVerified: true,
    uid: req.adminUser?.uid ?? '',
    email: req.adminUser?.email ?? '',
    projectId: getFirebaseProjectId(),
  });
});

// Secure one-time initial admin bootstrap endpoint (requires Firebase ID token matching ADMIN_BOOTSTRAP_EMAIL)
app.post('/api/admin/bootstrap', async (req, res) => {
  try {
    const authorizedEmail = getAuthorizedBootstrapEmail();
    if (!authorizedEmail) {
      res.status(503).json({
        ok: false,
        error: 'ADMIN_BOOTSTRAP_EMAIL is not configured on the server.',
      });
      return;
    }

    const decoded = await verifyBearerIdToken(req.headers.authorization);
    const callerEmail = (decoded.email || '').trim().toLowerCase();
    if (decoded.email_verified !== true || callerEmail !== authorizedEmail) {
      res.status(403).json({
        ok: false,
        error: 'Forbidden. Only the authorized initial administrator email can run bootstrap.',
      });
      return;
    }

    const result = await assignInitialAdminClaimByEmail(callerEmail);
    res.json({
      ok: true,
      ...result,
      message: result.alreadyAdmin
        ? 'Admin custom claim is already assigned. Refresh your ID token.'
        : 'Admin custom claim { "admin": true } assigned and verified. Refresh your ID token.',
    });
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || (err instanceof Error ? err.message : 'BOOTSTRAP_FAILED');
    if (code === 'MISSING_OR_MALFORMED_TOKEN') {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    if (code === 'auth/user-not-found') {
      res.status(404).json({ ok: false, error: 'Firebase Auth account does not exist yet. Sign in first.' });
      return;
    }
    if (
      String(code).includes('PERMISSION_DENIED') ||
      String(code).includes('insufficient-permission') ||
      String(code).includes('auth/internal-error') ||
      String(code).includes('credential')
    ) {
      res.status(403).json({
        ok: false,
        error:
          'Server lacks IAM permission (roles/firebaseauth.admin) on the Firebase project. Grant roles/firebaseauth.admin in Google Cloud IAM or run `npm run bootstrap:admin` locally with ADC.',
      });
      return;
    }
    res.status(500).json({ ok: false, error: 'Admin bootstrap failed.' });
  }
});

// Phase 12: Bilingual Telugu & English Gemini AI Assistant (server-side only)
app.post('/api/assistant/chat', async (req, res) => {
  try {
    const body = req.body as Record<string, unknown>;
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const language = body.language === 'te' ? 'te' : 'en';

    // Never trust an admin role claimed by the frontend; verify Firebase ID token server-side
    const requestedRole = typeof body.userRole === 'string' ? body.userRole.slice(0, 32) : 'visitor';
    let userRole: 'visitor' | 'farmer' | 'owner' | 'admin' =
      requestedRole === 'farmer' || requestedRole === 'owner' ? requestedRole : 'visitor';

    if (req.headers.authorization) {
      try {
        const decoded = await verifyBearerIdToken(req.headers.authorization);
        if (isDecodedAdminToken(decoded)) {
          userRole = 'admin';
        }
      } catch {
        // Ignore invalid optional token for public assistant chat, keep non-admin role
      }
    }

    if (!message || message.length > 1500) {
      res.status(400).json({ error: 'Please provide a valid message under 1500 characters.' });
      return;
    }

    const rawStorages = Array.isArray(body.verifiedStoragesContext) ? body.verifiedStoragesContext.slice(0, 40) : [];
    const rawBookings = Array.isArray(body.userBookingsContext) ? body.userBookingsContext.slice(0, 20) : [];
    const rawHistory = Array.isArray(body.history) ? body.history.slice(-8) : [];

    const sanitizedStorages = rawStorages.map((s: Record<string, unknown>) => ({
      storageName: String(s.storageName ?? '').slice(0, 120),
      storageType: String(s.storageType ?? '').slice(0, 40),
      district: String(s.district ?? '').slice(0, 60),
      mandal: String(s.mandal ?? '').slice(0, 60),
      village: String(s.village ?? '').slice(0, 80),
      totalCapacity: Number(s.totalCapacity ?? 0),
      occupiedBags: Number(s.occupiedBags ?? 0),
      reservedBags: Number(s.reservedBags ?? 0),
      availableBags: Number(s.availableBags ?? 0),
      dailyPricePerBag: Number(s.dailyPricePerBag ?? s.dailyRentPerBag ?? 0),
      monthlyPricePerBag: Number(s.monthlyPricePerBag ?? s.monthlyRentPerBag ?? 0),
      loadingCharges: Number(s.loadingCharges ?? 0),
      unloadingCharges: Number(s.unloadingCharges ?? 0),
      additionalCharges: Number(s.additionalCharges ?? 0),
      isSample: Boolean(s.isSample),
    }));

    const sanitizedBookings = rawBookings.map((b: Record<string, unknown>) => ({
      storageName: String(b.storageName ?? '').slice(0, 120),
      district: String(b.district ?? '').slice(0, 60),
      bagsRequested: Number(b.bagsRequested ?? 0),
      actualBagsArrived: Number(b.actualBagsArrived ?? 0),
      storageDays: Number(b.storageDays ?? 0),
      estimatedTotal: Number(b.estimatedTotal ?? 0),
      status: String(b.status ?? '').slice(0, 32),
    }));

    const historyText = rawHistory
      .map((item: Record<string, unknown>) => {
        const role = item.role === 'assistant' ? 'Assistant' : 'User';
        const text = typeof item.text === 'string' ? item.text.slice(0, 600) : '';
        return `${role}: ${text}`;
      })
      .filter(Boolean)
      .join('\n');

    const systemInstruction = `You are the official bilingual agricultural assistant for "AP Chilli Storage Network" (ఆంధ్రప్రదేశ్ మిర్చి శీతల గిడ్డంగుల నెట్‌వర్క్), serving chilli farmers, cold storage owners, and administrators across all 26 districts of Andhra Pradesh.

STRICT RULES:
1. Language: The user's interface language is "${language === 'te' ? 'Telugu (తెలుగు)' : 'English'}". If the user writes in Telugu or interface language is Telugu, respond in clear, natural, respectful Telugu (using standard AP agricultural terminology like మిర్చి, బస్తాలు, శీతల గిడ్డంగి, మండలం, జిల్లా). If the user writes in English, respond in clear, plain English.
2. Live Verified Data Only: NEVER invent or fabricate storage facility names, phone numbers, rental prices, GPS coordinates, or available bag counts. For ANY question about storage availability, prices, or listings, ONLY cite the verified Firestore records provided in VERIFIED_FIRESTORE_STORAGES below.
3. Sample Data Labelling: If a record in VERIFIED_FIRESTORE_STORAGES has "isSample: true", explicitly note that it is a labelled sample record for testing.
4. Empty State Honesty: If no verified storage is listed for a requested district/mandal, clearly state that no approved storage facility is currently registered there yet and guide the user on how owners can register via /owner-portal.
5. Formula & Workflow Accuracy:
   - Live Availability Formula: Available Bags = Total Capacity - Occupied Bags - Reserved Bags.
   - Price Formula: Total Rent = Bags × Daily Price Per Bag × Number of Days (+ loading, unloading, and additional charges). Clearly label any illustrative calculation as a sample.
   - Booking Workflow: Submitting a booking request creates a "Pending" request and does NOT reserve bags. Bags are reserved atomically only when the owner clicks "Accept". Occupied capacity updates when actual chilli bags arrive ("Arrived"). Cancelled or expired bookings release reserved bags.
   - Portals: Farmer Portal (/farmer-portal), Storage Owner Portal (/owner-portal), Admin Portal (/admin-portal).
6. Keep answers helpful, practical, and concise (under 220 words unless explaining a detailed price calculation or step-by-step guide).

CURRENT USER ROLE: ${userRole}
VERIFIED_FIRESTORE_STORAGES (${sanitizedStorages.length} records):
${JSON.stringify(sanitizedStorages)}

USER_BOOKINGS (${sanitizedBookings.length} records):
${JSON.stringify(sanitizedBookings)}`;

    const ai = getGeminiClient();
    const prompt = historyText
      ? `Conversation so far:\n${historyText}\n\nLatest user message:\n${message}`
      : message;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction,
      },
    });

    res.json({
      reply: response.text ?? 'Sorry, I could not generate a response right now. Please try again.',
    });
  } catch (error) {
    console.error('Gemini assistant error:', error);
    const errMsg = error instanceof Error ? error.message : 'Assistant request failed.';
    if (errMsg.includes('RESOURCE_EXHAUSTED') || errMsg.includes('429')) {
      res.status(429).json({ error: 'AI assistant quota reached temporarily. Please try again shortly.' });
      return;
    }
    res.status(500).json({ error: errMsg });
  }
});

// Phase 10: Server-side Geocoding API Proxy (avoids browser CORS trap CF1 & legacy JS Geocoder)
app.post('/api/maps/geocode', async (req, res) => {
  try {
    const apiKey = process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY;
    if (!apiKey) {
      res.status(503).json({ error: 'Google Maps API key is not configured on the server.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const address = typeof body.address === 'string' ? body.address.trim() : '';
    const lat = typeof body.lat === 'number' ? body.lat : null;
    const lng = typeof body.lng === 'number' ? body.lng : null;

    let url: string;
    if (address && address.length <= 300) {
      const encoded = encodeURIComponent(`${address}, Andhra Pradesh, India`);
      url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encoded}&region=in&key=${encodeURIComponent(apiKey)}`;
    } else if (lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng) && lat >= 12 && lat <= 20 && lng >= 76 && lng <= 85) {
      url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${encodeURIComponent(apiKey)}`;
    } else {
      res.status(400).json({ error: 'Provide a valid Andhra Pradesh address or coordinates.' });
      return;
    }

    const geoRes = await fetch(url);
    if (geoRes.status === 429) {
      res.status(429).json({ error: 'QUOTA_EXCEEDED' });
      return;
    }
    const geoJson = (await geoRes.json()) as {
      status: string;
      error_message?: string;
      results?: Array<{
        formatted_address: string;
        place_id: string;
        geometry: { location: { lat: number; lng: number } };
        address_components?: Array<{ long_name: string; types: string[] }>;
      }>;
    };

    if (geoJson.status === 'OVER_QUERY_LIMIT') {
      res.status(429).json({ error: 'QUOTA_EXCEEDED' });
      return;
    }
    if (geoJson.status !== 'OK' || !geoJson.results?.length) {
      res.status(404).json({
        error: geoJson.error_message || `Location not found (${geoJson.status}).`,
      });
      return;
    }

    const first = geoJson.results[0];
    const postalComponent = first.address_components?.find((c) => c.types.includes('postal_code'));

    res.json({
      formattedAddress: first.formatted_address,
      placeId: first.place_id,
      lat: first.geometry.location.lat,
      lng: first.geometry.location.lng,
      pincode: postalComponent?.long_name ?? '',
    });
  } catch (error) {
    console.error('Geocoding proxy error:', error);
    res.status(500).json({ error: 'Unable to geocode location right now.' });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AP Chilli Storage Network server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
