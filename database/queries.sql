-- ============================================================================
-- ABYSS — Sample Analytical Queries (PostgreSQL + PostGIS)
-- Team OrginW | SDG 14 – Life Below Water
-- ============================================================================

-- 1. Historical dissolved oxygen trend (daily min/avg/max) for Mandapam North
SELECT
    DATE_TRUNC('day', r.recorded_at) AS day,
    COUNT(*) AS reading_count,
    ROUND(AVG(r.dissolved_oxygen)::numeric, 2) AS avg_do_mg_l,
    ROUND(MIN(r.dissolved_oxygen)::numeric, 2) AS min_do_mg_l,
    ROUND(MAX(r.dissolved_oxygen)::numeric, 2) AS max_do_mg_l,
    ROUND(AVG(r.chlorophyll_ug_l)::numeric, 2) AS avg_chl_ug_l
FROM environmental_readings r
JOIN monitoring_stations s ON s.id = r.station_id
WHERE s.station_code = 'GOM-MDP-01'
  AND r.is_forecast = FALSE
GROUP BY DATE_TRUNC('day', r.recorded_at)
ORDER BY day DESC;

-- 2. Stations currently experiencing Watch, Warning, or Critical low oxygen (< 5 mg/L)
SELECT
    station_code,
    station_name,
    locality,
    dissolved_oxygen,
    temperature_c,
    chlorophyll_ug_l,
    hypoxia_status,
    data_mode,
    recorded_at
FROM v_latest_station_readings
WHERE dissolved_oxygen < 5.0
ORDER BY dissolved_oxygen ASC;

-- 3. Regions affected by hypoxia with spatial station count (PostGIS)
SELECT
    gr.name AS region_name,
    gr.region_type,
    COUNT(DISTINCT ms.id) AS total_stations,
    COUNT(DISTINCT CASE WHEN r.dissolved_oxygen < 3.0 THEN ms.id END) AS hypoxic_stations,
    ROUND(MIN(r.dissolved_oxygen)::numeric, 2) AS lowest_do_mg_l
FROM geographical_regions gr
JOIN monitoring_stations ms ON ms.region_id = gr.id
JOIN environmental_readings r ON r.station_id = ms.id
WHERE r.recorded_at >= NOW() - INTERVAL '48 hours'
  AND r.is_forecast = FALSE
GROUP BY gr.id, gr.name, gr.region_type
ORDER BY lowest_do_mg_l ASC;

-- 4. Environmental parameter comparison across stations
SELECT
    s.locality,
    ROUND(AVG(r.temperature_c)::numeric, 2) AS mean_temp_c,
    ROUND(AVG(r.salinity_psu)::numeric, 2) AS mean_salinity_psu,
    ROUND(AVG(r.ph)::numeric, 2) AS mean_ph,
    ROUND(AVG(r.chlorophyll_ug_l)::numeric, 2) AS mean_chl_ug_l,
    ROUND(AVG(r.current_speed_ms)::numeric, 3) AS mean_current_ms
FROM monitoring_stations s
JOIN environmental_readings r ON r.station_id = s.id
WHERE r.is_forecast = FALSE
GROUP BY s.locality
ORDER BY mean_chl_ug_l DESC;

-- 5. Prediction vs actual performance evaluation (chronological verification)
SELECT
    m.model_name,
    m.horizon_hours,
    COUNT(*) AS verified_predictions,
    ROUND(AVG(ABS(p.predicted_do - p.actual_do))::numeric, 3) AS observed_mae,
    ROUND(SQRT(AVG(POWER(p.predicted_do - p.actual_do, 2)))::numeric, 3) AS observed_rmse
FROM predictions p
JOIN ml_models m ON m.id = p.model_id
WHERE p.actual_do IS NOT NULL
GROUP BY m.model_name, m.horizon_hours
ORDER BY m.horizon_hours, observed_mae ASC;

-- 6. Previous simulation retrieval with input parameters
SELECT
    sr.run_uid,
    sr.name,
    sr.preset_key,
    sp.temperature_c,
    sp.algal_conc_ug_l,
    sp.circulation_ms,
    sr.min_do_result,
    sr.critical_crossing_h,
    sr.affected_area_km2,
    sr.created_at
FROM simulation_runs sr
JOIN simulation_parameters sp ON sp.simulation_run_id = sr.id
ORDER BY sr.created_at DESC
LIMIT 20;

-- 7. Active and resolved alerts audit log
SELECT
    a.alert_uid,
    s.station_code,
    a.alert_type,
    a.severity,
    a.status,
    a.parameter_name,
    a.current_value,
    a.predicted_value,
    a.data_mode,
    a.detected_at,
    a.resolved_at
FROM alerts a
JOIN monitoring_stations s ON s.id = a.station_id
ORDER BY
    CASE a.status WHEN 'ACTIVE' THEN 1 WHEN 'ACKNOWLEDGED' THEN 2 ELSE 3 END,
    a.detected_at DESC;
