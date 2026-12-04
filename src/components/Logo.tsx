import { Link } from "react-router-dom";

/** Payoria mark: a glowing orb with a payment "swoosh", plus the wordmark. */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <radialGradient id="pl-g" cx="32%" cy="28%" r="85%">
          <stop offset="0" stopColor="#f1e4ff" />
          <stop offset=".42" stopColor="#8b5cf6" />
          <stop offset="1" stopColor="#22d3ee" />
        </radialGradient>
      </defs>
      <circle cx="32" cy="32" r="28" fill="url(#pl-g)" />
      <path d="M17 38c9 7 22 6 31-3" stroke="#07070f" strokeWidth="4" strokeLinecap="round" fill="none" opacity=".55" />
      <circle cx="23" cy="21" r="5" fill="#fff" opacity=".35" />
    </svg>
  );
}

export default function Logo({ to = "/", size = 28 }: { to?: string; size?: number }) {
  return (
    <Link to={to} className="logo" aria-label="Payoria home">
      <LogoMark size={size} />
      <span>Payoria</span>
    </Link>
  );
}
