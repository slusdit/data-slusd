"use client";

// A block that takes exactly the height left in the window below wherever it starts, so
// a grid inside it scrolls on its own and the page does not scroll as well.
//
// The height is measured, not a fixed "100vh minus the header" sum: what sits above a
// grid (title, description, filter chips, a toolbar that wraps) differs from page to
// page and changes while the page is open. It is measured again when the window or
// anything above the block changes size.
//
// On phone-width screens the page scrolls normally and the block uses `fallback`.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

type Props = {
  children: ReactNode;
  /** never shorter than this (px); below it the page scrolls */
  min?: number;
  /** room to leave under the block (px): the padding of the cards and page it sits in */
  gap?: number;
  /** "max": the block may be shorter than the room left (a table with few rows) */
  mode?: "height" | "max";
  /** height classes used before the first measurement and on phone-width screens */
  fallback?: string;
  className?: string;
};

const WIDE = "(min-width: 768px)";

export default function FillHeight({
  children,
  min = 320,
  gap = 28,
  mode = "height",
  fallback = "h-[70vh]",
  className = "",
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<number | null>(null);

  const measure = useCallback(() => {
    const element = ref.current;
    if (!element || !window.matchMedia(WIDE).matches) return setSize(null);
    // where the block starts on the page, as if the page were scrolled to the top
    const top = element.getBoundingClientRect().top + window.scrollY;
    setSize(Math.max(min, Math.floor(window.innerHeight - top - gap)));
  }, [min, gap]);

  // After every render of the page around it (a filter row appearing, a tab changing),
  // and whenever the window or the page changes size for any other reason.
  useLayoutEffect(measure);
  useEffect(() => {
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [measure]);

  return (
    <div
      ref={ref}
      className={`${size === null ? fallback : ""} ${className} print:!h-auto print:!max-h-none`}
      style={size === null ? undefined : mode === "max" ? { maxHeight: size } : { height: size }}
    >
      {children}
    </div>
  );
}
