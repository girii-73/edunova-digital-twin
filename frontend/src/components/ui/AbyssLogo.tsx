import React from 'react';

export const AbyssLogo: React.FC<{ className?: string; showWordmark?: boolean }> = ({
  className = '',
  showWordmark = true,
}) => (
  <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
    <svg
      width="28"
      height="28"
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <circle cx="16" cy="16" r="14" stroke="#1B3543" strokeWidth="1.5" />
      <path
        d="M6.5 16.5C9.5 12 13 12 16 16.5C19 21 22.5 21 25.5 16.5"
        stroke="#36E5D0"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M9.5 11.5C11.8 9 14.2 9 16 11.5C17.8 14 20.2 14 22.5 11.5"
        stroke="#4DA8FF"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeOpacity="0.85"
      />
      <circle cx="16" cy="22.5" r="1.75" fill="#36E5D0" />
    </svg>
    {showWordmark && (
      <span className="font-heading text-lg font-semibold tracking-[0.16em] text-[#F1F7FA]">
        ABYSS
      </span>
    )}
  </span>
);
