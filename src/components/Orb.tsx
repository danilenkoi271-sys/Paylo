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
  idle: "#12261a", working: "#12261a", waiting: "#12261a", retrying: "#c77d00", success: "#1b8a46", expired: "#a3aca6",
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
