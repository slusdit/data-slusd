"use client";

import { useSyncExternalStore } from "react";

/** Below Tailwind's `md` breakpoint. */
const QUERY = "(max-width: 767px)";

const subscribe = (onChange: () => void) => {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
};

/**
 * True on a phone-width screen. False on the server and during hydration, so the first
 * paint matches the server's (desktop) HTML and narrow screens switch right after.
 */
export function useIsMobile(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false
  );
}
