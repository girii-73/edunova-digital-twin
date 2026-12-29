import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Bell, Menu, Play, X } from 'lucide-react';
import { AbyssLogo } from './ui/AbyssLogo';
import { useAbyssStore } from '../store/useAbyssStore';

const NAV_ITEMS = [
  { path: '/', label: 'Home' },
  { path: '/twin', label: 'Digital Twin' },
  { path: '/predictions', label: 'Predictions' },
  { path: '/scenario-lab', label: 'Scenario Lab' },
  { path: '/data', label: 'Data' },
];

export const Navbar: React.FC<{ activeAlertCount?: number }> = ({ activeAlertCount = 0 }) => {
  const { pathname } = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const startDemo = useAbyssStore((s) => s.startDemo);
  const isLanding = pathname === '/';

  return (
    <header
      className={`fixed left-0 right-0 top-0 z-40 border-b transition-colors duration-200 ${
        isLanding
          ? 'border-[#1B3543]/50 bg-[#030B12]/65 backdrop-blur-md'
          : 'border-[#1B3543] bg-[#030B12]/92 backdrop-blur-md'
      }`}
    >
      <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between px-4 sm:px-6">
        {/* Left: ABYSS Logo */}
        <Link to="/" className="flex items-center focus:outline-none">
          <AbyssLogo />
        </Link>

        {/* Centre: Navigation with animated active underline */}
        <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const active = item.path === '/' ? pathname === '/' : pathname.startsWith(item.path);
            return (
              <Link
                key={item.path}
                to={item.path}
                className={`relative px-3.5 py-2 text-sm font-medium transition-colors duration-150 ${
                  active ? 'text-[#F1F7FA]' : 'text-[#ABC0CD] hover:text-[#F1F7FA]'
                }`}
              >
                {item.label}
                {active && (
                  <motion.span
                    layoutId="abyss-nav-underline"
                    className="absolute bottom-0.5 left-3.5 right-3.5 h-[2px] rounded-full bg-[#36E5D0]"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Right: Alerts, Start Demo & Launch Twin */}
        <div className="flex items-center gap-2">
          <button
            onClick={startDemo}
            className="hidden items-center gap-1.5 rounded-lg border border-[#1B3543] bg-[#0C202D]/80 px-3 py-1.5 text-xs font-medium text-[#ABC0CD] transition-colors hover:border-[#36E5D0]/50 hover:text-[#F1F7FA] lg:inline-flex"
            title="Start 90-second guided simulated crisis demo"
          >
            <Play className="h-3.5 w-3.5 text-[#36E5D0]" />
            Start Demo
          </button>

          <Link
            to="/alerts"
            aria-label="Early warnings and alerts"
            className={`relative inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
              pathname.startsWith('/alerts')
                ? 'border-[#36E5D0]/60 bg-[#0C202D] text-[#36E5D0]'
                : 'border-[#1B3543] bg-[#071722] text-[#ABC0CD] hover:text-[#F1F7FA]'
            }`}
          >
            <Bell className="h-4 w-4" />
            {activeAlertCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#FF626D] px-1 font-mono text-[10px] font-semibold text-[#030B12]">
                {activeAlertCount}
              </span>
            )}
          </Link>

          <Link
            to="/twin"
            className="hidden rounded-lg bg-[#36E5D0] px-3.5 py-1.5 text-sm font-semibold text-[#030B12] transition-opacity hover:opacity-90 sm:inline-flex"
          >
            Launch Twin
          </Link>

          <button
            onClick={() => setMobileOpen((o) => !o)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#1B3543] bg-[#071722] text-[#F1F7FA] md:hidden"
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown */}
      {mobileOpen && (
        <div className="border-t border-[#1B3543] bg-[#071722] px-4 py-3 md:hidden">
          <div className="flex flex-col gap-1">
            {[...NAV_ITEMS, { path: '/alerts', label: `Alerts (${activeAlertCount})` }].map((item) => {
              const active = item.path === '/' ? pathname === '/' : pathname.startsWith(item.path);
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => setMobileOpen(false)}
                  className={`rounded-lg px-3 py-2 text-sm font-medium ${
                    active ? 'bg-[#0C202D] text-[#36E5D0]' : 'text-[#ABC0CD]'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            <button
              onClick={() => {
                setMobileOpen(false);
                startDemo();
              }}
              className="mt-2 inline-flex items-center justify-center gap-2 rounded-lg bg-[#36E5D0] px-3 py-2 text-sm font-semibold text-[#030B12]"
            >
              <Play className="h-4 w-4" /> Start Demo
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
