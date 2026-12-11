import React from 'react';
import {
  Calculator,
  CalendarCheck,
  Eye,
  MapPin,
  Navigation,
  Phone,
  ShieldCheck,
  Warehouse,
} from 'lucide-react';
import {
  computeAvailabilityStatus,
  getGoogleMapsDirectionsUrl,
  hasValidCoordinates,
  maskPhoneNumber,
  type ChilliStorage,
} from '../types';
import { StorageGallery } from './StorageGallery';

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

interface StorageListingCardProps {
  storage: ChilliStorage;
  farmerLocation?: { lat: number; lng: number } | null;
  canViewPhone?: boolean;
  onViewDetails?: (storage: ChilliStorage) => void;
  onBook?: (storage: ChilliStorage) => void;
  onCalculate?: (storage: ChilliStorage) => void;
  onFocusMap?: (storage: ChilliStorage) => void;
}

export const StorageListingCard: React.FC<StorageListingCardProps> = ({
  storage,
  farmerLocation,
  canViewPhone = true,
  onViewDetails,
  onBook,
  onCalculate,
  onFocusMap,
}) => {
  const status = computeAvailabilityStatus(storage);
  const statusConfig = {
    available: { text: 'Available', textClass: 'text-[#15803D]', barClass: 'bg-[#15803D]' },
    limited: { text: 'Limited Space', textClass: 'text-amber-700', barClass: 'bg-amber-500' },
    full: { text: 'Full', textClass: 'text-red-700', barClass: 'bg-red-600' },
    unverified: { text: 'Unverified / Pending', textClass: 'text-stone-600', barClass: 'bg-stone-400' },
  }[status];

  const occupancyPct =
    storage.totalCapacity > 0
      ? Math.min(100, Math.round(((storage.occupiedBags + storage.reservedBags) / storage.totalCapacity) * 100))
      : 0;

  const coordsValid = hasValidCoordinates(storage);
  const directionsUrl = coordsValid
    ? getGoogleMapsDirectionsUrl(storage.latitude, storage.longitude)
    : null;

  const distanceKm =
    farmerLocation && coordsValid
      ? haversineKm(farmerLocation, { lat: storage.latitude, lng: storage.longitude })
      : null;

  const displayedPhone = canViewPhone ? storage.ownerPhone : maskPhoneNumber(storage.ownerPhone);
  const isVerifiedApproved =
    storage.approvalStatus === 'approved' && storage.verificationStatus === 'verified';

  return (
    <article className="bg-white border border-stone-200 rounded-xl overflow-hidden flex flex-col justify-between transition-colors hover:border-[#14532D]/40">
      <div>
        {/* Per-Facility Multi-Photo Gallery */}
        <StorageGallery
          imageUrls={storage.imageUrls}
          altTitle={`${storage.storageName} in ${storage.district}, Andhra Pradesh`}
          heightClass="h-44"
          showThumbnails={storage.imageUrls.length > 1}
          onImageClick={onViewDetails ? () => onViewDetails(storage) : undefined}
          overlayBottom={
            <div className="flex items-end justify-between gap-2 text-white">
              <div className="text-xs font-medium text-white/95 truncate">
                {storage.storageType} · {storage.district}
              </div>
              {storage.isSample && (
                <span className="text-[11px] font-semibold bg-amber-400 text-stone-950 px-2 py-0.5 rounded shrink-0">
                  SAMPLE DATA
                </span>
              )}
            </div>
          }
        />

        {/* Content Body */}
        <div className="p-5">
          {/* Quiet 1-line metadata kicker */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-1.5">
            <span className="inline-flex items-center gap-1 font-medium text-[#14532D]">
              <ShieldCheck className="w-3.5 h-3.5" />
              {isVerifiedApproved ? 'Admin Verified' : 'Pending Verification'}
            </span>
            <span className={`font-semibold ${statusConfig.textClass}`}>{statusConfig.text}</span>
          </div>

          <h3 className="font-display text-lg font-semibold text-[#0B2616] leading-snug mb-1">
            {storage.storageName}
          </h3>
          <p className="text-xs text-stone-600 mb-3">
            Owner: <span className="font-medium text-stone-800">{storage.ownerName}</span> ·{' '}
            <Phone className="w-3 h-3 inline mr-0.5 text-stone-500" />
            <span className="font-mono tabular-nums">{displayedPhone}</span>
          </p>

          <p className="text-xs text-stone-600 leading-relaxed mb-3">
            <MapPin className="w-3.5 h-3.5 inline mr-1 text-[#14532D] -mt-0.5" />
            {storage.fullAddress} ({storage.village}, {storage.mandal}, {storage.district}
            {storage.pincode ? ` - ${storage.pincode}` : ''})
          </p>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-stone-500 font-mono tabular-nums mb-4">
            {coordsValid ? (
              <span>
                GPS: {storage.latitude.toFixed(4)}, {storage.longitude.toFixed(4)}
              </span>
            ) : (
              <span className="text-amber-700">Location Not Available</span>
            )}
            {distanceKm !== null && <span>· ~{distanceKm.toFixed(1)} km away</span>}
          </div>

          {/* Live Availability Bar & Breakdown */}
          <div className="bg-[#F8FAF8] border border-stone-200/80 rounded-lg p-3.5 mb-4">
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="text-stone-600 font-medium">Live Bag Capacity</span>
              <span className={`font-mono tabular-nums font-bold ${statusConfig.textClass}`}>
                {storage.availableBags.toLocaleString('en-IN')} available
              </span>
            </div>
            <div className="w-full h-2 bg-stone-200 rounded-full overflow-hidden mb-2.5">
              <div className={`h-full ${statusConfig.barClass}`} style={{ width: `${occupancyPct}%` }} />
            </div>
            <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
              <div>
                <div className="text-stone-500">Total</div>
                <div className="font-mono tabular-nums font-semibold text-stone-900">
                  {storage.totalCapacity.toLocaleString('en-IN')}
                </div>
              </div>
              <div>
                <div className="text-stone-500">Occupied</div>
                <div className="font-mono tabular-nums font-semibold text-stone-900">
                  {storage.occupiedBags.toLocaleString('en-IN')}
                </div>
              </div>
              <div>
                <div className="text-stone-500">Reserved</div>
                <div className="font-mono tabular-nums font-semibold text-amber-800">
                  {storage.reservedBags.toLocaleString('en-IN')}
                </div>
              </div>
            </div>
          </div>

          {/* Rental Pricing Strip */}
          <div className="grid grid-cols-2 gap-3 pb-3 mb-3 border-b border-stone-100">
            <div>
              <div className="text-[11px] text-stone-500">Daily Rent / Bag</div>
              <div className="font-mono tabular-nums text-base font-bold text-[#0B2616]">
                ₹{storage.dailyPricePerBag}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-stone-500">Monthly Rent / Bag</div>
              <div className="font-mono tabular-nums text-base font-bold text-stone-800">
                ₹{storage.monthlyPricePerBag}
              </div>
            </div>
          </div>

          <div className="text-[11px] text-stone-500 font-mono tabular-nums mb-3">
            Loading: ₹{storage.loadingCharges}/bag · Unloading: ₹{storage.unloadingCharges}/bag · Additional: ₹
            {storage.additionalCharges}
          </div>

          {storage.facilities.length > 0 && (
            <div className="text-xs text-stone-600 leading-relaxed mb-2">
              <Warehouse className="w-3.5 h-3.5 inline mr-1 text-stone-400 -mt-0.5" />
              {storage.facilities.slice(0, 4).join(' · ')}
              {storage.facilities.length > 4 ? ` · +${storage.facilities.length - 4} more` : ''}
            </div>
          )}
        </div>
      </div>

      {/* Action Footer */}
      <div className="px-5 pb-5 pt-2 flex flex-wrap items-center gap-2">
        {onBook && (
          <button
            type="button"
            disabled={storage.availableBags <= 0 || !isVerifiedApproved}
            onClick={() => onBook(storage)}
            className="flex-1 min-w-[130px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-[#14532D] hover:bg-[#0B2616] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:bg-stone-300 disabled:cursor-not-allowed whitespace-nowrap"
          >
            <CalendarCheck className="w-3.5 h-3.5" />
            {storage.availableBags > 0 ? 'Book Storage' : 'Currently Full'}
          </button>
        )}
        {onViewDetails && (
          <button
            type="button"
            onClick={() => onViewDetails(storage)}
            className="inline-flex items-center justify-center gap-1 px-3 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5" />
            View Details
          </button>
        )}
        {directionsUrl ? (
          <a
            href={directionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1 px-3 py-2.5 bg-[#F3F8F5] hover:bg-emerald-100 text-[#14532D] border border-[#14532D]/20 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
          >
            <Navigation className="w-3.5 h-3.5" />
            Get Directions
          </a>
        ) : (
          <span className="inline-flex items-center justify-center gap-1 px-2.5 py-2.5 bg-stone-100 text-stone-400 text-[11px] font-medium rounded-lg whitespace-nowrap">
            Location Not Available
          </span>
        )}
        {onFocusMap && coordsValid && (
          <button
            type="button"
            onClick={() => onFocusMap(storage)}
            className="inline-flex items-center justify-center gap-1 px-3 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <MapPin className="w-3.5 h-3.5" />
            Map
          </button>
        )}
        {onCalculate && (
          <button
            type="button"
            onClick={() => onCalculate(storage)}
            className="inline-flex items-center justify-center gap-1 px-3 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Calculator className="w-3.5 h-3.5" />
            Estimate
          </button>
        )}
      </div>
    </article>
  );
};
