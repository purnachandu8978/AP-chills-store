import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Building2,
  CheckCircle2,
  ClipboardList,
  ImagePlus,
  LayoutDashboard,
  Link2,
  LogIn,
  MapPin,
  PlusCircle,
  Star,
  Upload,
  UserCheck,
  Warehouse,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { FACILITY_OPTIONS } from '../data/apLocations';
import { LocationSelector } from '../components/LocationSelector';
import { StorageMapView } from '../components/StorageMapView';
import {
  createStorageFacility,
  markNotificationRead,
  registerOwnerProfile,
  subscribeOwnerBookings,
  subscribeOwnerStorages,
  subscribeUserNotifications,
  transitionBookingAtomically,
  updateStorageFacility,
  uploadStorageFile,
  uploadStoragePhoto,
} from '../services/firestoreService';
import {
  hasValidCoordinates,
  isSafeImageUrl,
  type AppNotification,
  type ChilliStorage,
  type StorageBooking,
  type StorageType,
} from '../types';

type OwnerTab = 'overview' | 'facilities' | 'add_edit' | 'bookings' | 'notifications' | 'profile';

export const OwnerPortalPage: React.FC = () => {
  const { user, authReady, ownerProfile, signInWithGoogle, signingIn, authError, refreshProfiles } = useApp();

  const [activeTab, setActiveTab] = useState<OwnerTab>('overview');
  const [myStorages, setMyStorages] = useState<ChilliStorage[]>([]);
  const [bookings, setBookings] = useState<StorageBooking[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // Registration form
  const [ownerForm, setOwnerForm] = useState({
    fullName: '',
    businessName: '',
    mobile: '',
    district: 'Guntur',
    mandal: '',
    village: '',
    pincode: '',
    address: '',
    verificationDocUrl: '',
    verificationDocName: '',
  });
  const [savingOwner, setSavingOwner] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);

  // Add / Edit Storage Form (zero hardcoded static default images)
  const [editingStorageId, setEditingStorageId] = useState<string | null>(null);
  const [storageForm, setStorageForm] = useState({
    storageName: '',
    storageType: 'Cold Storage' as StorageType,
    ownerPhone: '',
    district: 'Guntur',
    mandal: '',
    village: '',
    pincode: '',
    fullAddress: '',
    latitude: null as number | null,
    longitude: null as number | null,
    mapsPlaceId: '',
    totalCapacity: 500,
    occupiedBags: 0,
    reservedBags: 0,
    dailyPricePerBag: 5,
    monthlyPricePerBag: 150,
    loadingCharges: 10,
    unloadingCharges: 10,
    additionalCharges: 0,
    facilities: ['Temperature Controlled (2°C - 6°C)', '24/7 DG Power Backup'] as string[],
    description: '',
    imageUrls: [] as string[],
  });
  const [photoUrlInput, setPhotoUrlInput] = useState('');
  const [savingStorage, setSavingStorage] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState('');

  // Actual arrival bag counts map keyed by bookingId
  const [arrivalInputs, setArrivalInputs] = useState<Record<string, number>>({});
  const [processingBookingId, setProcessingBookingId] = useState<string | null>(null);

  useEffect(() => {
    if (ownerProfile) {
      setOwnerForm({
        fullName: ownerProfile.fullName,
        businessName: ownerProfile.businessName,
        mobile: ownerProfile.mobile,
        district: ownerProfile.district,
        mandal: ownerProfile.mandal,
        village: ownerProfile.village,
        pincode: '',
        address: ownerProfile.address,
        verificationDocUrl: ownerProfile.verificationDocUrl || '',
        verificationDocName: ownerProfile.verificationDocName || '',
      });
      setStorageForm((prev) => ({
        ...prev,
        ownerPhone: prev.ownerPhone || ownerProfile.mobile,
        district: prev.district || ownerProfile.district,
      }));
    } else if (user) {
      setOwnerForm((prev) => ({ ...prev, fullName: prev.fullName || user.displayName || '' }));
    }
  }, [ownerProfile, user]);

  useEffect(() => {
    if (!authReady || !user) {
      setMyStorages([]);
      setBookings([]);
      setNotifications([]);
      return;
    }
    const uS = subscribeOwnerStorages(user.uid, setMyStorages);
    const uB = subscribeOwnerBookings(user.uid, setBookings);
    const uN = subscribeUserNotifications(user.uid, setNotifications);
    return () => {
      uS();
      uB();
      uN();
    };
  }, [authReady, user]);

  const kpis = useMemo(() => {
    const totalCapacity = myStorages.reduce((a, s) => a + s.totalCapacity, 0);
    const occupiedBags = myStorages.reduce((a, s) => a + s.occupiedBags, 0);
    const reservedBags = myStorages.reduce((a, s) => a + s.reservedBags, 0);
    const availableBags = myStorages.reduce((a, s) => a + s.availableBags, 0);
    const pendingBookings = bookings.filter((b) => b.status === 'Pending').length;
    const confirmedBookings = bookings.filter((b) =>
      ['Accepted', 'Confirmed', 'Arrived'].includes(b.status)
    ).length;
    const completedBookings = bookings.filter((b) => b.status === 'Completed').length;
    const estimatedIncome = bookings
      .filter((b) => ['Accepted', 'Confirmed', 'Arrived', 'Completed'].includes(b.status))
      .reduce((a, b) => a + b.estimatedTotal, 0);
    return {
      totalCapacity,
      occupiedBags,
      reservedBags,
      availableBags,
      pendingBookings,
      confirmedBookings,
      completedBookings,
      estimatedIncome,
    };
  }, [myStorages, bookings]);

  const unreadCount = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);

  const handleSaveOwnerProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!ownerForm.fullName.trim() || !ownerForm.businessName.trim() || ownerForm.mobile.trim().length < 10) {
      setFeedback({ type: 'err', msg: 'Please fill Full Name, Business Name, and 10+ digit Mobile.' });
      return;
    }
    setSavingOwner(true);
    setFeedback(null);
    try {
      await registerOwnerProfile({
        uid: user.uid,
        email: user.email || '',
        fullName: ownerForm.fullName,
        businessName: ownerForm.businessName,
        mobile: ownerForm.mobile,
        district: ownerForm.district,
        mandal: ownerForm.mandal,
        village: ownerForm.village,
        address: ownerForm.address,
        verificationDocUrl: ownerForm.verificationDocUrl,
        verificationDocName: ownerForm.verificationDocName,
      });
      await refreshProfiles();
      setFeedback({ type: 'ok', msg: 'Storage Owner profile saved. Admin verification status is tracked live.' });
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Unable to save owner profile.' });
    } finally {
      setSavingOwner(false);
    }
  };

  const handleDocUpload = async (file: File) => {
    if (!user) return;
    setUploadingDoc(true);
    setFeedback(null);
    try {
      const url = await uploadStorageFile('verification_docs', user.uid, file);
      setOwnerForm((prev) => ({ ...prev, verificationDocUrl: url, verificationDocName: file.name }));
      setFeedback({ type: 'ok', msg: `Document "${file.name}" uploaded securely.` });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Upload failed (ensure Firebase Storage bucket is enabled).',
      });
    } finally {
      setUploadingDoc(false);
    }
  };

  const handlePhotosUpload = async (fileList: FileList) => {
    if (!user) return;
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const remainingSlots = Math.max(0, 8 - storageForm.imageUrls.length);
    if (remainingSlots === 0) {
      setFeedback({ type: 'err', msg: 'Maximum 8 photographs allowed per storage facility. Remove an existing photo to add another.' });
      return;
    }

    const toUpload = files.slice(0, remainingSlots);
    setUploadingPhoto(true);
    setFeedback(null);

    const uploadedUrls: string[] = [];
    const failedMessages: string[] = [];
    let usedFallback = false;

    try {
      for (let i = 0; i < toUpload.length; i += 1) {
        const f = toUpload[i];
        setUploadProgressText(`Uploading photo ${i + 1} of ${toUpload.length}...`);
        try {
          const result = await uploadStoragePhoto(user.uid, f);
          uploadedUrls.push(result.url);
          if (result.provider === 'server-fallback') usedFallback = true;
        } catch (err) {
          failedMessages.push(err instanceof Error ? err.message : `Failed to upload ${f.name}`);
        }
      }

      if (uploadedUrls.length > 0) {
        setStorageForm((prev) => ({
          ...prev,
          imageUrls: [...prev.imageUrls, ...uploadedUrls].slice(0, 8),
        }));
      }

      if (failedMessages.length > 0 && uploadedUrls.length === 0) {
        setFeedback({ type: 'err', msg: failedMessages[0] });
      } else if (failedMessages.length > 0) {
        setFeedback({
          type: 'ok',
          msg: `Uploaded ${uploadedUrls.length} photo(s). ${failedMessages.length} file(s) skipped: ${failedMessages[0]}`,
        });
      } else if (uploadedUrls.length > 0) {
        setFeedback({
          type: 'ok',
          msg: usedFallback
            ? `Uploaded ${uploadedUrls.length} facility photograph(s) via authenticated media storage (enable Firebase Storage bucket in Firebase Console for cloud CDN hosting).`
            : `Uploaded ${uploadedUrls.length} facility photograph(s) to Firebase Storage.`,
        });
      }
    } finally {
      setUploadingPhoto(false);
      setUploadProgressText('');
    }
  };

  const handleAddPhotoUrl = () => {
    const trimmed = photoUrlInput.trim();
    if (!trimmed) return;
    if (!isSafeImageUrl(trimmed) || (!trimmed.startsWith('https://') && !trimmed.startsWith('http://'))) {
      setFeedback({ type: 'err', msg: 'Enter a valid HTTPS image URL (up to 1200 characters).' });
      return;
    }
    if (storageForm.imageUrls.length >= 8) {
      setFeedback({ type: 'err', msg: 'Maximum 8 photographs allowed per storage facility.' });
      return;
    }
    if (storageForm.imageUrls.includes(trimmed)) {
      setFeedback({ type: 'err', msg: 'This image URL is already attached to this facility.' });
      return;
    }
    setStorageForm((prev) => ({ ...prev, imageUrls: [...prev.imageUrls, trimmed].slice(0, 8) }));
    setPhotoUrlInput('');
    setFeedback(null);
  };

  const handleRemovePhoto = (index: number) => {
    setStorageForm((prev) => ({
      ...prev,
      imageUrls: prev.imageUrls.filter((_, idx) => idx !== index),
    }));
  };

  const handleSetCoverPhoto = (index: number) => {
    if (index === 0) return;
    setStorageForm((prev) => {
      const next = [...prev.imageUrls];
      const [picked] = next.splice(index, 1);
      if (picked) next.unshift(picked);
      return { ...prev, imageUrls: next };
    });
  };

  const handleGeocodeAddress = async () => {
    const queryAddr = [storageForm.fullAddress, storageForm.village, storageForm.mandal, storageForm.district]
      .filter(Boolean)
      .join(', ');
    if (!queryAddr) {
      setFeedback({ type: 'err', msg: 'Enter district, mandal, village, or address before geocoding.' });
      return;
    }
    setGeocoding(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/maps/geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address: queryAddr }),
      });
      if (res.status === 429) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        throw new Error('Google Maps quota reached temporarily.');
      }
      const data = (await res.json()) as {
        lat?: number;
        lng?: number;
        formattedAddress?: string;
        placeId?: string;
        pincode?: string;
        error?: string;
      };
      if (!res.ok || data.lat == null || data.lng == null) {
        throw new Error(data.error || 'Could not locate address on Google Maps.');
      }
      setStorageForm((prev) => ({
        ...prev,
        latitude: data.lat ?? prev.latitude,
        longitude: data.lng ?? prev.longitude,
        mapsPlaceId: data.placeId || prev.mapsPlaceId,
        pincode: data.pincode || prev.pincode,
        fullAddress: prev.fullAddress || data.formattedAddress || prev.fullAddress,
      }));
      setFeedback({ type: 'ok', msg: `Verified GPS coordinates pinned: ${data.lat.toFixed(5)}, ${data.lng.toFixed(5)}` });
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Geocoding failed.' });
    } finally {
      setGeocoding(false);
    }
  };

  const resetStorageForm = () => {
    setEditingStorageId(null);
    setPhotoUrlInput('');
    setStorageForm({
      storageName: '',
      storageType: 'Cold Storage',
      ownerPhone: ownerProfile?.mobile || '',
      district: ownerProfile?.district || 'Guntur',
      mandal: ownerProfile?.mandal || '',
      village: ownerProfile?.village || '',
      pincode: '',
      fullAddress: '',
      latitude: null,
      longitude: null,
      mapsPlaceId: '',
      totalCapacity: 500,
      occupiedBags: 0,
      reservedBags: 0,
      dailyPricePerBag: 5,
      monthlyPricePerBag: 150,
      loadingCharges: 10,
      unloadingCharges: 10,
      additionalCharges: 0,
      facilities: ['Temperature Controlled (2°C - 6°C)', '24/7 DG Power Backup'],
      description: '',
      imageUrls: [],
    });
  };

  const startEditStorage = (st: ChilliStorage) => {
    setEditingStorageId(st.id);
    setPhotoUrlInput('');
    setStorageForm({
      storageName: st.storageName,
      storageType: st.storageType,
      ownerPhone: st.ownerPhone,
      district: st.district,
      mandal: st.mandal,
      village: st.village,
      pincode: st.pincode,
      fullAddress: st.fullAddress,
      latitude: st.latitude,
      longitude: st.longitude,
      mapsPlaceId: st.mapsPlaceId || '',
      totalCapacity: st.totalCapacity,
      occupiedBags: st.occupiedBags,
      reservedBags: st.reservedBags,
      dailyPricePerBag: st.dailyPricePerBag,
      monthlyPricePerBag: st.monthlyPricePerBag,
      loadingCharges: st.loadingCharges,
      unloadingCharges: st.unloadingCharges,
      additionalCharges: st.additionalCharges,
      facilities: st.facilities,
      description: st.description,
      imageUrls: [...st.imageUrls],
    });
    setActiveTab('add_edit');
  };

  const handleSaveStorage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !ownerProfile) return;
    const computedAvail = storageForm.totalCapacity - storageForm.occupiedBags - storageForm.reservedBags;
    if (computedAvail < 0) {
      setFeedback({ type: 'err', msg: 'Occupied + Reserved bags cannot exceed Total Capacity.' });
      return;
    }
    setSavingStorage(true);
    setFeedback(null);
    try {
      if (editingStorageId) {
        await updateStorageFacility(editingStorageId, { ...storageForm });
        setFeedback({ type: 'ok', msg: 'Storage facility updated atomically.' });
      } else {
        await createStorageFacility(
          {
            ownerId: user.uid,
            ownerName: ownerProfile.fullName,
            ...storageForm,
          },
          { actorEmail: user.email || '' }
        );
        setFeedback({
          type: 'ok',
          msg: 'Facility submitted! Status is Pending until approved by an AP Chilli Storage Network administrator.',
        });
      }
      resetStorageForm();
      setActiveTab('facilities');
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Unable to save facility.' });
    } finally {
      setSavingStorage(false);
    }
  };

  const handleBookingAction = async (
    booking: StorageBooking,
    nextStatus: StorageBooking['status'],
    actualBagsArrived?: number
  ) => {
    if (!user) return;
    setProcessingBookingId(booking.id);
    setFeedback(null);
    try {
      await transitionBookingAtomically({
        bookingId: booking.id,
        nextStatus,
        actualBagsArrived,
        actorId: user.uid,
        actorEmail: user.email || '',
      });
      setFeedback({ type: 'ok', msg: `Booking ${booking.id} updated to ${nextStatus} with atomic capacity sync.` });
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Transaction failed.' });
    } finally {
      setProcessingBookingId(null);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center text-sm text-stone-500">
        Loading Storage Owner Portal...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center">
          <p className="text-xs font-mono text-[#14532D] mb-2">/owner-portal</p>
          <h1 className="font-display text-2xl font-bold text-[#0B2616] mb-3">
            Storage Owner Portal Sign In &amp; Registration
          </h1>
          <p className="text-sm text-stone-600 leading-relaxed mb-6">
            Register your cold storage, warehouse, or godown across Andhra Pradesh. Manage multiple facilities, update daily bag prices, accept farmer bookings atomically, and log actual arrivals.
          </p>
          {authError && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 text-left">
              {authError}
            </div>
          )}
          <button
            type="button"
            disabled={signingIn}
            onClick={() => void signInWithGoogle()}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#14532D] hover:bg-[#0B2616] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-60"
          >
            <LogIn className="w-4 h-4" />
            {signingIn ? 'Opening Google Sign-In...' : 'Continue with Google'}
          </button>
        </div>
      </div>
    );
  }

  if (!ownerProfile) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12">
        <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8">
          <div className="mb-6 pb-4 border-b border-stone-100">
            <p className="text-xs font-mono text-[#14532D] mb-1">STORAGE OWNER REGISTRATION</p>
            <h1 className="font-display text-2xl font-bold text-[#0B2616]">Register Your Storage Business</h1>
            <p className="text-xs text-stone-500 mt-1">
              Signed in as {user.email}. All new owners and storage listings undergo admin verification.
            </p>
          </div>

          {feedback && (
            <div className="mb-5 p-3 rounded-lg text-xs bg-red-50 border border-red-200 text-red-800">{feedback.msg}</div>
          )}

          <form onSubmit={handleSaveOwnerProfile} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Owner Full Name *</label>
                <input
                  type="text"
                  required
                  value={ownerForm.fullName}
                  onChange={(e) => setOwnerForm({ ...ownerForm, fullName: e.target.value })}
                  className="w-full px-3 py-2.5 text-sm border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Business / Company Name *</label>
                <input
                  type="text"
                  required
                  value={ownerForm.businessName}
                  onChange={(e) => setOwnerForm({ ...ownerForm, businessName: e.target.value })}
                  className="w-full px-3 py-2.5 text-sm border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Verified Mobile Number *</label>
                <input
                  type="tel"
                  required
                  minLength={10}
                  value={ownerForm.mobile}
                  onChange={(e) => setOwnerForm({ ...ownerForm, mobile: e.target.value.replace(/[^0-9+]/g, '') })}
                  className="w-full px-3 py-2.5 text-sm font-mono border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Verification Document (PDF/Image)</label>
                <label className="flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium border border-dashed border-stone-300 rounded-lg cursor-pointer hover:bg-stone-50">
                  <Upload className="w-4 h-4 text-[#14532D]" />
                  <span>{uploadingDoc ? 'Uploading...' : ownerForm.verificationDocName || 'Upload License / GST / ID'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleDocUpload(f);
                    }}
                  />
                </label>
              </div>
            </div>

            <LocationSelector
              district={ownerForm.district}
              mandal={ownerForm.mandal}
              village={ownerForm.village}
              pincode={ownerForm.pincode}
              onChange={(loc) => setOwnerForm({ ...ownerForm, ...loc })}
            />

            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Full Business Street Address *</label>
              <input
                type="text"
                required
                value={ownerForm.address}
                onChange={(e) => setOwnerForm({ ...ownerForm, address: e.target.value })}
                className="w-full px-3 py-2.5 text-sm border border-stone-300 rounded-lg"
              />
            </div>

            <button
              type="submit"
              disabled={savingOwner}
              className="px-6 py-2.5 bg-[#14532D] hover:bg-[#0B2616] text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              {savingOwner ? 'Registering...' : 'Complete Owner Registration'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const availablePreview = storageForm.totalCapacity - storageForm.occupiedBags - storageForm.reservedBags;

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#F8FAF8] flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="lg:w-64 bg-white border-b lg:border-b-0 lg:border-r border-stone-200 p-4 shrink-0">
        <div className="pb-4 mb-4 border-b border-stone-100">
          <div className="text-xs font-mono text-[#14532D]">OWNER PORTAL</div>
          <div className="font-display font-semibold text-stone-900 mt-0.5 truncate">{ownerProfile.businessName}</div>
          <div className="text-xs mt-1">
            Verification:{' '}
            <span
              className={`font-semibold ${
                ownerProfile.verificationStatus === 'verified'
                  ? 'text-[#15803D]'
                  : ownerProfile.verificationStatus === 'rejected'
                  ? 'text-red-700'
                  : 'text-amber-700'
              }`}
            >
              {ownerProfile.verificationStatus.toUpperCase()}
            </span>
          </div>
        </div>

        <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
          {[
            { id: 'overview' as const, label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
            { id: 'facilities' as const, label: `My Facilities (${myStorages.length})`, icon: <Building2 className="w-4 h-4" /> },
            { id: 'add_edit' as const, label: editingStorageId ? 'Edit Facility' : 'Add Facility', icon: <PlusCircle className="w-4 h-4" /> },
            { id: 'bookings' as const, label: `Bookings (${kpis.pendingBookings} new)`, icon: <ClipboardList className="w-4 h-4" /> },
            { id: 'notifications' as const, label: `Alerts (${unreadCount})`, icon: <Bell className="w-4 h-4" /> },
            { id: 'profile' as const, label: 'Owner Profile', icon: <UserCheck className="w-4 h-4" /> },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'add_edit' && activeTab !== 'add_edit') resetStorageForm();
                setActiveTab(item.id);
              }}
              className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === item.id
                  ? 'bg-[#E8F3EC] text-[#14532D] font-semibold'
                  : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </nav>
      </aside>

      <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto">
        {feedback && (
          <div
            className={`mb-5 p-3.5 rounded-xl text-sm flex items-center justify-between gap-3 ${
              feedback.type === 'ok'
                ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
                : 'bg-red-50 border border-red-200 text-red-800'
            }`}
          >
            <span>{feedback.msg}</span>
            <button type="button" onClick={() => setFeedback(null)} className="text-xs underline">
              Dismiss
            </button>
          </div>
        )}

        {/* TAB 1: DASHBOARD OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h1 className="font-display text-2xl font-bold text-[#0B2616]">Owner Operations Dashboard</h1>
              <button
                type="button"
                onClick={() => {
                  resetStorageForm();
                  setActiveTab('add_edit');
                }}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#14532D] hover:bg-[#0B2616] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                <PlusCircle className="w-4 h-4" />
                Add New Storage Facility
              </button>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: 'Total Capacity', value: `${kpis.totalCapacity.toLocaleString('en-IN')} bags` },
                { label: 'Occupied Bags', value: `${kpis.occupiedBags.toLocaleString('en-IN')} bags` },
                { label: 'Reserved Bags', value: `${kpis.reservedBags.toLocaleString('en-IN')} bags` },
                { label: 'Available Empty Bags', value: `${kpis.availableBags.toLocaleString('en-IN')} bags`, accent: true },
                { label: 'Pending Bookings', value: String(kpis.pendingBookings) },
                { label: 'Confirmed / Active', value: String(kpis.confirmedBookings) },
                { label: 'Completed Stays', value: String(kpis.completedBookings) },
                { label: 'Estimated Revenue', value: `₹${kpis.estimatedIncome.toLocaleString('en-IN')}` },
              ].map((stat) => (
                <div key={stat.label} className="bg-white border border-stone-200 rounded-xl p-4">
                  <div className="text-xs text-stone-500">{stat.label}</div>
                  <div
                    className={`font-mono tabular-nums text-xl font-bold mt-1 ${
                      stat.accent ? 'text-[#15803D]' : 'text-[#0B2616]'
                    }`}
                  >
                    {stat.value}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 2: MY FACILITIES */}
        {activeTab === 'facilities' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h1 className="font-display text-xl font-bold text-[#0B2616]">My Storage Facilities</h1>
              <button
                type="button"
                onClick={() => {
                  resetStorageForm();
                  setActiveTab('add_edit');
                }}
                className="px-4 py-2 bg-[#14532D] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                + Add Facility
              </button>
            </div>

            {myStorages.length === 0 ? (
              <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-sm text-stone-600">
                You have not added any storage facilities yet. Click "Add Facility" to register your first cold storage, warehouse, or godown.
              </div>
            ) : (
              <div className="space-y-4">
                {myStorages.map((st) => (
                  <div key={st.id} className="bg-white border border-stone-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-start gap-4 min-w-0">
                      <div className="w-24 h-20 rounded-lg overflow-hidden bg-stone-100 border border-stone-200 shrink-0 flex items-center justify-center">
                        {st.imageUrls[0] ? (
                          <img
                            src={st.imageUrls[0]}
                            alt={st.storageName}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="text-center px-1">
                            <Warehouse className="w-5 h-5 text-stone-400 mx-auto" />
                            <span className="text-[10px] text-stone-500 block mt-0.5">No photo</span>
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-medium mb-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="text-stone-500">{st.storageType} · {st.district}</span>
                          <span>·</span>
                          <span
                            className={
                              st.approvalStatus === 'approved' && st.verificationStatus === 'verified'
                                ? 'text-[#15803D] font-semibold'
                                : st.approvalStatus === 'rejected'
                                ? 'text-red-700 font-semibold'
                                : 'text-amber-700 font-semibold'
                            }
                          >
                            {st.approvalStatus === 'approved' && st.verificationStatus === 'verified'
                              ? 'APPROVED & LIVE IN FARMER PORTAL'
                              : `ADMIN STATUS: ${st.approvalStatus.toUpperCase()}`}
                          </span>
                          <span>·</span>
                          <span className="font-mono text-stone-500">
                            {st.imageUrls.length} photo{st.imageUrls.length === 1 ? '' : 's'}
                          </span>
                        </div>
                        <h3 className="font-display text-lg font-semibold text-[#0B2616] truncate">{st.storageName}</h3>
                        <p className="text-xs text-stone-600 mt-0.5">
                          {st.village}, {st.mandal}, {st.district} · ₹{st.dailyPricePerBag}/bag/day · ₹{st.monthlyPricePerBag}/month
                        </p>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-xs font-mono tabular-nums">
                          <span>Total: {st.totalCapacity}</span>
                          <span>Occupied: {st.occupiedBags}</span>
                          <span>Reserved: {st.reservedBags}</span>
                          <span className="font-bold text-[#15803D]">Available: {st.availableBags}</span>
                          <span className="text-stone-500">
                            {hasValidCoordinates(st)
                              ? `GPS: ${st.latitude.toFixed(4)}, ${st.longitude.toFixed(4)}`
                              : 'GPS: Not pinned'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => startEditStorage(st)}
                      className="px-4 py-2 text-xs font-semibold bg-stone-100 hover:bg-stone-200 text-stone-900 rounded-lg cursor-pointer self-start md:self-center shrink-0"
                    >
                      Edit Details, Photos &amp; Prices
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: ADD / EDIT FACILITY */}
        {activeTab === 'add_edit' && (
          <form onSubmit={handleSaveStorage} className="bg-white border border-stone-200 rounded-xl p-6 space-y-6">
            <div>
              <h1 className="font-display text-xl font-bold text-[#0B2616]">
                {editingStorageId ? 'Edit Storage Facility' : 'Register New Chilli Storage Facility'}
              </h1>
              <p className="text-xs text-stone-500 mt-1">
                All new facilities require Admin approval before appearing in public farmer searches.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-stone-600 mb-1">Storage Facility Name *</label>
                <input
                  type="text"
                  required
                  value={storageForm.storageName}
                  onChange={(e) => setStorageForm({ ...storageForm, storageName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Storage Type *</label>
                <select
                  value={storageForm.storageType}
                  onChange={(e) => setStorageForm({ ...storageForm, storageType: e.target.value as StorageType })}
                  className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg"
                >
                  <option value="Cold Storage">Cold Storage</option>
                  <option value="Warehouse">Warehouse</option>
                  <option value="Godown">Godown</option>
                </select>
              </div>
            </div>

            <LocationSelector
              district={storageForm.district}
              mandal={storageForm.mandal}
              village={storageForm.village}
              pincode={storageForm.pincode}
              onChange={(loc) => setStorageForm({ ...storageForm, ...loc })}
              showPincode
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-stone-600 mb-1">Full Street / Survey Address *</label>
                <input
                  type="text"
                  required
                  value={storageForm.fullAddress}
                  onChange={(e) => setStorageForm({ ...storageForm, fullAddress: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Owner Contact Phone *</label>
                <input
                  type="tel"
                  required
                  minLength={10}
                  value={storageForm.ownerPhone}
                  onChange={(e) => setStorageForm({ ...storageForm, ownerPhone: e.target.value.replace(/[^0-9+]/g, '') })}
                  className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-lg"
                />
              </div>
            </div>

            {/* Verified GPS Pinning & Geocoding */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-stone-800 flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[#14532D]" />
                  Verified GPS Coordinates &amp; Google Maps Location
                </label>
                <button
                  type="button"
                  disabled={geocoding}
                  onClick={() => void handleGeocodeAddress()}
                  className="px-3 py-1.5 text-xs font-semibold text-[#14532D] bg-[#E8F3EC] hover:bg-[#14532D] hover:text-white rounded-lg transition-colors cursor-pointer"
                >
                  {geocoding ? 'Geocoding...' : 'Verify Address via Google Geocoding'}
                </button>
              </div>
              <div className="text-xs font-mono text-stone-600">
                Pinned GPS:{' '}
                {storageForm.latitude != null && storageForm.longitude != null
                  ? `${storageForm.latitude.toFixed(6)}, ${storageForm.longitude.toFixed(6)}`
                  : 'Not pinned yet (click map or click Verify Address above)'}
              </div>
              <StorageMapView
                storages={[]}
                pickerMode
                pickedCoords={
                  storageForm.latitude != null && storageForm.longitude != null
                    ? { lat: storageForm.latitude, lng: storageForm.longitude }
                    : null
                }
                onPickCoords={(c) =>
                  setStorageForm((prev) => ({
                    ...prev,
                    latitude: c.lat,
                    longitude: c.lng,
                    mapsPlaceId: c.placeId || prev.mapsPlaceId,
                    pincode: c.pincode || prev.pincode,
                    fullAddress: prev.fullAddress || c.formattedAddress || prev.fullAddress,
                  }))
                }
                heightClass="h-[300px]"
              />
            </div>

            {/* Capacity Formula Inputs */}
            <div className="bg-[#F8FAF8] border border-stone-200 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#0B2616]">Live Capacity (Bags)</span>
                <span
                  className={`text-xs font-mono font-bold ${
                    availablePreview < 0 ? 'text-red-700' : 'text-[#15803D]'
                  }`}
                >
                  Available Bags = {availablePreview.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-stone-600 mb-1">Total Capacity (Bags)</label>
                  <input
                    type="number"
                    min={1}
                    value={storageForm.totalCapacity}
                    onChange={(e) => setStorageForm({ ...storageForm, totalCapacity: Math.max(0, Number(e.target.value)) })}
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs text-stone-600 mb-1">Occupied Bags</label>
                  <input
                    type="number"
                    min={0}
                    value={storageForm.occupiedBags}
                    onChange={(e) => setStorageForm({ ...storageForm, occupiedBags: Math.max(0, Number(e.target.value)) })}
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs text-stone-600 mb-1">Reserved Bags</label>
                  <input
                    type="number"
                    min={0}
                    value={storageForm.reservedBags}
                    onChange={(e) => setStorageForm({ ...storageForm, reservedBags: Math.max(0, Number(e.target.value)) })}
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-stone-300 rounded-lg"
                  />
                </div>
              </div>
            </div>

            {/* Pricing Inputs */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div>
                <label className="block text-xs text-stone-600 mb-1">Daily Rent/Bag (₹)</label>
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  value={storageForm.dailyPricePerBag}
                  onChange={(e) => {
                    const val = Math.max(0, Number(e.target.value));
                    setStorageForm({ ...storageForm, dailyPricePerBag: val, monthlyPricePerBag: Number((val * 30).toFixed(2)) });
                  }}
                  className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs text-stone-600 mb-1">Monthly/Bag (₹)</label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={storageForm.monthlyPricePerBag}
                  onChange={(e) => setStorageForm({ ...storageForm, monthlyPricePerBag: Math.max(0, Number(e.target.value)) })}
                  className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs text-stone-600 mb-1">Loading/Bag (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={storageForm.loadingCharges}
                  onChange={(e) => setStorageForm({ ...storageForm, loadingCharges: Math.max(0, Number(e.target.value)) })}
                  className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs text-stone-600 mb-1">Unloading/Bag (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={storageForm.unloadingCharges}
                  onChange={(e) => setStorageForm({ ...storageForm, unloadingCharges: Math.max(0, Number(e.target.value)) })}
                  className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs text-stone-600 mb-1">Additional (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={storageForm.additionalCharges}
                  onChange={(e) => setStorageForm({ ...storageForm, additionalCharges: Math.max(0, Number(e.target.value)) })}
                  className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-lg"
                />
              </div>
            </div>

            {/* Facilities */}
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-2">Storage Facilities &amp; Equipment</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {FACILITY_OPTIONS.map((fac) => {
                  const checked = storageForm.facilities.includes(fac);
                  return (
                    <label key={fac} className="flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setStorageForm((prev) => ({
                            ...prev,
                            facilities: checked
                              ? prev.facilities.filter((f) => f !== fac)
                              : [...prev.facilities, fac],
                          }))
                        }
                        className="accent-[#14532D]"
                      />
                      <span>{fac}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Multi-Photo Upload Gallery & Description */}
            <div className="space-y-4">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-semibold text-stone-700">
                    Facility Photographs ({storageForm.imageUrls.length} / 8 uploaded)
                  </label>
                  <span className="text-[11px] text-stone-500">
                    JPG, PNG, or WebP · Max 5MB each · Select multiple photos for this facility
                  </span>
                </div>

                <label className="flex items-center justify-center gap-2 px-4 py-4 text-xs font-semibold text-[#14532D] bg-[#F8FAF8] border-2 border-dashed border-[#14532D]/30 rounded-xl cursor-pointer hover:bg-[#F3F8F5] transition-colors">
                  <ImagePlus className="w-4 h-4" />
                  <span>
                    {uploadingPhoto
                      ? uploadProgressText || 'Uploading facility photos...'
                      : 'Upload Multiple Facility Photographs'}
                  </span>
                  <input
                    type="file"
                    multiple
                    disabled={uploadingPhoto || storageForm.imageUrls.length >= 8}
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        void handlePhotosUpload(e.target.files);
                      }
                      e.target.value = '';
                    }}
                  />
                </label>

                {/* Optional Direct Image URL Input */}
                <div className="mt-2.5 flex gap-2">
                  <div className="relative flex-1">
                    <Link2 className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="url"
                      value={photoUrlInput}
                      onChange={(e) => setPhotoUrlInput(e.target.value)}
                      placeholder="Or paste an existing HTTPS facility photo URL..."
                      className="w-full pl-8 pr-3 py-2 text-xs border border-stone-300 rounded-lg"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddPhotoUrl}
                    className="px-3 py-2 text-xs font-semibold bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    Add Photo URL
                  </button>
                </div>

                {/* Uploaded Photos Preview Grid */}
                {storageForm.imageUrls.length > 0 ? (
                  <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {storageForm.imageUrls.map((url, idx) => (
                      <div
                        key={`${url}_${idx}`}
                        className="relative group rounded-lg overflow-hidden border border-stone-200 bg-stone-100"
                      >
                        <div className="h-24 w-full">
                          <img
                            src={url}
                            alt={`Facility upload ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="p-1.5 bg-white flex items-center justify-between gap-1 text-[10px]">
                          {idx === 0 ? (
                            <span className="inline-flex items-center gap-0.5 font-semibold text-[#14532D]">
                              <Star className="w-3 h-3 fill-[#14532D]" /> Cover
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleSetCoverPhoto(idx)}
                              className="text-stone-600 hover:text-[#14532D] font-medium cursor-pointer"
                            >
                              Set Cover
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemovePhoto(idx)}
                            aria-label={`Remove photo ${idx + 1}`}
                            className="text-red-600 hover:text-red-800 inline-flex items-center gap-0.5 cursor-pointer"
                          >
                            <X className="w-3 h-3" /> Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-stone-500">
                    No photographs attached yet. Upload actual photographs of your cold storage chambers, entrance, and weighbridge so farmers can inspect this facility.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Facility Description</label>
                <textarea
                  rows={3}
                  value={storageForm.description}
                  onChange={(e) => setStorageForm({ ...storageForm, description: e.target.value })}
                  placeholder="Describe chamber cooling range, weighbridge, insurance, and access road..."
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={savingStorage || availablePreview < 0}
                className="px-6 py-2.5 bg-[#14532D] hover:bg-[#0B2616] text-white text-sm font-semibold rounded-lg cursor-pointer disabled:opacity-50"
              >
                {savingStorage ? 'Saving...' : editingStorageId ? 'Save Facility Updates' : 'Submit for Admin Approval'}
              </button>
              {editingStorageId && (
                <button
                  type="button"
                  onClick={() => {
                    resetStorageForm();
                    setActiveTab('facilities');
                  }}
                  className="px-4 py-2.5 text-xs font-medium text-stone-700 bg-stone-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        )}

        {/* TAB 4: BOOKING REQUESTS & ARRIVALS */}
        {activeTab === 'bookings' && (
          <div className="space-y-4">
            <div>
              <h1 className="font-display text-xl font-bold text-[#0B2616]">Booking Requests &amp; Bag Arrivals</h1>
              <p className="text-xs text-stone-600 mt-1">
                Accepting a request reserves capacity atomically. Recording actual arrivals updates occupied bags and releases reserved slots.
              </p>
            </div>

            {bookings.length === 0 ? (
              <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-sm text-stone-600">
                No farmer booking requests received yet.
              </div>
            ) : (
              <div className="space-y-3">
                {bookings.map((b) => {
                  const busy = processingBookingId === b.id;
                  const arrivalCount = arrivalInputs[b.id] ?? b.bagsRequested;
                  return (
                    <div key={b.id} className="bg-white border border-stone-200 rounded-xl p-5 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="text-xs font-mono text-stone-500">
                            {b.id} · <strong className="text-[#14532D]">{b.status}</strong>
                          </div>
                          <h3 className="font-display text-base font-semibold text-[#0B2616] mt-0.5">
                            {b.farmerName} ({b.farmerPhone}) → {b.storageName}
                          </h3>
                          <div className="text-xs font-mono tabular-nums text-stone-600 mt-1">
                            Requested: <strong>{b.bagsRequested} bags</strong> · Duration: {b.storageDays} days · Est: ₹
                            {b.estimatedTotal.toLocaleString('en-IN')}
                            {b.actualBagsArrived > 0 && ` · Actual Arrived: ${b.actualBagsArrived} bags`}
                          </div>
                          {b.notes && <p className="text-xs text-stone-500 mt-1">Notes: {b.notes}</p>}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {b.status === 'Pending' && (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleBookingAction(b, 'Accepted')}
                                className="px-3.5 py-2 bg-[#14532D] hover:bg-[#0B2616] text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                              >
                                Accept &amp; Reserve {b.bagsRequested} Bags
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleBookingAction(b, 'Rejected')}
                                className="px-3.5 py-2 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                              >
                                Reject
                              </button>
                            </>
                          )}

                          {(b.status === 'Accepted' || b.status === 'Confirmed') && (
                            <div className="flex flex-wrap items-center gap-2">
                              {b.status === 'Accepted' && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleBookingAction(b, 'Confirmed')}
                                  className="px-3 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
                                >
                                  Mark Confirmed
                                </button>
                              )}
                              <div className="flex items-center gap-1.5 bg-stone-50 border border-stone-200 rounded-lg px-2 py-1">
                                <input
                                  type="number"
                                  min={1}
                                  value={arrivalCount}
                                  onChange={(e) =>
                                    setArrivalInputs((prev) => ({
                                      ...prev,
                                      [b.id]: Math.max(1, Number(e.target.value)),
                                    }))
                                  }
                                  className="w-16 px-2 py-1 text-xs font-mono bg-white border border-stone-300 rounded"
                                />
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleBookingAction(b, 'Arrived', arrivalCount)}
                                  className="px-2.5 py-1 bg-[#15803D] text-white text-xs font-semibold rounded cursor-pointer"
                                >
                                  Record Arrival
                                </button>
                              </div>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleBookingAction(b, 'Cancelled')}
                                className="px-3 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-medium rounded-lg cursor-pointer"
                              >
                                Cancel &amp; Release
                              </button>
                            </div>
                          )}

                          {b.status === 'Arrived' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleBookingAction(b, 'Completed')}
                              className="px-3.5 py-2 bg-[#0B2616] text-white text-xs font-semibold rounded-lg cursor-pointer"
                            >
                              Record Departure &amp; Release Occupied Bags
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 5: NOTIFICATIONS */}
        {activeTab === 'notifications' && (
          <div className="space-y-3">
            <h1 className="font-display text-xl font-bold text-[#0B2616]">Notifications</h1>
            {notifications.length === 0 ? (
              <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-sm text-stone-500">
                No alerts yet.
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className={`p-4 rounded-xl border flex items-start justify-between gap-4 ${
                    n.read ? 'bg-white border-stone-200' : 'bg-[#F3F8F5] border-[#14532D]/30'
                  }`}
                >
                  <div>
                    <div className="text-sm font-semibold text-stone-900">{n.title}</div>
                    <p className="text-xs text-stone-600 mt-1">{n.message}</p>
                  </div>
                  {!n.read && (
                    <button
                      type="button"
                      onClick={() => void markNotificationRead(n.id)}
                      className="text-xs font-medium text-[#14532D] hover:underline cursor-pointer"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 6: OWNER PROFILE */}
        {activeTab === 'profile' && (
          <form onSubmit={handleSaveOwnerProfile} className="bg-white border border-stone-200 rounded-xl p-6 max-w-2xl space-y-4">
            <h1 className="font-display text-xl font-bold text-[#0B2616]">Storage Owner Profile</h1>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Full Name</label>
                <input
                  type="text"
                  value={ownerForm.fullName}
                  onChange={(e) => setOwnerForm({ ...ownerForm, fullName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Business Name</label>
                <input
                  type="text"
                  value={ownerForm.businessName}
                  onChange={(e) => setOwnerForm({ ...ownerForm, businessName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
              </div>
            </div>
            <LocationSelector
              district={ownerForm.district}
              mandal={ownerForm.mandal}
              village={ownerForm.village}
              onChange={(loc) => setOwnerForm({ ...ownerForm, ...loc })}
            />
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Address</label>
              <input
                type="text"
                value={ownerForm.address}
                onChange={(e) => setOwnerForm({ ...ownerForm, address: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={savingOwner}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#14532D] text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              Save Profile
            </button>
          </form>
        )}
      </main>
    </div>
  );
};
