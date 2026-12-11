import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Crosshair, ExternalLink, MapPin, Navigation, Search, X } from 'lucide-react';
import { AP_CENTER } from '../data/apLocations';
import { useApp } from '../contexts/AppContext';
import {
  computeAvailabilityStatus,
  getGoogleMapsDirectionsUrl,
  hasValidCoordinates,
  type ChilliStorage,
} from '../types';

const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

interface RouteSummary {
  distanceKm: string;
  durationMins: number;
}

interface MapsPolylineLike {
  getMap: () => unknown;
  setMap: (map: unknown) => void;
  setOptions: (options: { strokeColor: string; strokeWeight: number; strokeOpacity: number }) => void;
}

interface ComputedRouteLike {
  createPolylines: () => MapsPolylineLike[];
  viewport?: unknown;
  distanceMeters?: number;
  durationMillis?: number;
}

interface ComputeRoutesResponseLike {
  routes?: ComputedRouteLike[];
}

interface RoutesLibraryLike {
  Route: {
    computeRoutes: (request: {
      origin: { lat: number; lng: number };
      destination: { lat: number; lng: number };
      travelMode: string;
      fields: string[];
    }) => Promise<ComputeRoutesResponseLike>;
  };
}

interface PlacePredictionPlaceLike {
  fetchFields: (opts: { fields: string[] }) => Promise<unknown>;
  location?: { lat: (() => number) | number; lng: (() => number) | number };
  formattedAddress?: string;
  displayName?: string;
  viewport?: unknown;
  id?: string;
}

interface AutocompleteSuggestionLike {
  placePrediction?: {
    placeId?: string;
    text: { text: string };
    toPlace: () => PlacePredictionPlaceLike;
  };
}

interface PlacesLibraryLike {
  AutocompleteSessionToken: new () => unknown;
  AutocompleteSuggestion: {
    fetchAutocompleteSuggestions: (request: {
      input: string;
      sessionToken: unknown;
      includedRegionCodes: string[];
      locationBias: { center: { lat: number; lng: number }; radius: number };
    }) => Promise<{ suggestions?: AutocompleteSuggestionLike[] }>;
  };
}

interface StorageMapViewProps {
  storages: ChilliStorage[];
  selectedStorageId?: string | null;
  onSelectStorage?: (storage: ChilliStorage) => void;
  farmerLocation?: { lat: number; lng: number } | null;
  onFarmerLocationDetected?: (loc: { lat: number; lng: number }) => void;
  heightClass?: string;
  pickerMode?: boolean;
  pickedCoords?: { lat: number; lng: number } | null;
  onPickCoords?: (coords: { lat: number; lng: number; formattedAddress?: string; placeId?: string; pincode?: string }) => void;
}

function getPinColors(storage: ChilliStorage) {
  const status = computeAvailabilityStatus(storage);
  switch (status) {
    case 'available':
      return { bg: '#15803D', border: '#0B2616', glyph: '#FFFFFF', label: 'Available' };
    case 'limited':
      return { bg: '#D97706', border: '#78350F', glyph: '#FFFFFF', label: 'Limited' };
    case 'full':
      return { bg: '#DC2626', border: '#7F1D1D', glyph: '#FFFFFF', label: 'Full' };
    default:
      return { bg: '#6B7280', border: '#374151', glyph: '#FFFFFF', label: 'Unverified' };
  }
}

