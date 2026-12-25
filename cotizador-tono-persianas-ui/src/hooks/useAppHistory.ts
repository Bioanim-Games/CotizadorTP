import { useCallback, useEffect, useRef, useState } from "react";
import type { NavTab } from "@/components/layout/AppShell";

const TAB_TO_PATH: Record<NavTab, string> = {
  inicio: "/",
  cotizaciones: "/cotizaciones",
  cotizador: "/cotizador",
  rapido: "/rapido",
  inventario: "/inventario",
  ajustes: "/ajustes",
  perfil: "/perfil",
  ayuda: "/ayuda",
};

function pathToTab(pathname: string): NavTab {
  const clean = pathname.replace(/\/+$/, "") || "/";
  const match = (Object.entries(TAB_TO_PATH) as Array<[NavTab, string]>).find(([, p]) => p === clean);
  return match ? match[0] : "inicio";
}

interface HistoryState {
  tonoTab: NavTab;
  tonoDepth: number;
}

/**
 * Browser & mobile hardware Back-button integration using History API.
 * Walks strictly through in-app history and falls back to "inicio" when at root depth on another tab.
 */
export function useAppHistory() {
  const [activeTab, setActiveTab] = useState<NavTab>(() => pathToTab(window.location.pathname));
  const depthRef = useRef<number>(0);

  useEffect(() => {
    const initialTab = pathToTab(window.location.pathname);
    const currentState = window.history.state as HistoryState | null;
    if (currentState?.tonoTab) {
      depthRef.current = currentState.tonoDepth ?? 0;
    } else if (initialTab !== "inicio") {
      // Seed an "inicio" anchor beneath deep-linked tab so Back returns to Inicio instead of exiting the app
      window.history.replaceState({ tonoTab: "inicio", tonoDepth: 0 } satisfies HistoryState, "", "/");
      window.history.pushState(
        { tonoTab: initialTab, tonoDepth: 1 } satisfies HistoryState,
        "",
        TAB_TO_PATH[initialTab],
      );
      depthRef.current = 1;
    } else {
      window.history.replaceState({ tonoTab: "inicio", tonoDepth: 0 } satisfies HistoryState, "", "/");
      depthRef.current = 0;
    }

    const onPopState = (event: PopStateEvent) => {
      const st = event.state as HistoryState | null;
      if (st?.tonoTab) {
        depthRef.current = st.tonoDepth ?? 0;
        setActiveTab(st.tonoTab);
      } else {
        const resolved = pathToTab(window.location.pathname);
        depthRef.current = 0;
        setActiveTab(resolved);
      }
    };

    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = useCallback(
    (nextTab: NavTab) => {
      if (nextTab === activeTab) return;
      const nextDepth = depthRef.current + 1;
      depthRef.current = nextDepth;
      window.history.pushState(
        { tonoTab: nextTab, tonoDepth: nextDepth } satisfies HistoryState,
        "",
        TAB_TO_PATH[nextTab],
      );
      setActiveTab(nextTab);
    },
    [activeTab],
  );

  const goBack = useCallback(() => {
    if (depthRef.current > 0) {
      window.history.back();
      return;
    }
    if (activeTab !== "inicio") {
      window.history.replaceState({ tonoTab: "inicio", tonoDepth: 0 } satisfies HistoryState, "", "/");
      setActiveTab("inicio");
    }
  }, [activeTab]);

  return { activeTab, navigate, goBack };
}
