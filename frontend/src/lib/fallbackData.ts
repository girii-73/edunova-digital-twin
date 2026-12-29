import { MonitoringStation, SimulationOutput, SimulationParams, SimulationPreset } from '../types/abyss';

/**
 * Offline fallback data & local mass-balance helper so the UI stays fully
 * usable even if the FastAPI backend is temporarily stopped or offline.
 * All records are explicitly tagged SIMULATED.
 */
export const FALLBACK_STATIONS: MonitoringStation[] = [
  {
    id: 1, station_code: 'GOM-MDP-01', name: 'Mandapam North Reef', locality: 'Mandapam', region_id: 1,
    latitude: 9.268, longitude: 79.138, depth_m: 4.2, station_type: 'BUOY', status: 'ACTIVE',
    description: 'Primary coastal reef buoy adjacent to Mandapam mariculture zone.',
    latest_reading: {
      recorded_at: new Date().toISOString(), data_mode: 'SIMULATED', source_name: 'ABYSS Offline Replay',
      dissolved_oxygen: 3.4, temperature_c: 30.8, salinity_psu: 33.9, ph: 7.98, chlorophyll_ug_l: 24.5,
      turbidity_ntu: 11.0, current_speed_ms: 0.16, current_dir_deg: 128, wind_speed_ms: 2.4, wave_height_m: 0.54,
      ammonia_mg_l: 0.17, risk_level: 'WATCH',
    },
  },
  {
    id: 2, station_code: 'GOM-SNG-02', name: 'Shingle Island Station', locality: 'Mandapam Group', region_id: 1,
    latitude: 9.242, longitude: 79.236, depth_m: 3.5, station_type: 'REEF_SENSOR', status: 'ACTIVE',
    description: 'Shallow Acropora reef monitoring node impacted in 2019 & 2021 blooms.',
    latest_reading: {
      recorded_at: new Date().toISOString(), data_mode: 'SIMULATED', source_name: 'ABYSS Offline Replay',
      dissolved_oxygen: 2.2, temperature_c: 31.3, salinity_psu: 33.7, ph: 7.89, chlorophyll_ug_l: 31.2,
      turbidity_ntu: 13.4, current_speed_ms: 0.12, current_dir_deg: 132, wind_speed_ms: 2.1, wave_height_m: 0.48,
      ammonia_mg_l: 0.25, risk_level: 'WARNING',
    },
  },
  {
    id: 3, station_code: 'GOM-KRS-03', name: 'Kurusadai Island Buoy', locality: 'Pamban Group', region_id: 1,
    latitude: 9.247, longitude: 79.211, depth_m: 4.8, station_type: 'BUOY', status: 'ACTIVE',
    description: 'High-biodiversity lagoon station near seagrass meadows.',
    latest_reading: {
      recorded_at: new Date().toISOString(), data_mode: 'SIMULATED', source_name: 'ABYSS Offline Replay',
      dissolved_oxygen: 4.4, temperature_c: 30.1, salinity_psu: 34.1, ph: 8.05, chlorophyll_ug_l: 14.8,
      turbidity_ntu: 7.5, current_speed_ms: 0.24, current_dir_deg: 120, wind_speed_ms: 3.0, wave_height_m: 0.61,
      ammonia_mg_l: 0.05, risk_level: 'WATCH',
    },
  },
  {
    id: 4, station_code: 'GOM-PMB-04', name: 'Pamban Channel', locality: 'Pamban', region_id: 1,
    latitude: 9.281, longitude: 79.208, depth_m: 6.4, station_type: 'OFFSHORE_ARRAY', status: 'ACTIVE',
    description: 'High-flow tidal exchange strait linking Palk Bay and Gulf of Mannar.',
    latest_reading: {
      recorded_at: new Date().toISOString(), data_mode: 'SIMULATED', source_name: 'ABYSS Offline Replay',
      dissolved_oxygen: 6.1, temperature_c: 29.0, salinity_psu: 34.5, ph: 8.14, chlorophyll_ug_l: 4.2,
      turbidity_ntu: 3.9, current_speed_ms: 0.58, current_dir_deg: 112, wind_speed_ms: 4.9, wave_height_m: 0.84,
      ammonia_mg_l: 0.02, risk_level: 'NORMAL',
    },
  },
  {
    id: 5, station_code: 'GOM-RMW-05', name: 'Rameswaram South', locality: 'Rameswaram', region_id: 1,
    latitude: 9.258, longitude: 79.318, depth_m: 5.5, station_type: 'COASTAL_STATION', status: 'ACTIVE',
    description: 'Eastern shelf station exposed to post-monsoon surface blooms.',
    latest_reading: {
      recorded_at: new Date().toISOString(), data_mode: 'SIMULATED', source_name: 'ABYSS Offline Replay',
      dissolved_oxygen: 4.9, temperature_c: 29.9, salinity_psu: 34.2, ph: 8.08, chlorophyll_ug_l: 11.4,
      turbidity_ntu: 6.3, current_speed_ms: 0.29, current_dir_deg: 124, wind_speed_ms: 3.6, wave_height_m: 0.68,
      ammonia_mg_l: 0.03, risk_level: 'WATCH',
    },
  },
  {
    id: 6, station_code: 'GOM-KLK-06', name: 'Kilakarai Lagoon', locality: 'Kilakarai', region_id: 2,
    latitude: 9.205, longitude: 78.802, depth_m: 4.0, station_type: 'BUOY', status: 'ACTIVE',
    description: 'Protected reef lagoon node monitoring nutrient runoff and stratification.',
    latest_reading: {
      recorded_at: new Date().toISOString(), data_mode: 'SIMULATED', source_name: 'ABYSS Offline Replay',
      dissolved_oxygen: 3.8, temperature_c: 30.5, salinity_psu: 33.8, ph: 8.01, chlorophyll_ug_l: 18.6,
      turbidity_ntu: 8.9, current_speed_ms: 0.19, current_dir_deg: 138, wind_speed_ms: 2.8, wave_height_m: 0.59,
      ammonia_mg_l: 0.10, risk_level: 'WATCH',
    },
  },
  {
    id: 7, station_code: 'GOM-VMB-07', name: 'Hare Island (Vaan) Reef', locality: 'Thoothukudi', region_id: 3,
    latitude: 8.774, longitude: 78.204, depth_m: 5.2, station_type: 'REEF_SENSOR', status: 'ACTIVE',
    description: 'Southern reef restoration station offshore from Thoothukudi.',
    latest_reading: {
      recorded_at: new Date().toISOString(), data_mode: 'SIMULATED', source_name: 'ABYSS Offline Replay',
      dissolved_oxygen: 5.6, temperature_c: 29.3, salinity_psu: 34.6, ph: 8.12, chlorophyll_ug_l: 6.1,
      turbidity_ntu: 4.4, current_speed_ms: 0.42, current_dir_deg: 108, wind_speed_ms: 4.4, wave_height_m: 0.78,
      ammonia_mg_l: 0.02, risk_level: 'NORMAL',
    },
  },
  {
    id: 8, station_code: 'GOM-TUT-08', name: 'Thoothukudi Offshore', locality: 'Thoothukudi', region_id: 3,
    latitude: 8.732, longitude: 78.288, depth_m: 9.8, station_type: 'OFFSHORE_ARRAY', status: 'ACTIVE',
    description: 'Deeper reference station tracking offshore mixing and background DO.',
    latest_reading: {
      recorded_at: new Date().toISOString(), data_mode: 'SIMULATED', source_name: 'ABYSS Offline Replay',
      dissolved_oxygen: 6.4, temperature_c: 28.7, salinity_psu: 34.8, ph: 8.17, chlorophyll_ug_l: 2.9,
      turbidity_ntu: 2.9, current_speed_ms: 0.51, current_dir_deg: 102, wind_speed_ms: 5.3, wave_height_m: 0.90,
      ammonia_mg_l: 0.01, risk_level: 'NORMAL',
    },
  },
];

