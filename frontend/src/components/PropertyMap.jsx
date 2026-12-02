import React, { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useNavigate } from 'react-router-dom';
import { MapPin } from 'lucide-react';

const DEFAULT_CENTER = [20.5937, 78.9629]; // India centroid fallback

export function PropertyMap({ properties = [], heightClass = 'h-[440px]', singlePropertyMode = false }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);
  const navigate = useNavigate();

  const mappedProperties = useMemo(
    () =>
      properties.filter(
        (p) =>
          p?.location_coordinates &&
          typeof p.location_coordinates.lat === 'number' &&
          typeof p.location_coordinates.lng === 'number',
      ),
    [properties],
  );

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: DEFAULT_CENTER,
      zoom: 5,
      scrollWheelZoom: false,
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

    if (mappedProperties.length === 0) {
      map.setView(DEFAULT_CENTER, 5);
      return;
    }

    const bounds = [];

    mappedProperties.forEach((prop) => {
      const { lat, lng } = prop.location_coordinates;
      bounds.push([lat, lng]);

      const formattedRent = new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 0,
      }).format(prop.rent_amount);

      const pinIcon = L.divIcon({
        className: 'renttrust-map-pin',
        html: `<div style="background:#133A2E;color:#FAF9F6;border:2px solid #E6D5B4;border-radius:9999px;padding:4px 10px;font-size:11px;font-weight:700;white-space:nowrap;box-shadow:0 4px 10px rgba(0,0,0,0.2);">${formattedRent}</div>`,
        iconSize: [90, 28],
        iconAnchor: [45, 14],
      });

      const marker = L.marker([lat, lng], { icon: pinIcon });

      const popupEl = document.createElement('div');
      popupEl.style.minWidth = '190px';
      popupEl.innerHTML = `
        <div style="font-family:Inter,sans-serif;">
          <p style="margin:0;font-weight:700;font-size:13px;color:#1C2421;">${prop.title.replace(/</g, '&lt;')}</p>
          <p style="margin:3px 0 6px;font-size:11px;color:#525D59;">${prop.locality.replace(/</g, '&lt;')}, ${prop.city.replace(/</g, '&lt;')}</p>
          <p style="margin:0 0 8px;font-weight:700;font-size:13px;color:#133A2E;">${formattedRent}/mo</p>
        </div>
      `;

      if (!singlePropertyMode) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = 'View Property →';
        btn.style.cssText =
          'background:#133A2E;color:#fff;border:none;border-radius:6px;padding:5px 10px;font-size:11px;font-weight:600;cursor:pointer;width:100%;';
        btn.onclick = () => navigate(`/properties/${prop.property_id}`);
        popupEl.appendChild(btn);
      }

      marker.bindPopup(popupEl);
      marker.addTo(group);
    });

    if (bounds.length === 1) {
      map.setView(bounds[0], 14);
    } else {
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });
    }
  }, [mappedProperties, navigate, singlePropertyMode]);

  return (
    <div className="overflow-hidden rounded-2xl border border-[#DCE2DC] bg-white">
      <div className="flex items-center justify-between border-b border-[#ECEFED] bg-[#FAF9F6] px-4 py-2.5 text-xs text-[#525D59]">
        <span className="inline-flex items-center gap-1.5 font-medium text-[#1C2421]">
          <MapPin className="h-3.5 w-3.5 text-[#236B62]" />
          OpenStreetMap Discovery
        </span>
        <span>
          {mappedProperties.length} of {properties.length} listing
          {properties.length === 1 ? '' : 's'} with owner-provided coordinates
        </span>
      </div>

      {mappedProperties.length === 0 ? (
        <div className="flex h-64 flex-col items-center justify-center px-6 text-center text-sm text-[#525D59]">
          <MapPin className="h-6 w-6 text-[#8A9490] mb-2" />
          <p className="font-medium text-[#1C2421]">No map coordinates available for these results</p>
          <p className="mt-1 text-xs max-w-md">
            RentTrust displays pins only when owners provide valid property coordinates rather than
            guessing locations.
          </p>
        </div>
      ) : (
        <div ref={containerRef} className={`w-full ${heightClass} z-0`} />
      )}
    </div>
  );
}

