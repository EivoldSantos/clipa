import { openDatabaseSync } from 'expo-sqlite';
import { createStore } from './store';

const db = openDatabaseSync('saver.db');

export const store = createStore({
  exec: (sql) => db.execSync(sql),
  run: (sql, params) => void db.runSync(sql, params),
  get: (sql, params) => db.getFirstSync(sql, params),
});
store.purgeOld();
