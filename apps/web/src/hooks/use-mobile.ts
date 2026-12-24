import * as React from "react";

const MOBILE_BREAKPOINT = 640;
export const mobileMediaQuery = `(max-width: ${MOBILE_BREAKPOINT - 1}px)`;

const getIsMobile = () => window.matchMedia(mobileMediaQuery).matches;

const subscribeToMobileChanges = (onChange: () => void) => {
  const mql = window.matchMedia(mobileMediaQuery);
  mql.addEventListener("change", onChange);

  return () => mql.removeEventListener("change", onChange);
};

export function useIsMobile() {
  return React.useSyncExternalStore(
    subscribeToMobileChanges,
    getIsMobile,
    () => false,
  );
}
