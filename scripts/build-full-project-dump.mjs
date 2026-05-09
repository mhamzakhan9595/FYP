import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const SKIP_DIRS = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  ".dart_tool",
  "artifacts",
  "cache",
  "coverage",
  "bundle",
]);

const SKIP_FILES = new Set(["full_project_dump.txt"]);

/** Known non-text assets: included as placeholders so the dump stays a clean text bundle. */
const BINARY_EXT = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".ico",
  ".woff",
  ".woff2",
  ".pdf",
  ".zip",
  ".exe",
  ".dll",
  ".eot",
  ".ttf",
  ".otf",
]);

/**
 * Omit live env files that commonly hold secrets. Keeps .env.example / .env.sample / .env.template.
 */
function isSecretEnvFile(rel) {
  const base = path.basename(rel);
  if (!base.startsWith(".env")) return false;
  const lower = base.toLowerCase();
  if (
    lower.includes("example") ||
    lower.includes("sample") ||
    lower.includes("template")
  )
    return false;
  return true;
}

function walk(relDir, acc) {
  const abs = path.join(ROOT, relDir);
  if (!fs.existsSync(abs)) return;
  for (const ent of fs.readdirSync(abs, { withFileTypes: true })) {
    if (SKIP_DIRS.has(ent.name)) continue;
    const rel = relDir ? `${relDir}/${ent.name}` : ent.name;
    const full = path.join(ROOT, rel);
    if (ent.isDirectory()) walk(rel, acc);
    else if (!SKIP_FILES.has(ent.name)) {
      const norm = rel.replace(/\\/g, "/");
      if (isSecretEnvFile(norm)) continue;
      acc.push(norm);
    }
  }
}

const all = [];
walk("", all);

/** @returns {[number, number, string]} primary, secondary (lower first), path for tie-break */
function tier(rel) {
  if (rel === ".gitattributes" || rel === ".gitignore") return [10, 0, rel];
  if (rel === "package.json") return [11, 0, rel];
  if (rel === "package-lock.json") return [11, 1, rel];
  if (rel === "README.md") return [12, 0, rel];
  if (rel === "tsconfig.json") return [13, 0, rel];
  if (rel === "hardhat.config.ts") return [14, 0, rel];
  if (rel === "scripts/essential/deployment-info.json") return [15, 0, rel];
  if (rel === "test-abi.js") return [16, 0, rel];

  if (rel === "backend/package.json") return [20, 0, rel];
  if (rel === "backend/package-lock.json") return [20, 1, rel];
  if (rel === "frontend/package.json") return [21, 0, rel];
  if (rel === "frontend/package-lock.json") return [21, 1, rel];
  if (rel === "test/package.json") return [22, 0, rel];
  if (rel === "test/package-lock.json") return [22, 1, rel];

  if (
    rel.endsWith(".env.example") ||
    rel.endsWith(".env.sample") ||
    rel.endsWith(".env.template") ||
    rel.includes(".env.example.")
  )
    return [30, 0, rel];

  if (rel === "backend/src/server.js") return [40, 0, rel];
  if (rel === "frontend/index.html") return [41, 0, rel];
  if (rel === "frontend/src/main.jsx") return [42, 0, rel];

  if (rel.startsWith("backend/src/")) {
    const order = [
      "config.js",
      "config/db.js",
      "middleware/authMiddleware.js",
    ];
    let sub = 100;
    for (let i = 0; i < order.length; i++) {
      if (rel === `backend/src/${order[i]}`) sub = 50 + i;
    }
    if (rel.startsWith("backend/src/routes/")) sub = sub === 100 ? 60 : sub;
    if (rel.startsWith("backend/src/controllers/")) sub = sub === 100 ? 70 : sub;
    if (rel.startsWith("backend/src/services/")) sub = sub === 100 ? 80 : sub;
    if (rel.startsWith("backend/src/models/")) sub = sub === 100 ? 90 : sub;
    return [sub, 0, rel];
  }

  if (
    rel.startsWith("backend/") &&
    (rel.endsWith(".js") || rel.endsWith(".cjs"))
  )
    return [120, 0, rel];

  if (rel === "frontend/.gitignore" || rel === "frontend/README.md") return [200, 0, rel];
  if (
    rel === "frontend/vite.config.js" ||
    rel === "frontend/eslint.config.js" ||
    rel === "frontend/cypress.config.js"
  )
    return [201, 0, rel];

  if (rel === "frontend/src/App.jsx") return [210, 0, rel];
  if (rel === "frontend/src/config.js") return [211, 0, rel];
  if (rel.startsWith("frontend/src/contexts/")) return [212, 0, rel];
  if (rel.startsWith("frontend/src/services/")) return [213, 0, rel];
  if (rel.startsWith("frontend/src/components/")) return [214, 0, rel];
  if (rel.startsWith("frontend/src/") && rel.endsWith(".css")) return [215, 0, rel];
  if (rel.startsWith("frontend/src/")) return [216, 0, rel];
  if (rel.startsWith("frontend/public/")) return [217, 0, rel];
  if (rel.startsWith("frontend/cypress/")) return [218, 0, rel];

  if (rel.startsWith("contracts/")) return [300, 0, rel];
  if (rel.startsWith("test/") && !rel.includes("node_modules")) return [310, 0, rel];
  if (rel.startsWith("scripts/")) return [320, 0, rel];
  if (rel.startsWith("typechain-types/")) return [330, 0, rel];

  return [900, 0, rel];
}

