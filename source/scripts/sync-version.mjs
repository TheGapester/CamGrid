// Runs before every build (npm run dist): gives the app build the page's version
// (UI_VERSION in app/index.html), so the installer and the page share one number.
import './seal-csp.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const version = (/const UI_VERSION = "(\d+\.\d+\.\d+)"/.exec(readFileSync(join(root, 'app', 'index.html'), 'utf8')) || [])[1];
if (!version) { console.error('Could not find UI_VERSION ("x.y.z") in app/index.html.'); process.exit(1); }
const file = join(root, 'package.json');
const pkg = JSON.parse(readFileSync(file, 'utf8'));
if (pkg.version !== version) {
  pkg.version = version;
  writeFileSync(file, JSON.stringify(pkg, null, 2) + '\n');
}
console.log('Building version ' + version);
