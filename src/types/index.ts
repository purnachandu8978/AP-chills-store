import type { Timestamp } from 'firebase/firestore';

export type Language = 'en' | 'te';
export type UserRole = 'farmer' | 'owner';
export type StorageType = 'Cold Storage' | 'Warehouse' | 'Godown';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected';
export type VerificationStatus = 'pending' | 'verified' | 'rejected';
export type AvailabilityStatus = 'available' | 'limited' | 'full' | 'unverified';

export type BookingStatus =
  | 'Pending'
  | 'Accepted'
  | 'Rejected'
  | 'Confirmed'
  | 'Arrived'
  | 'Completed'
  | 'Cancelled'
  | 'Expired';

export interface UserProfile {
  uid: string;
  role: UserRole;
  fullName: string;
  email: string;
  mobile: string;
  district: string;
  mandal: string;
  village: string;
  preferredLanguage: Language;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface FarmerProfile {
  uid: string;
  fullName: string;
  mobile: string;
  email: string;
  district: string;
  mandal: string;
  village: string;
  preferredLanguage: Language;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StorageOwnerProfile {
  uid: string;
  fullName: string;
  businessName: string;
  mobile: string;
  email: string;
  district: string;
  mandal: string;
  village: string;
  address: string;
  verificationDocUrl?: string;
  verificationDocName?: string;
  verificationStatus: VerificationStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ChilliStorage {
  id: string;
  storageId: string;
  ownerId: string;
  storageName: string;
  ownerName: string;
  ownerPhone: string;
  storageType: StorageType;
  district: string;
  mandal: string;
  village: string;
  fullAddress: string;
  pincode: string;
  latitude: number | null;
  longitude: number | null;
  mapsPlaceId?: string;
  totalCapacity: number;
  occupiedBags: number;
  reservedBags: number;
  availableBags: number;
  dailyPricePerBag: number;
  monthlyPricePerBag: number;
  loadingCharges: number;
  unloadingCharges: number;
  additionalCharges: number;
  facilities: string[];
  description: string;
  imageUrls: string[];
  verificationStatus: VerificationStatus;
  approvalStatus: ApprovalStatus;
  isSample: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StorageBooking {
  id: string;
  farmerId: string;
  farmerName: string;
  farmerPhone: string;
  ownerId: string;
  storageId: string;
  storageName: string;
  district: string;
  mandal: string;
  village: string;
  bagsRequested: number;
  actualBagsArrived: number;
  storageDays: number;
  dailyRentPerBag: number;
  loadingCharges: number;
  unloadingCharges: number;
  additionalCharges: number;
  estimatedTotal: number;
  status: BookingStatus;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StorageReview {
  id: string;
  storageId: string;
  farmerId: string;
  farmerName: string;
  rating: number;
  comment: string;
  createdAt?: Timestamp;
}

export interface AppNotification {
  id: string;
  recipientId: string;
  senderId: string;
  title: string;
  message: string;
  type: 'booking' | 'approval' | 'arrival' | 'system';
  relatedId: string;
  read: boolean;
  createdAt?: Timestamp;
}

export interface ComplaintRecord {
  id: string;
  reporterId: string;
  reporterName: string;
  reporterRole: 'farmer' | 'owner';
  storageId: string;
  subject: string;
  description: string;
  status: 'open' | 'in_review' | 'resolved';
  adminNotes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AuditLogRecord {
  id: string;
  actorId: string;
  actorEmail: string;
  action: string;
  targetCollection: string;
  targetId: string;
  summary: string;
  createdAt?: Timestamp;
}

export interface APDistrict {
  name: string;
  nameTe: string;
  code: string;
  region: 'North Coastal' | 'Central Coastal' | 'South Coastal' | 'Rayalaseema';
  hqLat: number;
  hqLng: number;
  mandals: Array<{
    name: string;
    villages: Array<{
      name: string;
      pincode: string;
    }>;
  }>;
}

export function isSafeImageUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 1200) return false;
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/uploads/') ||
    trimmed.startsWith('/assets/')
  );
}

export function hasValidCoordinates(storage: {
  latitude?: number | null;
  longitude?: number | null;
}): storage is { latitude: number; longitude: number } {
  return (
    typeof storage.latitude === 'number' &&
    typeof storage.longitude === 'number' &&
    Number.isFinite(storage.latitude) &&
    Number.isFinite(storage.longitude) &&
    storage.latitude >= 12 &&
    storage.latitude <= 20 &&
    storage.longitude >= 76 &&
    storage.longitude <= 85
  );
}

export function getGoogleMapsDirectionsUrl(latitude: number, longitude: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${Number(latitude)},${Number(longitude)}`;
}

export function maskPhoneNumber(phone: string): string {
  const cleaned = (phone || '').trim();
  if (cleaned.length <= 4) return 'Sign in to view';
  const last4 = cleaned.slice(-4);
  return `••••••${last4}`;
}

function toSafeNonNegNumber(val: unknown): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

function toSafeNonNegInt(val: unknown): number {
  return Math.floor(toSafeNonNegNumber(val));
}

function toOptionalCoord(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(n) ? n : null;
}

export function normalizeStorageRecord(docId: string, raw: Record<string, unknown>): ChilliStorage {
  const totalCapacity = toSafeNonNegInt(raw.totalCapacity);
  const occupiedBags = toSafeNonNegInt(raw.occupiedBags);
  const reservedBags = toSafeNonNegInt(raw.reservedBags);
  const computedAvailable = Math.max(0, totalCapacity - occupiedBags - reservedBags);

  const rawApproval = raw.approvalStatus;
  const approvalStatus: ApprovalStatus =
    rawApproval === 'approved' || rawApproval === 'rejected' || rawApproval === 'pending'
      ? rawApproval
      : 'pending';

  const rawVerification = raw.verificationStatus;
  const verificationStatus: VerificationStatus =
    rawVerification === 'verified' || rawVerification === 'rejected' || rawVerification === 'pending'
      ? rawVerification
      : approvalStatus === 'approved'
        ? 'verified'
        : approvalStatus === 'rejected'
          ? 'rejected'
          : 'pending';

  const rawType = raw.storageType;
  const storageType: StorageType =
    rawType === 'Cold Storage' || rawType === 'Warehouse' || rawType === 'Godown'
      ? rawType
      : 'Cold Storage';

  const rawImages = Array.isArray(raw.imageUrls)
    ? raw.imageUrls
    : Array.isArray(raw.photos)
      ? raw.photos
      : [];
  const imageUrls = rawImages
    .filter(isSafeImageUrl)
    .map((u) => u.trim())
    .slice(0, 8);

  const facilities = Array.isArray(raw.facilities)
    ? raw.facilities
        .filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
        .map((f) => f.trim())
        .slice(0, 20)
    : [];

  const latitude = toOptionalCoord(raw.latitude !== undefined ? raw.latitude : raw.lat);
  const longitude = toOptionalCoord(raw.longitude !== undefined ? raw.longitude : raw.lng);

  const dailyPricePerBag = toSafeNonNegNumber(
    raw.dailyPricePerBag !== undefined ? raw.dailyPricePerBag : raw.dailyRentPerBag
  );
  const monthlyPricePerBag = toSafeNonNegNumber(
    raw.monthlyPricePerBag !== undefined ? raw.monthlyPricePerBag : raw.monthlyRentPerBag
  );

  const storageId =
    typeof raw.storageId === 'string' && raw.storageId.trim() ? raw.storageId.trim() : docId;

  return {
    id: docId,
    storageId,
    ownerId: typeof raw.ownerId === 'string' ? raw.ownerId : '',
    storageName: typeof raw.storageName === 'string' ? raw.storageName : '',
    ownerName: typeof raw.ownerName === 'string' ? raw.ownerName : '',
    ownerPhone:
      typeof raw.ownerPhone === 'string' && raw.ownerPhone.trim()
        ? raw.ownerPhone.trim()
        : typeof raw.verifiedPhone === 'string'
          ? raw.verifiedPhone.trim()
          : '',
    storageType,
    district: typeof raw.district === 'string' ? raw.district : '',
    mandal: typeof raw.mandal === 'string' ? raw.mandal : '',
    village: typeof raw.village === 'string' ? raw.village : '',
    fullAddress: typeof raw.fullAddress === 'string' ? raw.fullAddress : '',
    pincode: typeof raw.pincode === 'string' ? raw.pincode : '',
    latitude,
    longitude,
    mapsPlaceId: typeof raw.mapsPlaceId === 'string' ? raw.mapsPlaceId : undefined,
    totalCapacity,
    occupiedBags,
    reservedBags,
    availableBags: computedAvailable,
    dailyPricePerBag,
    monthlyPricePerBag,
    loadingCharges: toSafeNonNegNumber(raw.loadingCharges),
    unloadingCharges: toSafeNonNegNumber(raw.unloadingCharges),
    additionalCharges: toSafeNonNegNumber(raw.additionalCharges),
    facilities,
    description: typeof raw.description === 'string' ? raw.description : '',
    imageUrls,
    verificationStatus,
    approvalStatus,
    isSample: Boolean(raw.isSample),
    createdAt: raw.createdAt as Timestamp | undefined,
    updatedAt: raw.updatedAt as Timestamp | undefined,
  };
}

export function computeAvailabilityStatus(
  storage: Pick<ChilliStorage, 'totalCapacity' | 'availableBags' | 'approvalStatus'> & {
    verificationStatus?: VerificationStatus;
  }
): AvailabilityStatus {
  if (
    storage.approvalStatus !== 'approved' ||
    (storage.verificationStatus && storage.verificationStatus !== 'verified')
  ) {
    return 'unverified';
  }
  if (storage.availableBags <= 0) return 'full';
  const ratio = storage.totalCapacity > 0 ? storage.availableBags / storage.totalCapacity : 0;
  if (ratio <= 0.2 || storage.availableBags <= 100) return 'limited';
  return 'available';
}

export function calculatePriceBreakdown(params: {
  bags: number;
  days: number;
  dailyPricePerBag?: number;
  dailyRentPerBag?: number;
  loadingCharges: number;
  unloadingCharges: number;
  additionalCharges: number;
}) {
  const safeBags = Math.max(0, Math.floor(Number(params.bags) || 0));
  const safeDays = Math.max(0, Math.floor(Number(params.days) || 0));
  const dailyRate = Math.max(
    0,
    Number(params.dailyPricePerBag ?? params.dailyRentPerBag ?? 0) || 0
  );
  const loadingRate = Math.max(0, Number(params.loadingCharges) || 0);
  const unloadingRate = Math.max(0, Number(params.unloadingCharges) || 0);
  const additionalFee = Math.max(0, Number(params.additionalCharges) || 0);

  const dailyRentTotal = safeBags * dailyRate;
  const totalRent = safeBags * dailyRate * safeDays;
  const monthlyEstimate = safeBags * dailyRate * 30;
  const loadingTotal = safeBags * loadingRate;
  const unloadingTotal = safeBags * unloadingRate;
  const additionalTotal = additionalFee;
  const finalEstimatedAmount = totalRent + loadingTotal + unloadingTotal + additionalTotal;
  return {
    dailyRentTotal,
    totalRent,
    monthlyEstimate,
    loadingTotal,
    unloadingTotal,
    additionalTotal,
    finalEstimatedAmount,
  };
}
