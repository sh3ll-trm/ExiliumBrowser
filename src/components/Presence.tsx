import { useEffect, useRef, useState } from "react";

export type PresencePhase = "entering" | "visible" | "exiting";

function reducedMotion(): boolean {
  return typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function usePresence(open: boolean, duration = 150) {
  const [mounted, setMounted] = useState(open);
  const [phase, setPhase] = useState<PresencePhase>(open ? "entering" : "exiting");

  useEffect(() => {
    let timer = 0;
    if (reducedMotion()) {
      setMounted(open);
      setPhase("visible");
      return;
    }

    if (open) {
      setMounted(true);
      setPhase("entering");
      timer = window.setTimeout(() => setPhase("visible"), duration);
    } else if (mounted) {
      setPhase("exiting");
      timer = window.setTimeout(() => setMounted(false), duration);
    }

    return () => window.clearTimeout(timer);
  }, [duration, mounted, open]);

  return { mounted, phase };
}

export function useRetainedValue<T>(value: T | null): T | null {
  const retained = useRef<T | null>(value);
  if (value !== null) retained.current = value;
  return retained.current;
}
