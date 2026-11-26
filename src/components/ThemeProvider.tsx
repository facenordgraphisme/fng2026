"use client";

import { createContext, useContext, type ReactNode } from "react";

// Le site n'a plus qu'une ambiance, sombre : ce fournisseur ne fait que garder l'interface
// attendue par les composants écrits pour next-themes.
interface ThemeContextType {
  theme: string | undefined;
  setTheme: (theme: string) => void;
  resolvedTheme: string | undefined;
  systemTheme: string | undefined;
}

const fixed: ThemeContextType = { theme: "dark", setTheme: () => null, resolvedTheme: "dark", systemTheme: "dark" };
const ThemeContext = createContext<ThemeContextType>(fixed);

export function ThemeProvider({ children }: { children: ReactNode; attribute?: string; defaultTheme?: string; enableSystem?: boolean }) {
  return <ThemeContext.Provider value={fixed}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