export const FALLBACK_PRESETS: Record<string, SimulationPreset> = {
  normal: {
    key: 'normal',
    name: 'Normal Marine Conditions',
    description: 'Balanced Gulf of Mannar baseline with healthy tidal circulation and low algal biomass.',
    params: { temperature_c: 28.6, algal_conc_ug_l: 2.8, nutrient_index: 0.25, salinity_psu: 34.5, circulation_ms: 0.45, wind_speed_ms: 5.2, initial_do_mg_l: 6.4, depth_m: 4.5, duration_hours: 48, time_step_hours: 1 },
  },
  severe_bloom: {
    key: 'severe_bloom',
    name: 'Severe Algal Bloom',
    description: 'Intense Noctiluca scintillans bloom modeled after Oct 2021 Mandapam events.',
    params: { temperature_c: 31.2, algal_conc_ug_l: 38.0, nutrient_index: 0.88, salinity_psu: 33.8, circulation_ms: 0.11, wind_speed_ms: 1.8, initial_do_mg_l: 4.8, depth_m: 4.0, duration_hours: 48, time_step_hours: 1 },
  },
  heatwave: {
    key: 'heatwave',
    name: 'Marine Heatwave',
    description: 'Sustained warm sea surface lowering oxygen solubility and raising respiration.',
    params: { temperature_c: 33.2, algal_conc_ug_l: 9.5, nutrient_index: 0.48, salinity_psu: 35.4, circulation_ms: 0.22, wind_speed_ms: 2.4, initial_do_mg_l: 5.6, depth_m: 4.5, duration_hours: 48, time_step_hours: 1 },
  },
  nutrient_pollution: {
    key: 'nutrient_pollution',
    name: 'Nutrient Pollution',
    description: 'Elevated coastal runoff driving eutrophication and nocturnal oxygen sag.',
    params: { temperature_c: 29.8, algal_conc_ug_l: 22.0, nutrient_index: 0.95, salinity_psu: 32.4, circulation_ms: 0.20, wind_speed_ms: 3.0, initial_do_mg_l: 5.2, depth_m: 3.8, duration_hours: 48, time_step_hours: 1 },
  },
  reduced_circulation: {
    key: 'reduced_circulation',
    name: 'Reduced Water Circulation',
    description: 'Slack tide restricting lateral oxygen exchange across shallow coral reefs.',
    params: { temperature_c: 30.4, algal_conc_ug_l: 14.0, nutrient_index: 0.58, salinity_psu: 34.9, circulation_ms: 0.04, wind_speed_ms: 1.1, initial_do_mg_l: 5.1, depth_m: 5.0, duration_hours: 48, time_step_hours: 1 },
  },
  recovery: {
    key: 'recovery',
    name: 'Ecosystem Recovery',
    description: 'Stronger monsoon winds and tidal flushing restoring hypoxic water.',
    params: { temperature_c: 27.8, algal_conc_ug_l: 3.2, nutrient_index: 0.20, salinity_psu: 34.6, circulation_ms: 0.68, wind_speed_ms: 7.5, initial_do_mg_l: 2.4, depth_m: 4.5, duration_hours: 48, time_step_hours: 1 },
  },
};

