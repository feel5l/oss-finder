import { useEffect, useState } from "react";
import type { Lang } from "./i18n";

const KEY = "oss-finder-lang";
const listeners = new Set<(lang: Lang) => void>();
let current: Lang = (typeof window !== "undefined" && (localStorage.getItem(KEY) as Lang)) || "en";

export function useUI() {
  const [lang, setLangState] = useState<Lang>(current);
  useEffect(() => {
    const l = (v: Lang) => setLangState(v);
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);
  function setLang(v: Lang) {
    current = v;
    try { localStorage.setItem(KEY, v); } catch {}
    listeners.forEach((l) => l(v));
  }
  return { lang, setLang };
}

export function detectAndMaybeSetLang(text: string) {
  if (!text) return;
  const isAr = /[\u0600-\u06FF]/.test(text);
  const next: Lang = isAr ? "ar" : "en";
  if (next !== current) {
    current = next;
    try { localStorage.setItem(KEY, next); } catch {}
    listeners.forEach((l) => l(next));
  }
}