all.sort((a, b) => {
  const [pa, sa, ra] = tier(a);
  const [pb, sb, rb] = tier(b);
  if (pa !== pb) return pa - pb;
  if (sa !== sb) return sa - sb;
  return ra.localeCompare(rb);
});

const header = `full_project_dump.txt — consolidated project bundle
Generated (UTC): ${new Date().toISOString()}

Purpose: Trace cross-file dependencies, API integration, Release vs Debug environment issues, and data flow across the stack.

Included: Application source, dependency manifests, env templates (.env.example-style), contracts, Hardhat/test tooling, scripts, and committed typechain output.

Excluded directories (not application source): node_modules, .git, dist, build, .dart_tool, artifacts, cache, coverage, bundle — plus this dump file on regeneration.

Excluded for safety / clarity: live environment files (.env, .env.local, etc. without “example/sample/template” in the filename) and known binary asset extensions (listed as one-line placeholders).

File order (logical levels):
  L1 — Root configuration and dependency manifests
  L2 — Main entry points and app initialization
  L3 — Core services, API handlers, and backend logic
  L4 — UI components, screens, and styling
  L5 — Platform-specific configs, contracts, tests, tooling, and deployment-related files

Formatting: Each file is prefixed with --- FILE: <relative/path> --- followed by full raw contents (UTF-8 text; unreadable/binary lines are marked in-place).

Security: Raw .env files are not embedded. If you add .env.example files, they will appear here for variable names and integration debugging.

`;

let out = header;
for (const rel of all) {
  const full = path.join(ROOT, rel);
  const ext = path.extname(rel).toLowerCase();
  let body;
  if (BINARY_EXT.has(ext)) {
    let size = 0;
    try {
      size = fs.statSync(full).size;
    } catch {
      size = 0;
    }
    body = `[BINARY FILE OMITTED FROM TEXT DUMP: ${rel} (${size} bytes)]\n`;
  } else {
    try {
      body = fs.readFileSync(full, "utf8");
    } catch {
      body = `[UNREADABLE: ${rel}]\n`;
    }
  }
  out += `--- FILE: ${rel} ---\n`;
  out += body;
  if (!body.endsWith("\n")) out += "\n";
  out += "\n";
}

const outPath = path.join(ROOT, "full_project_dump.txt");
fs.writeFileSync(outPath, out, "utf8");
console.log(`Wrote ${outPath} (${all.length} files)`);
