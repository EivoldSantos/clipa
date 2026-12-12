// Storage logic on top of a minimal SQL interface, so it runs on expo-sqlite (app)
// and node:sqlite (tests) alike.

export interface MiniDb {
  exec(sql: string): void;
  run(sql: string, params: (string | number)[]): void;
  get<T>(sql: string, params: (string | number)[]): T | null;
}

export const HISTORY_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export function createStore(db: MiniDb, now: () => number = Date.now) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS downloads (link TEXT PRIMARY KEY, video_id TEXT, created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  `);

  return {
    getSetting(key: string): string | null {
      return db.get<{ value: string }>('SELECT value FROM settings WHERE key = ?', [key])?.value ?? null;
    },
    setSetting(key: string, value: string) {
      db.run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [key, value]);
    },
    wasDownloaded(link: string): boolean {
      // Expired rows count as absent even before purgeOld runs.
      return !!db.get('SELECT 1 AS hit FROM downloads WHERE link = ? AND created_at > ?', [link, now() - HISTORY_MAX_AGE_MS]);
    },
    markDownloaded(link: string, videoId: string) {
      db.run('INSERT OR REPLACE INTO downloads (link, video_id, created_at) VALUES (?, ?, ?)', [link, videoId, now()]);
    },
    purgeOld() {
      db.run('DELETE FROM downloads WHERE created_at <= ?', [now() - HISTORY_MAX_AGE_MS]);
    },
  };
}

export type Store = ReturnType<typeof createStore>;
