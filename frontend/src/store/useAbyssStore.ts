import { create } from 'zustand';
import {
  GraphicsQuality,
  MonitoringStation,
  SimulationOutput,
  SimulationParams,
  TwinViewMode,
} from '../types/abyss';

export interface TwinLayers {
  dissolvedOxygen: boolean;
  temperature: boolean;
  salinity: boolean;
  chlorophyll: boolean;
  oceanCurrents: boolean;
  algalBlooms: boolean;
  riskZones: boolean;
  monitoringStations: boolean;
}

interface AbyssState {
  // Navigation / data
  stations: MonitoringStation[];
  selectedStationId: number | null;
  setStations: (stations: MonitoringStation[]) => void;
  selectStation: (id: number) => void;

  // Digital Twin display state
  viewMode: TwinViewMode;
  setViewMode: (mode: TwinViewMode) => void;
  depthSliceM: number;
  setDepthSliceM: (d: number) => void;
  graphicsQuality: GraphicsQuality;
  setGraphicsQuality: (q: GraphicsQuality) => void;
  layers: TwinLayers;
  toggleLayer: (key: keyof TwinLayers) => void;

  // Synchronized timeline (-24 to +24 hours relative to present)
  timelineOffsetHours: number;
  setTimelineOffsetHours: (h: number) => void;
  isPlayingTimeline: boolean;
  setIsPlayingTimeline: (p: boolean) => void;
  playbackSpeed: 1 | 2 | 4;
  setPlaybackSpeed: (s: 1 | 2 | 4) => void;

  // Active Scenario Lab override projected into the 3D Twin
  activeSimParams: SimulationParams | null;
  activeSimOutput: SimulationOutput | null;
  setActiveSimulation: (params: SimulationParams | null, output: SimulationOutput | null) => void;

  // Hackathon 8-step Demo Mode
  demoActive: boolean;
  demoStep: number; // 0..7
  demoAutoPlay: boolean;
  startDemo: () => void;
  stopDemo: () => void;
  setDemoStep: (step: number) => void;
  toggleDemoAutoPlay: () => void;

  // Optional 5-step Guided Tour
  tourOpen: boolean;
  setTourOpen: (open: boolean) => void;

  // Backend status indicator
  backendOnline: boolean;
  setBackendOnline: (online: boolean) => void;
}

export const useAbyssStore = create<AbyssState>((set) => ({
  stations: [],
  selectedStationId: null,
  setStations: (stations) =>
    set((s) => ({
      stations,
      selectedStationId: s.selectedStationId ?? (stations[1]?.id ?? stations[0]?.id ?? null),
    })),
  selectStation: (id) => set({ selectedStationId: id }),

  viewMode: '3d',
  setViewMode: (viewMode) => set({ viewMode }),
  depthSliceM: 2.0,
  setDepthSliceM: (depthSliceM) => set({ depthSliceM }),
  graphicsQuality: 'balanced',
  setGraphicsQuality: (graphicsQuality) => set({ graphicsQuality }),
  layers: {
    dissolvedOxygen: true,
    temperature: false,
    salinity: false,
    chlorophyll: true,
    oceanCurrents: true,
    algalBlooms: true,
    riskZones: true,
    monitoringStations: true,
  },
  toggleLayer: (key) =>
    set((s) => ({ layers: { ...s.layers, [key]: !s.layers[key] } })),

  timelineOffsetHours: 0,
  setTimelineOffsetHours: (timelineOffsetHours) => set({ timelineOffsetHours }),
  isPlayingTimeline: false,
  setIsPlayingTimeline: (isPlayingTimeline) => set({ isPlayingTimeline }),
  playbackSpeed: 1,
  setPlaybackSpeed: (playbackSpeed) => set({ playbackSpeed }),

  activeSimParams: null,
  activeSimOutput: null,
  setActiveSimulation: (activeSimParams, activeSimOutput) => set({ activeSimParams, activeSimOutput }),

  demoActive: false,
  demoStep: 0,
  demoAutoPlay: true,
  startDemo: () => set({ demoActive: true, demoStep: 0, demoAutoPlay: true }),
  stopDemo: () => set({ demoActive: false, demoStep: 0, demoAutoPlay: false, activeSimParams: null, activeSimOutput: null }),
  setDemoStep: (demoStep) => set({ demoStep: Math.max(0, Math.min(7, demoStep)) }),
  toggleDemoAutoPlay: () => set((s) => ({ demoAutoPlay: !s.demoAutoPlay })),

  tourOpen: false,
  setTourOpen: (tourOpen) => set({ tourOpen }),

  backendOnline: true,
  setBackendOnline: (backendOnline) => set({ backendOnline }),
}));
