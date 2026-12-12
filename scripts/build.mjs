import { promises as fs } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const STANDALONE = process.env.STANDALONE === '1';

const RUNTIME_DIRS = ['src', 'audio', 'vendor'];
const RUNTIME_FILES = [
  'index.html',
  'style.css',
  'tokens.css',
  'theme-boot.js',
  'themes.js',
  'favicon.svg',
  'favicon-32.png',
  'apple-touch-icon.png',
  'icon-192.png',
  'icon-512.png',
  'maskable-512.png',
  'logo.svg',
  'manifest.webmanifest',
];

async function exists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function copyDir(src, dest) {
  await fs.mkdir(dest, { recursive: true });
  const entries = await fs.readdir(src, { withFileTypes: true });
  for (const entry of entries) {
    const from = path.join(src, entry.name);
    const to = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      await copyDir(from, to);
    } else {
      await fs.copyFile(from, to);
    }
  }
}

async function build() {
  await fs.rm(DIST, { recursive: true, force: true });
  await fs.mkdir(DIST, { recursive: true });

  for (const dir of RUNTIME_DIRS) {
    const srcDir = path.join(ROOT, dir);
    if (await exists(srcDir)) {
      await copyDir(srcDir, path.join(DIST, dir));
    }
  }

  for (const file of RUNTIME_FILES) {
    const srcFile = path.join(ROOT, file);
    if (await exists(srcFile)) {
      await fs.copyFile(srcFile, path.join(DIST, file));
    }
  }

  if (STANDALONE) {
    const indexPath = path.join(DIST, 'index.html');
    const html = await fs.readFile(indexPath, 'utf8');
    let stripped = html.replace(
      /\s*<!--\s*cognotik:game-bar:start[\s\S]*?cognotik:game-bar:end\s*-->\s*/gi,
      '\n'
    );
    stripped = stripped.replace(
      /\s*<script\s+src="\/js\/multiplayer\.js"[^>]*><\/script>\s*/gi,
      '\n'
    );
    await fs.writeFile(indexPath, stripped, 'utf8');
  }

  await fs.writeFile(path.join(DIST, '.nojekyll'), '', 'utf8');
  console.log(`Built ${STANDALONE ? 'standalone ' : ''}dist/ successfully.`);
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
