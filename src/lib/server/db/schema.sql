-- DDL for an empty curation.db, matching the production database inherited from the .NET back end.
-- Keep in sync with schema.ts. Used to seed test databases.

CREATE TABLE IF NOT EXISTS "Pictures" (
	"Id"          INTEGER PRIMARY KEY,
	"FileName"    TEXT NOT NULL DEFAULT '',
	"Seq"         INTEGER NOT NULL DEFAULT 0,
	"Ts"          NUMERIC NOT NULL DEFAULT 0,
	"Title"       TEXT,
	"Description" TEXT,
	"Keywords"    TEXT NOT NULL DEFAULT '[]',
	"Link"        TEXT,
	"IsMissing"   INTEGER NOT NULL DEFAULT 0,
	"IsDeleted"   INTEGER NOT NULL DEFAULT 0,
	"IsRss"       INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS "Users" (
	"Id"         INTEGER PRIMARY KEY,
	"Email"      TEXT NOT NULL DEFAULT '',
	"FullName"   TEXT NOT NULL DEFAULT '',
	"PwHash"     TEXT NOT NULL DEFAULT '',
	"Token"      TEXT NOT NULL DEFAULT '',
	"IsAdmin"    INTEGER NOT NULL DEFAULT 0,
	"HasPw"      INTEGER NOT NULL DEFAULT 0,
	"IsDisabled" INTEGER NOT NULL DEFAULT 0,
	"IsDeleted"  INTEGER NOT NULL DEFAULT 0
);
