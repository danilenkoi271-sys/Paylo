import { useEffect, useRef } from "react";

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
