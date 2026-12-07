// token-radar-01 entry point (Node 22, standard library only).
//
// Reads the sealed snapshot, scores every pre-token protocol with lib/model.ts, writes the ranked
// board, copies the static dashboard and the three screenshots into the output directory, and last
// writes dossier.json with the vendored make.fun library.
//
//   MAKEFUN_OUTPUT_DIR=out node main.ts --input ../kit/input/snapshot.json
//
// Inside the grader the paths are /input/snapshot.json and /output.

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const REPO = dirname(fileURLToPath(import.meta.url));

// The scorer's own caps (reference/gate.json). The text cap shapes the dossier's bytes; the other
// limits only refuse an oversized bundle.
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const DASHBOARD_CAPS = { max_files: 400, max_bytes: 4_194_304 };
const SAFE_IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

function fail(message) {
  process.stderr.write(`token radar: ${message}\n`);
  process.exit(1);
}

function flag(name) {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === `--${name}`) return args[i + 1] ?? null;
    if (args[i].startsWith(`--${name}=`)) return args[i].slice(name.length + 3);
  }
  return null;
}

const inputPath = flag('input') ?? '/input';
const snapshotPath = inputPath.endsWith('.json') ? inputPath : join(inputPath, 'snapshot.json');
if (!existsSync(snapshotPath)) {
  process.stderr.write(`token radar: no snapshot at ${snapshotPath}: pass --input <snapshot.json|directory> or mount the sealed /input\n`);
  process.exit(2);
}

const outputDir = flag('output') ?? process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

let snapshot;
try {
  snapshot = parseSnapshot(readFileSync(snapshotPath, 'utf8'));
} catch (error) {
  fail(`the snapshot is not one the model scores: ${error instanceof Error ? error.message : String(error)}`);
}

const { board, radar } = buildRadar(snapshot);
const issue = boardIssue(board, snapshot);
if (issue !== null) fail(`the model wrote a board the gate refuses: ${issue}`);

mkdirSync(outputDir, { recursive: true });

const boardPath = join(outputDir, 'board.json');
writeFileSync(boardPath, `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(outputDir, 'data.js'), dataScript(radar));

function copyDirectory(source, target) {
  if (!existsSync(source)) return [];
  mkdirSync(target, { recursive: true });
  const names = [];
  for (const entry of readdirSync(source)) {
    if (entry.startsWith('.')) continue;
    const from = join(source, entry);
    if (!statSync(from).isFile()) continue;
    copyFileSync(from, join(target, entry));
    names.push(entry);
  }
  return names;
}

const dashboardFiles = copyDirectory(join(REPO, 'dashboard'), join(outputDir, 'dashboard'));
if (dashboardFiles.length === 0) fail('dashboard/ holds no file to show');

const shots = copyDirectory(join(REPO, 'screenshots'), join(outputDir, 'screenshots'));
if (shots.length < 3) {
  fail(`screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view`);
}
for (const shot of shots) {
  if (!SAFE_IMAGE_NAME.test(shot)) {
    fail(`screenshots/${shot}: a name is letters, digits and . _ -, 1 to 128 characters`);
  }
}

// Written last: the scorer rebuilds the dossier from this output directory and compares the bytes.
writeFileSync(
  join(outputDir, 'dossier.json'),
  buildDossier(outputDir, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, dashboard: DASHBOARD_CAPS }),
);

process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ` +
    `${board.length} rows scored (${radar.early_size} early, ${radar.live_size} live set aside)\n` +
    `token radar: wrote ${boardPath}, ${join(outputDir, 'data.js')}, ${join(outputDir, 'dashboard')} ` +
    `(${dashboardFiles.length} files), ${join(outputDir, 'screenshots')} (${shots.length} images) and ${join(outputDir, 'dossier.json')}\n`,
);
