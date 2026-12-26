"use client";

import { useEffect, useSyncExternalStore } from "react";

function subscribe(onStoreChange: () => void) {
  window.addEventListener("hashchange", onStoreChange);
  return () => window.removeEventListener("hashchange", onStoreChange);
}

function readHash() {
  const raw = window.location.hash.replace(/^#/, "");
  if (!raw || raw === "/") return "/";
  const path = raw.startsWith("/") ? raw : `/${raw}`;
  return path.split("?")[0] || "/";
}

export function useHashPath() {
  return useSyncExternalStore(subscribe, readHash, () => "/");
}

/** A new screen opens at its top, like a page load, instead of where the last one was scrolled. */
export function useScrollToTopOnRoute(path: string) {
  useEffect(() => {
    // "#content" is the skip link: it jumps to the content and must keep its place.
    const hash = window.location.hash;
    if (hash === "" || hash.startsWith("#/")) window.scrollTo({ top: 0, left: 0 });
  }, [path]);
}

export function AppLink({
  href,
  className,
  children,
  ...rest
}: React.ComponentProps<"a"> & { href: string }) {
  const hash = href.startsWith("#") ? href : `#${href.startsWith("/") ? href : `/${href}`}`;
  return (
    <a href={hash} className={className} {...rest}>
      {children}
    </a>
  );
}
