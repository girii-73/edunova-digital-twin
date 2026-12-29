import React, { Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { Navbar } from './components/Navbar';
import { DemoOverlay } from './components/DemoOverlay';
import { api } from './lib/api';

const LandingPage = React.lazy(() => import('./pages/LandingPage').then((m) => ({ default: m.LandingPage })));
const DigitalTwinPage = React.lazy(() => import('./pages/DigitalTwinPage').then((m) => ({ default: m.DigitalTwinPage })));
const PredictionsPage = React.lazy(() => import('./pages/PredictionsPage').then((m) => ({ default: m.PredictionsPage })));
const ScenarioLabPage = React.lazy(() => import('./pages/ScenarioLabPage').then((m) => ({ default: m.ScenarioLabPage })));
const DataExplorerPage = React.lazy(() => import('./pages/DataExplorerPage').then((m) => ({ default: m.DataExplorerPage })));
const AlertsPage = React.lazy(() => import('./pages/AlertsPage').then((m) => ({ default: m.AlertsPage })));

const PageLoader: React.FC = () => (
  <div className="flex min-h-screen items-center justify-center bg-[#030B12] text-sm font-mono text-[#36E5D0]">
    Loading ABYSS...
  </div>
);

export const App: React.FC = () => {
  const [activeAlertCount, setActiveAlertCount] = useState(0);

  const refreshAlertCount = () => {
    api.alerts('ACTIVE')
      .then((items) => setActiveAlertCount(items.length))
      .catch(() => {});
  };

  useEffect(() => {
    refreshAlertCount();
    const id = window.setInterval(refreshAlertCount, 60000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <div className="min-h-screen bg-[#030B12] text-[#F1F7FA]">
          <Navbar activeAlertCount={activeAlertCount} />
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/twin" element={<DigitalTwinPage />} />
              <Route path="/predictions" element={<PredictionsPage />} />
              <Route path="/scenario-lab" element={<ScenarioLabPage />} />
              <Route path="/data" element={<DataExplorerPage />} />
              <Route path="/alerts" element={<AlertsPage onAlertsChanged={refreshAlertCount} />} />
              <Route path="*" element={<LandingPage />} />
            </Routes>
          </Suspense>
          <DemoOverlay />
        </div>
      </BrowserRouter>
    </MotionConfig>
  );
};

export default App;
