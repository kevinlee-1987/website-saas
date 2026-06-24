"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";

// light/dark mode is INDEPENDENT of the tenant brand color. It toggles the
// surface ramp via the `.dark`/`.light` class on <html>. Default = dark (Dark Slate).
type ColorMode = "light" | "dark";
const STORAGE_KEY = "sb.colormode";

interface Ctx {
  mode: ColorMode;
  toggle: () => void;
  setMode: (m: ColorMode) => void;
}

const ColorModeCtx = createContext<Ctx | null>(null);

function apply(mode: ColorMode) {
  const root = document.documentElement;
  root.classList.remove("light", "dark");
  root.classList.add(mode);
  root.style.colorScheme = mode;
}

export function ColorModeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ColorMode>("dark");

  // Hydrate from storage on mount (the no-flash script already set the class).
  useEffect(() => {
    const stored = window.localStorage.getItem(STORAGE_KEY) as ColorMode | null;
    if (stored === "light" || stored === "dark") setModeState(stored);
  }, []);

  const setMode = useCallback((m: ColorMode) => {
    setModeState(m);
    window.localStorage.setItem(STORAGE_KEY, m);
    apply(m);
  }, []);

  const toggle = useCallback(() => {
    setMode(mode === "dark" ? "light" : "dark");
  }, [mode, setMode]);

  return (
    <ColorModeCtx.Provider value={{ mode, toggle, setMode }}>
      {children}
    </ColorModeCtx.Provider>
  );
}

export function useColorMode(): Ctx {
  const ctx = useContext(ColorModeCtx);
  if (!ctx) throw new Error("useColorMode must be used within ColorModeProvider");
  return ctx;
}

// Inline script string: runs before paint to set the html class from storage,
// preventing a light->dark flash on first load.
export const colorModeNoFlashScript = `
(function(){try{
  var m = localStorage.getItem('${STORAGE_KEY}');
  if(m!=='light'&&m!=='dark') m='dark';
  var r=document.documentElement;
  r.classList.remove('light','dark');
  r.classList.add(m);
  r.style.colorScheme=m;
}catch(e){
  document.documentElement.classList.add('dark');
}})();
`;
