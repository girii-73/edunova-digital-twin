import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  X,
} from 'lucide-react';
import { FALLBACK_PRESETS, runLocalSimulationFallback } from '../lib/fallbackData';
import { useAbyssStore } from '../store/useAbyssStore';
import { DataModeBadge } from './ui/MotionPrimitives';

const DEMO_STEPS = [
  {
    title: 'Step 1 — Normal Marine Conditions',
    caption: 'Baseline Gulf of Mannar reef water: 28.6 °C, chlorophyll-a 2.8 µg/L, healthy circulation (0.45 m/s) maintaining DO > 6.0 mg/L.',
    route: '/twin',
    preset: 'normal' as const,
    hour: 0,
    view: '3d' as const,
  },
  {
    title: 'Step 2 — Post-Monsoon Algal Bloom Emerges',
    caption: 'Warm, calm water triggers a simulated Noctiluca scintillans bloom (Chl-a surging to 38 µg/L) across Mandapam & Shingle Island.',
    route: '/twin',
    preset: 'severe_bloom' as const,
    hour: 4,
    view: '3d' as const,
  },
  {
    title: 'Step 3 — Dissolved Oxygen Declines Rapidly',
    caption: 'Nocturnal respiration and organic matter decomposition begin outpacing surface reaeration and weak tidal mixing.',
    route: '/twin',
    preset: 'severe_bloom' as const,
    hour: 12,
    view: 'underwater' as const,
  },
  {
    title: 'Step 4 — Predicted Threshold Crossing',
    caption: 'Forecast projections warn oxygen will breach the critical 2.0 mg/L threshold before overnight recovery can occur.',
    route: '/predictions',
    preset: 'severe_bloom' as const,
    hour: 18,
    view: '3d' as const,
  },
  {
    title: 'Step 5 — Simulated Hypoxic Zone Expansion',
    caption: 'Shallow reef pockets across Mandapam and Shingle Island transition into critical risk bands on the Gulf of Mannar map.',
    route: '/twin',
    preset: 'severe_bloom' as const,
    hour: 24,
    view: 'map' as const,
  },
  {
    title: 'Step 6 — Automated Early Warning Issued',
    caption: 'The Early Warning System generates prioritized alerts for mariculture operators and coastal fisheries teams.',
    route: '/alerts',
    preset: 'severe_bloom' as const,
    hour: 24,
    view: 'map' as const,
  },
  {
    title: 'Step 7 — Testing Recovery Intervention',
    caption: 'In Scenario Lab, stronger circulation (0.68 m/s) and monsoon wind mixing are simulated against the hypoxic bloom baseline.',
    route: '/scenario-lab',
    preset: 'recovery' as const,
    hour: 12,
    view: '3d' as const,
  },
  {
    title: 'Step 8 — Comparing Outcomes',
    caption: 'Improved flushing and lower nutrient loading lift dissolved oxygen out of danger—demonstrating proactive decision support.',
    route: '/scenario-lab',
    preset: 'recovery' as const,
    hour: 24,
    view: '3d' as const,
  },
];

export const DemoOverlay: React.FC = () => {
  const navigate = useNavigate();
  const {
    demoActive,
    demoStep,
    demoAutoPlay,
    stopDemo,
    setDemoStep,
    toggleDemoAutoPlay,
    setActiveSimulation,
    setTimelineOffsetHours,
    setViewMode,
  } = useAbyssStore();

  // Apply the active step's visual & simulation state (works 100% offline!)
  useEffect(() => {
    if (!demoActive) return;
    const step = DEMO_STEPS[demoStep];
    if (!step) return;
    const pr = FALLBACK_PRESETS[step.preset];
    const simOut = runLocalSimulationFallback(pr.params);
    setActiveSimulation(pr.params, simOut);
    setTimelineOffsetHours(step.hour);
    setViewMode(step.view);
    navigate(step.route);
  }, [demoActive, demoStep, navigate, setActiveSimulation, setTimelineOffsetHours, setViewMode]);

  // Automatic ~11s per step (~88s total for full 8-step walkthrough)
  useEffect(() => {
    if (!demoActive || !demoAutoPlay) return;
    const timer = window.setInterval(() => {
      if (demoStep < DEMO_STEPS.length - 1) {
        setDemoStep(demoStep + 1);
      } else {
        toggleDemoAutoPlay();
      }
    }, 11000);
    return () => window.clearInterval(timer);
  }, [demoActive, demoAutoPlay, demoStep, setDemoStep, toggleDemoAutoPlay]);

  if (!demoActive) return null;
  const current = DEMO_STEPS[demoStep];

  return (
    <div className="fixed bottom-4 left-1/2 z-50 w-[94%] max-w-2xl -translate-x-1/2 rounded-xl border border-[#36E5D0]/55 bg-[#030B12]/95 p-4 shadow-2xl backdrop-blur-md">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#36E5D0]">
              Guided Crisis Demo · {demoStep + 1}/{DEMO_STEPS.length}
            </span>
            <DataModeBadge mode="SIMULATED" />
          </div>
          <h4 className="mt-1 font-heading text-sm font-semibold text-[#F1F7FA] sm:text-base">
            {current.title}
          </h4>
          <p className="mt-1 text-xs leading-relaxed text-[#ABC0CD]">{current.caption}</p>
        </div>
        <button
          onClick={stopDemo}
          aria-label="Exit demo mode"
          className="rounded-lg border border-[#1B3543] p-1.5 text-[#ABC0CD] hover:text-[#F1F7FA]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Progress dots */}
      <div className="mt-3 flex gap-1">
        {DEMO_STEPS.map((_, idx) => (
          <button
            key={idx}
            onClick={() => setDemoStep(idx)}
            aria-label={`Jump to demo step ${idx + 1}`}
            className={`h-1.5 flex-1 rounded-full transition-colors ${
              idx <= demoStep ? 'bg-[#36E5D0]' : 'bg-[#1B3543]'
            }`}
          />
        ))}
      </div>

      {/* Controls */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setDemoStep(demoStep - 1)}
            disabled={demoStep === 0}
            className="inline-flex items-center gap-1 rounded-lg border border-[#1B3543] bg-[#071722] px-2.5 py-1 text-xs text-[#F1F7FA] disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Prev
          </button>
          <button
            onClick={toggleDemoAutoPlay}
            className="inline-flex items-center gap-1 rounded-lg bg-[#36E5D0] px-3 py-1 text-xs font-semibold text-[#030B12]"
          >
            {demoAutoPlay ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {demoAutoPlay ? 'Pause' : 'Auto Play'}
          </button>
          <button
            onClick={() => setDemoStep(demoStep + 1)}
            disabled={demoStep === DEMO_STEPS.length - 1}
            className="inline-flex items-center gap-1 rounded-lg border border-[#1B3543] bg-[#071722] px-2.5 py-1 text-xs text-[#F1F7FA] disabled:opacity-40"
          >
            Next <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <button
          onClick={() => setDemoStep(0)}
          className="inline-flex items-center gap-1 text-xs text-[#ABC0CD] hover:text-[#36E5D0]"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Restart
        </button>
      </div>
    </div>
  );
};