export function runLocalSimulationFallback(p: SimulationParams): SimulationOutput {
  const tk = p.temperature_c + 273.15;
  const doSat = Math.max(4.5, 14.652 - 0.41022 * p.temperature_c + 0.007991 * p.temperature_c ** 2 - 0.000077774 * p.temperature_c ** 3 - 0.032 * (p.salinity_psu - 34));
  const series = [];
  let d = p.initial_do_mg_l;
  let minDo = d;
  let critH: number | null = d < 2 ? 0 : null;
  const dt = 1;
  const q10 = Math.pow(1.9, (p.temperature_c - 28) / 10);
  for (let h = 0; h <= p.duration_hours; h += dt) {
    const light = Math.max(0, Math.sin(((h + 6) % 24) / 24 * Math.PI * 2));
    const shading = 1 / (1 + 0.045 * Math.max(0, p.algal_conc_ug_l - 8));
    const photo = Math.min(0.55, 0.028 * p.algal_conc_ug_l * (0.55 + 0.9 * p.nutrient_index) * light * shading);
    const resp = (0.045 + 0.0115 * p.algal_conc_ug_l) * q10;
    const decomp = (0.018 * p.nutrient_index + 0.0082 * p.algal_conc_ug_l * (0.5 + p.nutrient_index)) * q10;
    const ka = (0.028 + 0.0105 * Math.pow(p.wind_speed_ms, 1.65)) / Math.max(1.5, p.depth_m);
    const rea = ka * (doSat - d);
    const mix = (0.012 + 0.24 * p.circulation_ms) * (Math.min(doSat, 6.3) - d);
    const risk = d < 2 ? 'CRITICAL' : d < 3 ? 'WARNING' : d < 5 ? 'WATCH' : 'NORMAL';
    series.push({
      step_hour: h,
      dissolved_oxygen: Number(d.toFixed(3)),
      do_saturation: Number(doSat.toFixed(3)),
      photosynthesis_rate: Number(photo.toFixed(4)),
      respiration_rate: Number(resp.toFixed(4)),
      decomposition_rate: Number(decomp.toFixed(4)),
      reaeration_rate: Number(rea.toFixed(4)),
      mixing_rate: Number(mix.toFixed(4)),
      risk_level: risk as any,
    });
    minDo = Math.min(minDo, d);
    if (critH === null && d < 2) critH = h;
    d = Math.max(0.05, Math.min(14, d + (photo - resp - decomp + rea + mix) * dt));
  }
  const area = minDo >= 5 ? 0 : Number((14.5 * ((5 - minDo) / 5) * (1 + Math.min(2.2, p.algal_conc_ug_l / 18)) * 2.4).toFixed(1));
  const finalDo = series[series.length - 1].dissolved_oxygen;
  return {
    parameters: p,
    do_saturation_mg_l: Number(doSat.toFixed(3)),
    min_do_mg_l: Number(minDo.toFixed(3)),
    final_do_mg_l: finalDo,
    critical_crossing_h: critH,
    warning_crossing_h: null,
    recovery_hours: null,
    affected_area_km2: area,
    summary: critH !== null
      ? `Under these simulated conditions, dissolved oxygen falls below 2.0 mg/L within ${critH} hours (min ${minDo.toFixed(2)} mg/L).`
      : `Oxygen reaches a simulated minimum of ${minDo.toFixed(2)} mg/L (final ${finalDo.toFixed(2)} mg/L) over ${p.duration_hours} hours.`,
    series,
    model_metadata: {
      engine: 'ABYSS Client-Side Offline ODE Mirror',
      equations: 'dDO/dt = P(t) - R_bio - R_decomp + K_a*(DO_sat - DO) + K_mix*(DO_bg - DO)',
      assumptions: ['Offline fallback mirror matching backend mass-balance formulation.'],
      data_mode: 'SIMULATED',
    },
  };
}
