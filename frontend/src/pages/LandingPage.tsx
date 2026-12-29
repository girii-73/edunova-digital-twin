import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  ChevronDown,
  Cpu,
  Eye,
  ShieldAlert,
  Waves,
} from 'lucide-react';
import { HeroOceanScene } from '../components/three/HeroOceanScene';
import {
  AnimatedContent,
  BlurText,
  CountUp,
  SpotlightCard,
  VerticalCutReveal,
} from '../components/ui/MotionPrimitives';
import { Footer } from '../components/Footer';
import { api } from '../lib/api';
import { EcologicalIncident, OverviewData } from '../types/abyss';
import { useAbyssStore } from '../store/useAbyssStore';

const FALLBACK_INCIDENTS: EcologicalIncident[] = [
  {
    id: 1, title: '2019 Shingle Island Coral Mortality', incident_type: 'ALGAL_BLOOM', severity: 'HIGH',
    start_date: '2019-09-12', end_date: '2019-10-04', min_observed_do: 1.8, peak_temp_c: 31.0,
    causative_organism: 'Noctiluca scintillans', affected_locations: 'Shingle Island, Mandapam Group',
    ecological_impact: 'Dense bloom caused acute oxygen depletion (< 2 mg/L) and mortality across shallow Acropora and Montipora reefs.',
    economic_impact: 'Disrupted artisanal reef fisheries near Mandapam.', reference_url: 'https://www.thehindu.com/', data_mode: 'HISTORICAL',
  },
  {
    id: 2, title: '2020 Recurring Post-Monsoon Bloom', incident_type: 'HYPOXIA', severity: 'MODERATE',
    start_date: '2020-09-20', end_date: '2020-10-18', min_observed_do: 2.3, peak_temp_c: 30.6,
    causative_organism: 'Noctiluca scintillans', affected_locations: 'Mandapam, Kurusadai, Kilakarai',
    ecological_impact: 'Second consecutive outbreak brought low dissolved oxygen and localized ammonia spikes.',
    economic_impact: 'Temporary suspension of nearshore fishing activities.', reference_url: 'https://pubmed.ncbi.nlm.nih.gov/', data_mode: 'HISTORICAL',
  },
  {
    id: 3, title: '2021 Mass Hypoxia & Fish Kill', incident_type: 'FISH_KILL', severity: 'CRITICAL',
    start_date: '2021-10-02', end_date: '2021-11-29', min_observed_do: 0.6, peak_temp_c: 31.4,
    causative_organism: 'Noctiluca scintillans', affected_locations: 'Mandapam, Rameswaram, Shingle Island',
    ecological_impact: 'Two-month bloom drove near-zero DO pockets, mass fish kills, and >70% localized branching coral loss.',
    economic_impact: 'Severe fatalities in sea-cage mariculture and coastal livelihood losses.', reference_url: 'https://earthobservatory.nasa.gov/', data_mode: 'HISTORICAL',
  },
];

const WORKFLOW_STEPS = [
  {
    icon: Eye,
    title: 'Observe',
    desc: 'Collect environmental parameters from coastal buoys, ocean models, and sensor nodes across the Gulf of Mannar.',
  },
  {
    icon: Activity,
    title: 'Understand',
    desc: 'Visualize underwater depth profiles, chlorophyll blooms, currents, and oxygen trends inside a unified 3D twin.',
  },
  {
    icon: Cpu,
    title: 'Predict',
    desc: 'Forecast dissolved oxygen depletion and hypoxia risk at +6h, +12h, and +24h horizons using trained ML pipelines.',
  },
  {
    icon: ShieldAlert,
    title: 'Respond',
    desc: 'Issue early warnings and test intervention scenarios before ecosystems cross critical hypoxic thresholds.',
  },
];

