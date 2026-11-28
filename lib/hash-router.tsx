"use client";

import { useSyncExternalStore } from "react";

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
