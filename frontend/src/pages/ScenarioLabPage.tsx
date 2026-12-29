import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  Download,
  FlaskConical,
  GitCompare,
  RotateCcw,
  Save,
} from 'lucide-react';
import { api } from '../lib/api';
import { FALLBACK_PRESETS, runLocalSimulationFallback } from '../lib/fallbackData';
import { DataModeBadge, RiskBadge } from '../components/ui/MotionPrimitives';
import { OceanDigitalTwinScene } from '../components/three/OceanDigitalTwinScene';
import { useAbyssStore } from '../store/useAbyssStore';
import { SimulationOutput, SimulationParams, SimulationPreset } from '../types/abyss';

const PARAM_CONTROLS: {
  key: keyof SimulationParams;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  hint: string;
}[] = [
  { key: 'temperature_c', label: 'Water Temperature', unit: '°C', min: 22, max: 36, step: 0.2, hint: 'Warmer water holds less O₂ & boosts respiration.' },
  { key: 'algal_conc_ug_l', label: 'Algal Concentration (Chl-a)', unit: 'µg/L', min: 1, max: 55, step: 0.5, hint: 'High biomass triggers nocturnal respiration & decay.' },
  { key: 'nutrient_index', label: 'Nutrient Availability', unit: 'idx', min: 0.05, max: 1.0, step: 0.05, hint: 'Normalized coastal eutrophication index (0–1).' },
  { key: 'salinity_psu', label: 'Salinity', unit: 'PSU', min: 25, max: 40, step: 0.2, hint: 'Influences Benson–Krause DO saturation limit.' },
  { key: 'circulation_ms', label: 'Water Circulation', unit: 'm/s', min: 0.02, max: 1.2, step: 0.02, hint: 'Lateral flushing replenishing oxygen from offshore.' },
  { key: 'wind_speed_ms', label: 'Wind Speed (10m)', unit: 'm/s', min: 0.5, max: 14, step: 0.2, hint: 'Drives atmospheric oxygen gas exchange.' },
  { key: 'initial_do_mg_l', label: 'Initial Dissolved Oxygen', unit: 'mg/L', min: 0.8, max: 9.0, step: 0.1, hint: 'Starting DO concentration at hour 0.' },
];

