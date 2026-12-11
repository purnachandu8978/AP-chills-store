import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  deleteDoc,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, db, handleFirestoreError, OperationType, storage } from '../lib/firebase';
import { ASSET_IMAGES } from '../data/apLocations';
import {
  computeAvailabilityStatus,
  isSafeImageUrl,
  normalizeStorageRecord,
  type AppNotification,
  type ApprovalStatus,
  type AuditLogRecord,
  type BookingStatus,
  type ChilliStorage,
  type ComplaintRecord,
  type FarmerProfile,
  type StorageBooking,
  type StorageOwnerProfile,
  type StorageReview,
  type UserProfile,
  type VerificationStatus,
} from '../types';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

export async function logAuditEvent(params: {
  actorId: string;
  actorEmail: string;
  action: string;
  targetCollection: string;
  targetId: string;
  summary: string;
}) {
  const id = makeId('aud');
  try {
    await setDoc(doc(db, 'audit_logs', id), {
      actorId: params.actorId,
      actorEmail: params.actorEmail,
      action: params.action.slice(0, 80),
      targetCollection: params.targetCollection.slice(0, 80),
      targetId: params.targetId.slice(0, 128),
      summary: params.summary.slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Audit log write skipped:', err);
  }
}

export async function sendNotification(params: {
  recipientId: string;
  senderId: string;
  title: string;
  message: string;
  type: 'booking' | 'approval' | 'arrival' | 'system';
  relatedId: string;
}) {
  const id = makeId('ntf');
  try {
    await setDoc(doc(db, 'notifications', id), {
      recipientId: params.recipientId,
      senderId: params.senderId,
      title: params.title.slice(0, 140),
      message: params.message.slice(0, 500),
      type: params.type,
      relatedId: params.relatedId.slice(0, 128),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Notification send failed:', err);
  }
}

// --- Registration & Profiles ---

export async function registerFarmerProfile(input: {
  uid: string;
  email: string;
  fullName: string;
  mobile: string;
  district: string;
  mandal: string;
  village: string;
  preferredLanguage: 'en' | 'te';
}) {
  const userRef = doc(db, 'users', input.uid);
  const farmerRef = doc(db, 'farmers', input.uid);
  const existingUser = await getDoc(userRef);

  const userPayload = {
    uid: input.uid,
    role: 'farmer' as const,
    fullName: input.fullName.trim().slice(0, 120),
    email: input.email.trim().slice(0, 180),
    mobile: input.mobile.trim().slice(0, 16),
    district: input.district.trim().slice(0, 80),
    mandal: input.mandal.trim().slice(0, 80),
    village: input.village.trim().slice(0, 100),
    preferredLanguage: input.preferredLanguage,
    updatedAt: serverTimestamp(),
  };

  try {
    if (existingUser.exists()) {
      await updateDoc(userRef, {
        fullName: userPayload.fullName,
        mobile: userPayload.mobile,
        district: userPayload.district,
        mandal: userPayload.mandal,
        village: userPayload.village,
        preferredLanguage: userPayload.preferredLanguage,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(userRef, { ...userPayload, createdAt: serverTimestamp() });
    }

    const existingFarmer = await getDoc(farmerRef);
    const farmerPayload = {
      uid: input.uid,
      fullName: userPayload.fullName,
      mobile: userPayload.mobile,
      email: userPayload.email,
      district: userPayload.district,
      mandal: userPayload.mandal,
      village: userPayload.village,
      preferredLanguage: userPayload.preferredLanguage,
      updatedAt: serverTimestamp(),
    };
    if (existingFarmer.exists()) {
      await updateDoc(farmerRef, {
        fullName: farmerPayload.fullName,
        mobile: farmerPayload.mobile,
        district: farmerPayload.district,
        mandal: farmerPayload.mandal,
        village: farmerPayload.village,
        preferredLanguage: farmerPayload.preferredLanguage,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(farmerRef, { ...farmerPayload, createdAt: serverTimestamp() });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `farmers/${input.uid}`);
  }
}

export async function registerOwnerProfile(input: {
  uid: string;
  email: string;
  fullName: string;
  businessName: string;
  mobile: string;
  district: string;
  mandal: string;
  village: string;
  address: string;
  verificationDocUrl?: string;
  verificationDocName?: string;
}) {
  const userRef = doc(db, 'users', input.uid);
  const ownerRef = doc(db, 'storage_owners', input.uid);
  const existingUser = await getDoc(userRef);

  try {
    if (existingUser.exists()) {
      await updateDoc(userRef, {
        fullName: input.fullName.trim().slice(0, 120),
        mobile: input.mobile.trim().slice(0, 16),
        district: input.district.trim().slice(0, 80),
        mandal: input.mandal.trim().slice(0, 80),
        village: input.village.trim().slice(0, 100),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(userRef, {
        uid: input.uid,
        role: 'owner',
        fullName: input.fullName.trim().slice(0, 120),
        email: input.email.trim().slice(0, 180),
        mobile: input.mobile.trim().slice(0, 16),
        district: input.district.trim().slice(0, 80),
        mandal: input.mandal.trim().slice(0, 80),
        village: input.village.trim().slice(0, 100),
        preferredLanguage: 'en',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const existingOwner = await getDoc(ownerRef);
    const ownerBase = {
      fullName: input.fullName.trim().slice(0, 120),
      businessName: input.businessName.trim().slice(0, 160),
      mobile: input.mobile.trim().slice(0, 16),
      district: input.district.trim().slice(0, 80),
      mandal: input.mandal.trim().slice(0, 80),
      village: input.village.trim().slice(0, 100),
      address: input.address.trim().slice(0, 300),
      verificationDocUrl: (input.verificationDocUrl || '').slice(0, 500),
      verificationDocName: (input.verificationDocName || '').slice(0, 160),
      updatedAt: serverTimestamp(),
    };

    if (existingOwner.exists()) {
      await updateDoc(ownerRef, ownerBase);
    } else {
      await setDoc(ownerRef, {
        uid: input.uid,
        email: input.email.trim().slice(0, 180),
        ...ownerBase,
        verificationStatus: 'pending',
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `storage_owners/${input.uid}`);
  }
}

// --- File Uploads (Firebase Storage primary + authenticated server fallback for facility photos) ---

export interface PhotoUploadResult {
  url: string;
  provider: 'firebase-storage' | 'server-fallback';
}

export async function uploadStoragePhoto(ownerId: string, file: File): Promise<PhotoUploadResult> {
  const maxBytes = 5 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error(`"${file.name}" exceeds 5MB limit.`);
  }
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(file.type)) {
    throw new Error(`"${file.name}" has an unsupported format. Please upload JPG, PNG, or WebP images.`);
  }

  const safeName = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const storageRef = ref(storage, `storage_photos/${ownerId}/${safeName}`);

  try {
    await uploadBytes(storageRef, file, { contentType: file.type });
    const url = await getDownloadURL(storageRef);
    return { url, provider: 'firebase-storage' };
  } catch (firebaseErr: unknown) {
    // Fallback to authenticated server storage only when Firebase Storage bucket is not provisioned or unreachable
    const currentUser = auth.currentUser;
    if (!currentUser) {
      throw firebaseErr;
    }
    const idToken = await currentUser.getIdToken();
    const res = await fetch('/api/uploads/storage-photo', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': file.type,
      },
      body: file,
    });
    const payload = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      url?: string;
      error?: string;
    };
    if (!res.ok || !payload.ok || !payload.url) {
      throw new Error(
        payload.error ||
          (firebaseErr instanceof Error
            ? `Photo upload failed (${firebaseErr.message}). Enable Firebase Storage or retry.`
            : 'Photo upload failed.')
      );
    }
    return { url: payload.url, provider: 'server-fallback' };
  }
}

export async function uploadStorageFile(
  folder: 'storage_photos' | 'verification_docs',
  ownerId: string,
  file: File
): Promise<string> {
  if (folder === 'storage_photos') {
    const res = await uploadStoragePhoto(ownerId, file);
    return res.url;
  }

  const maxBytes = 10 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error('File exceeds max size (10MB).');
  }
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
  if (!allowed.includes(file.type)) {
    throw new Error('Unsupported file format. Please upload JPG, PNG, WebP, or PDF.');
  }

  const safeName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const storageRef = ref(storage, `${folder}/${ownerId}/${safeName}`);
  await uploadBytes(storageRef, file, { contentType: file.type });
  return getDownloadURL(storageRef);
}

// --- Chilli Storage Facilities CRUD ---

function sanitizeImageUrls(urls: string[]): string[] {
  const unique = new Set<string>();
  for (const raw of urls) {
    if (isSafeImageUrl(raw)) {
      unique.add(raw.trim());
    }
    if (unique.size >= 8) break;
  }
  return Array.from(unique);
}

export async function createStorageFacility(
  data: Omit<
    ChilliStorage,
    | 'id'
    | 'storageId'
    | 'availableBags'
    | 'verificationStatus'
    | 'approvalStatus'
    | 'isSample'
    | 'createdAt'
    | 'updatedAt'
  >,
  options?: {
    isAdmin?: boolean;
    isSample?: boolean;
    approvalStatus?: ApprovalStatus;
    verificationStatus?: VerificationStatus;
    actorEmail?: string;
  }
): Promise<string> {
  const storageId = makeId('stg');
  const totalCapacity = Math.max(0, Math.floor(data.totalCapacity));
  const occupiedBags = Math.max(0, Math.floor(data.occupiedBags));
  const reservedBags = Math.max(0, Math.floor(data.reservedBags));
  const availableBags = totalCapacity - occupiedBags - reservedBags;
  if (availableBags < 0) {
    throw new Error('Occupied + Reserved bags cannot exceed Total Capacity.');
  }

  const approvalStatus: ApprovalStatus =
    options?.isAdmin && options?.approvalStatus ? options.approvalStatus : 'pending';
  const verificationStatus: VerificationStatus =
    options?.isAdmin && options?.verificationStatus
      ? options.verificationStatus
      : approvalStatus === 'approved'
        ? 'verified'
        : approvalStatus === 'rejected'
          ? 'rejected'
          : 'pending';
  const isSample = Boolean(options?.isAdmin && options?.isSample);
  const availStatus = computeAvailabilityStatus({
    totalCapacity,
    availableBags,
    approvalStatus,
    verificationStatus,
  });

  const storageRef = doc(db, 'chilli_storages', storageId);
  const availRef = doc(db, 'storage_availability', storageId);

  try {
    await runTransaction(db, async (tx) => {
      tx.set(storageRef, {
        storageId,
        ownerId: data.ownerId,
        storageName: data.storageName.trim().slice(0, 160),
        ownerName: data.ownerName.trim().slice(0, 120),
        ownerPhone: data.ownerPhone.trim().slice(0, 16),
        storageType: data.storageType,
        district: data.district.trim().slice(0, 80),
        mandal: data.mandal.trim().slice(0, 80),
        village: data.village.trim().slice(0, 100),
        fullAddress: data.fullAddress.trim().slice(0, 350),
        pincode: data.pincode.trim().slice(0, 10),
        latitude: data.latitude,
        longitude: data.longitude,
        mapsPlaceId: (data.mapsPlaceId || '').slice(0, 200),
        totalCapacity,
        occupiedBags,
        reservedBags,
        availableBags,
        dailyPricePerBag: Math.max(0, Number(data.dailyPricePerBag) || 0),
        monthlyPricePerBag: Math.max(0, Number(data.monthlyPricePerBag) || 0),
        loadingCharges: Math.max(0, Number(data.loadingCharges) || 0),
        unloadingCharges: Math.max(0, Number(data.unloadingCharges) || 0),
        additionalCharges: Math.max(0, Number(data.additionalCharges) || 0),
        facilities: data.facilities.slice(0, 20),
        description: data.description.trim().slice(0, 1000),
        imageUrls: sanitizeImageUrls(data.imageUrls),
        verificationStatus,
        approvalStatus,
        isSample,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(availRef, {
        storageId,
        ownerId: data.ownerId,
        totalCapacity,
        occupiedBags,
        reservedBags,
        availableBags,
        status: availStatus,
        updatedAt: serverTimestamp(),
      });
    });

    await logAuditEvent({
      actorId: data.ownerId,
      actorEmail: options?.actorEmail || 'owner@apchillistorage.in',
      action: 'CREATE_STORAGE',
      targetCollection: 'chilli_storages',
      targetId: storageId,
      summary: `Created storage "${data.storageName}" in ${data.district} (${totalCapacity} bags, ${data.imageUrls.length} photos).`,
    });

    return storageId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `chilli_storages/${storageId}`);
  }
}

export async function updateStorageFacility(
  storageId: string,
  updates: Partial<
    Pick<
      ChilliStorage,
      | 'storageName'
      | 'ownerName'
      | 'ownerPhone'
      | 'storageType'
      | 'district'
      | 'mandal'
      | 'village'
      | 'fullAddress'
      | 'pincode'
      | 'latitude'
      | 'longitude'
      | 'mapsPlaceId'
      | 'totalCapacity'
      | 'occupiedBags'
      | 'reservedBags'
      | 'dailyPricePerBag'
      | 'monthlyPricePerBag'
      | 'loadingCharges'
      | 'unloadingCharges'
      | 'additionalCharges'
      | 'facilities'
      | 'description'
      | 'imageUrls'
    >
  >
) {
  const storageRef = doc(db, 'chilli_storages', storageId);
  const availRef = doc(db, 'storage_availability', storageId);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(storageRef);
      if (!snap.exists()) throw new Error('Storage facility not found.');
      const cur = normalizeStorageRecord(storageId, snap.data() as Record<string, unknown>);

      const totalCapacity = Math.max(0, Math.floor(updates.totalCapacity ?? cur.totalCapacity));
      const occupiedBags = Math.max(0, Math.floor(updates.occupiedBags ?? cur.occupiedBags));
      const reservedBags = Math.max(0, Math.floor(updates.reservedBags ?? cur.reservedBags));
      const availableBags = totalCapacity - occupiedBags - reservedBags;
      if (availableBags < 0) {
        throw new Error('Occupied + Reserved bags cannot exceed Total Capacity.');
      }

      const nextStatus = computeAvailabilityStatus({
        totalCapacity,
        availableBags,
        approvalStatus: cur.approvalStatus,
        verificationStatus: cur.verificationStatus,
      });

      const canonicalDoc: Record<string, unknown> = {
        storageId,
        ownerId: cur.ownerId,
        storageName: (updates.storageName ?? cur.storageName).trim().slice(0, 160),
        ownerName: (updates.ownerName ?? cur.ownerName).trim().slice(0, 120),
        ownerPhone: (updates.ownerPhone ?? cur.ownerPhone).trim().slice(0, 16),
        storageType: updates.storageType ?? cur.storageType,
        district: (updates.district ?? cur.district).trim().slice(0, 80),
        mandal: (updates.mandal ?? cur.mandal).trim().slice(0, 80),
        village: (updates.village ?? cur.village).trim().slice(0, 100),
        fullAddress: (updates.fullAddress ?? cur.fullAddress).trim().slice(0, 350),
        pincode: (updates.pincode ?? cur.pincode).trim().slice(0, 10),
        latitude: updates.latitude !== undefined ? updates.latitude : cur.latitude,
        longitude: updates.longitude !== undefined ? updates.longitude : cur.longitude,
        mapsPlaceId: ((updates.mapsPlaceId ?? cur.mapsPlaceId) || '').slice(0, 200),
        totalCapacity,
        occupiedBags,
        reservedBags,
        availableBags,
        dailyPricePerBag: Math.max(0, Number(updates.dailyPricePerBag ?? cur.dailyPricePerBag) || 0),
        monthlyPricePerBag: Math.max(0, Number(updates.monthlyPricePerBag ?? cur.monthlyPricePerBag) || 0),
        loadingCharges: Math.max(0, Number(updates.loadingCharges ?? cur.loadingCharges) || 0),
        unloadingCharges: Math.max(0, Number(updates.unloadingCharges ?? cur.unloadingCharges) || 0),
        additionalCharges: Math.max(0, Number(updates.additionalCharges ?? cur.additionalCharges) || 0),
        facilities: (updates.facilities ?? cur.facilities).slice(0, 20),
        description: (updates.description ?? cur.description).trim().slice(0, 1000),
        imageUrls: sanitizeImageUrls(updates.imageUrls ?? cur.imageUrls),
        verificationStatus: cur.verificationStatus,
        approvalStatus: cur.approvalStatus,
        isSample: cur.isSample,
        createdAt: snap.data().createdAt,
        updatedAt: serverTimestamp(),
      };

      tx.set(storageRef, canonicalDoc);
      tx.set(availRef, {
        storageId,
        ownerId: cur.ownerId,
        totalCapacity,
        occupiedBags,
        reservedBags,
        availableBags,
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chilli_storages/${storageId}`);
  }
}

// --- Phase 7 & 9: Atomic Booking & Capacity Transactions ---

export async function submitBookingRequest(params: {
  farmerId: string;
  farmerName: string;
  farmerPhone: string;
  storage: ChilliStorage;
  bagsRequested: number;
  storageDays: number;
  estimatedTotal: number;
  notes: string;
  actorEmail: string;
}): Promise<string> {
  const bags = Math.floor(params.bagsRequested);
  const days = Math.floor(params.storageDays);
  if (bags < 1) throw new Error('Enter at least 1 bag.');
  if (days < 1) throw new Error('Enter at least 1 storage day.');
  if (params.storage.approvalStatus !== 'approved' || params.storage.verificationStatus !== 'verified') {
    throw new Error('Bookings can only be submitted for admin-approved and verified facilities.');
  }
  if (params.storage.availableBags <= 0) {
    throw new Error('This storage facility currently has 0 available bags.');
  }
  if (bags > params.storage.availableBags) {
    throw new Error(`Only ${params.storage.availableBags} bags are currently available at this facility.`);
  }

  const bookingId = makeId('bkg');
  try {
    // Phase 7 rule: Do NOT reserve bags merely because a farmer submits a request.
    await setDoc(doc(db, 'storage_bookings', bookingId), {
      farmerId: params.farmerId,
      farmerName: params.farmerName.trim().slice(0, 120),
      farmerPhone: params.farmerPhone.trim().slice(0, 16),
      ownerId: params.storage.ownerId,
      storageId: params.storage.storageId || params.storage.id,
      storageName: params.storage.storageName.slice(0, 160),
      district: params.storage.district.slice(0, 80),
      mandal: params.storage.mandal.slice(0, 80),
      village: params.storage.village.slice(0, 100),
      bagsRequested: bags,
      actualBagsArrived: 0,
      storageDays: days,
      dailyRentPerBag: params.storage.dailyPricePerBag,
      loadingCharges: params.storage.loadingCharges,
      unloadingCharges: params.storage.unloadingCharges,
      additionalCharges: params.storage.additionalCharges,
      estimatedTotal: params.estimatedTotal,
      status: 'Pending',
      notes: params.notes.trim().slice(0, 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await sendNotification({
      recipientId: params.storage.ownerId,
      senderId: params.farmerId,
      title: `New Booking Request (${bags} bags)`,
      message: `${params.farmerName} requested ${bags} bags for ${days} days at ${params.storage.storageName}. Review and accept to reserve capacity.`,
      type: 'booking',
      relatedId: bookingId,
    });

    await logAuditEvent({
      actorId: params.farmerId,
      actorEmail: params.actorEmail,
      action: 'SUBMIT_BOOKING',
      targetCollection: 'storage_bookings',
      targetId: bookingId,
      summary: `Farmer requested ${bags} bags for ${days} days at ${params.storage.storageName}.`,
    });

    return bookingId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `storage_bookings/${bookingId}`);
  }
}

export async function transitionBookingAtomically(params: {
  bookingId: string;
  nextStatus: BookingStatus;
  actualBagsArrived?: number;
  actorId: string;
  actorEmail: string;
}) {
  const bookingRef = doc(db, 'storage_bookings', params.bookingId);

  try {
    let notifyRecipient = '';
    let notifyTitle = '';
    let notifyMsg = '';
    let notifyType: 'booking' | 'arrival' | 'system' = 'booking';

    await runTransaction(db, async (tx) => {
      const bookingSnap = await tx.get(bookingRef);
      if (!bookingSnap.exists()) throw new Error('Booking not found.');
      const booking = bookingSnap.data() as StorageBooking;

      const storageRef = doc(db, 'chilli_storages', booking.storageId);
      const availRef = doc(db, 'storage_availability', booking.storageId);
      const storageSnap = await tx.get(storageRef);
      if (!storageSnap.exists()) throw new Error('Referenced storage facility not found.');
      const st = normalizeStorageRecord(booking.storageId, storageSnap.data() as Record<string, unknown>);

      const totalCapacity = st.totalCapacity;
      let occupiedBags = st.occupiedBags;
      let reservedBags = st.reservedBags;
      let storageChanged = false;
      const bookingUpdate: Record<string, unknown> = {
        status: params.nextStatus,
        updatedAt: serverTimestamp(),
      };

      if (booking.status === 'Pending' && params.nextStatus === 'Accepted') {
        const currentAvail = totalCapacity - occupiedBags - reservedBags;
        if (currentAvail < booking.bagsRequested) {
          throw new Error(
            `Insufficient capacity to accept: only ${currentAvail} empty bags available, ${booking.bagsRequested} requested.`
          );
        }
        reservedBags += booking.bagsRequested;
        storageChanged = true;
        notifyRecipient = booking.farmerId;
        notifyTitle = 'Booking Accepted & Capacity Reserved';
        notifyMsg = `${booking.storageName} accepted your booking for ${booking.bagsRequested} bags. Space is now reserved.`;
      } else if (booking.status === 'Pending' && params.nextStatus === 'Rejected') {
        notifyRecipient = booking.farmerId;
        notifyTitle = 'Booking Request Declined';
        notifyMsg = `${booking.storageName} could not accept your request for ${booking.bagsRequested} bags.`;
      } else if (booking.status === 'Accepted' && params.nextStatus === 'Confirmed') {
        notifyRecipient = booking.farmerId;
        notifyTitle = 'Booking Confirmed';
        notifyMsg = `Your reservation of ${booking.bagsRequested} bags at ${booking.storageName} is confirmed for arrival.`;
      } else if (
        (booking.status === 'Accepted' || booking.status === 'Confirmed') &&
        params.nextStatus === 'Arrived'
      ) {
        const arrived = Math.floor(params.actualBagsArrived ?? booking.bagsRequested);
        if (arrived < 1) throw new Error('Actual bags arrived must be at least 1.');
        reservedBags = Math.max(0, reservedBags - booking.bagsRequested);
        if (totalCapacity - (occupiedBags + arrived) - reservedBags < 0) {
          throw new Error('Actual bags arrived exceeds remaining facility capacity.');
        }
        occupiedBags += arrived;
        storageChanged = true;
        bookingUpdate.actualBagsArrived = arrived;
        notifyRecipient = booking.farmerId;
        notifyTitle = 'Chilli Bags Arrival Recorded';
        notifyMsg = `${arrived} bags checked into ${booking.storageName}. Occupied capacity updated live.`;
        notifyType = 'arrival';
      } else if (booking.status === 'Arrived' && params.nextStatus === 'Completed') {
        const departing = booking.actualBagsArrived || booking.bagsRequested;
        occupiedBags = Math.max(0, occupiedBags - departing);
        storageChanged = true;
        notifyRecipient = booking.farmerId;
        notifyTitle = 'Storage Stay Completed (Departure Recorded)';
        notifyMsg = `Departure of ${departing} bags from ${booking.storageName} is complete. Capacity has been released.`;
        notifyType = 'arrival';
      } else if (
        (booking.status === 'Accepted' || booking.status === 'Confirmed') &&
        (params.nextStatus === 'Cancelled' || params.nextStatus === 'Expired')
      ) {
        reservedBags = Math.max(0, reservedBags - booking.bagsRequested);
        storageChanged = true;
        notifyRecipient = booking.farmerId;
        notifyTitle = `Booking ${params.nextStatus}`;
        notifyMsg = `Reserved capacity (${booking.bagsRequested} bags) at ${booking.storageName} has been released.`;
      } else if (booking.status === 'Pending' && params.nextStatus === 'Cancelled') {
        notifyRecipient = booking.ownerId;
        notifyTitle = 'Farmer Cancelled Pending Request';
        notifyMsg = `${booking.farmerName} cancelled their pending request for ${booking.bagsRequested} bags.`;
      } else {
        throw new Error(`Invalid transition from ${booking.status} to ${params.nextStatus}.`);
      }

      if (storageChanged) {
        const availableBags = totalCapacity - occupiedBags - reservedBags;
        if (availableBags < 0) {
          throw new Error('Transaction aborted: would result in negative available capacity.');
        }
        const status = computeAvailabilityStatus({
          totalCapacity,
          availableBags,
          approvalStatus: st.approvalStatus,
          verificationStatus: st.verificationStatus,
        });
        tx.set(storageRef, {
          storageId: booking.storageId,
          ownerId: st.ownerId,
          storageName: st.storageName,
          ownerName: st.ownerName,
          ownerPhone: st.ownerPhone,
          storageType: st.storageType,
          district: st.district,
          mandal: st.mandal,
          village: st.village,
          fullAddress: st.fullAddress,
          pincode: st.pincode,
          latitude: st.latitude,
          longitude: st.longitude,
          mapsPlaceId: st.mapsPlaceId || '',
          totalCapacity,
          occupiedBags,
          reservedBags,
          availableBags,
          dailyPricePerBag: st.dailyPricePerBag,
          monthlyPricePerBag: st.monthlyPricePerBag,
          loadingCharges: st.loadingCharges,
          unloadingCharges: st.unloadingCharges,
          additionalCharges: st.additionalCharges,
          facilities: st.facilities,
          description: st.description,
          imageUrls: st.imageUrls,
          verificationStatus: st.verificationStatus,
          approvalStatus: st.approvalStatus,
          isSample: st.isSample,
          createdAt: storageSnap.data().createdAt,
          updatedAt: serverTimestamp(),
        });
        tx.set(availRef, {
          storageId: booking.storageId,
          ownerId: st.ownerId,
          totalCapacity,
          occupiedBags,
          reservedBags,
          availableBags,
          status,
          updatedAt: serverTimestamp(),
        });
      }

      tx.update(bookingRef, bookingUpdate);
    });

    if (notifyRecipient) {
      await sendNotification({
        recipientId: notifyRecipient,
        senderId: params.actorId,
        title: notifyTitle,
        message: notifyMsg,
        type: notifyType,
        relatedId: params.bookingId,
      });
    }

    await logAuditEvent({
      actorId: params.actorId,
      actorEmail: params.actorEmail,
      action: `BOOKING_${params.nextStatus.toUpperCase()}`,
      targetCollection: 'storage_bookings',
      targetId: params.bookingId,
      summary: `Booking ${params.bookingId} transitioned to ${params.nextStatus}.`,
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('Insufficient capacity') ||
        error.message.includes('Invalid transition') ||
        error.message.includes('exceeds remaining'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `storage_bookings/${params.bookingId}`);
  }
}

export async function requestFarmerBookingCancellation(booking: StorageBooking, actorId: string) {
  try {
    await updateDoc(doc(db, 'storage_bookings', booking.id), {
      notes: `${booking.notes ? booking.notes + ' | ' : ''}Farmer requested cancellation & reserved capacity release.`.slice(
        0,
        400
      ),
      updatedAt: serverTimestamp(),
    });
    await sendNotification({
      recipientId: booking.ownerId,
      senderId: actorId,
      title: 'Cancellation Requested by Farmer',
      message: `${booking.farmerName} requested cancellation for ${booking.bagsRequested} reserved bags at ${booking.storageName}. Please cancel to release reserved capacity.`,
      type: 'booking',
      relatedId: booking.id,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `storage_bookings/${booking.id}`);
  }
}

// --- Admin Governance Actions ---

export async function adminSetOwnerVerification(
  ownerId: string,
  status: VerificationStatus,
  adminUid: string,
  adminEmail: string
) {
  try {
    await updateDoc(doc(db, 'storage_owners', ownerId), {
      verificationStatus: status,
      updatedAt: serverTimestamp(),
    });
    await sendNotification({
      recipientId: ownerId,
      senderId: adminUid,
      title: `Owner Verification ${status.toUpperCase()}`,
      message: `Your storage owner verification status has been updated to "${status}" by the AP Chilli Storage Network admin team.`,
      type: 'approval',
      relatedId: ownerId,
    });
    await logAuditEvent({
      actorId: adminUid,
      actorEmail: adminEmail,
      action: `OWNER_${status.toUpperCase()}`,
      targetCollection: 'storage_owners',
      targetId: ownerId,
      summary: `Admin set owner verification to ${status}.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `storage_owners/${ownerId}`);
  }
}

export async function adminSetStorageApproval(
  storageItem: ChilliStorage,
  approvalStatus: ApprovalStatus,
  adminUid: string,
  adminEmail: string
) {
  const storageRef = doc(db, 'chilli_storages', storageItem.id);
  const availRef = doc(db, 'storage_availability', storageItem.id);
  const verificationStatus: VerificationStatus =
    approvalStatus === 'approved'
      ? 'verified'
      : approvalStatus === 'rejected'
        ? 'rejected'
        : 'pending';

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(storageRef);
      if (!snap.exists()) throw new Error('Storage facility not found.');
      const cur = normalizeStorageRecord(storageItem.id, snap.data() as Record<string, unknown>);
      const availableBags = Math.max(0, cur.totalCapacity - cur.occupiedBags - cur.reservedBags);
      const nextAvailStatus = computeAvailabilityStatus({
        totalCapacity: cur.totalCapacity,
        availableBags,
        approvalStatus,
        verificationStatus,
      });

      // Write full canonical structure on approval/rejection so legacy documents upgrade seamlessly
      tx.set(storageRef, {
        storageId: storageItem.id,
        ownerId: cur.ownerId,
        storageName: cur.storageName,
        ownerName: cur.ownerName,
        ownerPhone: cur.ownerPhone,
        storageType: cur.storageType,
        district: cur.district,
        mandal: cur.mandal,
        village: cur.village,
        fullAddress: cur.fullAddress,
        pincode: cur.pincode,
        latitude: cur.latitude,
        longitude: cur.longitude,
        mapsPlaceId: cur.mapsPlaceId || '',
        totalCapacity: cur.totalCapacity,
        occupiedBags: cur.occupiedBags,
        reservedBags: cur.reservedBags,
        availableBags,
        dailyPricePerBag: cur.dailyPricePerBag,
        monthlyPricePerBag: cur.monthlyPricePerBag,
        loadingCharges: cur.loadingCharges,
        unloadingCharges: cur.unloadingCharges,
        additionalCharges: cur.additionalCharges,
        facilities: cur.facilities,
        description: cur.description,
        imageUrls: cur.imageUrls,
        verificationStatus,
        approvalStatus,
        isSample: cur.isSample,
        createdAt: snap.data().createdAt,
        updatedAt: serverTimestamp(),
      });

      tx.set(availRef, {
        storageId: storageItem.id,
        ownerId: cur.ownerId,
        totalCapacity: cur.totalCapacity,
        occupiedBags: cur.occupiedBags,
        reservedBags: cur.reservedBags,
        availableBags,
        status: nextAvailStatus,
        updatedAt: serverTimestamp(),
      });
    });

    await sendNotification({
      recipientId: storageItem.ownerId,
      senderId: adminUid,
      title: `Facility ${approvalStatus === 'approved' ? 'Approved & Verified' : 'Updated'}`,
      message: `"${storageItem.storageName}" is now "${approvalStatus}" (${verificationStatus}).`,
      type: 'approval',
      relatedId: storageItem.id,
    });

    await logAuditEvent({
      actorId: adminUid,
      actorEmail: adminEmail,
      action: `STORAGE_${approvalStatus.toUpperCase()}`,
      targetCollection: 'chilli_storages',
      targetId: storageItem.id,
      summary: `Admin set storage "${storageItem.storageName}" approval to ${approvalStatus} and verification to ${verificationStatus}.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chilli_storages/${storageItem.id}`);
  }
}

export async function adminDeleteStorage(storageId: string, adminUid: string, adminEmail: string) {
  try {
    await deleteDoc(doc(db, 'chilli_storages', storageId));
    await deleteDoc(doc(db, 'storage_availability', storageId));
    await logAuditEvent({
      actorId: adminUid,
      actorEmail: adminEmail,
      action: 'DELETE_STORAGE',
      targetCollection: 'chilli_storages',
      targetId: storageId,
      summary: `Admin deleted storage ${storageId}.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `chilli_storages/${storageId}`);
  }
}

/**
 * Admin-only explicit helper to create clearly labelled SAMPLE facilities for testing booking
 * transactions & map markers across multiple AP districts (explicitly marked isSample: true).
 */
export async function adminSeedClearlyLabelledSampleStorages(adminUid: string, adminEmail: string) {
  const samples = [
    {
      ownerId: adminUid,
      ownerName: '[SAMPLE] Demo Operator — Guntur',
      storageName: '[SAMPLE TEST] Guntur Etukuru Cold Storage Unit A',
      storageType: 'Cold Storage' as const,
      ownerPhone: '0000000001',
      district: 'Guntur',
      mandal: 'Guntur Rural',
      village: 'Etukuru',
      pincode: '522017',
      fullAddress: '[SAMPLE LOCATION] Etukuru Road, Guntur Rural Mandal, Guntur District, AP 522017',
      latitude: 16.2712,
      longitude: 80.4498,
      totalCapacity: 500,
      occupiedBags: 445,
      reservedBags: 0,
      dailyPricePerBag: 5,
      monthlyPricePerBag: 150,
      loadingCharges: 12,
      unloadingCharges: 12,
      additionalCharges: 150,
      facilities: [
        'Temperature Controlled (2°C - 6°C)',
        'Humidity Monitoring',
        '24/7 DG Power Backup',
        'Digital Weighbridge',
      ],
      description:
        'Clearly labelled SAMPLE test record demonstrating the exact 500 - 445 - 0 = 55 available bags formula and ₹5/bag/day rate for testing.',
      imageUrls: [ASSET_IMAGES.interior, ASSET_IMAGES.chilliCloseup],
    },
    {
      ownerId: adminUid,
      ownerName: '[SAMPLE] Demo Operator — Palnadu',
      storageName: '[SAMPLE TEST] Palnadu Chilakaluripet Agri Warehouse',
      storageType: 'Warehouse' as const,
      ownerPhone: '0000000002',
      district: 'Palnadu',
      mandal: 'Chilakaluripet',
      village: 'Chilakaluripet',
      pincode: '522616',
      fullAddress: '[SAMPLE LOCATION] NH-16 Corridor, Chilakaluripet Mandal, Palnadu District, AP 522616',
      latitude: 16.0892,
      longitude: 80.1672,
      totalCapacity: 1200,
      occupiedBags: 480,
      reservedBags: 120,
      dailyPricePerBag: 4.5,
      monthlyPricePerBag: 135,
      loadingCharges: 10,
      unloadingCharges: 10,
      additionalCharges: 100,
      facilities: [
        'Covered Loading Dock',
        'CCTV & 24/7 Security',
        'Pest Control Certified',
        'Fire Safety Certified',
      ],
      description:
        'Clearly labelled SAMPLE test facility in Palnadu district for end-to-end testing of booking workflows and route calculation.',
      imageUrls: [ASSET_IMAGES.farmerWarehouse, ASSET_IMAGES.interior],
    },
    {
      ownerId: adminUid,
      ownerName: '[SAMPLE] Demo Operator — Kurnool',
      storageName: '[SAMPLE TEST] Kurnool Rayalaseema Chilli Cold Store',
      storageType: 'Cold Storage' as const,
      ownerPhone: '0000000003',
      district: 'Kurnool',
      mandal: 'Kurnool Rural',
      village: 'Orvakal',
      pincode: '518010',
      fullAddress: '[SAMPLE LOCATION] Orvakal Industrial Corridor, Kurnool District, AP 518010',
      latitude: 15.6914,
      longitude: 78.1873,
      totalCapacity: 800,
      occupiedBags: 320,
      reservedBags: 60,
      dailyPricePerBag: 5.5,
      monthlyPricePerBag: 165,
      loadingCharges: 14,
      unloadingCharges: 14,
      additionalCharges: 200,
      facilities: [
        'Temperature Controlled (2°C - 6°C)',
        'Moisture Testing Lab',
        '24/7 DG Power Backup',
        'Insurance Support',
      ],
      description:
        'Clearly labelled SAMPLE test cold storage in Kurnool district for testing Rayalaseema district filtering and price comparisons.',
      imageUrls: [ASSET_IMAGES.hero, ASSET_IMAGES.interior],
    },
    {
      ownerId: adminUid,
      ownerName: '[SAMPLE] Demo Operator — NTR',
      storageName: '[SAMPLE TEST] NTR Nandigama Chilli Godown',
      storageType: 'Godown' as const,
      ownerPhone: '0000000004',
      district: 'NTR',
      mandal: 'Nandigama',
      village: 'Nandigama',
      pincode: '521185',
      fullAddress: '[SAMPLE LOCATION] Market Yard Road, Nandigama Mandal, NTR District, AP 521185',
      latitude: 16.7747,
      longitude: 80.2856,
      totalCapacity: 600,
      occupiedBags: 600,
      reservedBags: 0,
      dailyPricePerBag: 3.5,
      monthlyPricePerBag: 105,
      loadingCharges: 8,
      unloadingCharges: 8,
      additionalCharges: 75,
      facilities: ['Covered Loading Dock', 'Digital Weighbridge', 'CCTV & 24/7 Security'],
      description:
        'Clearly labelled SAMPLE test godown demonstrating the RED (Full / 0 available bags) live availability indicator.',
      imageUrls: [ASSET_IMAGES.chilliCloseup, ASSET_IMAGES.farmerWarehouse],
    },
  ];

  for (const s of samples) {
    await createStorageFacility(s, {
      isAdmin: true,
      isSample: true,
      approvalStatus: 'approved',
      verificationStatus: 'verified',
      actorEmail: adminEmail,
    });
  }
}

// --- Reviews, Complaints, Locations ---

export async function addStorageReview(params: {
  storageId: string;
  farmerId: string;
  farmerName: string;
  rating: number;
  comment: string;
}) {
  const id = makeId('rev');
  try {
    await setDoc(doc(db, 'storage_reviews', id), {
      storageId: params.storageId,
      farmerId: params.farmerId,
      farmerName: params.farmerName.slice(0, 120),
      rating: Math.min(5, Math.max(1, Math.floor(params.rating))),
      comment: params.comment.trim().slice(0, 600),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `storage_reviews/${id}`);
  }
}

export async function submitComplaint(params: {
  reporterId: string;
  reporterName: string;
  reporterRole: 'farmer' | 'owner';
  storageId: string;
  subject: string;
  description: string;
}) {
  const id = makeId('cmp');
  try {
    await setDoc(doc(db, 'complaints', id), {
      reporterId: params.reporterId,
      reporterName: params.reporterName.slice(0, 120),
      reporterRole: params.reporterRole,
      storageId: params.storageId.slice(0, 128),
      subject: params.subject.trim().slice(0, 160),
      description: params.description.trim().slice(0, 1000),
      status: 'open',
      adminNotes: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `complaints/${id}`);
  }
}

export async function adminUpdateComplaint(
  complaintId: string,
  status: 'open' | 'in_review' | 'resolved',
  adminNotes: string
) {
  try {
    await updateDoc(doc(db, 'complaints', complaintId), {
      status,
      adminNotes: adminNotes.trim().slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `complaints/${complaintId}`);
  }
}

export async function adminAddMandal(districtName: string, mandalName: string) {
  const id = makeId('mnd');
  try {
    await setDoc(doc(db, 'mandals', id), {
      districtName: districtName.trim().slice(0, 80),
      name: mandalName.trim().slice(0, 80),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `mandals/${id}`);
  }
}

export async function adminAddVillage(
  districtName: string,
  mandalName: string,
  villageName: string,
  pincode: string
) {
  const id = makeId('vlg');
  try {
    await setDoc(doc(db, 'villages', id), {
      districtName: districtName.trim().slice(0, 80),
      mandalName: mandalName.trim().slice(0, 80),
      name: villageName.trim().slice(0, 100),
      pincode: pincode.trim().slice(0, 10),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `villages/${id}`);
  }
}

export async function markNotificationRead(notificationId: string) {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

// --- Real-Time Listeners & Queries ---

export function subscribeApprovedStorages(
  callback: (items: ChilliStorage[]) => void,
  onConnected?: () => void,
  onError?: (message: string) => void
) {
  const q = query(
    collection(db, 'chilli_storages'),
    where('approvalStatus', '==', 'approved'),
    where('verificationStatus', '==', 'verified'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      onConnected?.();
      const list = snap.docs
        .map((d) => normalizeStorageRecord(d.id, d.data() as Record<string, unknown>))
        .filter((s) => s.approvalStatus === 'approved' && s.verificationStatus === 'verified')
        .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
      callback(list);
    },
    (error) => {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('firebase-firestore-unavailable'));
      }
      console.warn('Approved storages listener error:', error.message);
      onError?.(error.message || 'Unable to load verified storage listings from Firestore.');
      callback([]);
    }
  );
}

export function subscribeOwnerStorages(
  ownerId: string,
  callback: (items: ChilliStorage[]) => void,
  onError?: (message: string) => void
) {
  const q = query(collection(db, 'chilli_storages'), where('ownerId', '==', ownerId), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => normalizeStorageRecord(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
      callback(list);
    },
    (error) => {
      onError?.(error.message || 'Unable to load your facilities.');
      handleFirestoreError(error, OperationType.LIST, 'chilli_storages');
    }
  );
}

export function subscribeFarmerBookings(farmerId: string, callback: (items: StorageBooking[]) => void) {
  const q = query(collection(db, 'storage_bookings'), where('farmerId', '==', farmerId), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StorageBooking, 'id'>) }));
      list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      callback(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'storage_bookings')
  );
}

export function subscribeOwnerBookings(ownerId: string, callback: (items: StorageBooking[]) => void) {
  const q = query(collection(db, 'storage_bookings'), where('ownerId', '==', ownerId), limit(80));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StorageBooking, 'id'>) }));
      list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      callback(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'storage_bookings')
  );
}

export function subscribeUserNotifications(uid: string, callback: (items: AppNotification[]) => void) {
  const q = query(collection(db, 'notifications'), where('recipientId', '==', uid), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AppNotification, 'id'>) }));
      list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      callback(list);
    },
    (error) => console.warn('Notifications listener:', error)
  );
}

export async function fetchStorageReviews(storageId: string): Promise<StorageReview[]> {
  try {
    const q = query(collection(db, 'storage_reviews'), where('storageId', '==', storageId), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StorageReview, 'id'>) }));
  } catch {
    return [];
  }
}

export async function fetchAdminDashboardBundle() {
  try {
    const [
      farmersSnap,
      ownersSnap,
      storagesSnap,
      bookingsSnap,
      complaintsSnap,
      logsSnap,
      mandalsSnap,
      villagesSnap,
    ] = await Promise.all([
      getDocs(query(collection(db, 'farmers'), limit(200))),
      getDocs(query(collection(db, 'storage_owners'), limit(200))),
      getDocs(query(collection(db, 'chilli_storages'), limit(200))),
      getDocs(query(collection(db, 'storage_bookings'), limit(200))),
      getDocs(query(collection(db, 'complaints'), limit(100))),
      getDocs(query(collection(db, 'audit_logs'), limit(80))),
      getDocs(query(collection(db, 'mandals'), limit(200))),
      getDocs(query(collection(db, 'villages'), limit(300))),
    ]);

    const farmers = farmersSnap.docs.map((d) => d.data() as FarmerProfile);
    const owners = ownersSnap.docs.map((d) => d.data() as StorageOwnerProfile);
    const storages = storagesSnap.docs
      .map((d) => normalizeStorageRecord(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
    const bookings = bookingsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StorageBooking, 'id'>) }));
    const complaints = complaintsSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ComplaintRecord, 'id'>),
    }));
    const auditLogs = logsSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLogRecord, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
    const customMandals = mandalsSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as { districtName: string; name: string }),
    }));
    const customVillages = villagesSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as { districtName: string; mandalName: string; name: string; pincode: string }),
    }));

    return { farmers, owners, storages, bookings, complaints, auditLogs, customMandals, customVillages };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admin_bundle');
  }
}

export async function fetchCustomLocations(): Promise<{
  mandals: Array<{ districtName: string; name: string }>;
  villages: Array<{ districtName: string; mandalName: string; name: string; pincode: string }>;
}> {
  try {
    const [mSnap, vSnap] = await Promise.all([
      getDocs(query(collection(db, 'mandals'), limit(200))),
      getDocs(query(collection(db, 'villages'), limit(300))),
    ]);
    return {
      mandals: mSnap.docs.map((d) => d.data() as { districtName: string; name: string }),
      villages: vSnap.docs.map(
        (d) => d.data() as { districtName: string; mandalName: string; name: string; pincode: string }
      ),
    };
  } catch {
    return { mandals: [], villages: [] };
  }
}

export async function fetchUserProfiles(uid: string): Promise<{
  userProfile: UserProfile | null;
  farmerProfile: FarmerProfile | null;
  ownerProfile: StorageOwnerProfile | null;
  isAdminDoc: boolean;
}> {
  try {
    const [uSnap, fSnap, oSnap, aSnap] = await Promise.all([
      getDoc(doc(db, 'users', uid)),
      getDoc(doc(db, 'farmers', uid)),
      getDoc(doc(db, 'storage_owners', uid)),
      getDoc(doc(db, 'admins', uid)).catch(() => null),
    ]);
    return {
      userProfile: uSnap.exists() ? (uSnap.data() as UserProfile) : null,
      farmerProfile: fSnap.exists() ? (fSnap.data() as FarmerProfile) : null,
      ownerProfile: oSnap.exists() ? (oSnap.data() as StorageOwnerProfile) : null,
      isAdminDoc: Boolean(aSnap && aSnap.exists()),
    };
  } catch {
    return { userProfile: null, farmerProfile: null, ownerProfile: null, isAdminDoc: false };
  }
}
