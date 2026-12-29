import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Box,
  ChevronLeft,
  ChevronRight,
  Compass,
  FlaskConical,
  HelpCircle,
  Layers,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Sliders,
  Waves,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { OceanDigitalTwinScene } from '../components/three/OceanDigitalTwinScene';
import { GulfOfMannarMap } from '../components/twin/GulfOfMannarMap';
import { DataModeBadge, RiskBadge } from '../components/ui/MotionPrimitives';
import { api } from '../lib/api';
import { FALLBACK_STATIONS } from '../lib/fallbackData';
import { TwinLayers, useAbyssStore } from '../store/useAbyssStore';
import { GeographicalRegion, GraphicsQuality, StationTimelineResponse, TwinViewMode } from '../types/abyss';

const LAYER_META: { key: keyof TwinLayers; label: string; unit: string; help: string }[] = [
  { key: 'dissolvedOxygen', label: 'Dissolved Oxygen', unit: 'mg/L', help: 'Concentration of O₂ available for marine organisms.' },
  { key: 'temperature', label: 'Temperature', unit: '°C', help: 'Sea surface temperature controlling solubility & metabolism.' },
  { key: 'salinity', label: 'Salinity', unit: 'PSU', help: 'Dissolved salt content affecting density & gas saturation.' },
  { key: 'chlorophyll', label: 'Chlorophyll-a', unit: 'µg/L', help: 'Pigment proxy indicating phytoplankton & bloom biomass.' },
  { key: 'oceanCurrents', label: 'Ocean Currents', unit: 'm/s', help: 'Horizontal flow flushing reefs & replenishing oxygen.' },
  { key: 'algalBlooms', label: 'Algal Blooms', unit: 'µg/L', help: 'Visual surface concentration of elevated bloom patches.' },
  { key: 'riskZones', label: 'Risk Zones', unit: 'band', help: 'Highlights areas falling below 5, 3, or 2 mg/L DO.' },
  { key: 'monitoringStations', label: 'Monitoring Stations', unit: 'nodes', help: 'Gulf of Mannar buoys and subsurface sensor positions.' },
];

const TOUR_STEPS = [
  { title: '1. Select a monitoring station', body: 'Click any buoy on the 3D scene or Gulf of Mannar map (e.g., Shingle Island or Mandapam North).' },
  { title: '2. Explore environmental layers', body: 'Toggle dissolved oxygen, algal blooms, currents, and drag the depth slice slider on the left panel.' },
  { title: '3. Scrub the timeline', body: 'Use the bottom timeline to replay the past 24 hours and step through ML-forecasted +6h / +12h / +24h risk.' },
  { title: '4. Inspect forecasts', body: 'Review the plain-language projection in the right panel or open Predictions for model accuracy metrics.' },
  { title: '5. Run what-if simulations', body: 'Open Scenario Lab to test algal blooms, heatwaves, or circulation recovery inside this twin.' },
];

