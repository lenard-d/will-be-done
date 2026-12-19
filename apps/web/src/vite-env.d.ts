/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />

import type { InstalledDesktopAPI } from "@will-be-done/slices/desktop";

declare global {
  interface ImportMetaEnv {
    readonly VITE_DEMO_MODE?: string;
  }

  interface ImportMeta {
    readonly env: ImportMetaEnv;
  }

  interface Window {
    api?: InstalledDesktopAPI;
    desktopApi?: InstalledDesktopAPI;
  }
}
