/*
	Checks and prepares a copy of the production data before it goes onto the Fly volume.

	  node scripts/prepare-data.ts <data-dir> [--fix] [--warm <origin>]

	<data-dir> holds curation.db, traffic.db (optional) and pics/. Work on a copy: the databases
	are switched to WAL and checkpointed, and --fix changes them.
	  --fix           rename files whose letter case differs from the database (Linux is
	                  case-sensitive), and flag pictures whose file is gone as IsMissing
	  --warm <origin> after checking, request every thumbnail from the running site (e.g.
	                  https://polson.fly.dev) so they are made now; do this after uploading
	Exits 1 if errors remain. See docs/runbook.md "Loading production data".
*/
import path from 'node:path';
import { prepareData, warmThumbs } from '#lib/server/migrate/prepare-data.ts';

const args = process.argv.slice(2);
const fix = args.includes('--fix');
const warmAt = args.indexOf('--warm');
const origin = warmAt >= 0 ? args[warmAt + 1] : undefined;
const [dir] = args.filter((a, i) => !a.startsWith('--') && !(warmAt >= 0 && i === warmAt + 1));

if (!dir || (warmAt >= 0 && !origin)) {
	console.error('Usage: node scripts/prepare-data.ts <data-dir> [--fix] [--warm <origin>]');
	process.exit(2);
}

const report = prepareData(path.resolve(dir), { fix });

for (const f of report.fixed) console.log(`FIXED  ${f}`);
for (const f of report.findings) console.log(`${f.level === 'error' ? 'ERROR' : 'warn '}  ${f.message}`);
console.log('');
for (const [k, v] of Object.entries(report.stats)) console.log(`${k.padEnd(16)} ${v}`);

const errors = report.findings.filter((f) => f.level === 'error').length;
const warnings = report.findings.length - errors;
console.log(`\n${errors} error(s), ${warnings} warning(s), ${report.fixed.length} fix(es).`);

if (origin && !errors) {
	console.log(`\nWarming ${report.publicFiles.length * 2} thumbnails at ${origin} ...`);
	const failures = await warmThumbs(origin, report.publicFiles);
	for (const f of failures) console.log(`FAILED ${f}`);
	console.log(failures.length ? `${failures.length} thumbnail(s) failed.` : 'All thumbnails made.');
	if (failures.length) process.exitCode = 1;
}
if (errors) process.exitCode = 1;