export const DigitalTwinPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const {
    stations, setStations,
    selectedStationId, selectStation,
    viewMode, setViewMode,
    depthSliceM, setDepthSliceM,
    graphicsQuality, setGraphicsQuality,
    layers, toggleLayer,
    timelineOffsetHours, setTimelineOffsetHours,
    isPlayingTimeline, setIsPlayingTimeline,
    playbackSpeed, setPlaybackSpeed,
    activeSimParams, activeSimOutput, setActiveSimulation,
    tourOpen, setTourOpen,
    setBackendOnline,
  } = useAbyssStore();

  const [regions, setRegions] = useState<GeographicalRegion[]>([]);
  const [leftOpen, setLeftOpen] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [stationDetail, setStationDetail] = useState<StationTimelineResponse | null>(null);
  const [tourIdx, setTourIdx] = useState(0);

  // Load stations & regions
  useEffect(() => {
    api.stations()
      .then((res) => {
        setStations(res);
        setBackendOnline(true);
        const paramStation = Number(searchParams.get('station'));
        if (paramStation && res.some((s) => s.id === paramStation)) {
          selectStation(paramStation);
        }
      })
      .catch(() => {
        setStations(FALLBACK_STATIONS);
        setBackendOnline(false);
      });
    api.regions().then(setRegions).catch(() => {});
  }, [setStations, setBackendOnline, searchParams, selectStation]);

  // Fetch station timeline & ML prediction whenever selection changes
  useEffect(() => {
    if (!selectedStationId) return;
    api.stationTimeline(selectedStationId, 24)
      .then(setStationDetail)
      .catch(() => setStationDetail(null));
  }, [selectedStationId]);

  // Timeline playback loop
  useEffect(() => {
    if (!isPlayingTimeline) return;
    const ms = Math.max(180, Math.round(700 / playbackSpeed));
    const timer = window.setInterval(() => {
      setTimelineOffsetHours(timelineOffsetHours >= 24 ? -24 : timelineOffsetHours + 1);
    }, ms);
    return () => window.clearInterval(timer);
  }, [isPlayingTimeline, playbackSpeed, timelineOffsetHours, setTimelineOffsetHours]);

  const activeStation = useMemo(
    () => stations.find((s) => s.id === selectedStationId) ?? stations[0] ?? null,
    [stations, selectedStationId]
  );

  // Resolve reading synchronized with bottom timeline offset
  const syncedPoint = useMemo(() => {
    if (!stationDetail?.timeline?.length) return null;
    let closest = stationDetail.timeline[0];
    let bestDiff = Math.abs(closest.offset_hours - timelineOffsetHours);
    for (const pt of stationDetail.timeline) {
      const diff = Math.abs(pt.offset_hours - timelineOffsetHours);
      if (diff < bestDiff) {
        bestDiff = diff;
        closest = pt;
      }
    }
    return closest;
  }, [stationDetail, timelineOffsetHours]);

  // If Scenario Lab simulation is active, override visual scene values from simulation hour
  const simSlice = useMemo(() => {
    if (!activeSimOutput) return null;
    const idx = Math.min(
      activeSimOutput.series.length - 1,
      Math.max(0, Math.round(Math.max(0, timelineOffsetHours)))
    );
    return activeSimOutput.series[idx];
  }, [activeSimOutput, timelineOffsetHours]);

  const displayDo = simSlice?.dissolved_oxygen ?? syncedPoint?.dissolved_oxygen ?? activeStation?.latest_reading?.dissolved_oxygen ?? null;
  const displayTemp = activeSimParams?.temperature_c ?? syncedPoint?.temperature_c ?? activeStation?.latest_reading?.temperature_c ?? null;
  const displaySal = activeSimParams?.salinity_psu ?? syncedPoint?.salinity_psu ?? activeStation?.latest_reading?.salinity_psu ?? null;
  const displayChl = activeSimParams?.algal_conc_ug_l ?? syncedPoint?.chlorophyll_ug_l ?? activeStation?.latest_reading?.chlorophyll_ug_l ?? null;
  const displayCurr = activeSimParams?.circulation_ms ?? syncedPoint?.current_speed_ms ?? activeStation?.latest_reading?.current_speed_ms ?? null;
  const displayPh = syncedPoint?.ph ?? activeStation?.latest_reading?.ph ?? null;
  const displayMode = activeSimOutput ? 'SIMULATED' : syncedPoint?.is_forecast ? 'MODELLED' : (activeStation?.latest_reading?.data_mode ?? 'SIMULATED');

  const sparklineData = useMemo(() => {
    if (activeSimOutput) {
      return activeSimOutput.series.slice(0, 25).map((pt) => ({
        label: `+${pt.step_hour}h`,
        do: pt.dissolved_oxygen,
      }));
    }
    return (stationDetail?.timeline || []).map((pt) => ({
      label: pt.offset_hours === 0 ? 'NOW' : `${pt.offset_hours > 0 ? '+' : ''}${pt.offset_hours}h`,
      do: pt.dissolved_oxygen,
    }));
  }, [activeSimOutput, stationDetail]);

  const computedSummary = useMemo(() => {
    if (activeSimOutput) return activeSimOutput.summary;
    if (stationDetail?.summary) return stationDetail.summary;
    if (displayDo !== null && displayDo < 2.0) return `Critical hypoxia (${displayDo.toFixed(2)} mg/L < 2.0 mg/L) at ${activeStation?.name}.`;
    if (displayDo !== null && displayDo < 3.0) return `Low oxygen warning (${displayDo.toFixed(2)} mg/L). Continue monitoring tidal mixing.`;
    return `Dissolved oxygen at ${activeStation?.name ?? 'selected station'} is currently ${displayDo?.toFixed(2) ?? '—'} mg/L.`;
  }, [activeSimOutput, stationDetail, displayDo, activeStation]);

  return (
    <div className="flex h-screen flex-col bg-[#030B12] pt-14 text-[#F1F7FA]">
      {/* Compact Workspace Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1B3543] bg-[#071722] px-3 py-2 sm:px-4">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setLeftOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1B3543] bg-[#0C202D] px-2.5 py-1.5 text-xs font-medium text-[#ABC0CD] hover:text-[#F1F7FA]"
          >
            <Layers className="h-3.5 w-3.5 text-[#36E5D0]" />
            <span className="hidden sm:inline">Layers</span>
            {leftOpen ? <ChevronLeft className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
          </button>

          {/* 3 Switchable View Modes */}
          <div className="inline-flex rounded-lg border border-[#1B3543] bg-[#030B12] p-0.5">
            {([
              { id: 'map', label: 'Map', icon: MapIcon },
              { id: '3d', label: '3D Twin', icon: Box },
              { id: 'underwater', label: 'Underwater', icon: Waves },
            ] as { id: TwinViewMode; label: string; icon: any }[]).map((m) => {
              const Icon = m.icon;
              const active = viewMode === m.id;
              return (
                <button
                  key={m.id}
                  onClick={() => setViewMode(m.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    active ? 'bg-[#0C202D] text-[#36E5D0]' : 'text-[#ABC0CD] hover:text-[#F1F7FA]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>

          <DataModeBadge mode={displayMode} />
          {activeSimOutput && (
            <button
              onClick={() => setActiveSimulation(null, null)}
              className="inline-flex items-center gap-1 rounded border border-[#F5B94C]/40 bg-[#F5B94C]/12 px-2 py-0.5 font-mono text-[11px] text-[#F5B94C] hover:bg-[#F5B94C]/20"
            >
              Scenario Override Active <X className="h-3 w-3" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Graphics Quality Selector */}
          <select
            aria-label="Graphics quality"
            value={graphicsQuality}
            onChange={(e) => setGraphicsQuality(e.target.value as GraphicsQuality)}
            className="hidden rounded-lg border border-[#1B3543] bg-[#030B12] px-2 py-1 text-xs text-[#ABC0CD] outline-none sm:block"
          >
            <option value="low">Low GPU</option>
            <option value="balanced">Balanced</option>
            <option value="high">High</option>
          </select>

          <button
            onClick={() => setResetSignal((n) => n + 1)}
            title="Reset camera view"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#1B3543] bg-[#030B12] text-[#ABC0CD] hover:text-[#F1F7FA]"
          >
            <Compass className="h-3.5 w-3.5" />
          </button>

          <button
            onClick={() => { setTourIdx(0); setTourOpen(true); }}
            title="Start guided tour"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#1B3543] bg-[#030B12] text-[#ABC0CD] hover:text-[#36E5D0]"
          >
            <HelpCircle className="h-3.5 w-3.5" />
          </button>

          <button
            onClick={() => setFullscreen((f) => !f)}
            title={fullscreen ? 'Exit fullscreen view' : 'Fullscreen ocean view'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#1B3543] bg-[#030B12] text-[#ABC0CD] hover:text-[#F1F7FA]"
          >
            {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Left Control Panel */}
        {!fullscreen && leftOpen && (
          <aside className="hidden w-64 shrink-0 overflow-y-auto border-r border-[#1B3543] bg-[#071722] p-4 lg:block">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-wider text-[#ABC0CD]">
                Environmental Layers
              </span>
              <Sliders className="h-3.5 w-3.5 text-[#36E5D0]" />
            </div>

            <div className="space-y-1.5">
              {LAYER_META.map((item) => {
                const enabled = layers[item.key];
                return (
                  <button
                    key={item.key}
                    onClick={() => toggleLayer(item.key)}
                    title={item.help}
                    className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                      enabled
                        ? 'border-[#36E5D0]/45 bg-[#0C202D] text-[#F1F7FA]'
                        : 'border-[#1B3543]/70 bg-[#030B12]/60 text-[#ABC0CD] hover:border-[#1B3543]'
                    }`}
                  >
                    <span>
                      {item.label}
                      <span className="ml-1.5 font-mono text-[10px] text-[#ABC0CD]/70">({item.unit})</span>
                    </span>
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${enabled ? 'bg-[#36E5D0]' : 'bg-[#1B3543]'}`}
                    />
                  </button>
                );
              })}
            </div>

            {/* Depth Slice Selector */}
            <div className="mt-6 border-t border-[#1B3543] pt-5">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="text-[#ABC0CD]">Depth Slice</span>
                <span className="tabular font-medium text-[#36E5D0]">{depthSliceM.toFixed(1)} m</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={10}
                step={0.5}
                value={depthSliceM}
                onChange={(e) => setDepthSliceM(Number(e.target.value))}
                className="abyss-slider"
              />
              <div className="mt-1.5 flex justify-between font-mono text-[10px] text-[#ABC0CD]/70">
                <span>Surface</span>
                <span>Reef Bed</span>
              </div>
            </div>

            {/* Station Quick Selector */}
            <div className="mt-6 border-t border-[#1B3543] pt-5">
              <div className="mb-2 font-mono text-[11px] uppercase tracking-wider text-[#ABC0CD]">
                Stations ({stations.length})
              </div>
              <div className="space-y-1">
                {stations.map((st) => {
                  const sel = st.id === activeStation?.id;
                  const dVal = st.latest_reading?.dissolved_oxygen;
                  return (
                    <button
                      key={st.id}
                      onClick={() => selectStation(st.id)}
                      className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs transition-colors ${
                        sel ? 'bg-[#0C202D] text-[#36E5D0]' : 'text-[#ABC0CD] hover:bg-[#0C202D]/50 hover:text-[#F1F7FA]'
                      }`}
                    >
                      <span className="truncate pr-2">{st.name}</span>
                      <span className="tabular shrink-0 text-[11px]">{dVal?.toFixed(1) ?? '—'}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>
        )}

        {/* Central Visualisation Canvas (~65-75% workspace) */}
        <main className="relative min-w-0 flex-1 bg-[#030B12]">
          {viewMode === 'map' ? (
            <GulfOfMannarMap
              stations={stations}
              regions={regions}
              selectedStationId={activeStation?.id ?? null}
              onSelectStation={selectStation}
              layers={layers}
              overrideDoMgL={simSlice?.dissolved_oxygen}
              overrideAlgalUgL={activeSimParams?.algal_conc_ug_l}
            />
          ) : (
            <OceanDigitalTwinScene
              stations={stations}
              selectedStationId={activeStation?.id ?? null}
              onSelectStation={selectStation}
              layers={layers}
              depthSliceM={depthSliceM}
              quality={graphicsQuality}
              underwaterMode={viewMode === 'underwater'}
              overrideDoMgL={simSlice?.dissolved_oxygen}
              overrideAlgalUgL={activeSimParams?.algal_conc_ug_l}
              overrideCurrentMs={activeSimParams?.circulation_ms}
              resetSignal={resetSignal}
            />
          )}

          {/* Subtle honesty overlay tag */}
          <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-2 rounded-md border border-[#1B3543] bg-[#030B12]/85 px-2.5 py-1 text-[11px] text-[#ABC0CD]">
            <span>{viewMode === 'map' ? 'Gulf of Mannar · Map' : viewMode === '3d' ? 'Illustrative Bathymetry Cutaway' : 'Underwater Optical View'}</span>
            {timelineOffsetHours > 0 && (
              <span className="rounded bg-[#4DA8FF]/20 px-1.5 py-0.5 font-mono text-[10px] text-[#4DA8FF]">
                FORECAST +{timelineOffsetHours}h
              </span>
            )}
          </div>

          {/* Optional Guided Tour Overlay */}
          {tourOpen && (
            <div className="absolute bottom-4 left-1/2 z-30 w-[92%] max-w-md -translate-x-1/2 rounded-xl border border-[#36E5D0]/45 bg-[#071722]/96 p-4 shadow-2xl">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-wider text-[#36E5D0]">
                    Guided Tour · Step {tourIdx + 1} of {TOUR_STEPS.length}
                  </div>
                  <h4 className="mt-1 font-heading text-base font-semibold text-[#F1F7FA]">
                    {TOUR_STEPS[tourIdx].title}
                  </h4>
                </div>
                <button onClick={() => setTourOpen(false)} className="text-[#ABC0CD] hover:text-[#F1F7FA]">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#ABC0CD]">{TOUR_STEPS[tourIdx].body}</p>
              <div className="mt-4 flex items-center justify-between">
                <button onClick={() => setTourOpen(false)} className="text-xs text-[#ABC0CD] hover:text-[#F1F7FA]">
                  Skip tour
                </button>
                <div className="flex gap-2">
                  {tourIdx > 0 && (
                    <button
                      onClick={() => setTourIdx((i) => i - 1)}
                      className="rounded border border-[#1B3543] px-3 py-1 text-xs text-[#F1F7FA]"
                    >
                      Back
                    </button>
                  )}
                  <button
                    onClick={() => (tourIdx < TOUR_STEPS.length - 1 ? setTourIdx((i) => i + 1) : setTourOpen(false))}
                    className="rounded bg-[#36E5D0] px-3 py-1 text-xs font-semibold text-[#030B12]"
                  >
                    {tourIdx < TOUR_STEPS.length - 1 ? 'Next' : 'Finish'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>

        {/* Right Environmental Information Panel */}
        {!fullscreen && activeStation && (
          <aside className="hidden w-80 shrink-0 overflow-y-auto border-l border-[#1B3543] bg-[#071722] p-4 md:block">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#36E5D0]">
                  {activeStation.station_code}
                </div>
                <h2 className="mt-0.5 font-heading text-lg font-semibold text-[#F1F7FA]">
                  {activeStation.name}
                </h2>
                <p className="text-xs text-[#ABC0CD]">
                  {activeStation.locality} · {activeStation.latitude.toFixed(3)}°N, {activeStation.longitude.toFixed(3)}°E
                </p>
              </div>
              <RiskBadge
                level={
                  displayDo !== null
                    ? displayDo < 2 ? 'CRITICAL' : displayDo < 3 ? 'WARNING' : displayDo < 5 ? 'WATCH' : 'NORMAL'
                    : 'NORMAL'
                }
                compact
              />
            </div>

            {/* Key Reading Grid */}
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              {[
                { label: 'Dissolved O₂', val: displayDo?.toFixed(2), unit: 'mg/L', accent: displayDo !== null && displayDo < 3 ? 'text-[#FF626D]' : 'text-[#36E5D0]' },
                { label: 'Temperature', val: displayTemp?.toFixed(1), unit: '°C', accent: 'text-[#F1F7FA]' },
                { label: 'Chlorophyll-a', val: displayChl?.toFixed(1), unit: 'µg/L', accent: (displayChl ?? 0) > 15 ? 'text-[#F5B94C]' : 'text-[#F1F7FA]' },
                { label: 'Current Speed', val: displayCurr?.toFixed(2), unit: 'm/s', accent: 'text-[#4DA8FF]' },
                { label: 'Salinity', val: displaySal?.toFixed(1), unit: 'PSU', accent: 'text-[#F1F7FA]' },
                { label: 'pH', val: displayPh?.toFixed(2), unit: 'pH', accent: 'text-[#F1F7FA]' },
              ].map((m) => (
                <div key={m.label} className="rounded-lg border border-[#1B3543] bg-[#0C202D]/80 p-2.5">
                  <div className="text-[11px] text-[#ABC0CD]">{m.label}</div>
                  <div className={`mt-1 tabular text-lg font-semibold ${m.accent}`}>
                    {m.val ?? '—'}{' '}
                    <span className="text-[10px] font-normal text-[#ABC0CD]">{m.unit}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Plain-language Summary */}
            <div className="mt-4 rounded-lg border border-[#1B3543] bg-[#030B12]/70 p-3">
              <div className="mb-1 font-mono text-[10px] uppercase tracking-wider text-[#36E5D0]">
                Summary
              </div>
              <p className="text-xs leading-relaxed text-[#F1F7FA]/90">{computedSummary}</p>
            </div>

            {/* Sparkline Trend */}
            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between text-[11px] text-[#ABC0CD]">
                <span>DO Trend (mg/L)</span>
                <span className="tabular text-[#FF626D]">Critical: 2.0</span>
              </div>
              <div className="h-32 w-full rounded-lg border border-[#1B3543] bg-[#030B12]/70 p-2">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={sparklineData}>
                    <XAxis dataKey="label" tick={{ fill: '#ABC0CD', fontSize: 10 }} interval="preserveStartEnd" />
                    <YAxis domain={[0, 8]} tick={{ fill: '#ABC0CD', fontSize: 10 }} width={24} />
                    <ReferenceLine y={2} stroke="#FF626D" strokeDasharray="3 3" />
                    <Tooltip
                      contentStyle={{ background: '#071722', border: '1px solid #1B3543', fontSize: 11, color: '#F1F7FA' }}
                    />
                    <Area type="monotone" dataKey="do" stroke="#36E5D0" fill="#36E5D0" fillOpacity={0.14} strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="mt-4 flex gap-2">
              <Link
                to="/predictions"
                className="flex-1 rounded-lg border border-[#1B3543] bg-[#0C202D] px-3 py-2 text-center text-xs font-medium text-[#F1F7FA] hover:border-[#36E5D0]/50"
              >
                Forecast Details
              </Link>
              <Link
                to="/scenario-lab"
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#36E5D0] px-3 py-2 text-xs font-semibold text-[#030B12] hover:opacity-90"
              >
                <FlaskConical className="h-3.5 w-3.5" /> Simulate
              </Link>
            </div>

            <div className="mt-4 border-t border-[#1B3543] pt-3 text-[11px] text-[#ABC0CD]/80">
              Source: <span className="text-[#F1F7FA]">{activeStation.latest_reading?.source_name ?? 'Local Replay'}</span>
              <br />
              Updated:{' '}
              <span className="tabular">
                {activeStation.latest_reading?.recorded_at
                  ? new Date(activeStation.latest_reading.recorded_at).toLocaleString()
                  : '—'}
              </span>
            </div>
          </aside>
        )}
      </div>

      {/* Bottom Synchronized Timeline */}
      <footer className="border-t border-[#1B3543] bg-[#071722] px-4 py-2.5">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setIsPlayingTimeline(!isPlayingTimeline)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#36E5D0] text-[#030B12] hover:opacity-90"
              aria-label={isPlayingTimeline ? 'Pause timeline' : 'Play timeline'}
            >
              {isPlayingTimeline ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            </button>
            <button
              onClick={() => { setIsPlayingTimeline(false); setTimelineOffsetHours(0); }}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#1B3543] bg-[#030B12] px-2.5 text-xs text-[#ABC0CD] hover:text-[#F1F7FA]"
              title="Return to present"
            >
              <RotateCcw className="h-3 w-3" /> Now
            </button>
            <button
              onClick={() => setPlaybackSpeed(playbackSpeed === 1 ? 2 : playbackSpeed === 2 ? 4 : 1)}
              className="rounded-lg border border-[#1B3543] bg-[#030B12] px-2 py-1 font-mono text-[11px] text-[#ABC0CD] hover:text-[#F1F7FA]"
            >
              {playbackSpeed}x
            </button>
          </div>

          <div className="flex min-w-[200px] flex-1 flex-col gap-1">
            <input
              type="range"
              min={-24}
              max={24}
              step={1}
              value={timelineOffsetHours}
              onChange={(e) => { setIsPlayingTimeline(false); setTimelineOffsetHours(Number(e.target.value)); }}
              className="abyss-slider"
              aria-label="Synchronized observation and forecast timeline"
            />
            <div className="flex justify-between font-mono text-[10px] text-[#ABC0CD]">
              <span>-24h History</span>
              <span className="text-[#36E5D0]">Present</span>
              <span>+6h</span>
              <span>+12h</span>
              <span className="text-[#4DA8FF]">+24h Forecast</span>
            </div>
          </div>

          <div className="tabular shrink-0 rounded-md border border-[#1B3543] bg-[#030B12] px-2.5 py-1 text-xs">
            {timelineOffsetHours === 0
              ? 'PRESENT (0h)'
              : timelineOffsetHours < 0
              ? `HISTORY (${timelineOffsetHours}h)`
              : `FORECAST (+${timelineOffsetHours}h)`}
          </div>
        </div>
      </footer>
    </div>
  );
};
