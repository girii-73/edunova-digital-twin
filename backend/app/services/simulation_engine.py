"""Physics-based Dissolved Oxygen Mass-Balance Simulation Engine.

Independent from the trained ML model so hypothetical interventions can be
evaluated transparently using documented biogeochemical equations.

Governing ODE (mg/L per hour):
    dDO/dt = P(t) - R_bio - R_decomp + K_a * (DO_sat(T, S) - DO) + K_mix * (DO_bg - DO)

Terms:
    1. DO_sat(T, S) : Benson & Krause (1984) temperature- and salinity-adjusted
                      dissolved oxygen saturation concentration (mg/L).
    2. P(t)         : Diurnal photosynthetic O2 production (light-limited sine
                      daylight curve scaled by chlorophyll-a, nutrient index, and
                      self-shading attenuation at extreme bloom biomass).
    3. R_bio        : Autotrophic/heterotrophic water-column respiration scaled
                      by Q10 temperature response (Q10 = 1.9).
    4. R_decomp     : Microbial organic matter decomposition (BOD / algal bloom
                      decay), accelerating with algal concentration, nutrients,
                      and elevated temperature.
    5. K_a*(DO_sat-DO): Atmospheric gas exchange driven by wind speed (Wanninkhof-
                      style quadratic transfer velocity divided by mixed depth).
    6. K_mix*(DO_bg-DO): Lateral exchange & vertical circulation replenishing O2
                      toward offshore background Gulf of Mannar water (~6.2 mg/L).

Stability:
    4th-order Runge-Kutta (RK4) integration with internal sub-stepping (dt <= 0.1 h)
    and physical bounds clamping [0.0, 14.0] mg/L.
"""

from __future__ import annotations

import math
from dataclasses import asdict, dataclass


def classify_do_risk(do_mg_l: float) -> str:
    """Configurable demonstration hypoxia risk thresholds."""
    if do_mg_l < 2.0:
        return "CRITICAL"
    if do_mg_l < 3.0:
        return "WARNING"
    if do_mg_l < 5.0:
        return "WATCH"
    return "NORMAL"


def do_saturation_mg_l(temp_c: float, salinity_psu: float) -> float:
    """Benson & Krause (1984) approximation for seawater DO saturation (mg/L)."""
    t_k = temp_c + 273.15
    ln_c = (
        -139.34411
        + 1.575701e5 / t_k
        - 6.642308e7 / (t_k**2)
        + 1.243800e10 / (t_k**3)
        - 8.621949e11 / (t_k**4)
    )
    sal_factor = salinity_psu * (
        0.017674 - 10.754 / t_k + 2140.7 / (t_k**2)
    )
    return max(4.0, min(14.5, math.exp(ln_c - sal_factor)))


@dataclass
class SimulationInput:
    temperature_c: float = 29.2
    algal_conc_ug_l: float = 4.2
    nutrient_index: float = 0.35          # Normalized 0.0 (oligotrophic) – 1.0 (eutrophic)
    salinity_psu: float = 34.4
    circulation_ms: float = 0.38          # Current / mixing speed (m/s)
    wind_speed_ms: float = 4.8            # Wind speed at 10 m (m/s)
    initial_do_mg_l: float = 6.2
    depth_m: float = 4.5
    duration_hours: int = 48
    time_step_hours: float = 1.0


@dataclass
class SimulationPoint:
    step_hour: float
    dissolved_oxygen: float
    do_saturation: float
    photosynthesis_rate: float
    respiration_rate: float
    decomposition_rate: float
    reaeration_rate: float
    mixing_rate: float
    risk_level: str


