import {
  AlertCircle,
  Clock,
  ExternalLink,
  Loader2,
  Map as MapIcon,
  MapPin,
  Navigation,
  PhoneCall,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { RESOURCE_TYPE_LABELS, UI_COPY } from '../i18n/translations';
import type { EmergencyResource, Language, ResourceType } from '../types';
import { apiFetch, buildOsmDirectionsUrl } from '../utils/api';
import { EmergencyMap } from './EmergencyMap';

interface ResourceFinderViewProps {
  language: Language;
  locationConsent: boolean;
  onRequestLocationConsent: () => Promise<boolean>;
}

const RESOURCE_TYPES: Array<'All' | ResourceType> = [
  'All',
  'Hospital',
  'Ambulance',
  'Fire Station',
  'Police Station',
  'Blood Bank',
  'Disaster Relief Center',
];

export function ResourceFinderView({
  language,
  locationConsent,
  onRequestLocationConsent,
}: ResourceFinderViewProps) {
  const t = UI_COPY[language];
  const [selectedType, setSelectedType] = useState<'All' | ResourceType>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [locationQuery, setLocationQuery] = useState('');
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [locationLabel, setLocationLabel] = useState<string | null>(null);

  const [resources, setResources] = useState<EmergencyResource[]>([]);
  const [loading, setLoading] = useState(true);
  const [locating, setLocating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showMap, setShowMap] = useState(true);
  const [focusedResource, setFocusedResource] = useState<EmergencyResource | null>(null);

  const fetchResources = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams();
      if (selectedType !== 'All') params.set('type', selectedType);
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      if (userLocation) {
        params.set('lat', String(userLocation.lat));
        params.set('lng', String(userLocation.lng));
      }
      const data = await apiFetch<{ resources: EmergencyResource[] }>(`/api/resources?${params.toString()}`);
      setResources(data.resources);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load emergency resources.');
    } finally {
      setLoading(false);
    }
  }, [selectedType, searchQuery, userLocation]);

  useEffect(() => {
    void fetchResources();
  }, [fetchResources]);

  const handleUseMyLocation = async () => {
    setErrorMsg(null);
    const granted = locationConsent || (await onRequestLocationConsent());
    if (!granted) return;

    if (!navigator.geolocation) {
      setErrorMsg('Browser geolocation is unavailable.');
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setUserLocation({ lat, lng });
        try {
          const geo = await apiFetch<{ displayName: string }>(
            `/api/reverse-geocode?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`
          );
          setLocationLabel(geo.displayName);
        } catch {
          setLocationLabel(`${lat.toFixed(4)}, ${lng.toFixed(4)}`);
        } finally {
          setLocating(false);
        }
      },
      (err) => {
        setLocating(false);
        setErrorMsg(`Location permission failed: ${err.message}`);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleGeocodeLocation = async (e: FormEvent) => {
    e.preventDefault();
    if (locationQuery.trim().length < 2) return;
    setLocating(true);
    setErrorMsg(null);
    try {
      const geo = await apiFetch<{ latitude: number; longitude: number; displayName: string }>(
        `/api/geocode?q=${encodeURIComponent(locationQuery.trim())}`
      );
      setUserLocation({ lat: geo.latitude, lng: geo.longitude });
      setLocationLabel(geo.displayName);
      setShowMap(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not find that location.');
    } finally {
      setLocating(false);
    }
  };

  const verifiedList = resources.filter((r) => r.verified);
  const unverifiedList = resources.filter((r) => !r.verified);

  const renderResourceCard = (res: EmergencyResource) => (
    <div
      key={res.id}
      className={`border rounded-xl p-5 flex flex-col justify-between gap-4 transition-colors ${
        focusedResource?.id === res.id ? 'border-red-500 bg-red-50/20' : 'border-slate-200 bg-white'
      }`}
    >
      <div className="space-y-2">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-slate-600">{RESOURCE_TYPE_LABELS[res.type][language]}</span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span className="text-slate-600">{res.city}</span>
              {typeof res.distanceKm === 'number' && (
                <>
                  <span aria-hidden="true" className="text-slate-400">·</span>
                  <span className="font-mono font-semibold text-red-600 tabular-nums">{res.distanceKm} km</span>
                </>
              )}
            </div>
            <h3 className="text-base font-bold text-slate-900">{res.name}</h3>
          </div>

          <span
            className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
              res.verified ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {res.verified ? <ShieldCheck className="w-4 h-4" /> : <ShieldAlert className="w-4 h-4" />}
            <span>{res.verified ? 'Verified' : 'Unverified'}</span>
          </span>
        </div>

        <p className="text-sm text-slate-700">{res.address}</p>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            <span>{res.operating_hours}</span>
          </span>
          {res.emergency_phone && (
            <span className="font-semibold text-red-700">Emergency Line: {res.emergency_phone}</span>
          )}
        </div>

        {res.notes && <p className="text-xs text-slate-500 pt-1">{res.notes}</p>}
      </div>

      <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-slate-100">
        <a
          href={`tel:${res.phone}`}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold whitespace-nowrap"
        >
          <PhoneCall className="w-3.5 h-3.5" />
          <span>{res.phone}</span>
        </a>

        <a
          href={buildOsmDirectionsUrl(res.latitude, res.longitude, userLocation?.lat, userLocation?.lng)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0A1628] hover:bg-[#132644] text-white text-xs font-semibold whitespace-nowrap"
        >
          <Navigation className="w-3.5 h-3.5" />
          <span>{t.getDirections}</span>
          <ExternalLink className="w-3 h-3 opacity-80" />
        </a>

        <button
          type="button"
          onClick={() => {
            setShowMap(true);
            setFocusedResource(res);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-medium cursor-pointer whitespace-nowrap"
        >
          <MapPin className="w-3.5 h-3.5 text-red-600" />
          <span>Show on Map</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">{t.resourcesTitle}</h1>
          <p className="text-sm sm:text-base text-slate-300">{t.resourcesSubtitle}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowMap((prev) => !prev)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <MapIcon className="w-4 h-4 text-red-600" />
            <span>{showMap ? 'Hide Map' : 'Show Map'}</span>
          </button>
          <button
            type="button"
            onClick={() => void fetchResources()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#162C4E] hover:bg-[#1E3963] border border-slate-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>{t.refresh}</span>
          </button>
        </div>
      </div>

      {/* Filter & Location Controls */}
      <div className="bg-white text-slate-900 rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchResourcesPlaceholder}
              aria-label={t.searchResourcesPlaceholder}
              className="w-full rounded-xl border border-slate-300 pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-600"
            />
          </div>

          <form onSubmit={handleGeocodeLocation} className="lg:col-span-5 flex items-center gap-2">
            <input
              type="text"
              value={locationQuery}
              onChange={(e) => setLocationQuery(e.target.value)}
              placeholder="Center map on city or area (e.g. Madurai, Chennai)..."
              className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-600"
            />
            <button
              type="submit"
              disabled={locating}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0A1628] hover:bg-[#132644] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Locate</span>
            </button>
          </form>

          <div className="lg:col-span-2">
            <button
              type="button"
              onClick={handleUseMyLocation}
              disabled={locating}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              {locating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MapPin className="w-3.5 h-3.5" />}
              <span>{t.useMyLocation}</span>
            </button>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {RESOURCE_TYPES.map((type) => {
            const active = selectedType === type;
            const label = type === 'All' ? (language === 'ta' ? 'அனைத்தும்' : 'All Services') : RESOURCE_TYPE_LABELS[type][language];
            return (
              <button
                key={type}
                type="button"
                onClick={() => setSelectedType(type)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active ? 'bg-[#0A1628] text-white' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {locationLabel && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2">
            <span>Sorted by distance from: <strong>{locationLabel}</strong></span>
            <button
              type="button"
              onClick={() => {
                setUserLocation(null);
                setLocationLabel(null);
              }}
              className="text-emerald-900 underline font-semibold cursor-pointer"
            >
              Clear location
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* Interactive Map */}
      {showMap && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <EmergencyMap
            resources={resources}
            userLocation={userLocation}
            focusedResource={focusedResource}
            onSelectResource={(res) => setFocusedResource(res)}
          />
        </div>
      )}

      {/* Verified Resources Section */}
      <section className="bg-white text-slate-900 rounded-2xl border border-slate-200 p-6 space-y-5">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-700" />
            <h2 className="text-xl font-bold text-slate-900">{t.verifiedSectionTitle}</h2>
          </div>
          <span className="text-xs font-mono tabular-nums font-semibold text-slate-600">
            {verifiedList.length} facilities
          </span>
        </div>

        {loading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-slate-600 text-sm">
            <Loader2 className="w-5 h-5 animate-spin text-red-600" />
            <span>Loading verified emergency resources...</span>
          </div>
        ) : verifiedList.length === 0 ? (
          <p className="py-6 text-sm text-slate-600">No verified facilities match your current filter.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">{verifiedList.map(renderResourceCard)}</div>
        )}
      </section>

      {/* Unverified / Community Resources Section (Clearly Separated) */}
      <section className="bg-white text-slate-900 rounded-2xl border border-slate-200 p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="w-5 h-5 text-amber-600" />
              <h2 className="text-xl font-bold text-slate-900">{t.unverifiedSectionTitle}</h2>
            </div>
            <p className="text-xs text-slate-600">
              Community-submitted listings awaiting official municipal verification. Confirm availability by phone before traveling.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums font-semibold text-slate-600">
            {unverifiedList.length} listings
          </span>
        </div>

        {!loading && unverifiedList.length === 0 ? (
          <p className="py-4 text-sm text-slate-600">No unverified listings match your current filter.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">{unverifiedList.map(renderResourceCard)}</div>
        )}
      </section>
    </div>
  );
}
