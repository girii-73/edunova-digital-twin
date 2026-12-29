export type DataMode = 'LIVE' | 'MODELLED' | 'HISTORICAL' | 'SIMULATED';
export type RiskLevel = 'NORMAL' | 'WATCH' | 'WARNING' | 'CRITICAL';
export type TwinViewMode = 'map' | '3d' | 'underwater';
export type GraphicsQuality = 'low' | 'balanced' | 'high';

export interface LatestReading {
  recorded_at: string;
  data_mode: DataMode;
  source_name: string;
  dissolved_oxygen: number | null;
  temperature_c: number | null;
  salinity_psu: number | null;
  ph: number | null;
  chlorophyll_ug_l: number | null;
  turbidity_ntu: number | null;
  current_speed_ms: number | null;
  current_dir_deg: number | null;
  wind_speed_ms: number | null;
  wave_height_m: number | null;
  ammonia_mg_l: number | null;
  risk_level: RiskLevel;
}

export interface MonitoringStation {
  id: number;
  station_code: string;
  name: string;
  locality: string;
  region_id: number | null;
  latitude: number;
  longitude: number;
  depth_m: number;
  station_type: string;
  status: string;
  description: string | null;
  latest_reading: LatestReading | null;
}

export interface TimelinePoint {
  offset_hours: number;
  recorded_at: string;
  is_forecast: boolean;
  data_mode: DataMode;
  dissolved_oxygen: number | null;
  lower_bound_do?: number;
  upper_bound_do?: number;
  hypoxia_probability?: number;
  temperature_c: number | null;
  salinity_psu: number | null;
  ph: number | null;
  chlorophyll_ug_l: number | null;
  turbidity_ntu: number | null;
  current_speed_ms: number | null;
  wind_speed_ms: number | null;
  risk_level: RiskLevel;
}

export interface ForecastDriver {
  feature: string;
  label: string;
  value: number;
  importance: number;
  direction: 'UP' | 'DOWN';
  explanation: string;
}

export interface StationPrediction {
  current_do: number;
  forecasts: {
    horizon_hours: number;
    predicted_do: number;
    lower_bound_do: number;
    upper_bound_do: number;
    hypoxia_probability: number;
    risk_level: RiskLevel;
  }[];
  predicted_min_do: number;
  threshold_crossing_hours: number | null;
  overall_risk: RiskLevel;
  drivers: ForecastDriver[];
  using_trained_model: boolean;
  correlation_notice: string;
  dataset_disclosure: string;
}

export interface StationTimelineResponse {
  station: {
    id: number;
    station_code: string;
    name: string;
    locality: string;
    latitude: number;
    longitude: number;
    depth_m: number;
  };
  summary: string;
  prediction: StationPrediction;
  timeline: TimelinePoint[];
}

export interface SimulationParams {
  temperature_c: number;
  algal_conc_ug_l: number;
  nutrient_index: number;
  salinity_psu: number;
  circulation_ms: number;
  wind_speed_ms: number;
  initial_do_mg_l: number;
  depth_m: number;
  duration_hours: number;
  time_step_hours: number;
}

export interface SimulationPoint {
  step_hour: number;
  dissolved_oxygen: number;
  do_saturation: number;
  photosynthesis_rate: number;
  respiration_rate: number;
  decomposition_rate: number;
  reaeration_rate: number;
  mixing_rate: number;
  risk_level: RiskLevel;
}

export interface SimulationOutput {
  parameters: SimulationParams;
  do_saturation_mg_l: number;
  min_do_mg_l: number;
  final_do_mg_l: number;
  critical_crossing_h: number | null;
  warning_crossing_h: number | null;
  recovery_hours: number | null;
  affected_area_km2: number;
  summary: string;
  series: SimulationPoint[];
  saved_run_id?: number;
  saved_run_uid?: string;
  model_metadata: {
    engine: string;
    equations: string;
    assumptions: string[];
    data_mode: DataMode;
  };
}

export interface SimulationPreset {
  key: string;
  name: string;
  description: string;
  params: SimulationParams;
}

export interface EcologicalIncident {
  id: number;
  title: string;
  incident_type: string;
  severity: string;
  start_date: string;
  end_date: string | null;
  min_observed_do: number | null;
  peak_temp_c: number | null;
  causative_organism: string | null;
  affected_locations: string | null;
  ecological_impact: string;
  economic_impact: string | null;
  reference_url: string | null;
  data_mode: DataMode;
}

export interface AlertItem {
  id: number;
  alert_uid: string;
  station_id: number;
  station_code: string;
  station_name: string;
  locality: string;
  alert_type: string;
  severity: string;
  status: 'ACTIVE' | 'ACKNOWLEDGED' | 'RESOLVED';
  parameter_name: string;
  current_value: number | null;
  predicted_value: number | null;
  unit: string | null;
  message: string;
  suggested_action: string;
  data_mode: DataMode;
  detected_at: string;
  acknowledged_at: string | null;
  resolved_at: string | null;
}

export interface OverviewData {
  station_count: number;
  hypoxic_stations: number;
  avg_dissolved_oxygen: number | null;
  min_dissolved_oxygen: number | null;
  active_alerts: number;
  historical_incidents: number;
  saved_simulations: number;
  total_readings: number;
  primary_data_mode: DataMode;
  data_notice: string;
}

export interface GeographicalRegion {
  id: number;
  code: string;
  name: string;
  region_type: string;
  description: string | null;
  area_km2: number | null;
  is_protected: boolean;
  source_note: string | null;
  boundary_geojson: any;
}
