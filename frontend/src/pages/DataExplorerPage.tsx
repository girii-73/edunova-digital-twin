import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Database,
  Download,
  ExternalLink,
  PlayCircle,
  Search,
  Upload,
} from 'lucide-react';
import { API_BASE, api } from '../lib/api';
import { DataModeBadge, RiskBadge } from '../components/ui/MotionPrimitives';
import { useAbyssStore } from '../store/useAbyssStore';

export const DataExplorerPage: React.FC = () => {
  const navigate = useNavigate();
  const { stations, setStations, selectStation } = useAbyssStore();
  const [tab, setTab] = useState<'readings' | 'simulations' | 'sources'>('readings');
  const [readings, setReadings] = useState<any>({ total: 0, page: 1, page_size: 20, items: [] });
  const [simHistory, setSimHistory] = useState<any[]>([]);
  const [sourcesInfo, setSourcesInfo] = useState<any>(null);

  const [stationFilter, setStationFilter] = useState<string>('');
  const [modeFilter, setModeFilter] = useState<string>('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!stations.length) api.stations().then(setStations).catch(() => {});
    api.simulationHistory().then(setSimHistory).catch(() => {});
    api.dataSources().then(setSourcesInfo).catch(() => {});
  }, [stations.length, setStations]);

  useEffect(() => {
    api.readings({
      station_id: stationFilter || undefined,
      data_mode: modeFilter || undefined,
      search: search || undefined,
      page,
      page_size: 20,
    })
      .then(setReadings)
      .catch(() => {});
  }, [stationFilter, modeFilter, search, page]);

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await api.importCsv(file);
      setUploadMsg(`Imported ${res.imported} records (${res.skipped} skipped).`);
      setPage(1);
      api.readings({ page: 1, page_size: 20 }).then(setReadings);
    } catch {
      setUploadMsg('CSV import failed — check column headers match export format.');
    }
  };

  return (
    <div className="min-h-screen bg-[#030B12] px-4 pb-16 pt-20 text-[#F1F7FA] sm:px-6">
      <div className="mx-auto max-w-[1400px] space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <div className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.18em] text-[#36E5D0]">
              <Database className="h-3.5 w-3.5" /> Relational Database &amp; Provenance
            </div>
            <h1 className="mt-1.5 font-heading text-3xl font-bold sm:text-4xl">Data Explorer</h1>
            <p className="mt-1 text-sm text-[#ABC0CD]">
              Search, filter, import, export, and replay stored Gulf of Mannar records and simulation runs.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#1B3543] bg-[#071722] px-3 py-2 text-xs font-medium text-[#F1F7FA] hover:border-[#36E5D0]/50">
              <Upload className="h-3.5 w-3.5 text-[#36E5D0]" /> Import CSV
              <input type="file" accept=".csv" onChange={handleImport} className="hidden" />
            </label>
            <a
              href={`${API_BASE}/readings/export?format=csv`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#1B3543] bg-[#071722] px-3 py-2 text-xs font-medium text-[#ABC0CD] hover:text-[#F1F7FA]"
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </a>
            <a
              href={`${API_BASE}/readings/export?format=json`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#1B3543] bg-[#071722] px-3 py-2 text-xs font-medium text-[#ABC0CD] hover:text-[#F1F7FA]"
            >
              <Download className="h-3.5 w-3.5" /> JSON
            </a>
          </div>
        </div>

        {uploadMsg && (
          <div className="rounded-lg border border-[#42D6A4]/40 bg-[#42D6A4]/10 px-4 py-2 text-xs text-[#42D6A4]">
            {uploadMsg}
          </div>
        )}

        {/* Tabs */}
        <div className="inline-flex rounded-lg border border-[#1B3543] bg-[#071722] p-1">
          {[
            { id: 'readings', label: `Environmental Readings (${readings.total})` },
            { id: 'simulations', label: `Saved Simulations (${simHistory.length})` },
            { id: 'sources', label: 'Data Sources & APIs' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as any)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
                tab === t.id ? 'bg-[#0C202D] text-[#36E5D0]' : 'text-[#ABC0CD] hover:text-[#F1F7FA]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'readings' && (
          <div className="space-y-4 rounded-xl border border-[#1B3543] bg-[#071722] p-5">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#ABC0CD]" />
                <input
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                  placeholder="Search station name or code..."
                  className="w-full rounded-lg border border-[#1B3543] bg-[#030B12] py-2 pl-9 pr-3 text-xs text-[#F1F7FA] outline-none focus:border-[#36E5D0]"
                />
              </div>
              <select
                value={stationFilter}
                onChange={(e) => { setStationFilter(e.target.value); setPage(1); }}
                className="rounded-lg border border-[#1B3543] bg-[#030B12] px-3 py-2 text-xs text-[#ABC0CD]"
              >
                <option value="">All Stations</option>
                {stations.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
              <select
                value={modeFilter}
                onChange={(e) => { setModeFilter(e.target.value); setPage(1); }}
                className="rounded-lg border border-[#1B3543] bg-[#030B12] px-3 py-2 text-xs text-[#ABC0CD]"
              >
                <option value="">All Data Modes</option>
                <option value="SIMULATED">SIMULATED</option>
                <option value="HISTORICAL">HISTORICAL</option>
                <option value="MODELLED">MODELLED</option>
                <option value="LIVE">LIVE</option>
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#1B3543] font-mono text-[11px] uppercase text-[#ABC0CD]">
                  <tr>
                    <th className="py-2.5 pr-4">Timestamp (UTC)</th>
                    <th className="py-2.5 pr-4">Station</th>
                    <th className="py-2.5 pr-4">Mode</th>
                    <th className="py-2.5 pr-4">DO (mg/L)</th>
                    <th className="py-2.5 pr-4">Temp (°C)</th>
                    <th className="py-2.5 pr-4">Chl-a (µg/L)</th>
                    <th className="py-2.5 pr-4">Salinity</th>
                    <th className="py-2.5 pr-4">Risk</th>
                    <th className="py-2.5">Replay</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1B3543]/55">
                  {readings.items.map((r: any) => (
                    <tr key={r.id} className="hover:bg-[#0C202D]/50">
                      <td className="py-2 pr-4 tabular text-[#ABC0CD]">
                        {new Date(r.recorded_at).toISOString().slice(0, 16).replace('T', ' ')}
                      </td>
                      <td className="py-2 pr-4 font-medium text-[#F1F7FA]">{r.station_name}</td>
                      <td className="py-2 pr-4"><DataModeBadge mode={r.data_mode} /></td>
                      <td className="py-2 pr-4 tabular text-[#36E5D0]">{r.dissolved_oxygen?.toFixed(2) ?? '—'}</td>
                      <td className="py-2 pr-4 tabular">{r.temperature_c?.toFixed(1) ?? '—'}</td>
                      <td className="py-2 pr-4 tabular">{r.chlorophyll_ug_l?.toFixed(1) ?? '—'}</td>
                      <td className="py-2 pr-4 tabular">{r.salinity_psu?.toFixed(1) ?? '—'}</td>
                      <td className="py-2 pr-4"><RiskBadge level={r.risk_level} compact /></td>
                      <td className="py-2">
                        <button
                          onClick={() => { selectStation(r.station_id); navigate(`/twin?station=${r.station_id}`); }}
                          className="inline-flex items-center gap-1 text-[#36E5D0] hover:underline"
                        >
                          <PlayCircle className="h-3.5 w-3.5" /> Twin
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between border-t border-[#1B3543] pt-3 text-xs text-[#ABC0CD]">
              <span>
                Page {page} of {Math.max(1, Math.ceil(readings.total / readings.page_size))} · {readings.total} total records
              </span>
              <div className="flex gap-2">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="rounded border border-[#1B3543] px-3 py-1 disabled:opacity-40"
                >
                  Prev
                </button>
                <button
                  disabled={page * readings.page_size >= readings.total}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded border border-[#1B3543] px-3 py-1 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === 'simulations' && (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {simHistory.map((run) => (
              <div key={run.id} className="rounded-xl border border-[#1B3543] bg-[#071722] p-5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] text-[#36E5D0]">{run.run_uid}</span>
                  <DataModeBadge mode="SIMULATED" />
                </div>
                <h3 className="mt-2 font-heading text-lg font-semibold">{run.name}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#ABC0CD]">{run.description}</p>
                <div className="mt-4 grid grid-cols-2 gap-2 border-t border-[#1B3543] pt-3 text-xs">
                  <div>
                    <span className="block text-[#ABC0CD]">Min DO</span>
                    <span className="tabular font-semibold text-[#F1F7FA]">{run.min_do_result?.toFixed(2)} mg/L</span>
                  </div>
                  <div>
                    <span className="block text-[#ABC0CD]">Affected Area</span>
                    <span className="tabular font-semibold text-[#F5B94C]">~{run.affected_area_km2?.toFixed(1)} km²</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'sources' && (
          <div className="grid gap-4 md:grid-cols-2">
            {(sourcesInfo?.live_adapter_checks || []).map((ad: any) => (
              <div key={ad.code} className="rounded-xl border border-[#1B3543] bg-[#071722] p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-heading text-base font-semibold text-[#F1F7FA]">{ad.name}</h3>
                    <div className="text-xs text-[#ABC0CD]">{ad.provider}</div>
                  </div>
                  <span
                    className={`rounded border px-2 py-0.5 font-mono text-[10px] uppercase ${
                      ad.status === 'CONNECTED'
                        ? 'border-[#42D6A4]/45 bg-[#42D6A4]/15 text-[#42D6A4]'
                        : 'border-[#F5B94C]/40 bg-[#F5B94C]/12 text-[#F5B94C]'
                    }`}
                  >
                    {ad.status}
                  </span>
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-[#ABC0CD]">{ad.message}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {(ad.parameters || []).map((p: string) => (
                    <span key={p} className="rounded bg-[#0C202D] px-2 py-0.5 font-mono text-[10px] text-[#ABC0CD]">
                      {p}
                    </span>
                  ))}
                </div>
                {ad.endpoint_url && (
                  <a
                    href={ad.endpoint_url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-flex items-center gap-1 text-xs text-[#36E5D0] hover:underline"
                  >
                    {ad.endpoint_url} <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
