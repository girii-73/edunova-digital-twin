import React from 'react';
import { Link } from 'react-router-dom';
import { AbyssLogo } from './ui/AbyssLogo';

export const Footer: React.FC = () => (
  <footer className="border-t border-[#1B3543] bg-[#030B12] text-[#ABC0CD]">
    <div className="mx-auto flex max-w-[1400px] flex-col gap-8 px-6 py-12 md:flex-row md:items-end md:justify-between">
      <div className="space-y-3">
        <AbyssLogo />
        <p className="text-sm text-[#ABC0CD]">Predicting the ocean&apos;s next breath.</p>
        <p className="inline-flex items-center gap-2 rounded border border-[#1B3543] bg-[#071722] px-2.5 py-1 text-xs font-medium text-[#36E5D0]">
          SDG 14 – Life Below Water
        </p>
      </div>

      <div className="flex flex-wrap gap-x-7 gap-y-2 text-sm">
        <Link to="/#problem" className="transition-colors hover:text-[#F1F7FA]">
          About
        </Link>
        <Link to="/predictions" className="transition-colors hover:text-[#F1F7FA]">
          Methodology
        </Link>
        <Link to="/data" className="transition-colors hover:text-[#F1F7FA]">
          Data Sources
        </Link>
        <Link to="/twin" className="transition-colors hover:text-[#F1F7FA]">
          Digital Twin
        </Link>
      </div>
    </div>

    <div className="border-t border-[#1B3543]/70">
      <div className="mx-auto flex max-w-[1400px] flex-col items-start justify-between gap-2 px-6 py-4 text-xs text-[#ABC0CD]/85 sm:flex-row sm:items-center">
        <span>Gulf of Mannar, Tamil Nadu, India · Marine Digital Twin Prototype</span>
        <span className="font-medium tracking-wide text-[#F1F7FA]">
          Developed by Team OrginW
        </span>
      </div>
    </div>
  </footer>
);
