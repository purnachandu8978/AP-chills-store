import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type Auth, type DecodedIdToken } from 'firebase-admin/auth';
import type { NextFunction, Request, Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_INITIAL_ADMIN_EMAIL = 'purnac2004@gmail.com';

function readProvisionedProjectId(): string {
  try {
    const configPath = path.resolve(__dirname, '..', 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    if (parsed.projectId && parsed.projectId !== 'remixed-project-id') {
      return parsed.projectId;
    }
  } catch {
    // fallback below
  }
  return 'ap-chilli-storage-network';
}

export function getFirebaseProjectId(): string {
  const configured = process.env.FIREBASE_PROJECT_ID?.trim();
  return configured || readProvisionedProjectId();
}

/**
 * Initialize Firebase Admin SDK once using Application Default Credentials (ADC)
 * and the configured Firebase projectId. Never loads or expects private service
 * account key files in code or client-exposed environment variables.
 * Note: Verifying Firebase ID tokens with verifyIdToken(token) needs no IAM roles.
 */
export function getFirebaseAdminApp(): App {
  if (getApps().length > 0) {
    return getApp();
  }
  const projectId = getFirebaseProjectId();
  if (!process.env.GOOGLE_CLOUD_QUOTA_PROJECT) {
    process.env.GOOGLE_CLOUD_QUOTA_PROJECT = projectId;
  }
  return initializeApp({
    projectId,
  });
}

export function getAdminAuth(): Auth {
  return getAuth(getFirebaseAdminApp());
}

export function getAuthorizedBootstrapEmail(): string {
  const raw = process.env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase();
  return raw && raw.includes('@') ? raw : DEFAULT_INITIAL_ADMIN_EMAIL;
}

export function isDecodedAdminToken(decoded: DecodedIdToken): boolean {
  if (decoded.email_verified !== true) return false;
  if (decoded.admin === true) return true;
  const email = (decoded.email || '').trim().toLowerCase();
  return Boolean(email && email === getAuthorizedBootstrapEmail());
}

export function extractBearerToken(authHeader?: string): string | null {
  if (!authHeader || typeof authHeader !== 'string') return null;
  const match = authHeader.match(/^Bearer\s+([A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+)$/);
  return match ? match[1] : null;
}

/**
 * Verifies a Firebase ID token signature, issuer, audience, and expiry server-side.
 * Does not require IAM permissions on the Firebase project.
 */
export async function verifyBearerIdToken(authHeader?: string): Promise<DecodedIdToken> {
  const token = extractBearerToken(authHeader);
  if (!token) {
    throw new Error('MISSING_OR_MALFORMED_TOKEN');
  }
  return getAdminAuth().verifyIdToken(token);
}

export interface AuthenticatedAdminRequest extends Request {
  adminUser?: DecodedIdToken;
}

/**
 * Express middleware that verifies the caller's Firebase ID token and strictly
 * checks server-verified administrator authorization (`admin: true` custom claim
 * or verified initial admin email). Never trusts frontend-supplied roles.
 */
export async function requireAdminAuth(
  req: AuthenticatedAdminRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const decoded = await verifyBearerIdToken(req.headers.authorization);
    if (!isDecodedAdminToken(decoded)) {
      res.status(403).json({
        ok: false,
        error: 'Administrator Access Required. Your account does not have administrator privileges.',
      });
      return;
    }
    req.adminUser = decoded;
    next();
  } catch (err) {
    const code = err instanceof Error ? err.message : 'UNAUTHORIZED';
    const isMissing = code === 'MISSING_OR_MALFORMED_TOKEN';
    res.status(401).json({
      ok: false,
      error: isMissing
        ? 'Authentication required. Provide a valid Firebase ID token in Authorization: Bearer <token>.'
        : 'Invalid or expired Firebase ID token.',
    });
  }
}

export interface BootstrapAdminResult {
  uid: string;
  email: string;
  alreadyAdmin: boolean;
  customClaims: Record<string, unknown>;
}

/**
 * Secure one-time initial administrator custom claim assignment (for user-owned
 * Firebase projects with IAM roles/firebaseauth.admin configured).
 */
export async function assignInitialAdminClaimByEmail(targetEmail: string): Promise<BootstrapAdminResult> {
  const authorizedEmail = getAuthorizedBootstrapEmail();
  const normalizedTarget = targetEmail.trim().toLowerCase();
  if (!normalizedTarget || normalizedTarget !== authorizedEmail) {
    throw new Error('UNAUTHORIZED_BOOTSTRAP_EMAIL');
  }

  const adminAuth = getAdminAuth();
  const userRecord = await adminAuth.getUserByEmail(authorizedEmail);

  if (!userRecord.emailVerified) {
    throw new Error('EMAIL_NOT_VERIFIED');
  }

  const existingClaims = (userRecord.customClaims ?? {}) as Record<string, unknown>;
  if (existingClaims.admin === true) {
    return {
      uid: userRecord.uid,
      email: userRecord.email || authorizedEmail,
      alreadyAdmin: true,
      customClaims: existingClaims,
    };
  }

  const mergedClaims: Record<string, unknown> = {
    ...existingClaims,
    admin: true,
  };

  await adminAuth.setCustomUserClaims(userRecord.uid, mergedClaims);

  const verifiedUser = await adminAuth.getUser(userRecord.uid);
  const verifiedClaims = (verifiedUser.customClaims ?? {}) as Record<string, unknown>;
  if (verifiedClaims.admin !== true) {
    throw new Error('CLAIM_VERIFICATION_FAILED');
  }

  return {
    uid: verifiedUser.uid,
    email: verifiedUser.email || authorizedEmail,
    alreadyAdmin: false,
    customClaims: verifiedClaims,
  };
}
