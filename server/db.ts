import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'

const currentDir = dirname(fileURLToPath(import.meta.url))
const dbFilePath = process.env.DB_PATH || resolve(currentDir, 'data', 'the-am.db')

mkdirSync(dirname(dbFilePath), { recursive: true })

export const db = new DatabaseSync(dbFilePath)

/* 开启外键级联删除和 WAL 日志模式，提升并发读写稳定性 */
db.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS stores (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL,
    name TEXT NOT NULL,
    city TEXT NOT NULL,
    region TEXT NOT NULL DEFAULT '',
    dept TEXT NOT NULL,
    current_stage TEXT NOT NULL DEFAULT 's1',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS task_records (
    store_id TEXT NOT NULL,
    task_id TEXT NOT NULL,
    result TEXT NOT NULL DEFAULT 'pending',
    status TEXT NOT NULL DEFAULT 'pending',
    executor TEXT NOT NULL DEFAULT '',
    completed_at TEXT NOT NULL DEFAULT '',
    partner_confirm TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    checked INTEGER NOT NULL DEFAULT 0,
    attachments_json TEXT NOT NULL DEFAULT '[]',
    summary TEXT,
    communications_json TEXT NOT NULL DEFAULT '[]',
    lead_data_json TEXT,
    location_data_json TEXT,
    survey_data_json TEXT,
    submitted_at TEXT NOT NULL,
    PRIMARY KEY (store_id, task_id),
    FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE CASCADE
  );
`)

export function getDbFilePath(): string {
  return dbFilePath
}
