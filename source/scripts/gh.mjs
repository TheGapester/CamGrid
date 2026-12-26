// Shared bits for the publish scripts: the project folder, the update repo and the GitHub CLI.
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const fail = (m) => { console.error(m); process.exit(1); };
export const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
export const repo = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(pkg.updateRepo || '') ? pkg.updateRepo
  : fail('package.json needs "updateRepo": "<github user>/<repo>".');

// CHANGELOG.md, which must have an entry ("## x.y.z") for the version being published.
export function changelog(version) {
  const text = readFileSync(join(root, 'CHANGELOG.md'), 'utf8');
  const notes = new RegExp('^## ' + version.replaceAll('.', '\\.') + '\\s*\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))', 'm').exec(text)?.[1].trim();
  return notes ? { text, notes } : fail(`CHANGELOG.md has no entry for version ${version}. Add "## ${version}" and what changed.`);
}

// Runs the GitHub CLI; returns its output, or null when it fails and `quiet` is set.
export function gh(args, { input, quiet } = {}) {
  const run = spawnSync('gh', args, { input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (run.error) fail('Could not run the GitHub CLI (' + run.error.code + '). Install it with: winget install GitHub.cli');
  if (run.status === 0) return run.stdout;
  if (quiet) return null;
  fail((run.stderr || run.stdout).trim() + '\nIf you are signed out, sign in with: gh auth login');
}

// Checks the CLI is signed in as the repo's owner, and creates the (public) repo the first time.
export function ensureRepo() {
  if (process.env.GITHUB_ACTIONS) return;           // the workflow's own token works on this repo only
  const me = gh(['api', 'user', '--jq', '.login']).trim();
  const [owner, name] = repo.split('/');
  if (me.toLowerCase() !== owner.toLowerCase()) fail(`package.json's updateRepo is ${repo}, but the GitHub CLI is signed in as ${me}.`);
  if (gh(['repo', 'view', repo, '--json', 'name'], { quiet: true }) === null) {
    console.log(`Creating the public repo ${repo}…`);
    gh(['repo', 'create', name, '--public', '--add-readme', '--description', 'Cam Grid releases']);
  }
}

// Writes one file to the repo's main branch and returns the commit it made.
export function putFile(path, content, message) {
  const api = `repos/${repo}/contents/${path}`;
  const old = gh(['api', api, '--jq', '.sha'], { quiet: true })?.trim();
  const body = JSON.stringify({ message, content: Buffer.from(content).toString('base64'), ...(old ? { sha: old } : {}) });
  const res = JSON.parse(gh(['api', '--method', 'PUT', api, '--input', '-'], { input: body }));
  if (res.content?.size !== Buffer.byteLength(content)) fail(`GitHub stored a different ${path} than was sent. Try again.`);
  return res.commit.sha;
}