PRESET_SCENARIOS: dict[str, dict] = {
    "normal": {
        "name": "Normal Marine Conditions",
        "description": "Balanced Gulf of Mannar reef baseline with healthy tidal circulation and low algal biomass.",
        "params": SimulationInput(
            temperature_c=28.6,
            algal_conc_ug_l=2.8,
            nutrient_index=0.25,
            salinity_psu=34.5,
            circulation_ms=0.45,
            wind_speed_ms=5.2,
            initial_do_mg_l=6.4,
            depth_m=4.5,
        ),
    },
    "severe_bloom": {
        "name": "Severe Algal Bloom",
        "description": "Post-monsoon Noctiluca scintillans bloom modeled after Oct 2021 Mandapam observations: intense decay, low wind, warm water.",
        "params": SimulationInput(
            temperature_c=31.2,
            algal_conc_ug_l=38.0,
            nutrient_index=0.88,
            salinity_psu=33.8,
            circulation_ms=0.11,
            wind_speed_ms=1.8,
            initial_do_mg_l=4.8,
            depth_m=4.0,
        ),
    },
    "heatwave": {
        "name": "Marine Heatwave",
        "description": "Sustained SST above 32.5 °C lowering oxygen solubility and elevating microbial respiration rates.",
        "params": SimulationInput(
            temperature_c=33.2,
            algal_conc_ug_l=9.5,
            nutrient_index=0.48,
            salinity_psu=35.4,
            circulation_ms=0.22,
            wind_speed_ms=2.4,
            initial_do_mg_l=5.6,
            depth_m=4.5,
        ),
    },
    "nutrient_pollution": {
        "name": "Nutrient Pollution",
        "description": "Elevated coastal runoff driving eutrophication, organic load buildup, and nocturnal oxygen sag.",
        "params": SimulationInput(
            temperature_c=29.8,
            algal_conc_ug_l=22.0,
            nutrient_index=0.95,
            salinity_psu=32.4,
            circulation_ms=0.20,
            wind_speed_ms=3.0,
            initial_do_mg_l=5.2,
            depth_m=3.8,
        ),
    },
    "reduced_circulation": {
        "name": "Reduced Water Circulation",
        "description": "Slack tide and stagnant stratification restricting lateral oxygen replenishment across shallow reefs.",
        "params": SimulationInput(
            temperature_c=30.4,
            algal_conc_ug_l=14.0,
            nutrient_index=0.58,
            salinity_psu=34.9,
            circulation_ms=0.04,
            wind_speed_ms=1.1,
            initial_do_mg_l=5.1,
            depth_m=5.0,
        ),
    },
    "recovery": {
        "name": "Ecosystem Recovery",
        "description": "Stronger monsoon winds, improved tidal flushing, and reduced nutrient input restoring hypoxic reef water.",
        "params": SimulationInput(
            temperature_c=27.8,
            algal_conc_ug_l=3.2,
            nutrient_index=0.20,
            salinity_psu=34.6,
            circulation_ms=0.68,
            wind_speed_ms=7.5,
            initial_do_mg_l=2.4,
            depth_m=4.5,
        ),
    },
}


def _flux_terms(do_val: float, hour: float, p: SimulationInput, do_sat: float) -> dict[str, float]:
    """Compute instantaneous oxygen mass-balance fluxes (mg/L/hr)."""
    # Daylight factor: peak solar irradiance around hour 12 of each 24h cycle
    phase = ((hour + 6.0) % 24.0) / 24.0 * 2.0 * math.pi
    light = max(0.0, math.sin(phase))

    # Temperature Q10 scaling (baseline 28 °C)
    q10_factor = 1.9 ** ((p.temperature_c - 28.0) / 10.0)

    # Self-shading suppresses net photosynthesis at very dense surface blooms
    shading = 1.0 / (1.0 + 0.045 * max(0.0, p.algal_conc_ug_l - 8.0))
    photosynthesis = 0.028 * p.algal_conc_ug_l * (0.55 + 0.9 * p.nutrient_index) * light * shading
    photosynthesis = min(0.55, photosynthesis)

    # Community & algal respiration (continuous 24h demand)
    respiration = (0.045 + 0.0115 * p.algal_conc_ug_l) * q10_factor

    # Microbial decomposition of organic bloom detritus (amplified over time during high blooms)
    decay_ramp = 1.0 + (0.45 * (hour / max(24.0, float(p.duration_hours))) if p.algal_conc_ug_l > 12.0 else 0.0)
    decomposition = (0.018 * p.nutrient_index + 0.0082 * p.algal_conc_ug_l * (0.5 + p.nutrient_index)) * q10_factor * decay_ramp

    # Wind-driven atmospheric gas exchange (simplified Wanninkhof transfer coefficient / depth)
    eff_depth = max(1.5, p.depth_m)
    k_a = (0.028 + 0.0105 * (p.wind_speed_ms ** 1.65)) / eff_depth
    reaeration = k_a * (do_sat - do_val)

    # Horizontal & vertical water circulation mixing toward offshore reference water
    do_background = min(do_sat, 6.3)
    k_mix = 0.012 + 0.24 * p.circulation_ms
    mixing = k_mix * (do_background - do_val)

    return {
        "photosynthesis": photosynthesis,
        "respiration": respiration,
        "decomposition": decomposition,
        "reaeration": reaeration,
        "mixing": mixing,
    }


