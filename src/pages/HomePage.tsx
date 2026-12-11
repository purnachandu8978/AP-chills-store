import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  MapPin,
  Search,
  ShieldCheck,
  Sprout,
} from 'lucide-react';
import { ASSET_IMAGES } from '../data/apLocations';
import { useApp } from '../contexts/AppContext';
import { LocationSelector } from '../components/LocationSelector';
import { PriceCalculator } from '../components/PriceCalculator';
import { StorageDetailsModal } from '../components/StorageDetailsModal';
import { StorageListingCard } from '../components/StorageListingCard';
import { StorageMapView } from '../components/StorageMapView';
import type { ChilliStorage } from '../types';

export const HomePage: React.FC = () => {
  const { t, language, user, approvedStorages, storagesLoading, storagesError, districts } = useApp();
  const navigate = useNavigate();

  const [filterLoc, setFilterLoc] = useState({ district: '', mandal: '', village: '', pincode: '' });
  const [storageType, setStorageType] = useState('');
  const [selectedRegion, setSelectedRegion] = useState<string>('All');
  const [selectedMapStorageId, setSelectedMapStorageId] = useState<string | null>(null);
  const [farmerLocation, setFarmerLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [calcStorage, setCalcStorage] = useState<ChilliStorage | null>(null);
  const [detailsModalStorage, setDetailsModalStorage] = useState<ChilliStorage | null>(null);

  const filteredStorages = useMemo(() => {
    return approvedStorages.filter((s) => {
      if (filterLoc.district && s.district !== filterLoc.district) return false;
      if (filterLoc.mandal && !s.mandal.toLowerCase().includes(filterLoc.mandal.toLowerCase())) return false;
      if (filterLoc.village && !s.village.toLowerCase().includes(filterLoc.village.toLowerCase())) return false;
      if (storageType && s.storageType !== storageType) return false;
      return true;
    });
  }, [approvedStorages, filterLoc, storageType]);

  // Phase 1 #8: Platform statistics based ONLY on real live Firestore data
  const liveStats = useMemo(() => {
    const totalFacilities = approvedStorages.length;
    const totalCapacity = approvedStorages.reduce((acc, s) => acc + s.totalCapacity, 0);
    const totalAvailable = approvedStorages.reduce((acc, s) => acc + s.availableBags, 0);
    const activeDistricts = new Set(approvedStorages.map((s) => s.district)).size;
    return { totalFacilities, totalCapacity, totalAvailable, activeDistricts };
  }, [approvedStorages]);

  const districtStorageCounts = useMemo(() => {
    const counts: Record<string, { count: number; avail: number }> = {};
    for (const st of approvedStorages) {
      if (!counts[st.district]) counts[st.district] = { count: 0, avail: 0 };
      counts[st.district].count += 1;
      counts[st.district].avail += st.availableBags;
    }
    return counts;
  }, [approvedStorages]);

  const visibleDistricts = useMemo(() => {
    if (selectedRegion === 'All') return districts;
    return districts.filter((d) => d.region === selectedRegion);
  }, [districts, selectedRegion]);

  return (
    <div className="min-h-screen bg-[#F8FAF8]">
      {/* 1. HERO SECTION */}
      <section className="bg-[#0B2616] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-medium text-emerald-200/90 tracking-wide mb-4">
                {t.hero.kicker}
              </p>
              <h1
                className="font-display font-bold tracking-tight text-white leading-[1.08] mb-5"
                style={{ fontSize: 'clamp(2.25rem, 3.8vw, 3.4rem)', textWrap: 'balance' }}
              >
                {t.hero.headline}
              </h1>
              <p className="text-sm sm:text-base text-emerald-100/85 leading-relaxed max-w-xl mb-3">
                {t.hero.subhead}
              </p>
              <p className="text-xs font-semibold text-amber-300/95 mb-8">{t.tagline}</p>

              <div className="flex flex-wrap items-center gap-4">
                <a
                  href="#search-storage"
                  className="inline-flex items-center gap-2 px-6 py-3 bg-white text-[#0B2616] hover:bg-emerald-50 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
                >
                  <Search className="w-4 h-4" />
                  {t.hero.primaryCta}
                </a>
                <Link
                  to="/owner-portal"
                  className="inline-flex items-center gap-2 px-5 py-3 border border-emerald-300/35 text-white hover:bg-white/10 text-sm font-medium rounded-lg transition-colors whitespace-nowrap"
                >
                  {t.hero.secondaryCta}
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-72 sm:h-96 lg:h-full min-h-[340px] rounded-2xl overflow-hidden border border-white/15">
                <img
                  src={ASSET_IMAGES.hero}
                  alt="Andhra Pradesh red chilli drying yard and modern cold storage facility"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/80 via-black/35 to-transparent" />
                <div className="absolute bottom-4 left-5 right-5 flex flex-wrap items-end justify-between gap-2 text-xs text-white/90">
                  <span>Guntur · Palnadu · Kurnool · Nandyal · Prakasam · NTR &amp; 20 more AP districts</span>
                  <span className="font-mono text-emerald-300">Live Firestore Availability</span>
                </div>
              </div>
            </div>
          </div>

          {/* 8. LIVE PLATFORM STATISTICS (Full-width strip below hero split, 100% real Firestore data) */}
          <div className="mt-12 pt-8 border-t border-white/15 grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <div className="text-xs text-emerald-200/80 mb-1">
                {language === 'te' ? 'ఆమోదించిన స్టోరేజ్‌లు' : 'Verified Facilities Live'}
              </div>
              <div className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-white">
                {storagesLoading ? '—' : liveStats.totalFacilities.toLocaleString('en-IN')}
              </div>
            </div>
            <div>
              <div className="text-xs text-emerald-200/80 mb-1">
                {language === 'te' ? 'మొత్తం నిల్వ సామర్థ్యం' : 'Total Registered Capacity'}
              </div>
              <div className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-white">
                {storagesLoading ? '—' : `${liveStats.totalCapacity.toLocaleString('en-IN')} bags`}
              </div>
            </div>
            <div>
              <div className="text-xs text-emerald-200/80 mb-1">
                {language === 'te' ? 'ప్రస్తుత ఖాళీ బస్తాలు' : 'Live Empty Bags Available'}
              </div>
              <div className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-emerald-300">
                {storagesLoading ? '—' : `${liveStats.totalAvailable.toLocaleString('en-IN')} bags`}
              </div>
            </div>
            <div>
              <div className="text-xs text-emerald-200/80 mb-1">
                {language === 'te' ? 'అధికారిక జిల్లాలు' : 'Supported AP Districts'}
              </div>
              <div className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-white">
                26{' '}
                <span className="text-xs font-sans font-normal text-emerald-200/80">
                  ({liveStats.activeDistricts} active)
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. SEARCH CHILLI STORAGE SECTION */}
      <section id="search-storage" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#0B2616]">
                {language === 'te' ? 'ఆంధ్రప్రదేశ్ మిర్చి స్టోరేజ్ శోధన' : 'Search Verified Chilli Storage Across Andhra Pradesh'}
              </h2>
              <p className="text-sm text-stone-600 mt-1">
                Filter by official District, Mandal, Village, and Storage Type to check live empty bags and daily rent.
              </p>
            </div>
            <Link
              to="/farmer-portal"
              className="text-sm font-semibold text-[#14532D] hover:underline whitespace-nowrap"
            >
              Open Full Farmer Search &amp; Booking Portal →
            </Link>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
            <div className="lg:col-span-9">
              <LocationSelector
                district={filterLoc.district}
                mandal={filterLoc.mandal}
                village={filterLoc.village}
                onChange={setFilterLoc}
                allowAll
              />
            </div>
            <div className="lg:col-span-3">
              <label className="block text-xs font-medium text-stone-600 mb-1">Storage Type</label>
              <select
                value={storageType}
                onChange={(e) => setStorageType(e.target.value)}
                className="w-full px-3 py-2.5 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-[#14532D]"
              >
                <option value="">All Storage Types</option>
                <option value="Cold Storage">Cold Storage</option>
                <option value="Warehouse">Warehouse</option>
                <option value="Godown">Godown</option>
              </select>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
            <span>
              Showing <strong className="text-stone-900 font-mono">{filteredStorages.length}</strong> admin-approved
              facility listings · Formula: <span className="font-mono">{t.availability.formulaNote}</span>
            </span>
            {(filterLoc.district || filterLoc.mandal || filterLoc.village || storageType) && (
              <button
                type="button"
                onClick={() => {
                  setFilterLoc({ district: '', mandal: '', village: '', pincode: '' });
                  setStorageType('');
                }}
                className="text-[#14532D] font-medium hover:underline cursor-pointer"
              >
                Reset filters
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 7. FEATURED VERIFIED STORAGE FACILITIES */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#0B2616]">
              {language === 'te' ? 'ధృవీకరించిన శీతల గిడ్డంగులు' : 'Verified Storage Facilities'}
            </h2>
            <p className="text-sm text-stone-600 mt-1">
              Live inventory updated atomically whenever bookings are accepted or chilli bags arrive.
            </p>
          </div>
        </div>

        {storagesError && (
          <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
            Unable to load verified storages right now: {storagesError}
          </div>
        )}

        {storagesLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-96 bg-white border border-stone-200 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : filteredStorages.length === 0 ? (
          <div className="bg-white border border-stone-200 rounded-xl p-10 text-center">
            <Building2 className="w-10 h-10 text-stone-400 mx-auto mb-3" />
            <h3 className="font-display text-lg font-semibold text-stone-900 mb-2">{t.emptyStates.noStorages}</h3>
            <p className="text-sm text-stone-600 max-w-xl mx-auto mb-6">{t.emptyStates.noStoragesSub}</p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/owner-portal"
                className="px-4 py-2.5 bg-[#14532D] text-white text-sm font-semibold rounded-lg hover:bg-[#0B2616]"
              >
                Register a Real Storage Facility
              </Link>
              <Link
                to="/admin-portal"
                className="px-4 py-2.5 bg-stone-100 text-stone-800 text-sm font-medium rounded-lg hover:bg-stone-200"
              >
                Open Admin Portal to Approve or Load Sample Records
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredStorages.slice(0, 6).map((st) => (
              <StorageListingCard
                key={st.id}
                storage={st}
                farmerLocation={farmerLocation}
                canViewPhone={Boolean(user)}
                onViewDetails={(item) => setDetailsModalStorage(item)}
                onBook={() => navigate(`/farmer-portal?book=${st.id}`)}
                onCalculate={(item) => {
                  setCalcStorage(item);
                  document.getElementById('price-calculator')?.scrollIntoView({ behavior: 'smooth' });
                }}
                onFocusMap={(item) => {
                  setSelectedMapStorageId(item.id);
                  document.getElementById('ap-coverage-map')?.scrollIntoView({ behavior: 'smooth' });
                }}
              />
            ))}
          </div>
        )}
      </section>

      {/* 3. HOW IT WORKS */}
      <section className="bg-white border-y border-stone-200 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0B2616]">
              {language === 'te' ? 'ఈ వేదిక ఎలా పనిచేస్తుంది' : 'How AP Chilli Storage Network Works'}
            </h2>
            <p className="text-sm text-stone-600 mt-2">
              Every bag is tracked from initial booking request to verified weighbridge arrival so farmers never arrive at a full godown.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {[
              {
                num: '01.',
                title: 'Search by AP Location',
                body: 'Select any of the 26 Andhra Pradesh districts, mandals, and villages or search directly on Google Maps.',
              },
              {
                num: '02.',
                title: 'Compare Live Rent & Empty Bags',
                body: 'Inspect real-time empty bag availability, daily/monthly rates, loading charges, and cold chamber features.',
              },
              {
                num: '03.',
                title: 'Submit Request Without Lock-In',
                body: 'Submit your bag count and storage days. Capacity is reserved atomically only when the owner accepts.',
              },
              {
                num: '04.',
                title: 'Confirmed Arrival & Tracking',
                body: 'Receive instant confirmation, driving directions, and live updates when actual chilli bags are checked in.',
              },
            ].map((step) => (
              <div key={step.num} className="border-t border-stone-200 pt-5">
                <div className="font-mono text-xs font-semibold text-[#B91C1C] mb-2">{step.num}</div>
                <h3 className="font-display text-base font-semibold text-[#0B2616] mb-2">{step.title}</h3>
                <p className="text-sm text-stone-600 leading-relaxed">{step.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4 & 5. FARMER BENEFITS & STORAGE OWNER BENEFITS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
          <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden flex flex-col">
            <div className="h-56 overflow-hidden">
              <img
                src={ASSET_IMAGES.chilliCloseup}
                alt="High-grade Andhra Pradesh dried red chillies in jute gunny bag"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-7 flex-1 flex flex-col justify-between">
              <div>
                <div className="text-xs font-semibold text-[#B91C1C] mb-2 flex items-center gap-1.5">
                  <Sprout className="w-4 h-4" /> For Andhra Pradesh Chilli Farmers
                </div>
                <h3 className="font-display text-xl font-bold text-[#0B2616] mb-4">
                  Protect Harvest Quality &amp; Avoid Distress Selling
                </h3>
                <ul className="space-y-2.5 text-sm text-stone-700">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                    <span>Check verified empty bag counts before hiring transport from your village.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                    <span>Compare daily rent, loading, unloading, and additional charges transparently.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                    <span>Get turn-by-turn Google Maps routes and bilingual Telugu &amp; English assistance.</span>
                  </li>
                </ul>
              </div>
              <Link
                to="/farmer-portal"
                className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[#14532D] hover:underline"
              >
                Enter Farmer Portal <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden flex flex-col">
            <div className="h-56 overflow-hidden">
              <img
                src={ASSET_IMAGES.farmerWarehouse}
                alt="Andhra Pradesh chilli farmer and storage owner inspecting gunny bags"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-7 flex-1 flex flex-col justify-between">
              <div>
                <div className="text-xs font-semibold text-[#14532D] mb-2 flex items-center gap-1.5">
                  <Building2 className="w-4 h-4" /> For Cold Storage, Warehouse &amp; Godown Owners
                </div>
                <h3 className="font-display text-xl font-bold text-[#0B2616] mb-4">
                  Eliminate Overbooking &amp; Maximize Chamber Utilization
                </h3>
                <ul className="space-y-2.5 text-sm text-stone-700">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                    <span>Manage multiple storage units, daily/monthly pricing, and chamber capacity from one dashboard.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                    <span>Atomic Firestore transactions reserve bags on acceptance and prevent double-booking.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                    <span>Record exact chilli bag arrivals and departures with automatic occupied-bag reconciliation.</span>
                  </li>
                </ul>
              </div>
              <Link
                to="/owner-portal"
                className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[#14532D] hover:underline"
              >
                Enter Storage Owner Portal <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 6. ANDHRA PRADESH 26-DISTRICT COVERAGE MAP */}
      <section id="ap-coverage-map" className="bg-white border-y border-stone-200 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0B2616]">
                {language === 'te' ? 'ఆంధ్రప్రదేశ్ 26 జిల్లాల స్టోరేజ్ మ్యాప్' : 'Andhra Pradesh Statewide Coverage Map'}
              </h2>
              <p className="text-sm text-stone-600 mt-1">
                Interactive map with verified GPS markers, location search, and farmer driving distance estimates across all 26 official districts.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-lg">
              {['All', 'North Coastal', 'Central Coastal', 'South Coastal', 'Rayalaseema'].map((reg) => (
                <button
                  key={reg}
                  type="button"
                  onClick={() => setSelectedRegion(reg)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    selectedRegion === reg
                      ? 'bg-white text-[#0B2616] shadow-sm font-semibold'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {reg}
                </button>
              ))}
            </div>
          </div>

          <StorageMapView
            storages={approvedStorages}
            selectedStorageId={selectedMapStorageId}
            onSelectStorage={(st) => setSelectedMapStorageId(st.id)}
            farmerLocation={farmerLocation}
            onFarmerLocationDetected={setFarmerLocation}
            heightClass="h-[460px]"
          />

          {/* 26 Official AP Districts Directory Grid */}
          <div className="mt-8 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
            {visibleDistricts.map((dist) => {
              const stats = districtStorageCounts[dist.name];
              return (
                <button
                  key={dist.code}
                  type="button"
                  onClick={() => {
                    setFilterLoc({ district: dist.name, mandal: '', village: '', pincode: '' });
                    document.getElementById('search-storage')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="text-left p-3 rounded-lg border border-stone-200 hover:border-[#14532D] bg-[#F8FAF8] hover:bg-[#E8F3EC]/50 transition-colors cursor-pointer"
                >
                  <div className="text-xs font-semibold text-stone-900 truncate">
                    {language === 'te' ? dist.nameTe : dist.name}
                  </div>
                  <div className="text-[11px] text-stone-500 font-mono tabular-nums mt-0.5">
                    {stats ? `${stats.count} unit${stats.count > 1 ? 's' : ''} · ${stats.avail} bags` : `${dist.mandals.length} mandals`}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* INTERACTIVE PRICE CALCULATOR SECTION */}
      <section id="price-calculator" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <PriceCalculator
          selectedStorage={calcStorage}
          availableStorages={approvedStorages}
          onApplyToBooking={(bags, days, _total, storage) =>
            navigate(`/farmer-portal?book=${encodeURIComponent(storage.id)}&bags=${bags}&days=${days}`)
          }
        />
      </section>

      {/* 9. HOW TO REGISTER — THREE INDEPENDENT PORTALS */}
      <section className="bg-[#0B2616] text-white py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
              {language === 'te' ? 'మూడు స్వతంత్ర పోర్టల్‌లు' : 'Three Dedicated Portals for Every Role'}
            </h2>
            <p className="text-sm text-emerald-100/80 mt-2">
              Separate authentication, registration, and role-verified permissions for farmers, storage owners, and statewide administrators.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white/5 border border-white/15 rounded-xl p-6 flex flex-col justify-between">
              <div>
                <div className="text-xs font-mono text-emerald-300 mb-2">/farmer-portal</div>
                <h3 className="font-display text-lg font-semibold mb-2">Farmer Portal</h3>
                <p className="text-sm text-emerald-100/80 leading-relaxed mb-6">
                  Register with your AP district, mandal, and village. Search nearby verified storage, estimate total rent, and track booking requests live.
                </p>
              </div>
              <Link
                to="/farmer-portal"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white text-[#0B2616] text-sm font-semibold rounded-lg hover:bg-emerald-50"
              >
                Open Farmer Portal <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="bg-white/5 border border-white/15 rounded-xl p-6 flex flex-col justify-between">
              <div>
                <div className="text-xs font-mono text-emerald-300 mb-2">/owner-portal</div>
                <h3 className="font-display text-lg font-semibold mb-2">Storage Owner Portal</h3>
                <p className="text-sm text-emerald-100/80 leading-relaxed mb-6">
                  Register your cold storage business, upload verification documents, list facilities with GPS pins, accept bookings, and log bag arrivals.
                </p>
              </div>
              <Link
                to="/owner-portal"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white text-[#0B2616] text-sm font-semibold rounded-lg hover:bg-emerald-50"
              >
                Open Owner Portal <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="bg-white/5 border border-white/15 rounded-xl p-6 flex flex-col justify-between">
              <div>
                <div className="text-xs font-mono text-amber-300 mb-2">/admin-portal</div>
                <h3 className="font-display text-lg font-semibold mb-2">Admin Portal</h3>
                <p className="text-sm text-emerald-100/80 leading-relaxed mb-6">
                  Restricted to verified platform administrators. Approve storage listings, verify owners, manage AP mandals/villages, and export analytics.
                </p>
              </div>
              <Link
                to="/admin-portal"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 border border-white/30 text-white text-sm font-semibold rounded-lg hover:bg-white/10"
              >
                <ShieldCheck className="w-4 h-4" />
                Open Admin Portal
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 10. FOOTER & CONTACT INFORMATION */}
      <footer className="bg-white border-t border-stone-200 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8 pb-8 border-b border-stone-200">
            <div className="md:col-span-2">
              <div className="font-display text-lg font-bold text-[#0B2616] mb-2">{t.brand}</div>
              <p className="text-xs text-stone-600 max-w-md leading-relaxed mb-3">{t.tagline}</p>
              <p className="text-xs text-stone-500">
                Serving chilli farmers and cold storage operators across all 26 official districts of Andhra Pradesh.
              </p>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-stone-900 mb-3">Portals</h4>
              <ul className="space-y-2 text-xs text-stone-600">
                <li>
                  <Link to="/farmer-portal" className="hover:text-[#14532D]">
                    Farmer Portal
                  </Link>
                </li>
                <li>
                  <Link to="/owner-portal" className="hover:text-[#14532D]">
                    Storage Owner Portal
                  </Link>
                </li>
                <li>
                  <Link to="/admin-portal" className="hover:text-[#14532D]">
                    Admin Portal
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-stone-900 mb-3">Support &amp; Compliance</h4>
              <ul className="space-y-2 text-xs text-stone-600">
                <li className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#14532D]" />
                  Andhra Pradesh, India
                </li>
                <li>Farmer Helpdesk: 1800-AP-CHILLI (Mon–Sat)</li>
                <li>
                  <a
                    href="https://maps.google.com/help/terms_maps/?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline hover:text-[#14532D]"
                  >
                    Google Maps End User Terms
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 flex flex-wrap items-center justify-between gap-4 text-xs text-stone-500">
            <span>© {new Date().getFullYear()} AP Chilli Storage Network. Independent Andhra Pradesh Agri-Storage Platform.</span>
            <span>Real-time Firestore Transactions · Role-Based Access Control</span>
          </div>
        </div>
      </footer>

      <StorageDetailsModal
        storage={detailsModalStorage}
        canViewPhone={Boolean(user)}
        onClose={() => setDetailsModalStorage(null)}
        onBook={(item) => navigate(`/farmer-portal?book=${encodeURIComponent(item.id)}`)}
        onCalculate={(item) => {
          setCalcStorage(item);
          document.getElementById('price-calculator')?.scrollIntoView({ behavior: 'smooth' });
        }}
        onFocusMap={(item) => {
          setSelectedMapStorageId(item.id);
          document.getElementById('ap-coverage-map')?.scrollIntoView({ behavior: 'smooth' });
        }}
      />
    </div>
  );
};
