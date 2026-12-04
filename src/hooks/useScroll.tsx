import { useEffect, useRef, useState } from "react";

/** Adds class "in" to every .reveal element (inside the page) as it scrolls into view. */
export function useReveal() {
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>(".reveal"));
    if (!("IntersectionObserver" in window)) { els.forEach((e) => e.classList.add("in")); return; }
    const io = new IntersectionObserver(
      (entries) => entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } }),
      { threshold: 0.15, rootMargin: "0px 0px -8% 0px" },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
}

/** Publishes scroll position to CSS: --scroll (px) and --progress (0..1) on <html>, via requestAnimationFrame. */
export function useScrollVars() {
  const raf = useRef(0);
  useEffect(() => {
    const root = document.documentElement;
    const update = () => {
      raf.current = 0;
      const max = Math.max(1, root.scrollHeight - window.innerHeight);
      root.style.setProperty("--scroll", String(window.scrollY));
      root.style.setProperty("--progress", String(Math.min(1, window.scrollY / max)));
    };
    const onScroll = () => { if (!raf.current) raf.current = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); if (raf.current) cancelAnimationFrame(raf.current); };
  }, []);
}

/** Counts from 0 up to `to` once it scrolls into view (instantly if reduced motion is on). */
export function CountUp({ to, suffix = "", ms = 1400 }: { to: number; suffix?: string; ms?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setN(to); return; }
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now();
      const step = (t: number) => {
        const k = Math.min(1, (t - t0) / ms);
        setN(Math.round(to * (1 - Math.pow(1 - k, 3))));
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }, { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, [to, ms]);
  return <span ref={ref}>{n.toLocaleString("en-US")}{suffix}</span>;
}

/** Scroll scrub: sets --p (0..1) on the element while its tall section scrolls past (sticky-stage pattern). */
export function useScrub<T extends HTMLElement>(ref: React.RefObject<T | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const span = Math.max(1, r.height - window.innerHeight);
      el.style.setProperty("--p", String(Math.min(1, Math.max(0, -r.top / span))));
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => { window.removeEventListener("scroll", on); window.removeEventListener("resize", on); if (raf) cancelAnimationFrame(raf); };
  }, [ref]);
}

/** Words that light up one after another as --p (on a parent) goes 0 to 1. Pure CSS after the split. */
export function ScrubText({ text, className = "" }: { text: string; className?: string }) {
  const words = text.split(" ");
  return (
    <p className={`scrub-text ${className}`} style={{ ["--n" as string]: words.length }}>
      {words.map((w, i) => <span key={i} style={{ ["--i" as string]: i }}>{w} </span>)}
    </p>
  );
}

/** Returns which of `count` equal slices of --p we are in, for step highlighting. */
export function useStep<T extends HTMLElement>(ref: React.RefObject<T | null>, count: number) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const on = () => {
      const r = el.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - window.innerHeight)));
      setStep(Math.min(count - 1, Math.floor(p * count)));
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [ref, count]);
  return step;
}
