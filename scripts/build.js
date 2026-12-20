import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = path.join(root, 'dist');

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name), d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

function buildTo(dest) {
  fs.mkdirSync(dest, { recursive: true });
  copyDir(path.join(root, 'src'), path.join(dest, 'src'));
  copyDir(path.join(root, 'fixtures'), path.join(dest, 'fixtures'));
  for (const f of ['index.html', 'styles.css']) {
    fs.copyFileSync(path.join(root, 'web', f), path.join(dest, f));
  }
  // web/app.js lives one directory deeper than the bundled entry point.
  // Resolve modules and fixtures inside dist, even on a nested static URL.
  const app = fs.readFileSync(path.join(root, 'web', 'app.js'), 'utf8');
  fs.writeFileSync(path.join(dest, 'app.js'), app.replaceAll('../src/', './src/').replaceAll('../fixtures/', './fixtures/'));
}

function listFiles(dir, prefix = '') {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const relative = path.join(prefix, entry.name);
    return entry.isDirectory() ? listFiles(path.join(dir, entry.name), relative) : [relative];
  }).sort();
}

if (process.argv.includes('--check')) {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'rdl-dist-'));
  try {
    buildTo(temporary);
    const expected = new Set(listFiles(temporary)), actual = new Set(listFiles(dist));
    const differences = [];
    for (const f of expected) {
      if (!actual.has(f)) differences.push(`missing: ${f}`);
      else if (!fs.readFileSync(path.join(temporary, f)).equals(fs.readFileSync(path.join(dist, f)))) differences.push(`stale: ${f}`);
    }
    for (const f of actual) if (!expected.has(f)) differences.push(`unexpected: ${f}`);
    if (differences.length) {
      console.error(`Committed dist differs from clean build:\n${differences.join('\n')}\nRun npm run build and commit all changes.`);
      process.exitCode = 1;
    } else console.log(`Committed dist matches clean build (${expected.size} files).`);
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true });
  }
} else {
  fs.rmSync(dist, { recursive: true, force: true });
  buildTo(dist);
  console.log(`Built static site into ${dist}`);
}
