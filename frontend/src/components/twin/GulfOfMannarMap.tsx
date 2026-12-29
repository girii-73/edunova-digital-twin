import React, { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { GeographicalRegion, MonitoringStation } from '../../types/abyss';
import { TwinLayers } from '../../store/useAbyssStore';

interface Props {
  stations: MonitoringStation[];
  regions: GeographicalRegion[];
  selectedStationId: number | null;
  onSelectStation: (id: number) => void;
  layers: TwinLayers;
  overrideDoMgL?: number;
  overrideAlgalUgL?: number;
}

function riskColor(doVal: number): string {
  if (doVal < 2.0) return '#FF626D';
  if (doVal < 3.0) return '#F5B94C';
  if (doVal < 5.0) return '#4DA8FF';
  return '#42D6A4';
}

export const GulfOfMannarMap: React.FC<Props> = ({
  stations,
  regions,
  selectedStationId,
  onSelectStation,
  layers,
  overrideDoMgL,
  overrideAlgalUgL,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    // Dark marine CARTO style with graceful offline fallback background
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: {
        version: 8,
        sources: {
          'carto-dark': {
            type: 'raster',
            tiles: ['https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png'],
            tileSize: 256,
            attribution: '&copy; OpenStreetMap &copy; CARTO',
          },
        },
        layers: [
          {
            id: 'background',
            type: 'background',
            paint: { 'background-color': '#04121d' },
          },
          {
            id: 'carto-dark-layer',
            type: 'raster',
            source: 'carto-dark',
            paint: { 'raster-opacity': 0.85, 'raster-brightness-max': 0.72 },
          },
        ],
      },
      center: [78.88, 9.08],
      zoom: 8.6,
      minZoom: 6.5,
      maxZoom: 13.5,
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'top-right');
    map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-right');

    map.on('load', () => {
      // Marine Protected Area & Reef Zones GeoJSON
      const regionFeatures = regions
        .filter((r) => r.boundary_geojson)
        .map((r) => ({
          type: 'Feature' as const,
          properties: { name: r.name, protected: r.is_protected },
          geometry: r.boundary_geojson,
        }));

      map.addSource('regions', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: regionFeatures },
      });

      map.addLayer({
        id: 'regions-fill',
        type: 'fill',
        source: 'regions',
        paint: {
          'fill-color': ['case', ['get', 'protected'], '#36E5D0', '#4DA8FF'],
          'fill-opacity': 0.08,
        },
      });
      map.addLayer({
        id: 'regions-outline',
        type: 'line',
        source: 'regions',
        paint: {
          'line-color': ['case', ['get', 'protected'], '#36E5D0', '#4DA8FF'],
          'line-width': 1.4,
          'line-dasharray': [3, 2],
          'line-opacity': 0.55,
        },
      });

      // Dynamic station GeoJSON for DO heatmap & bloom circles
      map.addSource('stations-geo', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });

      map.addLayer({
        id: 'do-risk-circles',
        type: 'circle',
        source: 'stations-geo',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 7, 24, 10, 58],
          'circle-color': ['get', 'color'],
          'circle-opacity': 0.24,
          'circle-blur': 0.75,
        },
      });

      map.addLayer({
        id: 'bloom-halo',
        type: 'circle',
        source: 'stations-geo',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 7, 14, 10, 34],
          'circle-color': '#55c97a',
          'circle-opacity': ['min', 0.45, ['/', ['get', 'chl'], 60]],
          'circle-blur': 0.65,
        },
      });

      // Current vector line segments
      const vectorFeatures = [
        [78.28, 8.75, 78.42, 8.81],
        [78.55, 8.95, 78.69, 9.01],
        [78.80, 9.13, 78.93, 9.17],
        [79.05, 9.21, 79.18, 9.22],
        [79.22, 9.25, 79.35, 9.21],
      ].map(([x1, y1, x2, y2]) => ({
        type: 'Feature' as const,
        properties: {},
        geometry: { type: 'LineString' as const, coordinates: [[x1, y1], [x2, y2]] },
      }));
      map.addSource('currents', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: vectorFeatures },
      });
      map.addLayer({
        id: 'currents-line',
        type: 'line',
        source: 'currents',
        paint: {
          'line-color': '#4DA8FF',
          'line-width': 2,
          'line-opacity': 0.65,
          'line-dasharray': [2, 2],
        },
      });
    });

    mapRef.current = map;
    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, [regions]);

  // Synchronize layer visibility, heatmap & clickable markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const sync = () => {
      const src = map.getSource('stations-geo') as maplibregl.GeoJSONSource | undefined;
      if (src) {
        src.setData({
          type: 'FeatureCollection',
          features: stations.map((st) => {
            const doVal = overrideDoMgL ?? st.latest_reading?.dissolved_oxygen ?? 5.5;
            const chl = overrideAlgalUgL ?? st.latest_reading?.chlorophyll_ug_l ?? 4.0;
            return {
              type: 'Feature',
              properties: { color: riskColor(doVal), chl, doVal },
              geometry: { type: 'Point', coordinates: [st.longitude, st.latitude] },
            };
          }),
        });
      }
      if (map.getLayer('do-risk-circles')) {
        map.setLayoutProperty('do-risk-circles', 'visibility', layers.dissolvedOxygen || layers.riskZones ? 'visible' : 'none');
      }
      if (map.getLayer('bloom-halo')) {
        map.setLayoutProperty('bloom-halo', 'visibility', layers.algalBlooms || layers.chlorophyll ? 'visible' : 'none');
      }
      if (map.getLayer('currents-line')) {
        map.setLayoutProperty('currents-line', 'visibility', layers.oceanCurrents ? 'visible' : 'none');
      }
    };

    if (map.isStyleLoaded()) sync();
    else map.once('load', sync);

    // Refresh HTML station markers
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    if (layers.monitoringStations) {
      stations.forEach((st) => {
        const doVal = overrideDoMgL ?? st.latest_reading?.dissolved_oxygen ?? 5.5;
        const c = riskColor(doVal);
        const isSel = st.id === selectedStationId;

        const el = document.createElement('button');
        el.type = 'button';
        el.style.cssText = `
          width: ${isSel ? 20 : 14}px;
          height: ${isSel ? 20 : 14}px;
          border-radius: 9999px;
          background: ${c};
          border: 2px solid ${isSel ? '#F1F7FA' : '#030B12'};
          box-shadow: 0 0 ${isSel ? 16 : 8}px ${c};
          cursor: pointer;
          transition: transform 0.15s ease;
        `;
        el.title = `${st.name} (${st.station_code}) — DO: ${doVal.toFixed(2)} mg/L`;
        el.onclick = () => {
          onSelectStation(st.id);
          map.flyTo({ center: [st.longitude, st.latitude], zoom: Math.max(map.getZoom(), 9.4), duration: 750 });
        };

        const popup = new maplibregl.Popup({ offset: 12, closeButton: false }).setHTML(`
          <div style="min-width:170px">
            <div style="font-weight:600;font-size:13px;color:#F1F7FA">${st.name}</div>
            <div style="font-size:11px;color:#ABC0CD;margin-bottom:6px">${st.locality} · ${st.latitude.toFixed(3)}°N, ${st.longitude.toFixed(3)}°E</div>
            <div style="font-family:'IBM Plex Mono',monospace;font-size:12px;color:${c}">DO: ${doVal.toFixed(2)} mg/L</div>
          </div>
        `);

        const marker = new maplibregl.Marker({ element: el })
          .setLngLat([st.longitude, st.latitude])
          .setPopup(popup)
          .addTo(map);
        markersRef.current.push(marker);
      });
    }
  }, [stations, selectedStationId, layers, overrideDoMgL, overrideAlgalUgL, onSelectStation]);

  return (
    <div className="relative h-full w-full bg-[#04121d]">
      <div ref={containerRef} className="h-full w-full" />
      {/* Compact Map Legend */}
      <div className="pointer-events-none absolute bottom-10 left-3 rounded-lg border border-[#1B3543] bg-[#030B12]/90 px-3 py-2 text-[11px] text-[#ABC0CD]">
        <div className="mb-1 font-mono text-[10px] uppercase tracking-wider text-[#F1F7FA]">
          Gulf of Mannar DO Scale
        </div>
        <div className="flex flex-wrap gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-[#42D6A4]" />&gt;5</span>
          <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-[#4DA8FF]" />3–5</span>
          <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-[#F5B94C]" />2–3</span>
          <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-[#FF626D]" />&lt;2 mg/L</span>
        </div>
      </div>
    </div>
  );
};
