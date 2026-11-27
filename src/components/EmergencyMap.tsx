import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import type { EmergencyResource } from '../types';
import { buildOsmDirectionsUrl } from '../utils/api';

interface EmergencyMapProps {
  resources: EmergencyResource[];
  userLocation: { lat: number; lng: number } | null;
  focusedResource: EmergencyResource | null;
  onSelectResource: (resource: EmergencyResource) => void;
}

function createPinIcon(variant: 'verified' | 'unverified' | 'user'): L.DivIcon {
  const bg = variant === 'user' ? '#DC2626' : variant === 'verified' ? '#0F1E36' : '#D97706';
  const ring = variant === 'user' ? '#FEE2E2' : variant === 'verified' ? '#E2E8F0' : '#FEF3C7';
  const label = variant === 'user' ? 'YOU' : variant === 'verified' ? '✓' : '!';

  return L.divIcon({
    className: 'custom-emergency-pin',
    html: `<div style="width:28px;height:28px;border-radius:9999px;background:${bg};border:3px solid ${ring};color:#ffffff;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 10px rgba(10,22,40,0.45);">${label}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
  });
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function EmergencyMap({
  resources,
  userLocation,
  focusedResource,
  onSelectResource,
}: EmergencyMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCenter: [number, number] = userLocation
      ? [userLocation.lat, userLocation.lng]
      : resources.length > 0
      ? [resources[0].latitude, resources[0].longitude]
      : [13.0827, 80.2707];

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: 12,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (userLocation) {
      const userMarker = L.marker([userLocation.lat, userLocation.lng], {
        icon: createPinIcon('user'),
      });
      userMarker.bindPopup(
        `<div style="font-family:sans-serif;min-width:150px;"><strong style="color:#0F172A;">Your Shared Location</strong><br/><span style="font-size:12px;color:#475569;">${userLocation.lat.toFixed(
          4
        )}, ${userLocation.lng.toFixed(4)}</span></div>`
      );
      userMarker.addTo(group);
    }

    const boundsPoints: Array<[number, number]> = [];
    if (userLocation) boundsPoints.push([userLocation.lat, userLocation.lng]);

    for (const resItem of resources) {
      boundsPoints.push([resItem.latitude, resItem.longitude]);
      const marker = L.marker([resItem.latitude, resItem.longitude], {
        icon: createPinIcon(resItem.verified ? 'verified' : 'unverified'),
      });

      const directionsUrl = buildOsmDirectionsUrl(
        resItem.latitude,
        resItem.longitude,
        userLocation?.lat,
        userLocation?.lng
      );

      const badgeText = resItem.verified ? 'Verified Facility' : 'Unverified Community Listing';
      const badgeColor = resItem.verified ? '#065F46' : '#B45309';

      marker.bindPopup(
        `<div style="font-family:sans-serif;min-width:200px;line-height:1.4;">
          <div style="font-size:11px;font-weight:700;color:${badgeColor};margin-bottom:3px;">${badgeText}</div>
          <div style="font-size:14px;font-weight:700;color:#0F172A;margin-bottom:4px;">${escapeHtml(resItem.name)}</div>
          <div style="font-size:12px;color:#475569;margin-bottom:4px;">${escapeHtml(resItem.type)} &middot; ${escapeHtml(
          resItem.city
        )}</div>
          <div style="font-size:12px;color:#334155;margin-bottom:6px;">${escapeHtml(resItem.address)}</div>
          <div style="font-size:12px;font-weight:600;color:#0F172A;margin-bottom:8px;">Tel: ${escapeHtml(resItem.phone)}</div>
          <a href="${directionsUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:5px 10px;background:#DC2626;color:#fff;font-size:12px;font-weight:600;border-radius:6px;text-decoration:none;">Open Directions</a>
        </div>`
      );

      marker.on('click', () => {
        onSelectResource(resItem);
      });

      marker.addTo(group);

      if (focusedResource && focusedResource.id === resItem.id) {
        marker.openPopup();
      }
    }

    if (focusedResource) {
      map.setView([focusedResource.latitude, focusedResource.longitude], 15, { animate: true });
    } else if (userLocation) {
      map.setView([userLocation.lat, userLocation.lng], 13, { animate: true });
    } else if (boundsPoints.length > 1) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [36, 36], maxZoom: 13 });
    } else if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 13);
    }
  }, [resources, userLocation, focusedResource, onSelectResource]);

  return (
    <div className="relative w-full h-[380px] lg:h-[460px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
      <div ref={containerRef} className="w-full h-full" aria-label="Interactive Emergency Resources Map" />
      <div className="absolute bottom-3 left-3 z-[400] bg-white/95 backdrop-blur-sm border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-700 flex flex-wrap items-center gap-3 shadow-sm">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <span className="w-2.5 h-2.5 rounded-full bg-[#0F1E36] inline-block" />
          Verified
        </span>
        <span className="inline-flex items-center gap-1.5 font-medium">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-600 inline-block" />
          Unverified
        </span>
        {userLocation && (
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block" />
            Your Location
          </span>
        )}
      </div>
    </div>
  );
}
