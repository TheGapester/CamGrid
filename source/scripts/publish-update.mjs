// Publishes app/index.html as an over-the-air update (no rebuild):  npm run publish-update
// Writes ui.html, then manifest.json pointing at that exact commit, to the update repo.
// Raise UI_VERSION in app/index.html (e.g. "0.0.3" -> "0.0.4") before each publish.
// Needs the GitHub CLI signed in (gh auth login); the sign-in stays on this PC.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import './seal-csp.mjs';
import { root, fail, repo, ensureRepo, putFile, changelog } from './gh.mjs';

const num = (re, text, what) => Number((re.exec(text) || [])[1]) || fail('Could not find ' + what + '.');
const html = readFileSync(join(root, 'app', 'index.html'), 'utf8');
const version = (/const UI_VERSION = "(\d+\.\d+\.\d+)"/.exec(html) || [])[1] || fail('Could not find UI_VERSION ("x.y.z") in app/index.html.');
const bridge = num(/const NEEDS_BRIDGE = (\d+)/, html, 'NEEDS_BRIDGE in app/index.html');
const appBridge = num(/const BRIDGE = (\d+)/, readFileSync(join(root, 'main.js'), 'utf8'), 'BRIDGE in main.js');
if (bridge > appBridge) fail('app/index.html needs app level ' + bridge + ' but main.js provides ' + appBridge + '.');

const { text: log } = changelog(version);
ensureRepo();
putFile('CHANGELOG.md', log, 'Changelog ' + version);
const sha256 = createHash('sha256').update(html, 'utf8').digest('hex');
const commit = putFile('ui.html', html, 'Grid page ' + version);
putFile('manifest.json', JSON.stringify({ ui: version, bridge, sha256, commit }, null, 2) + '\n', 'Grid page ' + version);
console.log(`Published grid version ${version} (needs app level ${bridge}) to ${repo}.`);
