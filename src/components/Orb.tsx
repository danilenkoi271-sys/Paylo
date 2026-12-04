import { useEffect, useRef } from "react";

export type OrbState = "idle" | "waiting" | "success" | "expired";

type RGB = [number, number, number];
const COLOR: Record<OrbState, RGB> = { idle: [255, 255, 255], waiting: [255, 255, 255], success: [95, 211, 141], expired: [125, 125, 133] };
const SPIN: Record<OrbState, number> = { idle: 0.22, waiting: 0.55, success: 0.16, expired: 0 };
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const TILT = 0.38;

/** A sphere of dots (a Fibonacci lattice) that rotates. Dot size and brightness follow depth, so the
 *  near side is big and bright and the edge fades out. Reproduces the dot-sphere reference image.
 *  idle: slow spin. waiting: faster spin with a brightness wave. success: green with a pulse.
 *  expired: dim and still. `scrollSpin` ties extra rotation to page scroll. */
export default function Orb({ state = "idle", size = 240, className = "", scrollSpin = false }: { state?: OrbState; size?: number; className?: string; scrollSpin?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<OrbState>(state);
  const pulseAt = useRef(-10);
  const prev = useRef<OrbState>(state);

  if (prev.current !== state) { if (state === "success") pulseAt.current = performance.now() / 1000; prev.current = state; }
  stateRef.current = state;

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);

    const n = Math.max(40, Math.min(1800, Math.round((size * size) / 40)));
    const px = new Float32Array(n), py = new Float32Array(n), pz = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const y = 1 - (2 * (i + 0.5)) / n;
      const r = Math.sqrt(1 - y * y);
      const th = i * GOLDEN;
      px[i] = Math.cos(th) * r; py[i] = y; pz[i] = Math.sin(th) * r;
    }
    const R = size * 0.47;
    const spacing = Math.sqrt((4 * Math.PI * R * R) / n);
    const baseR = Math.max(0.5, spacing * 0.36);

    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    let angle = 0.6, scrollAngle = 0, last = performance.now() / 1000, raf = 0, visible = true;
    let col: RGB = [...COLOR[stateRef.current]];
    const cosT = Math.cos(TILT), sinT = Math.sin(TILT);

    const onScroll = () => { scrollAngle = window.scrollY * 0.0045; };
    if (scrollSpin) { onScroll(); window.addEventListener("scroll", onScroll, { passive: true }); }
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0 });
    io.observe(canvas);

    const frame = () => {
      raf = requestAnimationFrame(frame);
      if (!visible || document.hidden) { last = performance.now() / 1000; return; }
      const t = performance.now() / 1000;
      const dt = Math.min(0.05, t - last); last = t;
      const st = stateRef.current;
      if (!reduce) angle += SPIN[st] * dt;
      const target = COLOR[st];
      for (let k = 0; k < 3; k++) col[k] += (target[k] - col[k]) * 0.08;

      const burst = Math.max(0, 1 - (t - pulseAt.current) / 0.9);
      const radius = R * (1 + 0.09 * burst * burst);
      const a = angle + scrollAngle;
      const ca = Math.cos(a), sa = Math.sin(a);
      const cx = size / 2, cy = size / 2;
      const dim = st === "expired" ? 0.45 : 1;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      const rgb = `${col[0] | 0},${col[1] | 0},${col[2] | 0}`;
      for (let i = 0; i < n; i++) {
        const x1 = px[i] * ca + pz[i] * sa, z1 = -px[i] * sa + pz[i] * ca;
        const y2 = py[i] * cosT - z1 * sinT, z2 = py[i] * sinT + z1 * cosT;
        if (z2 < -0.05) continue;
        const d = (z2 + 1) / 2;
        let r = baseR * (0.3 + 0.9 * d);
        let alpha = (0.15 + 0.85 * Math.pow(d, 1.2)) * dim;
        if (st === "waiting" && !reduce) {
          const w = 0.5 + 0.5 * Math.sin(py[i] * 5 - t * 3);
          alpha *= 0.4 + 0.6 * w; r *= 0.85 + 0.3 * w;
        }
        ctx.fillStyle = `rgba(${rgb},${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(cx + x1 * radius, cy - y2 * radius, r, 0, 6.2832);
        ctx.fill();
      }
    };
    frame();
    return () => { cancelAnimationFrame(raf); io.disconnect(); window.removeEventListener("scroll", onScroll); };
  }, [size, scrollSpin]);

  return <canvas ref={ref} className={`orb ${className}`} data-state={state} style={{ width: size, height: size }} role="img" aria-label={`Payment status: ${state}`} />;
}
