import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Bell,
  Calculator,
  CalendarClock,
  CheckCircle2,
  Crosshair,
  LogIn,
  MapPin,
  MessageSquareWarning,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { LocationSelector } from '../components/LocationSelector';
import { PriceCalculator } from '../components/PriceCalculator';
import { StorageDetailsModal } from '../components/StorageDetailsModal';
import { StorageListingCard } from '../components/StorageListingCard';
import { StorageMapView } from '../components/StorageMapView';
import {
  addStorageReview,
  markNotificationRead,
  registerFarmerProfile,
  requestFarmerBookingCancellation,
  submitBookingRequest,
  submitComplaint,
  subscribeFarmerBookings,
  subscribeUserNotifications,
  transitionBookingAtomically,
} from '../services/firestoreService';
import {
  calculatePriceBreakdown,
  hasValidCoordinates,
  type AppNotification,
  type ChilliStorage,
  type StorageBooking,
} from '../types';

type FarmerTab = 'search' | 'map' | 'calculator' | 'bookings' | 'notifications' | 'support' | 'profile';

export const FarmerPortalPage: React.FC = () => {
  const {
    user,
    authReady,
    farmerProfile,
    language,
    setLanguage,
    approvedStorages,
    storagesLoading,
    storagesError,
    signInWithGoogle,
    signingIn,
    authError,
    refreshProfiles,
  } = useApp();

  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<FarmerTab>('search');
  const [bookings, setBookings] = useState<StorageBooking[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  // Search filters
  const [filterLoc, setFilterLoc] = useState({ district: '', mandal: '', village: '', pincode: '' });
  const [minBags, setMinBags] = useState<string>('');
  const [maxDailyRent, setMaxDailyRent] = useState<string>('');
  const [storageType, setStorageType] = useState<string>('');
  const [sortByNearby, setSortByNearby] = useState(false);
  const [farmerCoords, setFarmerCoords] = useState<{ lat: number; lng: number } | null>(null);

  // Selected items
  const [detailsModalStorage, setDetailsModalStorage] = useState<ChilliStorage | null>(null);
  const [bookingModalStorage, setBookingModalStorage] = useState<ChilliStorage | null>(null);
  const [bookBags, setBookBags] = useState(50);
  const [bookDays, setBookDays] = useState(30);
  const [bookNotes, setBookNotes] = useState('');
  const [submittingBooking, setSubmittingBooking] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const [calcStorage, setCalcStorage] = useState<ChilliStorage | null>(null);
  const [mapSelectedId, setMapSelectedId] = useState<string | null>(null);

  // Registration / Profile form
  const [regForm, setRegForm] = useState({
    fullName: '',
    mobile: '',
    district: 'Guntur',
    mandal: '',
    village: '',
    pincode: '',
    preferredLanguage: language as 'en' | 'te',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // Support / Review forms
  const [reviewStorageId, setReviewStorageId] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [complaintStorageId, setComplaintStorageId] = useState('');
  const [complaintSubject, setComplaintSubject] = useState('');
  const [complaintDesc, setComplaintDesc] = useState('');

  useEffect(() => {
    if (farmerProfile) {
      setRegForm({
        fullName: farmerProfile.fullName,
        mobile: farmerProfile.mobile,
        district: farmerProfile.district,
        mandal: farmerProfile.mandal,
        village: farmerProfile.village,
        pincode: '',
        preferredLanguage: farmerProfile.preferredLanguage,
      });
    } else if (user) {
      setRegForm((prev) => ({
        ...prev,
        fullName: prev.fullName || user.displayName || '',
      }));
    }
  }, [farmerProfile, user]);

  useEffect(() => {
    if (!authReady || !user) {
      setBookings([]);
      setNotifications([]);
      return;
    }
    const unsubB = subscribeFarmerBookings(user.uid, setBookings);
    const unsubN = subscribeUserNotifications(user.uid, setNotifications);
    return () => {
      unsubB();
      unsubN();
    };
  }, [authReady, user]);

  // Handle ?book=<storageId>&bags=<n>&days=<d> deep link once user & farmer profile are ready
  useEffect(() => {
    const bookId = searchParams.get('book');
    if (!authReady || !user || !farmerProfile || !bookId || approvedStorages.length === 0) return;
    const target = approvedStorages.find((s) => s.id === bookId);
    if (target) {
      const paramBags = Number(searchParams.get('bags') || 50);
      const paramDays = Number(searchParams.get('days') || 30);
      const clampedBags =
        target.availableBags > 0
          ? Math.min(Math.max(1, Math.floor(Number.isFinite(paramBags) ? paramBags : 50)), target.availableBags)
          : 1;
      const clampedDays = Math.min(1095, Math.max(1, Math.floor(Number.isFinite(paramDays) ? paramDays : 30)));
      setBookBags(clampedBags);
      setBookDays(clampedDays);
      setCalcStorage(target);
      setBookingModalStorage(target);
      setSearchParams({}, { replace: true });
    }
  }, [authReady, user, farmerProfile, searchParams, approvedStorages, setSearchParams]);

  const filteredStorages = useMemo(() => {
    const list = approvedStorages.filter((s) => {
      if (filterLoc.district && s.district !== filterLoc.district) return false;
      if (filterLoc.mandal && !s.mandal.toLowerCase().includes(filterLoc.mandal.toLowerCase())) return false;
      if (filterLoc.village && !s.village.toLowerCase().includes(filterLoc.village.toLowerCase())) return false;
      if (filterLoc.pincode && !s.pincode.startsWith(filterLoc.pincode)) return false;
      if (storageType && s.storageType !== storageType) return false;
      if (minBags && s.availableBags < Number(minBags)) return false;
      if (maxDailyRent && s.dailyPricePerBag > Number(maxDailyRent)) return false;
      return true;
    });

    if (sortByNearby && farmerCoords) {
      return [...list].sort((a, b) => {
        const dA = hasValidCoordinates(a)
          ? Math.hypot(a.latitude - farmerCoords.lat, a.longitude - farmerCoords.lng)
          : 9999;
        const dB = hasValidCoordinates(b)
          ? Math.hypot(b.latitude - farmerCoords.lat, b.longitude - farmerCoords.lng)
          : 9999;
        return dA - dB;
      });
    }
    return list;
  }, [approvedStorages, filterLoc, storageType, minBags, maxDailyRent, sortByNearby, farmerCoords]);

  const unreadCount = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);

  const handleSaveFarmerProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!regForm.fullName.trim() || regForm.mobile.trim().length < 10 || !regForm.district || !regForm.mandal || !regForm.village) {
      setFeedback({ type: 'err', msg: 'Please fill Full Name, 10+ digit Mobile, District, Mandal, and Village.' });
      return;
    }
    setSavingProfile(true);
    setFeedback(null);
    try {
      await registerFarmerProfile({
        uid: user.uid,
        email: user.email || '',
        fullName: regForm.fullName,
        mobile: regForm.mobile,
        district: regForm.district,
        mandal: regForm.mandal,
        village: regForm.village,
        preferredLanguage: regForm.preferredLanguage,
      });
      setLanguage(regForm.preferredLanguage);
      await refreshProfiles();
      setFeedback({ type: 'ok', msg: 'Farmer profile saved successfully.' });
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Unable to save farmer profile.' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !farmerProfile || !bookingModalStorage) return;
    const calc = calculatePriceBreakdown({
      bags: bookBags,
      days: bookDays,
      dailyPricePerBag: bookingModalStorage.dailyPricePerBag,
      loadingCharges: bookingModalStorage.loadingCharges,
      unloadingCharges: bookingModalStorage.unloadingCharges,
      additionalCharges: bookingModalStorage.additionalCharges,
    });
    setSubmittingBooking(true);
    setFeedback(null);
    try {
      await submitBookingRequest({
        farmerId: user.uid,
        farmerName: farmerProfile.fullName,
        farmerPhone: farmerProfile.mobile,
        storage: bookingModalStorage,
        bagsRequested: bookBags,
        storageDays: bookDays,
        estimatedTotal: calc.finalEstimatedAmount,
        notes: bookNotes,
        actorEmail: user.email || '',
      });
      setBookingModalStorage(null);
      setBookNotes('');
      setActiveTab('bookings');
      setFeedback({
        type: 'ok',
        msg: 'Booking request submitted (Status: Pending). Capacity will be reserved atomically when the owner accepts.',
      });
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Booking submission failed.' });
    } finally {
      setSubmittingBooking(false);
    }
  };

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      setFeedback({ type: 'err', msg: 'Geolocation not supported by this browser.' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setFarmerCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setSortByNearby(true);
      },
      () => setFeedback({ type: 'err', msg: 'Location permission denied. You can still filter by AP District/Mandal.' })
    );
  };

  if (!authReady) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center text-sm text-stone-500">
        Loading Farmer Portal...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center">
          <p className="text-xs font-mono text-[#14532D] mb-2">/farmer-portal</p>
          <h1 className="font-display text-2xl font-bold text-[#0B2616] mb-3">
            {language === 'te' ? 'రైతు పోర్టల్ లాగిన్' : 'Farmer Portal Sign In & Registration'}
          </h1>
          <p className="text-sm text-stone-600 leading-relaxed mb-6">
            Sign in with your verified Google account to register your Andhra Pradesh village profile, search verified chilli storage, calculate rental costs, and submit live booking requests.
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

  // Gate: Complete Farmer Registration before booking
  if (!farmerProfile) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12">
        <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8">
          <div className="mb-6 pb-4 border-b border-stone-100">
            <p className="text-xs font-mono text-[#14532D] mb-1">FARMER REGISTRATION</p>
            <h1 className="font-display text-2xl font-bold text-[#0B2616]">
              Complete Your Andhra Pradesh Farmer Profile
            </h1>
            <p className="text-xs text-stone-500 mt-1">Signed in as {user.email}</p>
          </div>

          {feedback && (
            <div
              className={`mb-5 p-3 rounded-lg text-xs ${
                feedback.type === 'ok'
                  ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border border-red-200 text-red-800'
              }`}
            >
              {feedback.msg}
            </div>
          )}

          <form onSubmit={handleSaveFarmerProfile} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={regForm.fullName}
                  onChange={(e) => setRegForm({ ...regForm, fullName: e.target.value })}
                  className="w-full px-3 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-[#14532D]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Mobile Number *</label>
                <input
                  type="tel"
                  required
                  minLength={10}
                  maxLength={15}
                  placeholder="10-digit mobile number"
                  value={regForm.mobile}
                  onChange={(e) => setRegForm({ ...regForm, mobile: e.target.value.replace(/[^0-9+]/g, '') })}
                  className="w-full px-3 py-2.5 text-sm font-mono border border-stone-300 rounded-lg focus:outline-none focus:border-[#14532D]"
                />
              </div>
            </div>

            <LocationSelector
              district={regForm.district}
              mandal={regForm.mandal}
              village={regForm.village}
              pincode={regForm.pincode}
              onChange={(loc) => setRegForm({ ...regForm, ...loc })}
            />

            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Preferred Language</label>
              <select
                value={regForm.preferredLanguage}
                onChange={(e) => setRegForm({ ...regForm, preferredLanguage: e.target.value as 'en' | 'te' })}
                className="w-full sm:w-64 px-3 py-2.5 text-sm bg-white border border-stone-300 rounded-lg"
              >
                <option value="en">English</option>
                <option value="te">తెలుగు (Telugu)</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="px-6 py-2.5 bg-[#14532D] hover:bg-[#0B2616] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-60"
            >
              {savingProfile ? 'Saving Profile...' : 'Complete Farmer Registration'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const sidebarItems: Array<{ id: FarmerTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'search', label: 'Search Storage', icon: <Search className="w-4 h-4" /> },
    { id: 'map', label: 'Nearby & Map', icon: <MapPin className="w-4 h-4" /> },
    { id: 'calculator', label: 'Price Calculator', icon: <Calculator className="w-4 h-4" /> },
    { id: 'bookings', label: 'My Bookings', icon: <CalendarClock className="w-4 h-4" />, badge: bookings.length },
    { id: 'notifications', label: 'Notifications', icon: <Bell className="w-4 h-4" />, badge: unreadCount },
    { id: 'support', label: 'Reviews & Complaints', icon: <MessageSquareWarning className="w-4 h-4" /> },
    { id: 'profile', label: 'Farmer Profile', icon: <UserCheck className="w-4 h-4" /> },
  ];

  const modalBreakdown = bookingModalStorage
    ? calculatePriceBreakdown({
        bags: bookBags,
        days: bookDays,
        dailyPricePerBag: bookingModalStorage.dailyPricePerBag,
        loadingCharges: bookingModalStorage.loadingCharges,
        unloadingCharges: bookingModalStorage.unloadingCharges,
        additionalCharges: bookingModalStorage.additionalCharges,
      })
    : null;

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#F8FAF8] flex flex-col lg:flex-row">
      {/* Clean Dashboard Sidebar */}
      <aside className="lg:w-64 bg-white border-b lg:border-b-0 lg:border-r border-stone-200 p-4 shrink-0">
        <div className="pb-4 mb-4 border-b border-stone-100">
          <div className="text-xs font-mono text-[#14532D]">FARMER PORTAL</div>
          <div className="font-display font-semibold text-stone-900 mt-0.5 truncate">{farmerProfile.fullName}</div>
          <div className="text-xs text-stone-500 truncate">
            {farmerProfile.village}, {farmerProfile.district}
          </div>
        </div>
        <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
          {sidebarItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === item.id
                  ? 'bg-[#E8F3EC] text-[#14532D] font-semibold'
                  : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
              }`}
            >
              <span className="flex items-center gap-2.5">
                {item.icon}
                {item.label}
              </span>
              {item.badge !== undefined && item.badge > 0 && (
                <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[#14532D] text-white">
                  {item.badge}
                </span>
              )}
            </button>
          ))}
        </nav>
      </aside>

      {/* Main Content */}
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

        {/* TAB 1: SEARCH STORAGE */}
        {activeTab === 'search' && (
          <div className="space-y-6">
            <div className="bg-white border border-stone-200 rounded-xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <h1 className="font-display text-xl font-bold text-[#0B2616]">Search Verified Chilli Storage</h1>
                <button
                  type="button"
                  onClick={handleDetectLocation}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#14532D] bg-[#F3F8F5] border border-[#14532D]/25 rounded-lg hover:bg-[#E8F3EC] cursor-pointer"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  {sortByNearby && farmerCoords ? 'Sorted by Nearest GPS' : 'Find Nearby Storage'}
                </button>
              </div>

              <LocationSelector
                district={filterLoc.district}
                mandal={filterLoc.mandal}
                village={filterLoc.village}
                pincode={filterLoc.pincode}
                onChange={setFilterLoc}
                allowAll
                showPincode
                compact
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">Min Available Bags</label>
                  <input
                    type="number"
                    min={0}
                    placeholder="e.g. 50"
                    value={minBags}
                    onChange={(e) => setMinBags(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">Max Daily Rent / Bag (₹)</label>
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    placeholder="e.g. 6"
                    value={maxDailyRent}
                    onChange={(e) => setMaxDailyRent(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">Storage Type</label>
                  <select
                    value={storageType}
                    onChange={(e) => setStorageType(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg"
                  >
                    <option value="">All Types</option>
                    <option value="Cold Storage">Cold Storage</option>
                    <option value="Warehouse">Warehouse</option>
                    <option value="Godown">Godown</option>
                  </select>
                </div>
              </div>
            </div>

            {storagesError && (
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
                Unable to load verified storages from Firestore: {storagesError}
              </div>
            )}

            {storagesLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-96 bg-white border border-stone-200 rounded-xl animate-pulse" />
                ))}
              </div>
            ) : filteredStorages.length === 0 ? (
              <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-sm text-stone-600">
                No verified storage facilities match these filters yet. Clear a filter or check back once owners in this mandal are approved by Admin.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {filteredStorages.map((st) => (
                  <StorageListingCard
                    key={st.id}
                    storage={st}
                    farmerLocation={farmerCoords}
                    canViewPhone={true}
                    onViewDetails={(item) => setDetailsModalStorage(item)}
                    onBook={(item) => {
                      setBookingModalStorage(item);
                      setBookBags(Math.min(50, Math.max(1, item.availableBags)));
                    }}
                    onCalculate={(item) => {
                      setCalcStorage(item);
                      setActiveTab('calculator');
                    }}
                    onFocusMap={(item) => {
                      setMapSelectedId(item.id);
                      setActiveTab('map');
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: NEARBY & MAP */}
        {activeTab === 'map' && (
          <div className="space-y-4">
            <h1 className="font-display text-xl font-bold text-[#0B2616]">Google Maps Storage Locator &amp; Directions</h1>
            <p className="text-xs text-stone-600">
              Enable your location to compute live driving distance and route polylines to any verified Andhra Pradesh facility.
            </p>
            <StorageMapView
              storages={filteredStorages}
              selectedStorageId={mapSelectedId}
              onSelectStorage={(st) => setMapSelectedId(st.id)}
              farmerLocation={farmerCoords}
              onFarmerLocationDetected={setFarmerCoords}
              heightClass="h-[540px]"
            />
          </div>
        )}

        {/* TAB 3: PRICE CALCULATOR */}
        {activeTab === 'calculator' && (
          <PriceCalculator
            selectedStorage={calcStorage}
            availableStorages={approvedStorages}
            onApplyToBooking={(bags, days, _total, storage) => {
              setCalcStorage(storage);
              setBookBags(Math.min(Math.max(1, bags), Math.max(1, storage.availableBags)));
              setBookDays(Math.max(1, days));
              setBookingModalStorage(storage);
            }}
          />
        )}

        {/* TAB 4: BOOKING REQUESTS & HISTORY */}
        {activeTab === 'bookings' && (
          <div className="space-y-4">
            <h1 className="font-display text-xl font-bold text-[#0B2616]">My Booking Requests &amp; History</h1>
            {bookings.length === 0 ? (
              <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-sm text-stone-600">
                You have not submitted any chilli storage bookings yet. Search verified storages to request capacity.
              </div>
            ) : (
              <div className="space-y-3">
                {bookings.map((b) => (
                  <div
                    key={b.id}
                    className="bg-white border border-stone-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs mb-1">
                        <span className="font-mono text-stone-500">{b.id}</span>
                        <span>·</span>
                        <span
                          className={`font-semibold ${
                            b.status === 'Arrived' || b.status === 'Completed' || b.status === 'Confirmed'
                              ? 'text-[#15803D]'
                              : b.status === 'Accepted'
                              ? 'text-blue-700'
                              : b.status === 'Pending'
                              ? 'text-amber-700'
                              : 'text-red-700'
                          }`}
                        >
                          {b.status}
                        </span>
                      </div>
                      <h3 className="font-display text-base font-semibold text-[#0B2616]">{b.storageName}</h3>
                      <p className="text-xs text-stone-600 mt-0.5">
                        {b.village}, {b.mandal}, {b.district}
                      </p>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-mono tabular-nums text-stone-700 mt-2">
                        <span>Requested: {b.bagsRequested} bags</span>
                        {b.actualBagsArrived > 0 && <span>Arrived: {b.actualBagsArrived} bags</span>}
                        <span>Duration: {b.storageDays} days</span>
                        <span>Est. Total: ₹{b.estimatedTotal.toLocaleString('en-IN')}</span>
                      </div>
                      {b.notes && <p className="text-xs text-stone-500 mt-1.5">Notes: {b.notes}</p>}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {b.status === 'Pending' && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await transitionBookingAtomically({
                                bookingId: b.id,
                                nextStatus: 'Cancelled',
                                actorId: user.uid,
                                actorEmail: user.email || '',
                              });
                              setFeedback({ type: 'ok', msg: 'Pending booking cancelled.' });
                            } catch (err) {
                              setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Cancel failed.' });
                            }
                          }}
                          className="px-3 py-2 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded-lg cursor-pointer"
                        >
                          Cancel Request
                        </button>
                      )}
                      {(b.status === 'Accepted' || b.status === 'Confirmed') && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await requestFarmerBookingCancellation(b, user.uid);
                              setFeedback({
                                type: 'ok',
                                msg: 'Cancellation request sent to storage owner to release reserved bags.',
                              });
                            } catch (err) {
                              setFeedback({
                                type: 'err',
                                msg: err instanceof Error ? err.message : 'Unable to send cancellation request.',
                              });
                            }
                          }}
                          className="px-3 py-2 text-xs font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg cursor-pointer"
                        >
                          Request Cancellation
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 5: NOTIFICATIONS */}
        {activeTab === 'notifications' && (
          <div className="space-y-4">
            <h1 className="font-display text-xl font-bold text-[#0B2616]">Notifications</h1>
            {notifications.length === 0 ? (
              <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-sm text-stone-500">
                No notifications yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {notifications.map((n) => (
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
                        className="text-xs font-medium text-[#14532D] hover:underline whitespace-nowrap cursor-pointer"
                      >
                        Mark read
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 6: REVIEWS & COMPLAINTS */}
        {activeTab === 'support' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!reviewStorageId || !reviewComment.trim()) return;
                try {
                  await addStorageReview({
                    storageId: reviewStorageId,
                    farmerId: user.uid,
                    farmerName: farmerProfile.fullName,
                    rating: reviewRating,
                    comment: reviewComment,
                  });
                  setReviewComment('');
                  setFeedback({ type: 'ok', msg: 'Thank you — your facility review has been published.' });
                } catch (err) {
                  setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Unable to publish review.' });
                }
              }}
              className="bg-white border border-stone-200 rounded-xl p-6 space-y-4"
            >
              <h2 className="font-display text-lg font-semibold text-[#0B2616]">Rate a Verified Storage Facility</h2>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Facility</label>
                <select
                  required
                  value={reviewStorageId}
                  onChange={(e) => setReviewStorageId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg"
                >
                  <option value="">Select Storage Facility</option>
                  {approvedStorages.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.storageName} ({s.district})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Rating (1-5)</label>
                <select
                  value={reviewRating}
                  onChange={(e) => setReviewRating(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg"
                >
                  {[5, 4, 3, 2, 1].map((r) => (
                    <option key={r} value={r}>
                      {r} Stars
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Review Comment</label>
                <textarea
                  required
                  rows={3}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="Share experience about cooling temperature, staff, and weighbridge accuracy..."
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 bg-[#14532D] text-white text-xs font-semibold rounded-lg hover:bg-[#0B2616] cursor-pointer"
              >
                Submit Review
              </button>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!complaintSubject.trim() || !complaintDesc.trim()) return;
                try {
                  await submitComplaint({
                    reporterId: user.uid,
                    reporterName: farmerProfile.fullName,
                    reporterRole: 'farmer',
                    storageId: complaintStorageId,
                    subject: complaintSubject,
                    description: complaintDesc,
                  });
                  setComplaintSubject('');
                  setComplaintDesc('');
                  setFeedback({ type: 'ok', msg: 'Complaint submitted to AP Chilli Storage Network administrators.' });
                } catch (err) {
                  setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Unable to submit complaint.' });
                }
              }}
              className="bg-white border border-stone-200 rounded-xl p-6 space-y-4"
            >
              <h2 className="font-display text-lg font-semibold text-[#0B2616]">Report an Issue to Admin</h2>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Related Storage (Optional)</label>
                <select
                  value={complaintStorageId}
                  onChange={(e) => setComplaintStorageId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg"
                >
                  <option value="">General Platform Issue</option>
                  {approvedStorages.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.storageName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Subject *</label>
                <input
                  type="text"
                  required
                  value={complaintSubject}
                  onChange={(e) => setComplaintSubject(e.target.value)}
                  placeholder="e.g. Overcharging beyond listed daily rate"
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Description *</label>
                <textarea
                  required
                  rows={3}
                  value={complaintDesc}
                  onChange={(e) => setComplaintDesc(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 bg-[#991B1B] text-white text-xs font-semibold rounded-lg hover:bg-red-900 cursor-pointer"
              >
                Submit Complaint
              </button>
            </form>
          </div>
        )}

        {/* TAB 7: FARMER PROFILE */}
        {activeTab === 'profile' && (
          <form
            onSubmit={handleSaveFarmerProfile}
            className="bg-white border border-stone-200 rounded-xl p-6 max-w-2xl space-y-5"
          >
            <h1 className="font-display text-xl font-bold text-[#0B2616]">Farmer Profile</h1>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Full Name</label>
                <input
                  type="text"
                  value={regForm.fullName}
                  onChange={(e) => setRegForm({ ...regForm, fullName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Mobile Number</label>
                <input
                  type="tel"
                  value={regForm.mobile}
                  onChange={(e) => setRegForm({ ...regForm, mobile: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-lg"
                />
              </div>
            </div>
            <LocationSelector
              district={regForm.district}
              mandal={regForm.mandal}
              village={regForm.village}
              pincode={regForm.pincode}
              onChange={(loc) => setRegForm({ ...regForm, ...loc })}
            />
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Preferred Language</label>
              <select
                value={regForm.preferredLanguage}
                onChange={(e) => setRegForm({ ...regForm, preferredLanguage: e.target.value as 'en' | 'te' })}
                className="w-full sm:w-64 px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg"
              >
                <option value="en">English</option>
                <option value="te">తెలుగు (Telugu)</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#14532D] text-white text-sm font-semibold rounded-lg hover:bg-[#0B2616] cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              {savingProfile ? 'Updating...' : 'Save Changes'}
            </button>
          </form>
        )}
      </main>

      {/* Booking Request Modal */}
      {bookingModalStorage && modalBreakdown && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-2xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-stone-100">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B2616]">Request Chilli Storage Booking</h2>
                <p className="text-xs text-stone-600 mt-0.5">
                  {bookingModalStorage.storageName} · {bookingModalStorage.availableBags.toLocaleString('en-IN')} empty bags available
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBookingModalStorage(null)}
                className="p-1 text-stone-400 hover:text-stone-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleBookingSubmit} className="space-y-4 mt-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">Number of Bags *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={bookingModalStorage.availableBags}
                    value={bookBags}
                    onChange={(e) => setBookBags(Math.max(1, Number(e.target.value)))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">Storage Duration (Days) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={1095}
                    value={bookDays}
                    onChange={(e) => setBookDays(Math.max(1, Number(e.target.value)))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-stone-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Chilli Variety / Arrival Notes (Optional)
                </label>
                <input
                  type="text"
                  value={bookNotes}
                  onChange={(e) => setBookNotes(e.target.value)}
                  placeholder="e.g. Guntur Teja dried bags, arriving Tuesday morning"
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
              </div>

              <div className="bg-[#F3F8F5] border border-[#14532D]/20 rounded-xl p-4 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-stone-600">
                    Rent ({bookBags} × ₹{bookingModalStorage.dailyPricePerBag} × {bookDays} days)
                  </span>
                  <span className="font-mono tabular-nums font-semibold">
                    ₹{modalBreakdown.totalRent.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-600">Loading + Unloading + Additional</span>
                  <span className="font-mono tabular-nums">
                    ₹
                    {(
                      modalBreakdown.loadingTotal +
                      modalBreakdown.unloadingTotal +
                      modalBreakdown.additionalTotal
                    ).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="pt-2 border-t border-[#14532D]/15 flex justify-between text-sm font-bold text-[#0B2616]">
                  <span>Final Estimated Amount</span>
                  <span className="font-mono tabular-nums">
                    ₹{modalBreakdown.finalEstimatedAmount.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              <p className="text-[11px] text-stone-500">
                Submitting creates a <strong>Pending</strong> request without locking inventory. Bags are reserved atomically only after the storage owner accepts your request.
              </p>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBookingModalStorage(null)}
                  className="px-4 py-2 text-xs font-medium text-stone-700 bg-stone-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingBooking}
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#14532D] hover:bg-[#0B2616] rounded-lg cursor-pointer disabled:opacity-60"
                >
                  {submittingBooking ? 'Submitting...' : 'Submit Booking Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Facility Full Details Modal */}
      <StorageDetailsModal
        storage={detailsModalStorage}
        canViewPhone={true}
        onClose={() => setDetailsModalStorage(null)}
        onBook={(item) => {
          setBookingModalStorage(item);
          setBookBags(Math.min(50, Math.max(1, item.availableBags)));
        }}
        onCalculate={(item) => {
          setCalcStorage(item);
          setActiveTab('calculator');
        }}
        onFocusMap={(item) => {
          setMapSelectedId(item.id);
          setActiveTab('map');
        }}
      />
    </div>
  );
};