export const LandingPage: React.FC = () => {
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [incidents, setIncidents] = useState<EcologicalIncident[]>(FALLBACK_INCIDENTS);
  const startDemo = useAbyssStore((s) => s.startDemo);

  useEffect(() => {
    api.overview().then(setOverview).catch(() => {});
    api.incidents().then((res) => { if (res.length) setIncidents(res); }).catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-[#030B12] text-[#F1F7FA]">
      {/* HERO SECTION — Full-viewport cinematic underwater canvas */}
      <section className="relative flex min-h-screen flex-col justify-center overflow-hidden">
        <div className="absolute inset-0 z-0">
          <HeroOceanScene />
        </div>
        {/* Subtle vignette for guaranteed text contrast */}
        <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-b from-[#030B12]/65 via-[#030B12]/35 to-[#030B12]" />
        <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-r from-[#030B12]/80 via-[#030B12]/35 to-transparent" />

        <div className="relative z-20 mx-auto w-full max-w-[1400px] px-6 pt-20 pb-24">
          <div className="max-w-2xl">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#1B3543] bg-[#071722]/85 px-3.5 py-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-[#36E5D0]"
            >
              <Waves className="h-3.5 w-3.5" />
              Marine Intelligence Platform
            </motion.div>

            <h1 className="font-heading text-5xl font-bold leading-[1.06] tracking-tight text-[#F1F7FA] sm:text-6xl lg:text-[4.4rem]">
              <VerticalCutReveal delay={0.05}>Predicting the</VerticalCutReveal>
              <VerticalCutReveal delay={0.18} className="text-[#36E5D0]">
                ocean&apos;s next breath.
              </VerticalCutReveal>
            </h1>

            <BlurText
              delay={0.28}
              className="mt-6 max-w-xl text-base leading-relaxed text-[#ABC0CD] sm:text-lg"
              text="An intelligent digital twin that monitors marine ecosystems, forecasts oxygen depletion and reveals emerging ecological risks across the Gulf of Mannar."
            />

            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.4 }}
              className="mt-9 flex flex-wrap items-center gap-3.5"
            >
              <Link
                to="/twin"
                className="inline-flex items-center gap-2 rounded-lg bg-[#36E5D0] px-5 py-3 text-sm font-semibold text-[#030B12] transition-opacity hover:opacity-90"
              >
                Launch Digital Twin
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#problem"
                className="inline-flex items-center gap-2 rounded-lg border border-[#1B3543] bg-[#071722]/85 px-5 py-3 text-sm font-medium text-[#F1F7FA] transition-colors hover:border-[#36E5D0]/50"
              >
                Explore the Science
              </a>
              <button
                onClick={startDemo}
                className="inline-flex items-center gap-1.5 px-3 py-3 text-sm font-medium text-[#ABC0CD] transition-colors hover:text-[#36E5D0]"
              >
                Watch 90s Crisis Demo →
              </button>
            </motion.div>

            {/* Transparent compact telemetry summary bar */}
            <div className="mt-12 grid max-w-xl grid-cols-3 gap-4 border-t border-[#1B3543]/80 pt-6">
              <div>
                <div className="text-2xl font-semibold text-[#F1F7FA]">
                  <CountUp end={overview?.station_count ?? 8} />
                </div>
                <div className="mt-0.5 text-xs text-[#ABC0CD]">Gulf Stations</div>
              </div>
              <div>
                <div className="text-2xl font-semibold text-[#42D6A4]">
                  <CountUp end={overview?.avg_dissolved_oxygen ?? 4.5} decimals={1} suffix=" mg/L" />
                </div>
                <div className="mt-0.5 text-xs text-[#ABC0CD]">Mean DO (Simulated)</div>
              </div>
              <div>
                <div className="text-2xl font-semibold text-[#F5B94C]">
                  <CountUp end={overview?.historical_incidents ?? 3} suffix=" yrs" />
                </div>
                <div className="mt-0.5 text-xs text-[#ABC0CD]">HAB Case Archive</div>
              </div>
            </div>
          </div>
        </div>

        {/* Scroll Indicator */}
        <a
          href="#problem"
          aria-label="Scroll to problem statement"
          className="absolute bottom-6 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-1 text-[11px] font-mono uppercase tracking-[0.18em] text-[#ABC0CD]/80 transition-colors hover:text-[#36E5D0]"
        >
          <span>Descend</span>
          <ChevronDown className="h-4 w-4 animate-bounce" />
        </a>
      </section>

      {/* PROBLEM SECTION — Depth gradient transition */}
      <section
        id="problem"
        className="relative bg-gradient-to-b from-[#030B12] via-[#071722] to-[#040e16] py-24"
      >
        <div className="mx-auto max-w-[1400px] px-6">
          <AnimatedContent>
            <span className="font-mono text-xs uppercase tracking-[0.2em] text-[#4DA8FF]">
              Gulf of Mannar · Tamil Nadu, India
            </span>
            <h2 className="mt-3 max-w-2xl font-heading text-3xl font-bold text-[#F1F7FA] sm:text-5xl">
              When the ocean runs out of oxygen.
            </h2>
            <p className="mt-5 max-w-3xl text-base leading-relaxed text-[#ABC0CD] sm:text-lg">
              Between 2019 and 2021, recurring post-monsoon harmful algal blooms driven by{' '}
              <em className="text-[#F1F7FA]">Noctiluca scintillans</em> triggered severe hypoxia
              across Mandapam, Shingle Island, and Rameswaram. As dense blooms respired overnight
              and decayed, dissolved oxygen dropped below{' '}
              <span className="tabular text-[#FF626D]">2.0 mg/L</span>—suffocating branching
              corals, wild reef fish, and coastal sea-cage aquaculture.
            </p>
          </AnimatedContent>

          {/* Historical Timeline */}
          <div className="mt-14 grid gap-6 md:grid-cols-3">
            {incidents.map((inc, idx) => (
              <AnimatedContent key={inc.id} delay={idx * 0.08}>
                <SpotlightCard className="h-full p-6">
                  <div className="flex items-center justify-between">
                    <span className="tabular text-sm font-semibold text-[#36E5D0]">
                      {inc.start_date.slice(0, 4)}
                    </span>
                    <span
                      className={`rounded border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${
                        inc.severity === 'CRITICAL'
                          ? 'border-[#FF626D]/45 bg-[#FF626D]/12 text-[#FF626D]'
                          : inc.severity === 'HIGH'
                          ? 'border-[#F5B94C]/45 bg-[#F5B94C]/12 text-[#F5B94C]'
                          : 'border-[#4DA8FF]/45 bg-[#4DA8FF]/12 text-[#4DA8FF]'
                      }`}
                    >
                      {inc.severity}
                    </span>
                  </div>
                  <h3 className="mt-4 font-heading text-xl font-semibold text-[#F1F7FA]">
                    {inc.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#ABC0CD]">
                    {inc.ecological_impact}
                  </p>
                  <div className="mt-5 grid grid-cols-2 gap-3 border-t border-[#1B3543] pt-4 text-xs">
                    <div>
                      <span className="block text-[#ABC0CD]">Min DO</span>
                      <span className="tabular text-sm font-medium text-[#FF626D]">
                        {inc.min_observed_do != null ? `${inc.min_observed_do.toFixed(1)} mg/L` : 'N/A'}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[#ABC0CD]">Peak SST</span>
                      <span className="tabular text-sm font-medium text-[#F5B94C]">
                        {inc.peak_temp_c != null ? `${inc.peak_temp_c.toFixed(1)} °C` : 'N/A'}
                      </span>
                    </div>
                  </div>
                  <div className="mt-3 text-[11px] text-[#ABC0CD]/75">
                    {inc.affected_locations}
                  </div>
                </SpotlightCard>
              </AnimatedContent>
            ))}
          </div>

          <p className="mt-6 text-xs text-[#ABC0CD]/75">
            Sources: CMFRI Gulf of Mannar assessments, Suganthi Devadason Marine Research Institute (SDMRI),
            NASA Earth Observatory (2021), and published Indian coastal bloom literature.
          </p>
        </div>
      </section>

      {/* HOW IT WORKS SECTION */}
      <section className="border-t border-[#1B3543]/70 bg-[#030B12] py-24">
        <div className="mx-auto max-w-[1400px] px-6">
          <AnimatedContent>
            <span className="font-mono text-xs uppercase tracking-[0.2em] text-[#36E5D0]">
              Architecture
            </span>
            <h2 className="mt-3 font-heading text-3xl font-bold text-[#F1F7FA] sm:text-4xl">
              From ocean observation to early action.
            </h2>
          </AnimatedContent>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW_STEPS.map((step, i) => {
              const Icon = step.icon;
              return (
                <AnimatedContent key={step.title} delay={i * 0.06}>
                  <SpotlightCard className="h-full p-6">
                    <div className="flex items-center justify-between">
                      <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#1B3543] bg-[#0C202D] text-[#36E5D0]">
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="tabular text-xs text-[#ABC0CD]/60">0{i + 1}</span>
                    </div>
                    <h3 className="mt-5 font-heading text-xl font-semibold text-[#F1F7FA]">
                      {step.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#ABC0CD]">{step.desc}</p>
                  </SpotlightCard>
                </AnimatedContent>
              );
            })}
          </div>

          <AnimatedContent delay={0.18} className="mt-14">
            <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-[#1B3543] bg-[#071722] p-8 sm:flex-row sm:items-center sm:p-10">
              <div>
                <h3 className="font-heading text-2xl font-bold text-[#F1F7FA]">
                  Step inside the Gulf of Mannar Digital Twin.
                </h3>
                <p className="mt-2 max-w-xl text-sm text-[#ABC0CD]">
                  Explore 3D bathymetry, inspect ML oxygen forecasts, and stress-test ecological
                  scenarios directly in your browser. Zero login required.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link
                  to="/scenario-lab"
                  className="rounded-lg border border-[#1B3543] bg-[#0C202D] px-4 py-2.5 text-sm font-medium text-[#F1F7FA] transition-colors hover:border-[#36E5D0]/50"
                >
                  Open Scenario Lab
                </Link>
                <Link
                  to="/twin"
                  className="inline-flex items-center gap-2 rounded-lg bg-[#36E5D0] px-5 py-2.5 text-sm font-semibold text-[#030B12] transition-opacity hover:opacity-90"
                >
                  Launch Digital Twin
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </AnimatedContent>
        </div>
      </section>

      <Footer />
    </div>
  );
};
