import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ImageOff, Warehouse } from 'lucide-react';

interface StorageGalleryProps {
  imageUrls: string[];
  altTitle: string;
  heightClass?: string;
  showThumbnails?: boolean;
  overlayBottom?: React.ReactNode;
  onImageClick?: () => void;
}

export const StorageGallery: React.FC<StorageGalleryProps> = ({
  imageUrls,
  altTitle,
  heightClass = 'h-48',
  showThumbnails = true,
  overlayBottom,
  onImageClick,
}) => {
  const validUrls = imageUrls.filter((u) => typeof u === 'string' && u.trim().length > 0);
  const [activeIndex, setActiveIndex] = useState(0);
  const [loadingMap, setLoadingMap] = useState<Record<string, boolean>>({});
  const [errorMap, setErrorMap] = useState<Record<string, boolean>>({});

  const urlsSignature = validUrls.join('|');
  useEffect(() => {
    setActiveIndex(0);
  }, [urlsSignature]);

  const safeIndex = validUrls.length > 0 ? Math.min(activeIndex, validUrls.length - 1) : 0;
  const activeUrl = validUrls[safeIndex];
  const isCurrentBroken = activeUrl ? Boolean(errorMap[activeUrl]) : false;
  const isCurrentLoading = activeUrl ? loadingMap[activeUrl] !== false && !isCurrentBroken : false;

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (validUrls.length <= 1) return;
    setActiveIndex((prev) => (prev === 0 ? validUrls.length - 1 : prev - 1));
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (validUrls.length <= 1) return;
    setActiveIndex((prev) => (prev === validUrls.length - 1 ? 0 : prev + 1));
  };

  return (
    <div className="w-full">
      <div
        className={`relative ${heightClass} bg-stone-100 overflow-hidden select-none ${
          onImageClick ? 'cursor-pointer' : ''
        }`}
        onClick={onImageClick}
      >
        {validUrls.length === 0 ? (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-stone-100 to-stone-200/80 text-stone-500 px-4 text-center">
            <Warehouse className="w-8 h-8 text-stone-400 mb-1.5" />
            <span className="text-xs font-medium text-stone-600">No Facility Photo Uploaded</span>
            <span className="text-[11px] text-stone-500 mt-0.5">Owner has not added photos yet</span>
          </div>
        ) : isCurrentBroken ? (
          <div className="w-full h-full flex flex-col items-center justify-center bg-stone-100 text-stone-500 px-4 text-center">
            <ImageOff className="w-7 h-7 text-stone-400 mb-1.5" />
            <span className="text-xs font-medium text-stone-600">Photo Unavailable</span>
            <span className="text-[11px] text-stone-500 mt-0.5">Unable to load this facility image</span>
          </div>
        ) : (
          <>
            {isCurrentLoading && (
              <div className="absolute inset-0 bg-stone-200 animate-pulse flex items-center justify-center text-xs text-stone-500">
                Loading photo...
              </div>
            )}
            <img
              key={activeUrl}
              src={activeUrl}
              alt={`${altTitle} — Photo ${safeIndex + 1} of ${validUrls.length}`}
              referrerPolicy="no-referrer"
              loading="lazy"
              onLoad={() => setLoadingMap((prev) => ({ ...prev, [activeUrl]: false }))}
              onError={() => {
                setLoadingMap((prev) => ({ ...prev, [activeUrl]: false }));
                setErrorMap((prev) => ({ ...prev, [activeUrl]: true }));
              }}
              className={`w-full h-full object-cover transition-opacity duration-200 ${
                isCurrentLoading ? 'opacity-0' : 'opacity-100'
              }`}
            />
          </>
        )}

        {/* Photo counter & Prev/Next navigation */}
        {validUrls.length > 1 && (
          <>
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous storage photo"
              className="absolute left-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center transition-colors cursor-pointer z-10"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Next storage photo"
              className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center transition-colors cursor-pointer z-10"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded bg-black/65 text-white text-[11px] font-mono tabular-nums z-10">
              {safeIndex + 1} / {validUrls.length}
            </span>
          </>
        )}

        {overlayBottom && (
          <>
            <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/75 via-black/30 to-transparent pointer-events-none" />
            <div className="absolute bottom-2.5 left-3.5 right-3.5 z-10">{overlayBottom}</div>
          </>
        )}
      </div>

      {/* Thumbnail Strip */}
      {showThumbnails && validUrls.length > 1 && (
        <div className="flex items-center gap-1.5 px-3 py-2 bg-stone-50 border-t border-stone-200/80 overflow-x-auto">
          {validUrls.map((url, idx) => {
            const broken = Boolean(errorMap[url]);
            const isSelected = idx === safeIndex;
            return (
              <button
                key={`${url}_${idx}`}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveIndex(idx);
                }}
                aria-label={`View photo ${idx + 1}`}
                className={`relative w-12 h-9 rounded overflow-hidden shrink-0 border-2 transition-all cursor-pointer ${
                  isSelected
                    ? 'border-[#14532D] ring-1 ring-[#14532D]/40'
                    : 'border-transparent opacity-75 hover:opacity-100'
                }`}
              >
                {broken ? (
                  <div className="w-full h-full bg-stone-200 flex items-center justify-center">
                    <ImageOff className="w-3.5 h-3.5 text-stone-400" />
                  </div>
                ) : (
                  <img
                    src={url}
                    alt={`${altTitle} thumbnail ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    onError={() => setErrorMap((prev) => ({ ...prev, [url]: true }))}
                    className="w-full h-full object-cover"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
