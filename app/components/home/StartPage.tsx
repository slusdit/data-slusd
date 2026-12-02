"use client";

// Start page: the page a user chose (or their role's default) opens when they come to
// the site, while the Home link still brings them home.
//
// "Coming to the site" means the first page shown in a browser tab. The flag below is
// kept in sessionStorage, which lasts as long as the tab: StartPageRedirect, on the home
// page, sends the user on only while the flag is unset; StartPageMarker, in the root
// layout, sets it on every other page, so someone who opened a report from a link and
// then clicks Home gets Home.
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

const FLAG = "slusd-start-page-done";

function alreadyStarted(): boolean {
  try {
    if (window.sessionStorage.getItem(FLAG)) return true;
    window.sessionStorage.setItem(FLAG, "1");
    return false;
  } catch {
    return true; // storage blocked: never redirect, rather than redirect every time
  }
}

/** On the home page. `href` is already checked on the server against the pages this user may open. */
export function StartPageRedirect({ href }: { href: string | null }) {
  const router = useRouter();
  useEffect(() => {
    const first = !alreadyStarted();
    if (first && href && href !== "/") router.replace(href);
  }, [href, router]);
  return null;
}

/** In the root layout. Any page other than home counts as having started. */
export function StartPageMarker() {
  const pathname = usePathname();
  useEffect(() => {
    if (pathname !== "/") alreadyStarted();
  }, [pathname]);
  return null;
}
