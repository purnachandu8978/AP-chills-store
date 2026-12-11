import React, { useMemo } from 'react';
import { useApp } from '../contexts/AppContext';

interface LocationSelectorProps {
  district: string;
  mandal: string;
  village: string;
  pincode?: string;
  onChange: (next: { district: string; mandal: string; village: string; pincode: string }) => void;
  allowAll?: boolean;
  showPincode?: boolean;
  compact?: boolean;
}

export const LocationSelector: React.FC<LocationSelectorProps> = ({
  district,
  mandal,
  village,
  pincode = '',
  onChange,
  allowAll = false,
  showPincode = false,
  compact = false,
}) => {
  const { districts, language } = useApp();

  const selectedDistrict = useMemo(
    () => districts.find((d) => d.name === district),
    [districts, district]
  );

  const selectedMandal = useMemo(
    () => selectedDistrict?.mandals.find((m) => m.name === mandal),
    [selectedDistrict, mandal]
  );

  const handleDistrictChange = (nextDistrict: string) => {
    onChange({ district: nextDistrict, mandal: '', village: '', pincode: '' });
  };

  const handleMandalChange = (nextMandal: string) => {
    onChange({ district, mandal: nextMandal, village: '', pincode: '' });
  };

  const handleVillageChange = (nextVillage: string) => {
    const found = selectedMandal?.villages.find((v) => v.name.toLowerCase() === nextVillage.toLowerCase());
    onChange({
      district,
      mandal,
      village: nextVillage,
      pincode: found ? found.pincode : pincode,
    });
  };

  const gridCols = showPincode
    ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
    : 'grid-cols-1 sm:grid-cols-3';

  const inputClass =
    'w-full px-3 py-2.5 text-sm bg-white border border-stone-300 rounded-lg text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#14532D]/30 focus:border-[#14532D] transition-colors';

  return (
    <div className={`grid ${gridCols} ${compact ? 'gap-2.5' : 'gap-4'}`}>
      <div>
        <label className="block text-xs font-medium text-stone-600 mb-1">
          {language === 'te' ? 'జిల్లా (District — 26 AP)' : 'District (All 26 AP Districts)'}
        </label>
        <select
          value={district}
          onChange={(e) => handleDistrictChange(e.target.value)}
          className={inputClass}
        >
          <option value="">{allowAll ? (language === 'te' ? 'అన్ని 26 జిల్లాలు' : 'All 26 AP Districts') : 'Select District'}</option>
          {districts.map((d) => (
            <option key={d.code} value={d.name}>
              {language === 'te' ? `${d.nameTe} (${d.name})` : d.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-xs font-medium text-stone-600 mb-1">
          {language === 'te' ? 'మండలం (Mandal)' : 'Mandal'}
        </label>
        <input
          type="text"
          list={`mandals-${district || 'all'}`}
          value={mandal}
          onChange={(e) => handleMandalChange(e.target.value)}
          disabled={!district && !allowAll}
          placeholder={district ? 'Select or type Mandal' : 'Select District first'}
          className={`${inputClass} disabled:bg-stone-100 disabled:text-stone-400`}
        />
        <datalist id={`mandals-${district || 'all'}`}>
          {(selectedDistrict?.mandals ?? []).map((m) => (
            <option key={m.name} value={m.name} />
          ))}
        </datalist>
      </div>

      <div>
        <label className="block text-xs font-medium text-stone-600 mb-1">
          {language === 'te' ? 'గ్రామం (Village)' : 'Village'}
        </label>
        <input
          type="text"
          list={`villages-${district}-${mandal}`}
          value={village}
          onChange={(e) => handleVillageChange(e.target.value)}
          disabled={!mandal && !allowAll}
          placeholder={mandal ? 'Select or type Village' : 'Select Mandal first'}
          className={`${inputClass} disabled:bg-stone-100 disabled:text-stone-400`}
        />
        <datalist id={`villages-${district}-${mandal}`}>
          {(selectedMandal?.villages ?? []).map((v) => (
            <option key={v.name} value={v.name}>
              {v.pincode ? `${v.name} (${v.pincode})` : v.name}
            </option>
          ))}
        </datalist>
      </div>

      {showPincode && (
        <div>
          <label className="block text-xs font-medium text-stone-600 mb-1">
            {language === 'te' ? 'పిన్ కోడ్ (PIN Code)' : 'PIN Code'}
          </label>
          <input
            type="text"
            maxLength={6}
            value={pincode}
            onChange={(e) =>
              onChange({
                district,
                mandal,
                village,
                pincode: e.target.value.replace(/[^0-9]/g, '').slice(0, 6),
              })
            }
            placeholder="e.g. 522017"
            className={`${inputClass} font-mono tabular-nums`}
          />
        </div>
      )}
    </div>
  );
};
