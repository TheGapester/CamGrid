// Publishes the installer built by `npm run dist` as an app update (npm run release does both,
// then publishes the grid page too):
//   1. uploads dist/CamGrid-Setup-<version>.exe to the update repo's Releases
//   2. writes app.json { version, url, sha256, size } to the repo, which the app checks
//   3. refreshes the repo's README.md from scripts/repo-readme.md (edit that file, not GitHub's).
// Needs the GitHub CLI signed in (gh auth login).
import { existsSync, statSync, createReadStream, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { root, fail, gh, pkg, repo, ensureRepo, putFile, changelog } from './gh.mjs';

const { version } = pkg;
const name = `CamGrid-Setup-${version}.exe`;
const file = join(root, 'dist', name);
if (!existsSync(file)) fail(`dist/${name} not found. Build it first: npm run dist`);
const size = statSync(file).size;
const sha256 = await new Promise((res, rej) => {
  const h = createHash('sha256');
  createReadStream(file).on('data', d => h.update(d)).on('end', () => res(h.digest('hex'))).on('error', rej);
});

const { notes } = changelog(version);
ensureRepo();
const tag = 'v' + version;
console.log(`Uploading ${name} (${(size / 1e6).toFixed(0)} MB)…`);
if (gh(['release', 'view', tag, '--repo', repo, '--json', 'tagName'], { quiet: true }) === null) {
  gh(['release', 'create', tag, file, '--repo', repo, '--title', 'Cam Grid ' + version, '--notes', notes]);
} else {
  gh(['release', 'upload', tag, file, '--repo', repo, '--clobber']);
}

const url = `https://github.com/${repo}/releases/download/${tag}/${name}`;
putFile('app.json', JSON.stringify({ version, url, sha256, size }, null, 2) + '\n', 'App ' + version);
const readme = readFileSync(join(root, 'scripts', 'repo-readme.md'), 'utf8').replaceAll('{{version}}', version).replaceAll('{{repo}}', repo);
putFile('README.md', readme, 'README for ' + version);
console.log(`Released app version ${version}. Installed apps will offer it under Settings → Updates.`);
