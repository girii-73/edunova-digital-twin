import {
  AlertItem,
  EcologicalIncident,
  GeographicalRegion,
  MonitoringStation,
  OverviewData,
  SimulationOutput,
  SimulationParams,
  SimulationPreset,
  StationTimelineResponse,
} from '../types/abyss';

export const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1';

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(init?.headers || {}),
    },
    ...init,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API ${res.status}: ${text || res.statusText}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => fetchJson<any>('/health'),
  overview: () => fetchJson<OverviewData>('/overview'),
  regions: () => fetchJson<GeographicalRegion[]>('/regions'),
  incidents: () => fetchJson<EcologicalIncident[]>('/incidents'),
  species: () => fetchJson<any[]>('/species'),
  stations: () => fetchJson<MonitoringStation[]>('/stations'),
  stationTimeline: (stationId: number, hoursBack = 24) =>
    fetchJson<StationTimelineResponse>(`/stations/${stationId}/timeline?hours_back=${hoursBack}`),
  predictions: (stationId: number) => fetchJson<StationTimelineResponse>(`/predictions/${stationId}`),
  mlModels: () => fetchJson<any>('/ml/models'),
  dataSources: () => fetchJson<any>('/data-sources'),
  openMeteoLive: (stationId: number) => fetchJson<any>(`/live/open-meteo/${stationId}`),
  presets: () => fetchJson<Record<string, SimulationPreset>>('/simulations/presets'),
  runSimulation: (payload: SimulationParams & { name?: string; preset_key?: string; station_id?: number; save?: boolean }) =>
    fetchJson<SimulationOutput>('/simulations/run', { method: 'POST', body: JSON.stringify(payload) }),
  compareSimulations: (baseline: SimulationParams, modified: SimulationParams) =>
    fetchJson<any>('/simulations/compare', { method: 'POST', body: JSON.stringify({ baseline, modified }) }),
  simulationHistory: () => fetchJson<any[]>('/simulations/history'),
  readings: (params: Record<string, string | number | undefined>) => {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') sp.set(k, String(v));
    });
    return fetchJson<any>(`/readings?${sp.toString()}`);
  },
  importCsv: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return fetchJson<{ imported: number; skipped: number }>('/readings/import', { method: 'POST', body: fd });
  },
  alerts: (status?: string) => fetchJson<AlertItem[]>(`/alerts${status ? `?status=${status}` : ''}`),
  acknowledgeAlert: (id: number) => fetchJson<any>(`/alerts/${id}/acknowledge`, { method: 'POST' }),
  resolveAlert: (id: number) => fetchJson<any>(`/alerts/${id}/resolve`, { method: 'POST' }),
};
