import React, { useEffect, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowDownRight, ArrowUpRight, Info } from 'lucide-react';
import { api } from '../lib/api';
import { DataModeBadge, RiskBadge, SpotlightCard } from '../components/ui/MotionPrimitives';
import { useAbyssStore } from '../store/useAbyssStore';
import { StationTimelineResponse } from '../types/abyss';

export const PredictionsPage: React.FC = () => {
  const { stations, setStations, selectedStationId, selectStation } = useAbyssStore();
  const [data, setData] = useState<StationTimelineResponse | null>(null);
  const [mlMeta, setMlMeta] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!stations.length) {
      api.stations().then(setStations).catch(() => {});
    }
    api.mlModels().then(setMlMeta).catch(() => {});
  }, [stations.length, setStations]);

  useEffect(() => {
    const sid = selectedStationId ?? stations[1]?.id ?? stations[0]?.id;
    if (!sid) return;
    setLoading(true);
    api.predictions(sid)
      .then((res) => setData(res))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [selectedStationId, stations]);

  const chartData = (data?.timeline || []).map((pt) => ({
    label: pt.offset_hours === 0 ? 'NOW' : `${pt.offset_hours > 0 ? '+' : ''}${pt.offset_hours}h`,
    historicalDo: !pt.is_forecast || pt.offset_hours === 0 ? pt.dissolved_oxygen : null,
    forecastDo: pt.is_forecast || pt.offset_hours === 0 ? pt.dissolved_oxygen : null,
    band: pt.is_forecast && pt.lower_bound_do !== undefined && pt.upper_bound_do !== undefined
      ? [pt.lower_bound_do, pt.upper_bound_do]
      : null,
  }));

  const pred = data?.prediction;

  return (
    <div className="min-h-screen bg-[#030B12] px-4 pb-16 pt-20 text-[#F1F7FA] sm:px-6">
      <div className="mx-auto max-w-[1400px] space-y-6">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="font-mono text-xs uppercase tracking-[0.18em] text-[#36E5D0]">
                Machine Learning Forecasts
              </span>
              <DataModeBadge mode="SIMULATED" />
            </div>
            <h1 className="mt-1.5 font-heading text-3xl font-bold sm:text-4xl">
              Dissolved Oxygen Predictions
            </h1>
            <p className="mt-1 text-sm text-[#ABC0CD]">
              Multi-horizon XGBoost regression &amp; hypoxia risk classification trained on chronological Gulf of Mannar splits.
            </p>
          </div>

          <select
            aria-label="Select monitoring station"
            value={selectedStationId ?? ''}
            onChange={(e) => selectStation(Number(e.target.value))}
            className="rounded-lg border border-[#1B3543] bg-[#071722] px-3.5 py-2 text-sm text-[#F1F7FA] outline-none focus:border-[#36E5D0]"
          >
            {stations.map((st) => (
              <option key={st.id} value={st.id}>
                {st.name} ({st.station_code})
              </option>
            ))}
          </select>
        </div>

        {/* Synthetic disclosure banner */}
        <div className="flex items-start gap-3 rounded-xl border border-[#F5B94C]/30 bg-[#F5B94C]/8 p-3.5 text-xs text-[#ABC0CD]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#F5B94C]" />
          <span>
            <strong className="text-[#F1F7FA]">Dataset Disclosure:</strong>{' '}
            {pred?.dataset_disclosure ||
              'Models are trained on a physically motivated synthetic Gulf of Mannar hourly dataset for reproducible hackathon demonstration. Metrics do not claim real-world sensor accuracy.'}
          </span>
        </div>

        {/* Forecast Cards */}
        {loading && !pred ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-28 animate-pulse rounded-xl border border-[#1B3543] bg-[#071722]" />
            ))}
          </div>
        ) : pred ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <SpotlightCard className="p-5">
                <div className="text-xs text-[#ABC0CD]">Current DO</div>
                <div className="mt-2 tabular text-3xl font-semibold text-[#F1F7FA]">
                  {pred.current_do.toFixed(2)} <span className="text-sm font-normal text-[#ABC0CD]">mg/L</span>
                </div>
                <div className="mt-2"><RiskBadge level={pred.overall_risk} compact /></div>
              </SpotlightCard>

              {pred.forecasts.map((fc) => (
                <SpotlightCard key={fc.horizon_hours} className="p-5">
                  <div className="flex items-center justify-between text-xs text-[#ABC0CD]">
                    <span>+{fc.horizon_hours}h Forecast</span>
                    <RiskBadge level={fc.risk_level} compact />
                  </div>
                  <div className="mt-2 tabular text-3xl font-semibold text-[#36E5D0]">
                    {fc.predicted_do.toFixed(2)} <span className="text-sm font-normal text-[#ABC0CD]">mg/L</span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] text-[#ABC0CD]">
                    <span>PI: [{fc.lower_bound_do}, {fc.upper_bound_do}]</span>
                    <span>P(&lt;3): {(fc.hypoxia_probability * 100).toFixed(0)}%</span>
                  </div>
                </SpotlightCard>
              ))}
            </div>

            {/* Chart + Plain Summary */}
            <div className="grid gap-6 lg:grid-cols-3">
              <div className="rounded-xl border border-[#1B3543] bg-[#071722] p-5 lg:col-span-2">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-heading text-lg font-semibold">Observed History vs Forecast Trajectory</h2>
                    <p className="text-xs text-[#ABC0CD]">
                      Solid line: past 24h · Dashed line: ML forecast with ~80% residual prediction interval
                    </p>
                  </div>
                  <span className="rounded border border-[#FF626D]/40 bg-[#FF626D]/10 px-2 py-0.5 font-mono text-[11px] text-[#FF626D]">
                    Critical threshold: 2.0 mg/L
                  </span>
                </div>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={chartData}>
                      <CartesianGrid stroke="#1B3543" strokeDasharray="3 3" opacity={0.45} />
                      <XAxis dataKey="label" tick={{ fill: '#ABC0CD', fontSize: 11 }} />
                      <YAxis domain={[0, 8]} tick={{ fill: '#ABC0CD', fontSize: 11 }} unit=" " />
                      <Tooltip
                        contentStyle={{ background: '#030B12', border: '1px solid #1B3543', color: '#F1F7FA', fontSize: 12 }}
                      />
                      <ReferenceLine y={2} stroke="#FF626D" strokeDasharray="4 4" label={{ value: '2 mg/L', fill: '#FF626D', fontSize: 10 }} />
                      <ReferenceLine y={3} stroke="#F5B94C" strokeDasharray="3 3" />
                      <Area type="monotone" dataKey="band" fill="#4DA8FF" fillOpacity={0.18} stroke="none" name="80% Interval" />
                      <Line type="monotone" dataKey="historicalDo" stroke="#36E5D0" strokeWidth={2.5} dot={false} name="Historical (mg/L)" connectNulls />
                      <Line type="monotone" dataKey="forecastDo" stroke="#4DA8FF" strokeWidth={2.5} strokeDasharray="6 4" dot={{ r: 3 }} name="Forecast (mg/L)" connectNulls />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Why is oxygen changing? */}
              <div className="rounded-xl border border-[#1B3543] bg-[#071722] p-5">
                <h2 className="font-heading text-lg font-semibold">Why is oxygen changing?</h2>
                <p className="mt-1 text-xs text-[#ABC0CD]">
                  Top correlated XGBoost features for the +12h forecast (non-causal).
                </p>
                <div className="mt-4 space-y-3">
                  {pred.drivers.map((drv) => (
                    <div key={drv.feature} className="rounded-lg border border-[#1B3543] bg-[#0C202D]/70 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[#F1F7FA]">{drv.label}</span>
                        <span
                          className={`inline-flex items-center gap-0.5 font-mono text-[11px] ${
                            drv.direction === 'UP' ? 'text-[#42D6A4]' : 'text-[#FF626D]'
                          }`}
                        >
                          {drv.direction === 'UP' ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                          {drv.value}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#1B3543]">
                        <div
                          className="h-full rounded-full bg-[#36E5D0]"
                          style={{ width: `${Math.min(100, drv.importance * 220)}%` }}
                        />
                      </div>
                      <p className="mt-1.5 text-[11px] leading-relaxed text-[#ABC0CD]">{drv.explanation}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="rounded-xl border border-[#1B3543] bg-[#071722] p-8 text-center text-sm text-[#ABC0CD]">
            Unable to load predictions — ensure the FastAPI backend is running on port 8000.
          </div>
        )}

        {/* Model Benchmark Table */}
        {mlMeta?.models?.length > 0 && (
          <div className="rounded-xl border border-[#1B3543] bg-[#071722] p-5">
            <h2 className="font-heading text-lg font-semibold">Model Comparison (Held-Out Chronological Test Set)</h2>
            <p className="mt-1 text-xs text-[#ABC0CD]">
              70% train / 15% validation / 15% test split ordered strictly by UTC timestamp to prevent data leakage.
            </p>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#1B3543] font-mono text-[11px] uppercase text-[#ABC0CD]">
                  <tr>
                    <th className="py-2.5 pr-4">Horizon</th>
                    <th className="py-2.5 pr-4">Model</th>
                    <th className="py-2.5 pr-4">MAE (mg/L)</th>
                    <th className="py-2.5 pr-4">RMSE (mg/L)</th>
                    <th className="py-2.5 pr-4">R²</th>
                    <th className="py-2.5 pr-4">Precision</th>
                    <th className="py-2.5 pr-4">Recall</th>
                    <th className="py-2.5">F1-Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1B3543]/60">
                  {mlMeta.models.map((m: any) => (
                    <tr key={m.id} className={m.is_active ? 'bg-[#36E5D0]/6' : ''}>
                      <td className="py-2.5 pr-4 tabular text-[#36E5D0]">+{m.horizon_hours}h</td>
                      <td className="py-2.5 pr-4 font-medium text-[#F1F7FA]">
                        {m.model_name}
                        {m.is_active && (
                          <span className="ml-2 rounded bg-[#36E5D0]/15 px-1.5 py-0.5 font-mono text-[10px] text-[#36E5D0]">
                            ACTIVE
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-4 tabular">{m.mae?.toFixed(3) ?? '—'}</td>
                      <td className="py-2.5 pr-4 tabular">{m.rmse?.toFixed(3) ?? '—'}</td>
                      <td className="py-2.5 pr-4 tabular">{m.r2_score?.toFixed(3) ?? '—'}</td>
                      <td className="py-2.5 pr-4 tabular">{m.precision_score?.toFixed(3) ?? '—'}</td>
                      <td className="py-2.5 pr-4 tabular">{m.recall_score?.toFixed(3) ?? '—'}</td>
                      <td className="py-2.5 tabular">{m.f1_score?.toFixed(3) ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
