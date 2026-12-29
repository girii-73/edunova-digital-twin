import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCircle2, MapPin, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import { DataModeBadge, RiskBadge } from '../components/ui/MotionPrimitives';
import { useAbyssStore } from '../store/useAbyssStore';
import { AlertItem } from '../types/abyss';

export const AlertsPage: React.FC<{ onAlertsChanged?: () => void }> = ({ onAlertsChanged }) => {
  const navigate = useNavigate();
  const selectStation = useAbyssStore((s) => s.selectStation);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [filter, setFilter] = useState<'ALL' | 'ACTIVE' | 'ACKNOWLEDGED' | 'RESOLVED'>('ALL');

  const load = () => {
    api.alerts(filter).then(setAlerts).catch(() => {});
  };

  useEffect(() => {
    load();
  }, [filter]);

  const handleAck = async (id: number) => {
    await api.acknowledgeAlert(id);
    load();
    onAlertsChanged?.();
  };

  const handleResolve = async (id: number) => {
    await api.resolveAlert(id);
    load();
    onAlertsChanged?.();
  };

  return (
    <div className="min-h-screen bg-[#030B12] px-4 pb-16 pt-20 text-[#F1F7FA] sm:px-6">
      <div className="mx-auto max-w-[1250px] space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <div className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.18em] text-[#FF626D]">
              <Bell className="h-3.5 w-3.5" /> Early Warning System
            </div>
            <h1 className="mt-1.5 font-heading text-3xl font-bold sm:text-4xl">Ecological Alerts</h1>
            <p className="mt-1 text-sm text-[#ABC0CD]">
              Automated notifications for oxygen depletion, algal bloom surges, thermal stress, and threshold crossings.
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-[#1B3543] bg-[#071722] p-1">
            {(['ALL', 'ACTIVE', 'ACKNOWLEDGED', 'RESOLVED'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setFilter(st)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  filter === st ? 'bg-[#0C202D] text-[#36E5D0]' : 'text-[#ABC0CD] hover:text-[#F1F7FA]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {/* Threshold reference bar */}
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#1B3543] bg-[#071722] p-4 text-xs sm:grid-cols-4">
          <div><span className="font-mono text-[#42D6A4]">&gt; 5 mg/L</span> · Normal</div>
          <div><span className="font-mono text-[#4DA8FF]">3–5 mg/L</span> · Watch</div>
          <div><span className="font-mono text-[#F5B94C]">2–3 mg/L</span> · Warning</div>
          <div><span className="font-mono text-[#FF626D]">&lt; 2 mg/L</span> · Critical</div>
          <div className="col-span-2 text-[11px] text-[#ABC0CD]/80 sm:col-span-4">
            Demonstration thresholds only. Actual hypoxia tolerance varies by species, temperature, location, and exposure duration.
          </div>
        </div>

        {/* Alert Cards */}
        <div className="space-y-3">
          {alerts.length === 0 ? (
            <div className="rounded-xl border border-[#1B3543] bg-[#071722] p-10 text-center text-sm text-[#ABC0CD]">
              No alerts in this status filter.
            </div>
          ) : (
            alerts.map((a) => (
              <div
                key={a.id}
                className="flex flex-col justify-between gap-4 rounded-xl border border-[#1B3543] bg-[#071722] p-5 transition-colors hover:border-[#2c5064] md:flex-row md:items-center"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <RiskBadge level={a.severity} compact />
                    <DataModeBadge mode={a.data_mode} />
                    <span className="rounded bg-[#0C202D] px-2 py-0.5 font-mono text-[10px] text-[#ABC0CD]">
                      {a.alert_type}
                    </span>
                    <span className="font-mono text-[10px] text-[#ABC0CD]/80">
                      Status: {a.status}
                    </span>
                  </div>
                  <h3 className="font-heading text-lg font-semibold text-[#F1F7FA]">{a.message}</h3>
                  <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-[#ABC0CD]">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-[#36E5D0]" /> {a.station_name} ({a.locality})
                    </span>
                    <span>
                      Current: <strong className="tabular text-[#F1F7FA]">{a.current_value ?? '—'} {a.unit}</strong>
                    </span>
                    {a.predicted_value !== null && (
                      <span>
                        Predicted: <strong className="tabular text-[#F5B94C]">{a.predicted_value} {a.unit}</strong>
                      </span>
                    )}
                    <span className="tabular">{new Date(a.detected_at).toLocaleString()}</span>
                  </div>
                  <p className="text-xs text-[#36E5D0]/90">
                    Suggested action: <span className="text-[#ABC0CD]">{a.suggested_action}</span>
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap gap-2">
                  <button
                    onClick={() => { selectStation(a.station_id); navigate(`/twin?station=${a.station_id}`); }}
                    className="rounded-lg border border-[#36E5D0]/50 bg-[#36E5D0]/10 px-3 py-1.5 text-xs font-medium text-[#36E5D0] hover:bg-[#36E5D0]/20"
                  >
                    Inspect in Twin
                  </button>
                  {a.status === 'ACTIVE' && (
                    <button
                      onClick={() => handleAck(a.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#1B3543] bg-[#0C202D] px-3 py-1.5 text-xs text-[#F1F7FA] hover:border-[#F5B94C]/60"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#F5B94C]" /> Acknowledge
                    </button>
                  )}
                  {a.status !== 'RESOLVED' && (
                    <button
                      onClick={() => handleResolve(a.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#1B3543] bg-[#0C202D] px-3 py-1.5 text-xs text-[#42D6A4] hover:border-[#42D6A4]/60"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" /> Resolve
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
