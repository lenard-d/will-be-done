import type { EnvConfig } from "../../env";
import { parseGoogleConfig, type GoogleConfig } from "../config";

export type GoogleCalendarConfig = {
  google: GoogleConfig;
  encryptionKey: string;
  /** A fake Google on this machine, for tests. */
  testUrl?: string;
};

const localHosts = ["localhost", "127.0.0.1", "[::1]"];

/** Undefined unless the server owner turned the feature on. */
export function parseGoogleCalendarConfig(
  env: Pick<
    EnvConfig,
    | "WBD_GOOGLE_CALENDAR"
    | "WBD_GOOGLE_CALENDAR_TEST_URL"
    | "WBD_CALENDAR_ENCRYPTION_KEY"
    | "WBD_GOOGLE_CLIENT_ID"
    | "WBD_GOOGLE_CLIENT_SECRET"
    | "WBD_GOOGLE_PUBLIC_APP_URL"
  >,
): GoogleCalendarConfig | undefined {
  if (env.WBD_GOOGLE_CALENDAR !== "true") return undefined;
  const google = parseGoogleConfig(env);
  const encryptionKey = env.WBD_CALENDAR_ENCRYPTION_KEY;
  if (!google || !encryptionKey) {
    throw new Error(
      "WBD_GOOGLE_CALENDAR needs WBD_CALENDAR_ENCRYPTION_KEY and the three WBD_GOOGLE_ sign-in settings",
    );
  }
  const testUrl = env.WBD_GOOGLE_CALENDAR_TEST_URL;
  if (testUrl && !localHosts.includes(new URL(testUrl).hostname)) {
    throw new Error("WBD_GOOGLE_CALENDAR_TEST_URL must be on this machine");
  }
  return { google, encryptionKey, ...(testUrl ? { testUrl } : {}) };
}