export const ScenarioLabPage: React.FC = () => {
  const { stations, setStations, layers, graphicsQuality, setActiveSimulation } = useAbyssStore();
  const [presets, setPresets] = useState<Record<string, SimulationPreset>>(FALLBACK_PRESETS);
  const [activePreset, setActivePreset] = useState<string>('severe_bloom');
  const [params, setParams] = useState<SimulationParams>(FALLBACK_PRESETS.severe_bloom.params);
  const [scenarioName, setScenarioName] = useState('Severe Algal Bloom');
  const [result, setResult] = useState<SimulationOutput | null>(null);
  const [baselineResult, setBaselineResult] = useState<SimulationOutput | null>(null);
  const [comparing, setComparing] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!stations.length) api.stations().then(setStations).catch(() => {});
    api.presets().then((res) => setPresets(res)).catch(() => {});
    // Compute initial baseline (normal) + severe bloom immediately
    const base = runLocalSimulationFallback(FALLBACK_PRESETS.normal.params);
    setBaselineResult(base);
    const mod = runLocalSimulationFallback(FALLBACK_PRESETS.severe_bloom.params);
    setResult(mod);
  }, [stations.length, setStations]);

  const executeRun = async (nextParams: SimulationParams, save = false) => {
    if (save) setSaving(true);
    setSaveNotice(null);
    try {
      const out = await api.runSimulation({
        ...nextParams,
        name: scenarioName || 'Custom Scenario',
        preset_key: activePreset,
        station_id: stations[0]?.id,
        save,
      });
      setResult(out);
      setActiveSimulation(nextParams, out);
      if (save) setSaveNotice(`Saved run ${out.saved_run_uid || ''} to database.`);
    } catch {
      const out = runLocalSimulationFallback(nextParams);
      setResult(out);
      setActiveSimulation(nextParams, out);
      if (save) setSaveNotice('Simulated locally (backend offline — start API to persist to DB).');
    } finally {
      if (save) setSaving(false);
    }
  };

  const applyPreset = (key: string) => {
    const pr = presets[key];
    if (!pr) return;
    setActivePreset(key);
    setScenarioName(pr.name);
    setParams({ ...pr.params });
    executeRun(pr.params, false);
  };

  const handleCompare = async () => {
    setComparing(true);
    try {
      const base = await api.runSimulation({ ...presets.normal.params, name: 'Normal Baseline', save: false });
      setBaselineResult(base);
    } catch {
      setBaselineResult(runLocalSimulationFallback(presets.normal.params));
    }
    await executeRun(params, false);
  };

  const handleExport = () => {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `abyss_scenario_${activePreset}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const chartSeries = useMemo(() => {
    if (!result) return [];
    return result.series.map((pt, i) => ({
      hour: `+${pt.step_hour}h`,
      modified: pt.dissolved_oxygen,
      baseline: baselineResult?.series[i]?.dissolved_oxygen ?? null,
      sat: pt.do_saturation,
    }));
  }, [result, baselineResult]);

  const minDelta = result && baselineResult ? result.min_do_mg_l - baselineResult.min_do_mg_l : null;

  return (
    <div className="min-h-screen bg-[#030B12] px-4 pb-16 pt-20 text-[#F1F7FA] sm:px-6">
      <div className="mx-auto max-w-[1500px] space-y-6">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.18em] text-[#36E5D0]">
                <FlaskConical className="h-3.5 w-3.5" /> Primary USP · Simulation Engine
              </span>
              <DataModeBadge mode="SIMULATED" />
            </div>
            <h1 className="mt-1.5 font-heading text-3xl font-bold sm:text-4xl">Scenario Lab</h1>
            <p className="mt-1 text-sm text-[#ABC0CD]">
              Interactive oxygen mass-balance simulator (independent from ML) evaluating hypothetical Gulf of Mannar interventions.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleCompare}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium ${
                comparing ? 'border-[#36E5D0]/50 bg-[#0C202D] text-[#36E5D0]' : 'border-[#1B3543] bg-[#071722] text-[#ABC0CD]'
              }`}
            >
              <GitCompare className="h-3.5 w-3.5" /> Compare Scenarios
            </button>
            <button
              onClick={() => executeRun(params, true)}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#1B3543] bg-[#071722] px-3 py-2 text-xs font-medium text-[#F1F7FA] hover:border-[#36E5D0]/50"
            >
              <Save className="h-3.5 w-3.5 text-[#36E5D0]" /> {saving ? 'Saving...' : 'Save Simulation'}
            </button>
            <button
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#1B3543] bg-[#071722] px-3 py-2 text-xs font-medium text-[#ABC0CD] hover:text-[#F1F7FA]"
            >
              <Download className="h-3.5 w-3.5" /> Export JSON
            </button>
          </div>
        </div>

        {/* 6 Preset Scenarios */}
        <div className="flex flex-wrap gap-2">
          {Object.entries(presets).map(([key, pr]) => (
            <button
              key={key}
              onClick={() => applyPreset(key)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                activePreset === key
                  ? 'border-[#36E5D0] bg-[#36E5D0]/15 text-[#36E5D0]'
                  : 'border-[#1B3543] bg-[#071722] text-[#ABC0CD] hover:text-[#F1F7FA]'
              }`}
            >
              {pr.name}
            </button>
          ))}
        </div>

        {saveNotice && (
          <div className="rounded-lg border border-[#42D6A4]/40 bg-[#42D6A4]/10 px-4 py-2 text-xs text-[#42D6A4]">
            {saveNotice}
          </div>
        )}

        {/* Main Lab Grid */}
        <div className="grid gap-6 xl:grid-cols-12">
          {/* Controls Column */}
          <div className="space-y-4 rounded-xl border border-[#1B3543] bg-[#071722] p-5 xl:col-span-4">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-lg font-semibold">Environmental Parameters</h2>
              <button
                onClick={() => applyPreset('normal')}
                className="inline-flex items-center gap-1 text-xs text-[#ABC0CD] hover:text-[#36E5D0]"
              >
                <RotateCcw className="h-3 w-3" /> Reset
              </button>
            </div>

            <input
              type="text"
              value={scenarioName}
              onChange={(e) => setScenarioName(e.target.value)}
              placeholder="Scenario label..."
              className="w-full rounded-lg border border-[#1B3543] bg-[#030B12] px-3 py-2 text-sm text-[#F1F7FA] outline-none focus:border-[#36E5D0]"
            />

            <div className="space-y-4 pt-1">
              {PARAM_CONTROLS.map((ctrl) => (
                <div key={ctrl.key}>
                  <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                    <label className="font-medium text-[#F1F7FA]" title={ctrl.hint}>
                      {ctrl.label}
                    </label>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        value={params[ctrl.key]}
                        min={ctrl.min}
                        max={ctrl.max}
                        step={ctrl.step}
                        onChange={(e) => {
                          const v = Math.max(ctrl.min, Math.min(ctrl.max, Number(e.target.value)));
                          setParams((p) => ({ ...p, [ctrl.key]: v }));
                        }}
                        className="tabular w-16 rounded border border-[#1B3543] bg-[#030B12] px-1.5 py-0.5 text-right text-xs text-[#36E5D0] outline-none"
                      />
                      <span className="w-9 font-mono text-[10px] text-[#ABC0CD]">{ctrl.unit}</span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={ctrl.min}
                    max={ctrl.max}
                    step={ctrl.step}
                    value={params[ctrl.key]}
                    onChange={(e) => setParams((p) => ({ ...p, [ctrl.key]: Number(e.target.value) }))}
                    className="abyss-slider"
                  />
                  <div className="mt-0.5 text-[10px] text-[#ABC0CD]/75">{ctrl.hint}</div>
                </div>
              ))}
            </div>

            <button
              onClick={() => executeRun(params, false)}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#36E5D0] px-4 py-2.5 text-sm font-semibold text-[#030B12] hover:opacity-90"
            >
              Run Simulation
            </button>
          </div>

          {/* Live Synced 3D Preview + Charts + Deltas */}
          <div className="space-y-6 xl:col-span-8">
            {/* KPI Comparison Row */}
            {result && (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-[#1B3543] bg-[#071722] p-4">
                  <div className="text-[11px] text-[#ABC0CD]">Minimum DO</div>
                  <div className="mt-1 tabular text-2xl font-semibold text-[#36E5D0]">
                    {result.min_do_mg_l.toFixed(2)} <span className="text-xs font-normal text-[#ABC0CD]">mg/L</span>
                  </div>
                  {minDelta !== null && (
                    <div className={`mt-1 font-mono text-[11px] ${minDelta < 0 ? 'text-[#FF626D]' : 'text-[#42D6A4]'}`}>
                      {minDelta >= 0 ? '+' : ''}{minDelta.toFixed(2)} vs normal
                    </div>
                  )}
                </div>
                <div className="rounded-xl border border-[#1B3543] bg-[#071722] p-4">
                  <div className="text-[11px] text-[#ABC0CD]">Time to Critical (&lt;2)</div>
                  <div className="mt-1 tabular text-2xl font-semibold text-[#FF626D]">
                    {result.critical_crossing_h !== null ? `${result.critical_crossing_h.toFixed(1)} h` : 'None'}
                  </div>
                  <div className="mt-1"><RiskBadge level={result.min_do_mg_l < 2 ? 'CRITICAL' : result.min_do_mg_l < 3 ? 'WARNING' : result.min_do_mg_l < 5 ? 'WATCH' : 'NORMAL'} compact /></div>
                </div>
                <div className="rounded-xl border border-[#1B3543] bg-[#071722] p-4">
                  <div className="text-[11px] text-[#ABC0CD]">Est. Affected Area</div>
                  <div className="mt-1 tabular text-2xl font-semibold text-[#F5B94C]">
                    ~{result.affected_area_km2.toFixed(1)} <span className="text-xs font-normal text-[#ABC0CD]">km²</span>
                  </div>
                  <div className="mt-1 font-mono text-[10px] text-[#ABC0CD]">Illustrative shelf footprint</div>
                </div>
                <div className="rounded-xl border border-[#1B3543] bg-[#071722] p-4">
                  <div className="text-[11px] text-[#ABC0CD]">DO Saturation Limit</div>
                  <div className="mt-1 tabular text-2xl font-semibold text-[#4DA8FF]">
                    {result.do_saturation_mg_l.toFixed(2)} <span className="text-xs font-normal text-[#ABC0CD]">mg/L</span>
                  </div>
                  <div className="mt-1 font-mono text-[10px] text-[#ABC0CD]">Benson–Krause (1984)</div>
                </div>
              </div>
            )}

            {/* Plain-language outcome */}
            {result && (
              <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-[#1B3543] bg-[#0C202D]/70 p-4 sm:flex-row sm:items-center">
                <p className="text-sm leading-relaxed text-[#F1F7FA]">{result.summary}</p>
                <Link
                  to="/twin"
                  onClick={() => setActiveSimulation(params, result)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#36E5D0]/50 px-3 py-1.5 text-xs font-medium text-[#36E5D0] hover:bg-[#36E5D0]/10"
                >
                  Open in 3D Twin <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            )}

            {/* Trajectory Chart & Live 3D Cutaway side by side */}
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-xl border border-[#1B3543] bg-[#071722] p-4">
                <h3 className="mb-3 font-heading text-base font-semibold">
                  Baseline vs Modified DO (48h)
                </h3>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartSeries}>
                      <CartesianGrid stroke="#1B3543" strokeDasharray="3 3" opacity={0.4} />
                      <XAxis dataKey="hour" tick={{ fill: '#ABC0CD', fontSize: 10 }} interval={7} />
                      <YAxis domain={[0, 9]} tick={{ fill: '#ABC0CD', fontSize: 10 }} width={28} />
                      <ReferenceLine y={2} stroke="#FF626D" strokeDasharray="4 4" />
                      <Tooltip contentStyle={{ background: '#030B12', border: '1px solid #1B3543', fontSize: 11 }} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      {comparing && (
                        <Line type="monotone" dataKey="baseline" name="Normal Baseline" stroke="#42D6A4" strokeWidth={2} strokeDasharray="5 4" dot={false} />
                      )}
                      <Line type="monotone" dataKey="modified" name={scenarioName} stroke="#36E5D0" strokeWidth={2.5} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="flex flex-col overflow-hidden rounded-xl border border-[#1B3543] bg-[#071722]">
                <div className="flex items-center justify-between border-b border-[#1B3543] px-4 py-2.5 text-xs">
                  <span className="font-heading font-semibold">Reactive 3D Ocean Preview</span>
                  <span className="font-mono text-[10px] text-[#ABC0CD]">
                    Chl-a {params.algal_conc_ug_l} µg/L · {params.circulation_ms} m/s
                  </span>
                </div>
                <div className="h-64 w-full">
                  <OceanDigitalTwinScene
                    stations={stations}
                    selectedStationId={null}
                    onSelectStation={() => {}}
                    layers={layers}
                    depthSliceM={2}
                    quality={graphicsQuality}
                    overrideDoMgL={result?.min_do_mg_l}
                    overrideAlgalUgL={params.algal_conc_ug_l}
                    overrideCurrentMs={params.circulation_ms}
                  />
                </div>
              </div>
            </div>

            {/* Scientific Equations & Assumptions Box */}
            <div className="rounded-xl border border-[#1B3543] bg-[#071722] p-4 text-xs text-[#ABC0CD]">
              <div className="mb-1.5 font-mono text-[11px] uppercase tracking-wider text-[#4DA8FF]">
                Mass-Balance Equation &amp; Assumptions
              </div>
              <code className="block rounded bg-[#030B12] px-3 py-2 font-mono text-[12px] text-[#36E5D0]">
                dDO/dt = P(t) - R_bio - R_decomp + K_a · (DO_sat(T, S) - DO) + K_mix · (DO_bg - DO)
              </code>
              <p className="mt-2 leading-relaxed">
                Solved numerically with 4th-order Runge–Kutta (RK4) sub-stepping for stability. Accounts for diurnal
                photosynthesis with algal self-shading, Q10 temperature-scaled respiration and bloom decay, wind-driven
                gas exchange, and lateral tidal mixing. Spatial affected area is an illustrative shallow-shelf estimate.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
