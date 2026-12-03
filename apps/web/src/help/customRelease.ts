/**
 * The custom build's own release, for the start screen's What's new card. A fork's build sets
 * VITE_EDITION_RELEASE to JSON describing the release it is making: its version, its date and the
 * main project's changes merged since the fork's previous release. Official builds leave it unset.
 */
export interface CustomRelease {
  version: string;
  /** ISO date (YYYY-MM-DD) of the build. */
  date: string;
  /** The main project's changes since the previous custom release, newest first: pull request titles. */
  main: string[];
}

/** The most changes listed; a longer list ends with a count of the rest. */
export const MAX_MAIN_CHANGES = 40;

/** Reads VITE_EDITION_RELEASE. Anything missing, malformed or of the wrong shape is no release. */
export function parseCustomRelease(raw: unknown): CustomRelease | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object') return null;
  const { version, date, main } = data as Record<string, unknown>;
  if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) return null;
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  if (!Array.isArray(main)) return null;
  const changes = main.filter((x): x is string => typeof x === 'string').map((x) => x.trim()).filter(Boolean);
  return { version, date, main: changes };
}

export const CUSTOM_RELEASE: CustomRelease | null = parseCustomRelease(import.meta.env?.VITE_EDITION_RELEASE);
