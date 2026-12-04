import { Link } from "react-router-dom";

const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/** Static dot-sphere mark, computed once. */
const DOTS = (() => {
  const n = 210, tilt = 0.38, rot = 0.6, base = 0.36 * Math.sqrt((4 * Math.PI * (0.47 * 64) ** 2) / n);
  const out: { x: number; y: number; r: number; o: number }[] = [];
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n, rr = Math.sqrt(1 - y * y), th = i * GOLDEN;
    const x = Math.cos(th) * rr, z = Math.sin(th) * rr;
    const x1 = x * Math.cos(rot) + z * Math.sin(rot), z1 = -x * Math.sin(rot) + z * Math.cos(rot);
    const y2 = y * Math.cos(tilt) - z1 * Math.sin(tilt), z2 = y * Math.sin(tilt) + z1 * Math.cos(tilt);
    if (z2 < -0.05) continue;
    const d = (z2 + 1) / 2;
    out.push({ x: 32 + x1 * 30, y: 32 - y2 * 30, r: base * (0.3 + 0.9 * d), o: 0.15 + 0.85 * d ** 1.2 });
  }
  return out;
})();

export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      {DOTS.map((d, i) => (<circle key={i} cx={d.x.toFixed(2)} cy={d.y.toFixed(2)} r={d.r.toFixed(2)} fill="currentColor" fillOpacity={d.o.toFixed(2)} />))}
    </svg>
  );
}

export default function Logo({ to = "/", size = 28 }: { to?: string; size?: number }) {
  return (
    <Link to={to} className="logo" aria-label="Payfi home">
      <LogoMark size={size} />
      <span>payfi</span>
    </Link>
  );
}
