import path from 'node:path';
import Database from 'better-sqlite3';
import { dataDir } from '../config.ts';

/*
	traffic.db: cookieless analytics (Events, Salts), separate from curation.db so collection
	writes never contend with the curation data. Same schema as the old .NET back end
	(docs/traffic-backend.md), so its traffic.db carries over unchanged. Plain better-sqlite3:
	the queries are aggregate SQL, which Drizzle wouldn't simplify.
*/

export type TrafficDb = Database.Database;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS Events (
  Id            INTEGER PRIMARY KEY,
  Ts            INTEGER NOT NULL,
  SchemaVersion INTEGER NOT NULL DEFAULT 1,
  EventType     TEXT    NOT NULL,
  EventName     TEXT    NULL,
  PageviewId    TEXT    NULL,
  VisitorHash   TEXT    NOT NULL,
  SessionId     TEXT    NOT NULL,
  Path          TEXT    NOT NULL,
  Page          TEXT    NULL,
  PicSlug       TEXT    NULL,
  Keyword       TEXT    NULL,
  IsEntry       INTEGER NOT NULL DEFAULT 0,
  ReferrerHost  TEXT    NULL,
  UtmSource     TEXT    NULL,
  UtmMedium     TEXT    NULL,
  UtmCampaign   TEXT    NULL,
  Browser       TEXT    NULL,
  Os            TEXT    NULL,
  DeviceType    TEXT    NULL,
  ScreenBucket  TEXT    NULL,
  Lang          TEXT    NULL,
  Country       TEXT    NULL,
  DurationMs    INTEGER NULL,
  Props         TEXT    NULL
);
CREATE INDEX IF NOT EXISTS IX_Events_Ts       ON Events(Ts);
CREATE INDEX IF NOT EXISTS IX_Events_Visitor  ON Events(VisitorHash, Ts);
CREATE INDEX IF NOT EXISTS IX_Events_Session  ON Events(SessionId);
CREATE INDEX IF NOT EXISTS IX_Events_Pageview ON Events(PageviewId);

CREATE TABLE IF NOT EXISTS Salts (
  Day  TEXT PRIMARY KEY,
  Salt BLOB NOT NULL
);
`;

/** Opens (creating if needed) a traffic database and makes sure its tables exist. */
export const openTrafficDb = (file: string): TrafficDb => {
	const db = new Database(file);
	db.pragma('journal_mode = WAL');
	db.pragma('busy_timeout = 5000');
	db.exec(SCHEMA);
	return db;
};

let db: TrafficDb | undefined;

export const trafficDbFile = (): string => path.join(dataDir(), 'traffic.db');

/** DATA_DIR/traffic.db, opened (and created) on first use. */
export const getTrafficDb = (): TrafficDb => (db ??= openTrafficDb(trafficDbFile()));

/** Closes traffic.db (before a restore replaces the file); the next getTrafficDb() reopens it. */
export const closeTrafficDb = (): void => {
	db?.close();
	db = undefined;
};
