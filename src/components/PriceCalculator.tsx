import React, { useEffect, useState } from 'react';
import { AlertCircle, Calculator } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { calculatePriceBreakdown, type ChilliStorage } from '../types';

interface PriceCalculatorProps {
  selectedStorage?: ChilliStorage | null;
  availableStorages?: ChilliStorage[];
  onApplyToBooking?: (bags: number, days: number, total: number, storage: ChilliStorage) => void;
}

export const PriceCalculator: React.FC<PriceCalculatorProps> = ({
  selectedStorage = null,
  availableStorages = [],
  onApplyToBooking,
}) => {
  const { t } = useApp();
  const [chosenId, setChosenId] = useState<string>(selectedStorage?.id ?? '');
  const [bags, setBags] = useState<number>(55);
  const [days, setDays] = useState<number>(30);
  const [dailyRate, setDailyRate] = useState<number>(selectedStorage?.dailyPricePerBag ?? 5);
  const [loadingCharge, setLoadingCharge] = useState<number>(selectedStorage?.loadingCharges ?? 0);
  const [unloadingCharge, setUnloadingCharge] = useState<number>(selectedStorage?.unloadingCharges ?? 0);
  const [additionalCharge, setAdditionalCharge] = useState<number>(selectedStorage?.additionalCharges ?? 0);
  const [applyError, setApplyError] = useState<string | null>(null);

  useEffect(() => {
    if (selectedStorage) {
      setChosenId(selectedStorage.id);
      setDailyRate(selectedStorage.dailyPricePerBag);
      setLoadingCharge(selectedStorage.loadingCharges);
      setUnloadingCharge(selectedStorage.unloadingCharges);
      setAdditionalCharge(selectedStorage.additionalCharges);
      setApplyError(null);
    }
  }, [selectedStorage]);

  const activeStorage: ChilliStorage | null =
    availableStorages.find((s) => s.id === chosenId) ??
    (selectedStorage && (!chosenId || selectedStorage.id === chosenId) ? selectedStorage : null);

  const handleSelectFacility = (id: string) => {
    setChosenId(id);
    setApplyError(null);
    const found = availableStorages.find((s) => s.id === id);
    if (found) {
      setDailyRate(found.dailyPricePerBag);
      setLoadingCharge(found.loadingCharges);
      setUnloadingCharge(found.unloadingCharges);
      setAdditionalCharge(found.additionalCharges);
    }
  };

  const breakdown = calculatePriceBreakdown({
    bags,
    days,
    dailyPricePerBag: dailyRate,
    loadingCharges: loadingCharge,
    unloadingCharges: unloadingCharge,
    additionalCharges: additionalCharge,
  });

  const isSampleMode = !activeStorage;

  const handleApplyClick = () => {
    if (!onApplyToBooking) return;
    if (!activeStorage) {
      setApplyError('Please select a verified storage facility from the dropdown above before creating a booking request.');
      return;
    }
    if (activeStorage.availableBags <= 0) {
      setApplyError(`${activeStorage.storageName} is currently full (0 bags available). Choose another facility.`);
      return;
    }
    const safeBags = Math.floor(bags);
    const safeDays = Math.floor(days);
    if (safeBags < 1) {
      setApplyError('Enter at least 1 chilli bag to submit a booking request.');
      return;
    }
    if (safeDays < 1) {
      setApplyError('Enter at least 1 storage day.');
      return;
    }
    if (safeBags > activeStorage.availableBags) {
      setApplyError(
        `Only ${activeStorage.availableBags.toLocaleString('en-IN')} bags are available at ${activeStorage.storageName}. Reduce your bag count or choose another facility.`
      );
      return;
    }
    setApplyError(null);
    onApplyToBooking(safeBags, safeDays, breakdown.finalEstimatedAmount, activeStorage);
  };

  return (
    <div className="bg-white border border-stone-200 rounded-xl p-6">
      <div className="flex items-start justify-between gap-4 pb-5 border-b border-stone-100">
        <div>
          <h3 className="font-display text-lg font-semibold text-[#0B2616] flex items-center gap-2">
            <Calculator className="w-5 h-5 text-[#14532D]" />
            {t.calculator.title}
          </h3>
          <p className="text-xs text-stone-500 mt-1">{t.calculator.subtitle}</p>
        </div>
        {isSampleMode ? (
          <span className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-md whitespace-nowrap">
            Sample Inputs Active
          </span>
        ) : (
          <span className="text-xs font-medium text-[#14532D] bg-[#F3F8F5] border border-[#14532D]/20 px-2.5 py-1 rounded-md whitespace-nowrap">
            {activeStorage.availableBags.toLocaleString('en-IN')} bags available
          </span>
        )}
      </div>

      {availableStorages.length > 0 && (
        <div className="mt-4">
          <label className="block text-xs font-medium text-stone-600 mb-1">
            Select Verified Storage Facility {onApplyToBooking ? '(Required for Booking)' : '(Optional)'}
          </label>
          <select
            value={chosenId}
            onChange={(e) => handleSelectFacility(e.target.value)}
            className="w-full px-3 py-2.5 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#14532D]/30"
          >
            <option value="">Custom / Sample Rate Calculation</option>
            {availableStorages.map((s) => (
              <option key={s.id} value={s.id}>
                {s.storageName} — {s.district} (₹{s.dailyPricePerBag}/bag/day · {s.availableBags} available)
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-5">
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">{t.calculator.bagsLabel}</label>
            <input
              type="number"
              min={1}
              max={100000}
              value={bags}
              onChange={(e) => {
                setBags(Math.max(0, Number(e.target.value)));
                setApplyError(null);
              }}
              className="w-full px-3 py-2.5 text-sm font-mono tabular-nums border border-stone-300 rounded-lg focus:outline-none focus:border-[#14532D]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">{t.calculator.daysLabel}</label>
            <input
              type="number"
              min={1}
              max={1095}
              value={days}
              onChange={(e) => {
                setDays(Math.max(0, Number(e.target.value)));
                setApplyError(null);
              }}
              className="w-full px-3 py-2.5 text-sm font-mono tabular-nums border border-stone-300 rounded-lg focus:outline-none focus:border-[#14532D]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">{t.calculator.dailyRateLabel}</label>
            <input
              type="number"
              min={0}
              step={0.5}
              value={dailyRate}
              onChange={(e) => setDailyRate(Math.max(0, Number(e.target.value)))}
              className="w-full px-3 py-2.5 text-sm font-mono tabular-nums border border-stone-300 rounded-lg focus:outline-none focus:border-[#14532D]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">{t.calculator.loadingLabel}</label>
            <input
              type="number"
              min={0}
              value={loadingCharge}
              onChange={(e) => setLoadingCharge(Math.max(0, Number(e.target.value)))}
              className="w-full px-3 py-2.5 text-sm font-mono tabular-nums border border-stone-300 rounded-lg focus:outline-none focus:border-[#14532D]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">{t.calculator.unloadingLabel}</label>
            <input
              type="number"
              min={0}
              value={unloadingCharge}
              onChange={(e) => setUnloadingCharge(Math.max(0, Number(e.target.value)))}
              className="w-full px-3 py-2.5 text-sm font-mono tabular-nums border border-stone-300 rounded-lg focus:outline-none focus:border-[#14532D]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">{t.calculator.additionalLabel}</label>
            <input
              type="number"
              min={0}
              value={additionalCharge}
              onChange={(e) => setAdditionalCharge(Math.max(0, Number(e.target.value)))}
              className="w-full px-3 py-2.5 text-sm font-mono tabular-nums border border-stone-300 rounded-lg focus:outline-none focus:border-[#14532D]"
            />
          </div>
        </div>

        {/* Formula & Totals Output */}
        <div className="lg:col-span-5 bg-[#F3F8F5] border border-[#14532D]/15 rounded-xl p-5 flex flex-col justify-between">
          <div className="space-y-2.5 text-sm">
            <div className="flex justify-between text-stone-600">
              <span>{t.calculator.dailyTotal}</span>
              <span className="font-mono tabular-nums font-medium text-stone-900">
                ₹{breakdown.dailyRentTotal.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex justify-between text-stone-600">
              <span>{t.calculator.monthlyEst}</span>
              <span className="font-mono tabular-nums font-medium text-stone-900">
                ₹{breakdown.monthlyEstimate.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="pt-2 border-t border-stone-200/80 flex justify-between text-stone-700">
              <span>
                {t.calculator.rentSubtotal} ({bags} × ₹{dailyRate} × {days}d)
              </span>
              <span className="font-mono tabular-nums font-semibold text-stone-900">
                ₹{breakdown.totalRent.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex justify-between text-stone-600">
              <span>{t.calculator.loadingTotal}</span>
              <span className="font-mono tabular-nums">₹{breakdown.loadingTotal.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between text-stone-600">
              <span>{t.calculator.unloadingTotal}</span>
              <span className="font-mono tabular-nums">₹{breakdown.unloadingTotal.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between text-stone-600">
              <span>{t.calculator.additionalLabel}</span>
              <span className="font-mono tabular-nums">₹{breakdown.additionalTotal.toLocaleString('en-IN')}</span>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-[#14532D]/20">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-semibold text-[#14532D]">{t.calculator.finalTotal}</span>
              <span className="font-mono tabular-nums text-2xl font-bold text-[#0B2616]">
                ₹{breakdown.finalEstimatedAmount.toLocaleString('en-IN')}
              </span>
            </div>
            {applyError && (
              <div className="mt-3 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                <span>{applyError}</span>
              </div>
            )}
            {onApplyToBooking && (
              <button
                type="button"
                onClick={handleApplyClick}
                className="w-full mt-4 px-4 py-2.5 bg-[#14532D] hover:bg-[#0B2616] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Use Estimate for Booking Request
              </button>
            )}
          </div>
        </div>
      </div>

      <p className="mt-4 text-xs text-stone-500 font-mono">{t.calculator.sampleNotice}</p>
    </div>
  );
};
