import { useEffect, useRef } from "react";

/** Evenly spaced dot sphere (Fibonacci lattice) drawn on one canvas: every dot sits about the same distance from
 *  its neighbours, near dots are bright and big, far dots fade. Cheap enough to stay smooth while scrolling. */
export default function SphereOrb({ size, spacing = 0.062, speed = 0.12, color = [205, 189, 255], className }: {
  size: number; spacing?: number; speed?: number; color?: [number, number, number]; className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current!; const ctx = cv.getContext("2d")!;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = cv.height = Math.round(size * dpr);
    const R = size * 0.46;
    const n = Math.max(60, Math.round(4 / (spacing * spacing)));
    const pts: [number, number, number][] = [];
    const ga = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) {
      const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), th = ga * i;
      pts.push([Math.cos(th) * r, y, Math.sin(th) * r]);
    }
    const tilt = 0.38, ct = Math.cos(tilt), st = Math.sin(tilt);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const base = size * spacing * 0.2;
    let raf = 0, ang = 0, last = performance.now(), visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { rootMargin: "200px" });
    io.observe(cv);

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!visible || document.hidden) return;
      if (!reduce) ang += dt * speed * Math.PI * 2;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      const c = size / 2;
      const [cr, cg, cb] = color;
      for (let i = 0; i < n; i++) {
        const [x0, y0, z0] = pts[i];
        const x = x0 * ca + z0 * sa, z1 = -x0 * sa + z0 * ca;
        const y = y0 * ct - z1 * st, z = y0 * st + z1 * ct;
        const f = (z + 1) / 2; // 0 far .. 1 near
        const rad = base * (0.35 + f * 0.85);
        ctx.fillStyle = `rgba(${cr},${cg},${cb},${(0.1 + f * 0.9).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(c + x * R, c + y * R, rad, 0, 6.2832); ctx.fill();
      }
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); io.disconnect(); };
  }, [size, spacing, speed, color]);

  return <canvas ref={ref} className={className} style={{ width: size, height: size, display: "block" }} aria-hidden="true" />;
}
