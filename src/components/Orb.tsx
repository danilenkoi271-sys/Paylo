import { Orb as ThinkingOrb } from "@yogesharc/thinking-orbs";

/** Payfi's payment states, mapped onto the thinking-orbs package (https://thinkingorbs.com):
 *  idle     -> idle        waiting for the customer to start
 *  working  -> working     locking the price
 *  waiting  -> searching   watching the chain for the payment
 *  retrying -> retrying    price feed hiccup, trying again
 *  success  -> compacting (fuse)  paid, the dots fuse together
 *  expired  -> idle, paused and dimmed */
export type OrbState = "idle" | "working" | "waiting" | "retrying" | "success" | "expired";

const LOOK = {
  idle: { state: "idle" },
  working: { state: "working" },
  waiting: { state: "searching" },
  retrying: { state: "retrying" },
  success: { state: "compacting", variant: "fuse" },
  expired: { state: "idle" },
} as const;

const COLOR: Record<OrbState, string> = {
  idle: "#c6f432", working: "#c6f432", waiting: "#c6f432", retrying: "#e5b04a", success: "#5fd38d", expired: "#6c6c74",
};

export default function Orb({ state = "idle", size = 240, className = "", speed = 1, density, dotSize }: { state?: OrbState; size?: number; className?: string; speed?: number; density?: number; dotSize?: number }) {
  const look = LOOK[state];
  return (
    <span className={`orb ${className}`} data-state={state} style={{ color: COLOR[state], width: size, height: size }}>
      <ThinkingOrb
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        {...(look as any)}
        size={size}
        speed={speed}
        density={density}
        dotSize={dotSize}
        paused={state === "expired"}
        label={`Payment status: ${state}`}
      />
    </span>
  );
}