def _d_do_dt(do_val: float, hour: float, p: SimulationInput, do_sat: float) -> float:
    f = _flux_terms(do_val, hour, p, do_sat)
    return f["photosynthesis"] - f["respiration"] - f["decomposition"] + f["reaeration"] + f["mixing"]


def run_simulation(params: SimulationInput) -> dict:
    """Execute RK4 numerical integration of the DO mass-balance model."""
    do_sat = do_saturation_mg_l(params.temperature_c, params.salinity_psu)
    dt_out = max(0.25, min(2.0, float(params.time_step_hours)))
    duration = max(6, min(168, int(params.duration_hours)))
    sub_steps = max(4, int(math.ceil(dt_out / 0.1)))
    h = dt_out / sub_steps

    do_curr = max(0.0, min(14.0, float(params.initial_do_mg_l)))
    series: list[SimulationPoint] = []

    min_do = do_curr
    critical_crossing_h: float | None = None if do_curr >= 2.0 else 0.0
    warning_crossing_h: float | None = None if do_curr >= 3.0 else 0.0
    recovery_hours: float | None = None
    was_hypoxic = do_curr < 3.0

    total_steps = int(round(duration / dt_out))
    for i in range(total_steps + 1):
        t = round(i * dt_out, 3)
        f = _flux_terms(do_curr, t, params, do_sat)
        series.append(
            SimulationPoint(
                step_hour=t,
                dissolved_oxygen=round(do_curr, 3),
                do_saturation=round(do_sat, 3),
                photosynthesis_rate=round(f["photosynthesis"], 4),
                respiration_rate=round(f["respiration"], 4),
                decomposition_rate=round(f["decomposition"], 4),
                reaeration_rate=round(f["reaeration"], 4),
                mixing_rate=round(f["mixing"], 4),
                risk_level=classify_do_risk(do_curr),
            )
        )

        if do_curr < min_do:
            min_do = do_curr
        if critical_crossing_h is None and do_curr < 2.0:
            critical_crossing_h = t
        if warning_crossing_h is None and do_curr < 3.0:
            warning_crossing_h = t
        if do_curr < 3.0:
            was_hypoxic = True
        if was_hypoxic and recovery_hours is None and do_curr >= 5.0:
            recovery_hours = t

        if i == total_steps:
            break

        # RK4 integration sub-steps
        t_sub = t
        for _ in range(sub_steps):
            k1 = _d_do_dt(do_curr, t_sub, params, do_sat)
            k2 = _d_do_dt(do_curr + 0.5 * h * k1, t_sub + 0.5 * h, params, do_sat)
            k3 = _d_do_dt(do_curr + 0.5 * h * k2, t_sub + 0.5 * h, params, do_sat)
            k4 = _d_do_dt(do_curr + h * k3, t_sub + h, params, do_sat)
            do_curr = max(0.05, min(14.0, do_curr + (h / 6.0) * (k1 + 2.0 * k2 + 2.0 * k3 + k4)))
            t_sub += h

    # Spatial extent estimate (illustrative Gulf of Mannar shallow shelf footprint)
    if min_do >= 5.0:
        affected_area_km2 = 0.0
    else:
        severity_ratio = max(0.0, (5.0 - min_do) / 5.0)
        bloom_spread = 1.0 + min(2.2, params.algal_conc_ug_l / 18.0)
        stagnation_factor = 1.0 + max(0.0, 0.45 - params.circulation_ms) * 2.0
        affected_area_km2 = round(min(420.0, 14.5 * severity_ratio * bloom_spread * stagnation_factor * 2.4), 1)

    # Plain-language summary strictly derived from computed trajectory
    final_do = series[-1].dissolved_oxygen
    if critical_crossing_h is not None and critical_crossing_h > 0:
        summary = (
            f"Under these simulated conditions, dissolved oxygen falls below the 2.0 mg/L critical "
            f"threshold within {critical_crossing_h:.1f} hours, reaching a minimum of {min_do:.2f} mg/L "
            f"(estimated shallow-shelf affected footprint: ~{affected_area_km2:.1f} km²)."
        )
    elif critical_crossing_h == 0.0 and recovery_hours is not None:
        summary = (
            f"Starting in critical hypoxia ({params.initial_do_mg_l:.1f} mg/L), improved mixing and aeration "
            f"restore oxygen to healthy levels (≥ 5.0 mg/L) in approximately {recovery_hours:.1f} hours."
        )
    elif critical_crossing_h == 0.0:
        summary = (
            f"Oxygen begins below the critical threshold (2.0 mg/L) and remains stressed, ending at "
            f"{final_do:.2f} mg/L after {duration} hours."
        )
    elif min_do < 3.0:
        summary = (
            f"Conditions push oxygen into the Warning band (< 3.0 mg/L) with a minimum of {min_do:.2f} mg/L "
            f"at saturation {do_sat:.2f} mg/L. Prolonged exposure stresses shallow reef corals and cage aquaculture."
        )
    elif min_do < 5.0:
        summary = (
            f"Mild oxygen sag pushes levels into the Watch band (minimum {min_do:.2f} mg/L) without crossing "
            f"into acute hypoxia during the {duration}-hour window."
        )
    else:
        summary = (
            f"Healthy oxygenation is maintained throughout the {duration}-hour simulation "
            f"(minimum {min_do:.2f} mg/L vs {do_sat:.2f} mg/L saturation)."
        )

    return {
        "parameters": asdict(params),
        "do_saturation_mg_l": round(do_sat, 3),
        "min_do_mg_l": round(min_do, 3),
        "final_do_mg_l": round(final_do, 3),
        "critical_crossing_h": critical_crossing_h,
        "warning_crossing_h": warning_crossing_h,
        "recovery_hours": recovery_hours,
        "affected_area_km2": affected_area_km2,
        "summary": summary,
        "series": [asdict(pt) for pt in series],
        "model_metadata": {
            "engine": "ABYSS Mass-Balance ODE v1.0 (RK4)",
            "equations": "dDO/dt = P(t) - R_bio - R_decomp + K_a*(DO_sat - DO) + K_mix*(DO_bg - DO)",
            "assumptions": [
                "Well-mixed coastal layer over user-specified depth (Gulf of Mannar shallow shelf 3–8 m).",
                "Benson & Krause (1984) DO saturation dependent on water temperature and salinity.",
                "Spatial affected area is an illustrative shelf estimate, not a 3D hydrodynamic forecast.",
            ],
            "data_mode": "SIMULATED",
        },
    }


