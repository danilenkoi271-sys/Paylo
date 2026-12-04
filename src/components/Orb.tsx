export type OrbState = "idle" | "waiting" | "success" | "expired";

/** Original animated orb. Pure CSS (see styles.css): layered gradients that morph, rotate and pulse.
 *  idle = slow breathing, waiting = ripples while we watch the chain, success = green burst + check,
 *  expired = dimmed and still. Respects prefers-reduced-motion. */
export default function Orb({ state = "idle", size = 240, className = "" }: { state?: OrbState; size?: number; className?: string }) {
  return (
    <div className={`orb ${className}`} data-state={state} style={{ ["--orb" as string]: `${size}px` }} role="img" aria-label={`Payment status: ${state}`}>
      <span className="orb-glow" />
      <span className="orb-ring r1" />
      <span className="orb-ring r2" />
      <span className="orb-ring r3" />
      <span className="orb-body">
        <span className="orb-blob b1" />
        <span className="orb-blob b2" />
        <span className="orb-blob b3" />
        <span className="orb-shine" />
      </span>
      <svg className="orb-check" viewBox="0 0 52 52" aria-hidden="true">
        <path d="M14 27l8 8 16-17" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
