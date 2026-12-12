// shortcut: web is only used for UI debugging; expo-sqlite on web needs wasm + COOP/COEP headers.
// In-memory store with the same shape, lost on reload.
import type { Store } from './store';

const settings = new Map<string, string>();
const downloads = new Set<string>();

export const store: Store = {
  getSetting: (key) => settings.get(key) ?? null,
  setSetting: (key, value) => void settings.set(key, value),
  wasDownloaded: (link) => downloads.has(link),
  markDownloaded: (link) => void downloads.add(link),
  purgeOld: () => {},
};
