import React, { useEffect } from 'react';
import {
  Calculator,
  CalendarCheck,
  ExternalLink,
  MapPin,
  Navigation,
  Phone,
  ShieldCheck,
  Warehouse,
  X,
} from 'lucide-react';
import {
  computeAvailabilityStatus,
  getGoogleMapsDirectionsUrl,
  hasValidCoordinates,
  maskPhoneNumber,
  type ChilliStorage,
} from '../types';
import { StorageGallery } from './StorageGallery';

interface StorageDetailsModalProps {
  storage: ChilliStorage | null;
  canViewPhone?: boolean;
  onClose: () => void;
  onBook?: (storage: ChilliStorage) => void;
  onCalculate?: (storage: ChilliStorage) => void;
  onFocusMap?: (storage: ChilliStorage) => void;
}

export const StorageDetailsModal: React.FC<StorageDetailsModalProps> = ({
  storage,
  canViewPhone = true,
  onClose,
  onBook,
  onCalculate,
  onFocusMap,
}) => {
  useEffect(() => {
    if (!storage) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [storage, onClose]);

  if (!storage) return null;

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
  const displayedPhone = canViewPhone ? storage.ownerPhone : maskPhoneNumber(storage.ownerPhone);
  const canBook =
    storage.availableBags > 0 &&
    storage.approvalStatus === 'approved' &&
    storage.verificationStatus === 'verified';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${storage.storageName} facility details`}
    >
      <div
        className="bg-white rounded-2xl max-w-3xl w-full my-6 overflow-hidden shadow-2xl border border-stone-200 max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-stone-200 flex items-start justify-between gap-4 bg-white">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs mb-1">
              <span className="inline-flex items-center gap-1 font-semibold text-[#14532D]">
                <ShieldCheck className="w-3.5 h-3.5" />
                {storage.approvalStatus === 'approved' && storage.verificationStatus === 'verified'
                  ? 'Admin Approved & Verified'
                  : `${storage.approvalStatus} / ${storage.verificationStatus}`}
              </span>
              <span className="text-stone-300">·</span>
              <span className="font-medium text-stone-600">{storage.storageType}</span>
              <span className="text-stone-300">·</span>
              <span className={`font-semibold ${statusConfig.textClass}`}>{statusConfig.text}</span>
              {storage.isSample && (
                <span className="text-[11px] font-semibold bg-amber-400 text-stone-950 px-2 py-0.5 rounded">
                  SAMPLE DATA
                </span>
              )}
            </div>
            <h2 className="font-display text-xl font-bold text-[#0B2616] leading-snug">
              {storage.storageName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close storage details"
            className="p-2 text-stone-500 hover:text-stone-800 hover:bg-stone-100 rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto flex-1">
          {/* Interactive Multi-Photo Gallery */}
          <StorageGallery
            imageUrls={storage.imageUrls}
            altTitle={`${storage.storageName} in ${storage.district}`}
            heightClass="h-64 sm:h-80"
            showThumbnails={true}
          />

          <div className="p-6 space-y-6">
            {/* Owner & Location Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-[#F8FAF8] border border-stone-200 rounded-xl p-4 space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                  Owner & Contact
                </h3>
                <div className="text-sm font-semibold text-[#0B2616]">{storage.ownerName}</div>
                <div className="text-xs text-stone-700 flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-[#14532D] shrink-0" />
                  {canViewPhone && storage.ownerPhone ? (
                    <a
                      href={`tel:${storage.ownerPhone}`}
                      className="font-mono tabular-nums font-medium text-[#14532D] hover:underline"
                    >
                      {displayedPhone}
                    </a>
                  ) : (
                    <span className="font-mono tabular-nums text-stone-600">
                      {displayedPhone} (Sign in to view full number)
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-stone-500 font-mono">
                  Facility ID: {storage.storageId || storage.id}
                </div>
              </div>

              <div className="bg-[#F8FAF8] border border-stone-200 rounded-xl p-4 space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                  Verified Address & GPS
                </h3>
                <p className="text-xs text-stone-800 leading-relaxed flex items-start gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#14532D] shrink-0 mt-0.5" />
                  <span>{storage.fullAddress}</span>
                </p>
                <div className="text-xs text-stone-600">
                  {storage.village}, {storage.mandal}, {storage.district}
                  {storage.pincode ? ` - ${storage.pincode}` : ''}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-stone-500">
                  {coordsValid
                    ? `GPS: ${storage.latitude.toFixed(5)}, ${storage.longitude.toFixed(5)}`
                    : 'Location Not Available'}
                </div>
              </div>
            </div>

            {/* Live Bag Availability */}
            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                  Live Capacity & Availability
                </h3>
                <span className={`font-mono tabular-nums text-sm font-bold ${statusConfig.textClass}`}>
                  {storage.availableBags.toLocaleString('en-IN')} Available Bags
                </span>
              </div>
              <div className="w-full h-2.5 bg-stone-200 rounded-full overflow-hidden mb-3">
                <div className={`h-full ${statusConfig.barClass}`} style={{ width: `${occupancyPct}%` }} />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div className="bg-stone-50 border border-stone-200/80 rounded-lg p-2.5">
                  <div className="text-[11px] text-stone-500">Total Capacity</div>
                  <div className="font-mono tabular-nums font-bold text-stone-900">
                    {storage.totalCapacity.toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="bg-stone-50 border border-stone-200/80 rounded-lg p-2.5">
                  <div className="text-[11px] text-stone-500">Occupied Bags</div>
                  <div className="font-mono tabular-nums font-bold text-stone-900">
                    {storage.occupiedBags.toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="bg-amber-50/70 border border-amber-200/70 rounded-lg p-2.5">
                  <div className="text-[11px] text-amber-800">Reserved Bags</div>
                  <div className="font-mono tabular-nums font-bold text-amber-900">
                    {storage.reservedBags.toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="bg-emerald-50/70 border border-emerald-200/70 rounded-lg p-2.5">
                  <div className="text-[11px] text-emerald-800">Available Bags</div>
                  <div className="font-mono tabular-nums font-bold text-[#14532D]">
                    {storage.availableBags.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>
              <p className="text-[11px] text-stone-500 font-mono mt-2.5">
                Formula: {storage.totalCapacity.toLocaleString('en-IN')} Total −{' '}
                {storage.occupiedBags.toLocaleString('en-IN')} Occupied −{' '}
                {storage.reservedBags.toLocaleString('en-IN')} Reserved ={' '}
                {storage.availableBags.toLocaleString('en-IN')} Available Bags
              </p>
            </div>

            {/* Pricing Breakdown */}
            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500 mb-3">
                Rental Rates & Handling Charges
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
                <div className="bg-[#F3F8F5] rounded-lg p-2.5 border border-[#14532D]/15">
                  <div className="text-[11px] text-stone-500">Daily Rent</div>
                  <div className="font-mono tabular-nums font-bold text-[#0B2616]">
                    ₹{storage.dailyPricePerBag}/bag
                  </div>
                </div>
                <div className="bg-stone-50 rounded-lg p-2.5 border border-stone-200/80">
                  <div className="text-[11px] text-stone-500">Monthly Rent</div>
                  <div className="font-mono tabular-nums font-bold text-stone-800">
                    ₹{storage.monthlyPricePerBag}/bag
                  </div>
                </div>
                <div className="bg-stone-50 rounded-lg p-2.5 border border-stone-200/80">
                  <div className="text-[11px] text-stone-500">Loading</div>
                  <div className="font-mono tabular-nums font-semibold text-stone-800">
                    ₹{storage.loadingCharges}/bag
                  </div>
                </div>
                <div className="bg-stone-50 rounded-lg p-2.5 border border-stone-200/80">
                  <div className="text-[11px] text-stone-500">Unloading</div>
                  <div className="font-mono tabular-nums font-semibold text-stone-800">
                    ₹{storage.unloadingCharges}/bag
                  </div>
                </div>
                <div className="bg-stone-50 rounded-lg p-2.5 border border-stone-200/80">
                  <div className="text-[11px] text-stone-500">Additional</div>
                  <div className="font-mono tabular-nums font-semibold text-stone-800">
                    ₹{storage.additionalCharges}
                  </div>
                </div>
              </div>
            </div>

            {/* Facilities & Description */}
            {storage.facilities.length > 0 && (
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500 mb-2 flex items-center gap-1.5">
                  <Warehouse className="w-3.5 h-3.5 text-[#14532D]" />
                  Storage Facilities
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-stone-700">
                  {storage.facilities.map((fac) => (
                    <div
                      key={fac}
                      className="px-3 py-2 bg-stone-50 border border-stone-200/80 rounded-lg"
                    >
                      {fac}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {storage.description && (
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500 mb-1.5">
                  Facility Description
                </h3>
                <p className="text-sm text-stone-700 leading-relaxed whitespace-pre-line">
                  {storage.description}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Modal Action Footer */}
        <div className="px-6 py-4 border-t border-stone-200 bg-stone-50 flex flex-wrap items-center gap-2.5">
          {onBook && (
            <button
              type="button"
              disabled={!canBook}
              onClick={() => {
                onClose();
                onBook(storage);
              }}
              className="flex-1 min-w-[150px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#14532D] hover:bg-[#0B2616] text-white text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:bg-stone-300 disabled:cursor-not-allowed"
            >
              <CalendarCheck className="w-4 h-4" />
              {storage.availableBags > 0 ? 'Book Storage' : 'Currently Full'}
            </button>
          )}
          {directionsUrl ? (
            <a
              href={directionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-white border border-[#14532D] text-[#14532D] hover:bg-[#F3F8F5] text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
            >
              <Navigation className="w-4 h-4" />
              Get Directions
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-2.5 bg-stone-200/80 text-stone-500 text-xs font-medium rounded-lg">
              <MapPin className="w-3.5 h-3.5" />
              Location Not Available
            </span>
          )}
          {onFocusMap && coordsValid && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onFocusMap(storage);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-white border border-stone-300 hover:bg-stone-100 text-stone-800 text-xs sm:text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <MapPin className="w-4 h-4" />
              View on Map
            </button>
          )}
          {onCalculate && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onCalculate(storage);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-white border border-stone-300 hover:bg-stone-100 text-stone-800 text-xs sm:text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Calculator className="w-4 h-4" />
              Estimate Rent
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
