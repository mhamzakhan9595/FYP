/**
 * Generates full_project_dump.txt at repo root for external analysis.
 * Excludes: node_modules, dist, build outputs, binaries.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'full_project_dump.txt');

const SKIP_DIR_NAMES = new Set([
  'node_modules',
  'dist',
  '.git',
  'coverage',
  'artifacts',
  'cache',
  'typechain-types',
  '.vite',
]);

const SKIP_EXT = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.ico',
  '.woff',
  '.woff2',
  '.pdf',
  '.zip',
  '.mp4',
  '.mov',
]);

/** Skip dot-directories except repo-level dotfiles we allow */
function skipDir(name, fullPath) {
  if (SKIP_DIR_NAMES.has(name)) return true;
  if (name === '.' || name === '..') return true;
  if (name.startsWith('.') && fs.statSync(fullPath).isDirectory()) {
    return true;
  }
  return false;
}

function collectFiles(dir, baseRel = '') {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    const rel = path.join(baseRel, ent.name).replace(/\\/g, '/');
    if (ent.isDirectory()) {
      if (skipDir(ent.name, full)) continue;
      out.push(...collectFiles(full, rel));
      continue;
    }
    if (rel === 'full_project_dump.txt') continue;
    const ext = path.extname(ent.name).toLowerCase();
    if (SKIP_EXT.has(ext)) continue;
    out.push(rel);
  }
  return out;
}

function tier(rel) {
  const r = rel.replace(/\\/g, '/').toLowerCase();
  // Level 1: Root & dependency / env / build config
  if (
    r === 'package.json' ||
    r === 'package-lock.json' ||
    r === 'pnpm-lock.yaml' ||
    r === 'yarn.lock' ||
    r.endsWith('/package.json') ||
    r.endsWith('/package-lock.json') ||
    r === 'hardhat.config.ts' ||
    r === 'hardhat.config.js' ||
    r === 'tsconfig.json' ||
    r === 'deployment-info.json' ||
    r === '.gitignore' ||
    r === '.gitattributes' ||
    r === 'readme.md' ||
    r.endsWith('/readme.md') ||
    r === '.env.example' ||
    r.endsWith('/.env.example') ||
    r === 'dockerfile' ||
    r === 'docker-compose.yml' ||
    r === 'docker-compose.yaml' ||
    r.endsWith('/vite.config.js') ||
    r.endsWith('/vite.config.ts')
  ) {
    return { group: 1, key: r };
  }
  // Level 2: Entry points
  if (
    r === 'frontend/index.html' ||
    r.endsWith('/frontend/index.html') ||
    r === 'frontend/src/main.jsx' ||
    r === 'backend/src/server.js' ||
    r === 'test-abi.js'
  ) {
    return { group: 2, key: r };
  }
  // Level 3: Backend & contracts & blockchain tests/scripts
  if (r.startsWith('backend/')) return { group: 3, key: r };
  if (r.startsWith('contracts/')) return { group: 3, key: r };
  if (r.startsWith('scripts/')) return { group: 3, key: r };
  if (r.startsWith('test/')) return { group: 3, key: r };
  // Level 4: Frontend app source
  if (r.startsWith('frontend/')) return { group: 4, key: r };
  // Level 5: Anything else at repo root
  return { group: 5, key: r };
}

function sortPaths(paths) {
  return [...paths].sort((a, b) => {
    const ta = tier(a);
    const tb = tier(b);
    if (ta.group !== tb.group) return ta.group - tb.group;
    return ta.key.localeCompare(tb.key);
  });
}

function main() {
  const all = collectFiles(ROOT);
  const sorted = sortPaths(all);
  const chunks = [];
  chunks.push(`# BlockPass FYP — full project dump`);
  chunks.push(`# Generated: ${new Date().toISOString()}`);
  chunks.push(`# Files: ${sorted.length}`);
  chunks.push(
    '# Excluded: node_modules, dist, .git, coverage, artifacts, cache, typechain-types, .vite, binary assets, and this dump output file when re-run.'
  );
  chunks.push('');
  for (const rel of sorted) {
    const abs = path.join(ROOT, rel);
    let body;
    try {
      body = fs.readFileSync(abs, 'utf8');
    } catch {
      body = `<< BINARY OR READ ERROR — skipped body for ${rel} >>\n`;
    }
    chunks.push(`--- FILE: ${rel} ---`);
    chunks.push(body);
    if (!body.endsWith('\n')) chunks.push('');
    chunks.push('');
  }
  fs.writeFileSync(OUT, chunks.join('\n'), 'utf8');
  console.log(`Wrote ${sorted.length} files to ${path.relative(ROOT, OUT)}`);
}

main();