const StorageMarkerItem: React.FC<{
  storage: ChilliStorage;
  isSelected: boolean;
  onSelect: () => void;
  onRequestRoute?: () => void;
  hasFarmerOrigin: boolean;
}> = ({ storage, isSelected, onSelect, onRequestRoute, hasFarmerOrigin }) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  if (!hasValidCoordinates(storage)) return null;
  const colors = getPinColors(storage);
  const directionsUrl = getGoogleMapsDirectionsUrl(storage.latitude, storage.longitude);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: storage.latitude, lng: storage.longitude }}
        onClick={onSelect}
        title={`${storage.storageName} (${colors.label}: ${storage.availableBags} bags)`}
      >
        <Pin
          background={colors.bg}
          borderColor={colors.border}
          glyphColor={colors.glyph}
          scale={isSelected ? 1.25 : 1.0}
        />
      </AdvancedMarker>
      {isSelected && marker && (
        <InfoWindow anchor={marker} maxWidth={280} onCloseClick={onSelect}>
          <div className="p-1 text-stone-900">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-xs font-semibold text-[#14532D]">{storage.storageType}</span>
              <span className="text-xs font-medium text-stone-600">{colors.label}</span>
            </div>
            <h4 className="font-semibold text-sm leading-snug mb-1">{storage.storageName}</h4>
            <p className="text-xs text-stone-600 mb-2">
              {storage.village}, {storage.mandal}, {storage.district}
            </p>
            <div className="grid grid-cols-2 gap-1.5 text-xs bg-stone-50 p-2 rounded border border-stone-200 mb-2">
              <div>
                <span className="text-stone-500 block">Available</span>
                <span className="font-mono tabular-nums font-semibold text-[#14532D]">
                  {storage.availableBags.toLocaleString('en-IN')} bags
                </span>
              </div>
              <div>
                <span className="text-stone-500 block">Daily Rent</span>
                <span className="font-mono tabular-nums font-semibold">₹{storage.dailyPricePerBag}/bag</span>
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <a
                href={directionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-[#14532D] text-white text-xs font-semibold rounded-md hover:bg-[#0B2616]"
              >
                <Navigation className="w-3.5 h-3.5" />
                Get Directions
                <ExternalLink className="w-3 h-3" />
              </a>
              {hasFarmerOrigin && onRequestRoute && (
                <button
                  type="button"
                  onClick={onRequestRoute}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-stone-100 text-stone-800 text-xs font-semibold rounded-md hover:bg-stone-200 cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  Show Driving Route on Map
                </button>
              )}
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

// Modern Routes API renderer via useMapsLibrary('routes') — Zero Legacy DirectionsService
const RoutePolylineLayer: React.FC<{
  origin: { lat: number; lng: number } | null;
  destination: { lat: number; lng: number } | null;
  onSummary: (summary: RouteSummary | null) => void;
  onError: (msg: string | null) => void;
}> = ({ origin, destination, onSummary, onError }) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes') as RoutesLibraryLike | null;
  const polylinesRef = useRef<MapsPolylineLike[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: Promise<ComputeRoutesResponseLike> } | null>(null);
  const onSummaryRef = useRef(onSummary);
  const onErrorRef = useRef(onError);
  const originRef = useRef(origin);
  const destinationRef = useRef(destination);

  useEffect(() => {
    onSummaryRef.current = onSummary;
    onErrorRef.current = onError;
    originRef.current = origin;
    destinationRef.current = destination;
  });

  const originKey = origin ? `${origin.lat.toFixed(5)},${origin.lng.toFixed(5)}` : '';
  const destKey = destination ? `${destination.lat.toFixed(5)},${destination.lng.toFixed(5)}` : '';

  useEffect(() => {
    if (!originKey || !destKey) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      onSummaryRef.current(null);
      onErrorRef.current(null);
      return;
    }

    if (!routesLib || !map || !originRef.current || !destinationRef.current) return;

    const requestKey = `${originKey}->${destKey}`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    let activePromise: Promise<ComputeRoutesResponseLike>;

    if (inFlightRef.current?.key === requestKey) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      activePromise = routesLib.Route.computeRoutes({
        origin: originRef.current,
        destination: destinationRef.current,
        travelMode: 'DRIVING',
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      });
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    activePromise
      .then(({ routes }: ComputeRoutesResponseLike) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) inFlightRef.current = null;
        lastFetchedKeyRef.current = requestKey;
        if (!routes || routes.length === 0) {
          onSummaryRef.current(null);
          onErrorRef.current('No driving route found between these coordinates.');
          return;
        }
        const primary = routes[0];
        const lines = primary.createPolylines();
        lines.forEach((line: MapsPolylineLike) => {
          line.setOptions({ strokeColor: '#14532D', strokeWeight: 5, strokeOpacity: 0.9 });
          line.setMap(map);
        });
        polylinesRef.current = lines;
        if (primary.viewport) {
          (map as unknown as { fitBounds: (bounds: unknown) => void }).fitBounds(primary.viewport);
        }
        onErrorRef.current(null);
        onSummaryRef.current({
          distanceKm: ((primary.distanceMeters ?? 0) / 1000).toFixed(1),
          durationMins: Math.max(1, Math.round((primary.durationMillis ?? 0) / 60000)),
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) inFlightRef.current = null;
        lastFetchedKeyRef.current = requestKey;
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT') || msg.includes('429')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        onErrorRef.current('Unable to compute driving route right now.');
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originKey, destKey]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
};

// Modern Places API (New) Autocomplete using AutocompleteSuggestion + SessionToken
const PlacesSearchControl: React.FC<{
  onPlaceFound: (info: { lat: number; lng: number; address: string; placeId: string }) => void;
}> = ({ onPlaceFound }) => {
  const map = useMap();
  const placesLib = useMapsLibrary('places') as PlacesLibraryLike | null;
  const [queryText, setQueryText] = useState('');
  const [suggestions, setSuggestions] = useState<AutocompleteSuggestionLike[]>([]);
  const [loading, setLoading] = useState(false);
  const sessionTokenRef = useRef<unknown | null>(null);
  const lastKeyRef = useRef<string | null>(null);

  useEffect(() => {
    const trimmed = queryText.trim();
    if (!placesLib || trimmed.length < 3) {
      setSuggestions([]);
      setLoading(false);
      return;
    }
    if (lastKeyRef.current === trimmed) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      lastKeyRef.current = trimmed;
      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }
      setLoading(true);
      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        sessionToken: sessionTokenRef.current,
        includedRegionCodes: ['in'],
        locationBias: {
          center: AP_CENTER,
          radius: 50000,
        },
      })
        .then((res: { suggestions?: AutocompleteSuggestionLike[] }) => {
          if (cancelled) return;
          setSuggestions(res.suggestions ?? []);
          setLoading(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          setSuggestions([]);
          setLoading(false);
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT') || msg.includes('429')) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
        });
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [placesLib, queryText]);

  const handleSelectSuggestion = useCallback(
    async (suggestion: AutocompleteSuggestionLike) => {
      if (!placesLib || !suggestion.placePrediction) return;
      try {
        const place = suggestion.placePrediction.toPlace();
        await place.fetchFields({ fields: ['location', 'formattedAddress', 'displayName', 'viewport'] });
        const loc = place.location;
        if (loc) {
          const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
          const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
          if (map) {
            if (place.viewport) {
              (map as unknown as { fitBounds: (bounds: unknown) => void }).fitBounds(place.viewport);
            } else {
              map.panTo({ lat, lng });
              map.setZoom(13);
            }
          }
          onPlaceFound({
            lat,
            lng,
            address: place.formattedAddress || place.displayName || queryText,
            placeId: place.id || '',
          });
        }
        setQueryText(place.formattedAddress || place.displayName || '');
        setSuggestions([]);
        sessionTokenRef.current = null;
        lastKeyRef.current = null;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        console.error('Place fetchFields error:', err);
      }
    },
    [placesLib, map, onPlaceFound, queryText]
  );

  return (
    <div className="relative w-full max-w-md">
      <div className="relative">
        <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={queryText}
          onChange={(e) => setQueryText(e.target.value)}
          placeholder="Search AP village, mandal, or cold storage address..."
          className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-white border border-stone-300 rounded-lg shadow-sm focus:outline-none focus:border-[#14532D]"
        />
        {queryText && (
          <button
            type="button"
            onClick={() => {
              setQueryText('');
              setSuggestions([]);
              lastKeyRef.current = null;
            }}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {(suggestions.length > 0 || loading) && (
        <div className="absolute left-0 right-0 mt-1 bg-white border border-stone-200 rounded-lg shadow-lg z-30 max-h-56 overflow-y-auto">
          {loading && <div className="px-3 py-2 text-xs text-stone-500">Searching Andhra Pradesh locations...</div>}
          {suggestions.map((sug, idx) => {
            const pred = sug.placePrediction;
            if (!pred) return null;
            return (
              <button
                key={pred.placeId || idx}
                type="button"
                onClick={() => void handleSelectSuggestion(sug)}
                className="w-full text-left px-3 py-2 text-xs hover:bg-[#F3F8F5] border-b border-stone-100 last:border-b-0 flex items-start gap-2 cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5 text-[#14532D] shrink-0 mt-0.5" />
                <span className="text-stone-800">{pred.text.text}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const StorageMapView: React.FC<StorageMapViewProps> = ({
  storages,
  selectedStorageId,
  onSelectStorage,
  farmerLocation,
  onFarmerLocationDetected,
  heightClass = 'h-[460px]',
  pickerMode = false,
  pickedCoords = null,
  onPickCoords,
}) => {
  const { language } = useApp();
  const [activeId, setActiveId] = useState<string | null>(selectedStorageId ?? null);
  const [routeTarget, setRouteTarget] = useState<{ lat: number; lng: number } | null>(null);
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoStatus, setGeoStatus] = useState<string | null>(null);

  useEffect(() => {
    if (selectedStorageId !== undefined) {
      setActiveId(selectedStorageId);
    }
  }, [selectedStorageId]);

  const handleDetectFarmerLocation = () => {
    if (!navigator.geolocation) {
      setGeoStatus('Geolocation is not supported by this browser.');
      return;
    }
    setLocating(true);
    setGeoStatus(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        onFarmerLocationDetected?.(loc);
        setLocating(false);
      },
      (err) => {
        setGeoStatus(`Location access denied or unavailable (${err.message}).`);
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleReverseGeocodePick = async (lat: number, lng: number) => {
    onPickCoords?.({ lat, lng });
    try {
      const res = await fetch('/api/maps/geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lat, lng }),
      });
      if (res.status === 429) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        return;
      }
      if (res.ok) {
        const data = (await res.json()) as {
          formattedAddress?: string;
          placeId?: string;
          pincode?: string;
        };
        onPickCoords?.({
          lat,
          lng,
          formattedAddress: data.formattedAddress,
          placeId: data.placeId,
          pincode: data.pincode,
        });
      }
    } catch {
      // keep raw clicked coordinates
    }
  };

  if (!MAPS_API_KEY) {
    return (
      <div className="bg-stone-50 border border-stone-200 rounded-xl p-8 text-center">
        <MapPin className="w-8 h-8 text-stone-400 mx-auto mb-2" />
        <p className="text-sm font-medium text-stone-700">Google Maps API key is not configured.</p>
        <p className="text-xs text-stone-500 mt-1">
          Configure VITE_GOOGLE_MAPS_API_KEY in Settings &gt; Secrets to load live Andhra Pradesh maps.
        </p>
      </div>
    );
  }

  return (
    <APIProvider apiKey={MAPS_API_KEY} libraries={['marker', 'places', 'routes']} language={language} region="IN">
      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        {/* Map Toolbar */}
        <div className="p-3.5 border-b border-stone-200 bg-stone-50/70 flex flex-wrap items-center justify-between gap-3">
          <PlacesSearchControl
            onPlaceFound={(info) => {
              if (pickerMode) {
                onPickCoords?.({
                  lat: info.lat,
                  lng: info.lng,
                  formattedAddress: info.address,
                  placeId: info.placeId,
                });
              } else {
                onFarmerLocationDetected?.({ lat: info.lat, lng: info.lng });
              }
            }}
          />

          <div className="flex flex-wrap items-center gap-2">
            {!pickerMode && onFarmerLocationDetected && (
              <button
                type="button"
                onClick={handleDetectFarmerLocation}
                disabled={locating}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#14532D] bg-white border border-[#14532D]/30 hover:bg-[#F3F8F5] rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <Crosshair className="w-3.5 h-3.5" />
                {locating ? 'Locating...' : 'Use My Location'}
              </button>
            )}

            {routeSummary && (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-[#14532D] text-white text-xs font-mono tabular-nums rounded-lg">
                <span>
                  {routeSummary.distanceKm} km · ~{routeSummary.durationMins} min
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setRouteTarget(null);
                    setRouteSummary(null);
                  }}
                  aria-label="Clear route"
                  className="hover:opacity-80"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {(geoStatus || routeError) && (
          <div className="px-4 py-2 bg-amber-50 border-b border-amber-200 text-xs text-amber-900">
            {geoStatus || routeError}
          </div>
        )}

        {/* Map Canvas with Explicit Height (CF2) */}
        <div className={`w-full ${heightClass} relative`}>
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={pickedCoords ?? farmerLocation ?? AP_CENTER}
            defaultZoom={pickerMode && pickedCoords ? 13 : 7}
            gestureHandling="greedy"
            streetViewControl={false}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            onClick={(ev) => {
              if (pickerMode && ev.detail.latLng) {
                void handleReverseGeocodePick(ev.detail.latLng.lat, ev.detail.latLng.lng);
              }
            }}
          >
            {storages.map((st) => (
              <StorageMarkerItem
                key={st.id}
                storage={st}
                isSelected={activeId === st.id}
                hasFarmerOrigin={Boolean(farmerLocation)}
                onSelect={() => {
                  const next = activeId === st.id ? null : st.id;
                  setActiveId(next);
                  if (next) onSelectStorage?.(st);
                }}
                onRequestRoute={() => {
                  if (hasValidCoordinates(st)) {
                    setRouteTarget({ lat: st.latitude, lng: st.longitude });
                  }
                }}
              />
            ))}

            {farmerLocation && (
              <AdvancedMarker position={farmerLocation} title="Your Location">
                <Pin background="#1D4ED8" borderColor="#1E3A8A" glyphColor="#FFFFFF" scale={1.1} />
              </AdvancedMarker>
            )}

            {pickerMode && pickedCoords && (
              <AdvancedMarker position={pickedCoords} title="Selected Facility GPS Pin">
                <Pin background="#B91C1C" borderColor="#7F1D1D" glyphColor="#FFFFFF" scale={1.2} />
              </AdvancedMarker>
            )}

            <RoutePolylineLayer
              origin={farmerLocation ?? null}
              destination={routeTarget}
              onSummary={setRouteSummary}
              onError={setRouteError}
            />
          </GoogleMap>
        </div>

        {/* Availability Legend (explicit text + color for accessibility) */}
        <div className="px-4 py-2.5 bg-white border-t border-stone-200 flex flex-wrap items-center justify-between gap-3 text-xs text-stone-600">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#15803D]" /> Green: Available
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#D97706]" /> Yellow: Limited
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#DC2626]" /> Red: Full
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#6B7280]" /> Grey: Unverified
            </span>
          </div>
          {pickerMode && (
            <span className="text-stone-500">Click anywhere on the map or search above to pin verified GPS coordinates.</span>
          )}
        </div>
      </div>
    </APIProvider>
  );
};