def compare_simulations(baseline_params: SimulationInput, modified_params: SimulationInput) -> dict:
    """Run two independent scenarios and return synchronized comparison deltas."""
    base = run_simulation(baseline_params)
    mod = run_simulation(modified_params)

    paired = []
    n = min(len(base["series"]), len(mod["series"]))
    for i in range(n):
        b = base["series"][i]
        m = mod["series"][i]
        paired.append({
            "step_hour": b["step_hour"],
            "baseline_do": b["dissolved_oxygen"],
            "modified_do": m["dissolved_oxygen"],
            "delta_do": round(m["dissolved_oxygen"] - b["dissolved_oxygen"], 3),
        })

    base_cross = base["critical_crossing_h"]
    mod_cross = mod["critical_crossing_h"]
    if base_cross is not None and mod_cross is not None:
        cross_delta = round(mod_cross - base_cross, 1)
    else:
        cross_delta = None

    return {
        "baseline": base,
        "modified": mod,
        "comparison": {
            "min_do_delta_mg_l": round(mod["min_do_mg_l"] - base["min_do_mg_l"], 3),
            "final_do_delta_mg_l": round(mod["final_do_mg_l"] - base["final_do_mg_l"], 3),
            "affected_area_delta_km2": round(mod["affected_area_km2"] - base["affected_area_km2"], 1),
            "critical_crossing_delta_h": cross_delta,
            "paired_series": paired,
        },
    }
