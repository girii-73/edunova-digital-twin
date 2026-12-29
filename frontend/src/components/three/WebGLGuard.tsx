import React, { useEffect, useRef, useState } from 'react';

export function isWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

export const Canvas2DOceanFallback: React.FC<{
  label?: string;
  algalLevel?: number;
  doLevel?: number;
}> = ({ label = 'Lightweight 2D Ocean Fallback (WebGL unavailable)', algalLevel = 0.2, doLevel = 5.5 }) => {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const particles = Array.from({ length: 42 }, (_, i) => ({
      x: (i * 73) % 100,
      y: (i * 37) % 100,
      r: 1 + (i % 3),
      s: 0.08 + (i % 5) * 0.03,
    }));

    const draw = (t: number) => {
      const w = (canvas.width = canvas.clientWidth * 1);
      const h = (canvas.height = canvas.clientHeight * 1);
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      const greenShift = Math.min(40, algalLevel * 45);
      grad.addColorStop(0, `rgb(7, ${42 + greenShift}, 60)`);
      grad.addColorStop(0.55, `rgb(4, ${20 + greenShift * 0.5}, 34)`);
      grad.addColorStop(1, '#030B12');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle volumetric rays
      ctx.save();
      ctx.globalAlpha = 0.08;
      for (let i = 0; i < 4; i++) {
        const bx = w * (0.18 + i * 0.21) + Math.sin(t * 0.0004 + i) * 28;
        ctx.fillStyle = doLevel < 3 ? '#F5B94C' : '#36E5D0';
        ctx.beginPath();
        ctx.moveTo(bx - 30, 0);
        ctx.lineTo(bx + 30, 0);
        ctx.lineTo(bx + 110, h);
        ctx.lineTo(bx - 10, h);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Particles
      ctx.fillStyle = algalLevel > 0.5 ? 'rgba(130, 210, 120, 0.35)' : 'rgba(171, 192, 205, 0.35)';
      particles.forEach((p) => {
        const px = ((p.x / 100) * w + Math.sin(t * 0.0005 + p.y) * 16) % w;
        const py = ((p.y / 100) * h - (t * 0.012 * p.s)) % h;
        ctx.beginPath();
        ctx.arc(px < 0 ? px + w : px, py < 0 ? py + h : py, p.r, 0, Math.PI * 2);
        ctx.fill();
      });

      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [algalLevel, doLevel]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#030B12]">
      <canvas ref={ref} className="h-full w-full" />
      <span className="absolute bottom-3 left-3 rounded border border-[#1B3543] bg-[#071722]/90 px-2.5 py-1 font-mono text-[11px] text-[#ABC0CD]">
        {label}
      </span>
    </div>
  );
};

class ErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

export const WebGLGuard: React.FC<{
  children: React.ReactNode;
  fallbackLabel?: string;
  algalLevel?: number;
  doLevel?: number;
}> = ({ children, fallbackLabel, algalLevel, doLevel }) => {
  const [ok, setOk] = useState(true);
  useEffect(() => {
    setOk(isWebGLAvailable());
  }, []);
  const fb = <Canvas2DOceanFallback label={fallbackLabel} algalLevel={algalLevel} doLevel={doLevel} />;
  if (!ok) return fb;
  return <ErrorBoundary fallback={fb}>{children}</ErrorBoundary>;
};
