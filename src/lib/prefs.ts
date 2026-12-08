import { useEffect, useState } from "react";

/** Device preferences for the dashboard. Stored in this browser only (localStorage), not on the account. */
export interface Prefs { hideBalance: boolean; showFailed: boolean; livePrice: boolean; calm: boolean }
const KEY = "payfi_prefs";
const DEFAULTS: Prefs = { hideBalance: false, showFailed: true, livePrice: true, calm: false };

function read(): Prefs {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { return DEFAULTS; }
}

export function usePrefs(): [Prefs, (patch: Partial<Prefs>) => void] {
  const [p, setP] = useState<Prefs>(read);
  useEffect(() => {
    const on = () => setP(read());
    window.addEventListener("payfi-prefs", on);
    return () => window.removeEventListener("payfi-prefs", on);
  }, []);
  return [p, (patch) => {
    localStorage.setItem(KEY, JSON.stringify({ ...read(), ...patch }));
    window.dispatchEvent(new Event("payfi-prefs"));
  }];
}
