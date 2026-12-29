# ABYSS — Simulation Engine Equations & Assumptions

**Module:** `backend/app/services/simulation_engine.py`  
**Team:** OrginW | **Domain:** Gulf of Mannar Shallow Reef Ecosystem

## Governing Equation (Dissolved Oxygen Mass-Balance)

$$\frac{dDO}{dt} = P(t) - R_{\text{bio}} - R_{\text{decomp}} + K_a \cdot (DO_{\text{sat}}(T, S) - DO) + K_{\text{mix}} \cdot (DO_{\text{bg}} - DO)$$

Where concentrations are in **mg/L** and time $t$ is in **hours**.

## Flux Terms

1. **Benson & Krause (1984) DO Saturation** ($DO_{\text{sat}}(T, S)$):  
   Temperature- and salinity-dependent equilibrium solubility of molecular oxygen in seawater. Warmer, saltier water holds less oxygen.
2. **Photosynthetic Production** ($P(t)$):  
   Diurnal solar light curve ($\max(0, \sin(\text{phase}))$) scaled by chlorophyll-a concentration, nutrient availability, and self-shading attenuation above 8 µg/L.
3. **Biological Respiration** ($R_{\text{bio}}$):  
   Continuous 24-hour autotrophic and heterotrophic oxygen consumption scaled by $Q_{10} = 1.9$ relative to 28 °C.
4. **Microbial Organic Decomposition** ($R_{\text{decomp}}$):  
   Biochemical oxygen demand from decaying algal biomass and nutrient load, ramping gently over time during intense blooms (`Chl-a > 12 µg/L`).
5. **Atmospheric Reaeration** ($K_a \cdot (DO_{\text{sat}} - DO)$):  
   Wind-driven gas transfer velocity divided by mixed-layer depth (`eff_depth = max(1.5, depth_m)`).
6. **Lateral Mixing / Circulation** ($K_{\text{mix}} \cdot (DO_{\text{bg}} - DO)$):  
   Flushing toward well-oxygenated offshore Gulf of Mannar reference water (`~6.3 mg/L`).

## Numerical Stability
- Integrated via **4th-order Runge–Kutta (RK4)** with internal sub-stepping ($\Delta t_{\text{sub}} \le 0.1\,\text{h}$).
- Physically bounded to `[0.05, 14.0] mg/L`.

## Key Limitations
- Assumes a well-mixed coastal layer (single-box vertical column) rather than a full 3D Navier–Stokes ocean circulation model.
- Does not explicitly model toxic free ammonia (`NH3`) speciation or sediment sulfide fluxes observed during peak 2021 *Noctiluca scintillans* decay.
- Reported affected area (`km²`) is an illustrative shallow-shelf scaling metric, not a hydrodynamic plume contour.
- Scenario Lab simulations are strictly labelled `SIMULATED` and operate independently from the trained XGBoost ML models.
