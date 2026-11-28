"use client";

import { useEffect } from "react";

export function RegisterServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const scriptUrl = new URL("sw.js", document.baseURI);
    const scope = new URL("./", document.baseURI);
    navigator.serviceWorker.register(scriptUrl, { scope: scope.href }).catch(() => {
      // Installation is optional. The pages still open without a worker.
    });
  }, []);
  return null;
}
