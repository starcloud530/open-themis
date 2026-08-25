"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type ConsoleMode = "ops" | "pro";

export const CONSOLE_MODE_STORAGE_KEY = "themis.console.mode";
export const DEFAULT_CONSOLE_MODE: ConsoleMode = "ops";

type ConsoleModeContextValue = {
  mode: ConsoleMode;
  setMode: (mode: ConsoleMode) => void;
  isPro: boolean;
};

const ConsoleModeContext = createContext<ConsoleModeContextValue | null>(null);

function readStoredMode(): ConsoleMode {
  if (typeof window === "undefined") return DEFAULT_CONSOLE_MODE;
  const raw = localStorage.getItem(CONSOLE_MODE_STORAGE_KEY);
  return raw === "pro" ? "pro" : "ops";
}

export function ConsoleModeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ConsoleMode>(DEFAULT_CONSOLE_MODE);

  useEffect(() => {
    setModeState(readStoredMode());
  }, []);

  const setMode = useCallback((next: ConsoleMode) => {
    setModeState(next);
    localStorage.setItem(CONSOLE_MODE_STORAGE_KEY, next);
  }, []);

  const value = useMemo(
    () => ({ mode, setMode, isPro: mode === "pro" }),
    [mode, setMode],
  );

  return <ConsoleModeContext.Provider value={value}>{children}</ConsoleModeContext.Provider>;
}

export function useConsoleMode() {
  const ctx = useContext(ConsoleModeContext);
  if (!ctx) throw new Error("useConsoleMode must be used within ConsoleModeProvider");
  return ctx;
}
