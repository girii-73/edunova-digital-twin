import React, { useEffect, useRef, useState } from 'react';
import { motion, useInView } from 'framer-motion';

/**
 * Restrained motion primitives inspired by Fancy Components & React Bits.
 * Honors prefers-reduced-motion via MotionConfig in App.tsx.
 */

export const VerticalCutReveal: React.FC<{
  children: React.ReactNode;
  delay?: number;
  className?: string;
}> = ({ children, delay = 0, className = '' }) => (
  <span className={`block overflow-hidden ${className}`}>
    <motion.span
      className="block"
      initial={{ y: '105%', opacity: 0.2 }}
      animate={{ y: '0%', opacity: 1 }}
      transition={{ duration: 0.65, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.span>
  </span>
);

export const BlurText: React.FC<{
  text: string;
  className?: string;
  delay?: number;
}> = ({ text, className = '', delay = 0.08 }) => (
  <motion.p
    className={className}
    initial={{ opacity: 0, filter: 'blur(8px)', y: 8 }}
    animate={{ opacity: 1, filter: 'blur(0px)', y: 0 }}
    transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }}
  >
    {text}
  </motion.p>
);

export const AnimatedContent: React.FC<{
  children: React.ReactNode;
  delay?: number;
  className?: string;
}> = ({ children, delay = 0, className = '' }) => {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: '-40px' });
  return (
    <motion.div
      ref={ref}
      className={className}
      initial={{ opacity: 0, y: 18 }}
      animate={inView ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 }}
      transition={{ duration: 0.5, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
};

export const SpotlightCard: React.FC<{
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}> = ({ children, className = '', onClick }) => {
  const [pos, setPos] = useState({ x: 0, y: 0, active: false });

  return (
    <div
      onClick={onClick}
      onMouseMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        setPos({ x: e.clientX - rect.left, y: e.clientY - rect.top, active: true });
      }}
      onMouseLeave={() => setPos((p) => ({ ...p, active: false }))}
      className={`relative overflow-hidden rounded-xl border border-[#1B3543] bg-[#071722]/90 transition-colors duration-200 hover:border-[#2a5063] ${className}`}
    >
      <div
        className="pointer-events-none absolute -inset-px transition-opacity duration-300"
        style={{
          opacity: pos.active ? 1 : 0,
          background: `radial-gradient(280px circle at ${pos.x}px ${pos.y}px, rgba(54, 229, 208, 0.085), transparent 65%)`,
        }}
      />
      <div className="relative z-10">{children}</div>
    </div>
  );
};

export const CountUp: React.FC<{
  end: number;
  decimals?: number;
  suffix?: string;
  prefix?: string;
  durationMs?: number;
  className?: string;
}> = ({ end, decimals = 0, suffix = '', prefix = '', durationMs = 900, className = '' }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const [val, setVal] = useState(0);

  useEffect(() => {
    if (!inView) return;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setVal(end * eased);
      if (t < 1) raf = requestAnimationFrame(tick);
      else setVal(end);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, end, durationMs]);

  return (
    <span ref={ref} className={`tabular ${className}`}>
      {prefix}
      {val.toFixed(decimals)}
      {suffix}
    </span>
  );
};

export const Float: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <div className={`animate-abyss-float ${className}`}>{children}</div>
);

export const RiskBadge: React.FC<{ level?: string | null; compact?: boolean }> = ({
  level = 'NORMAL',
  compact = false,
}) => {
  const key = (level || 'NORMAL').toUpperCase();
  const styles: Record<string, string> = {
    NORMAL: 'border-[#42D6A4]/40 bg-[#42D6A4]/12 text-[#42D6A4]',
    HEALTHY: 'border-[#42D6A4]/40 bg-[#42D6A4]/12 text-[#42D6A4]',
    WATCH: 'border-[#4DA8FF]/40 bg-[#4DA8FF]/12 text-[#4DA8FF]',
    MODERATE: 'border-[#F5B94C]/40 bg-[#F5B94C]/12 text-[#F5B94C]',
    WARNING: 'border-[#F5B94C]/40 bg-[#F5B94C]/12 text-[#F5B94C]',
    HIGH: 'border-[#F5B94C]/40 bg-[#F5B94C]/12 text-[#F5B94C]',
    CRITICAL: 'border-[#FF626D]/45 bg-[#FF626D]/12 text-[#FF626D]',
    INFO: 'border-[#4DA8FF]/40 bg-[#4DA8FF]/12 text-[#4DA8FF]',
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border font-mono uppercase tracking-wider ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
      } ${styles[key] || styles.NORMAL}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {key}
    </span>
  );
};

export const DataModeBadge: React.FC<{ mode: string }> = ({ mode }) => {
  const m = mode.toUpperCase();
  const map: Record<string, string> = {
    LIVE: 'border-[#42D6A4]/45 bg-[#42D6A4]/15 text-[#42D6A4]',
    MODELLED: 'border-[#4DA8FF]/45 bg-[#4DA8FF]/15 text-[#4DA8FF]',
    HISTORICAL: 'border-[#ABC0CD]/40 bg-[#ABC0CD]/10 text-[#ABC0CD]',
    SIMULATED: 'border-[#F5B94C]/45 bg-[#F5B94C]/15 text-[#F5B94C]',
  };
  return (
    <span
      title={`Data mode: ${m}`}
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[11px] font-medium uppercase tracking-wider ${map[m] || map.SIMULATED}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {m}
    </span>
  );
};
