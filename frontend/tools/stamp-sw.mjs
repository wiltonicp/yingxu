import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const distDir = path.resolve(root, 'dist');
const swPath = path.join(distDir, 'sw.js');
const indexPath = path.join(distDir, 'index.html');
const pkgPath = path.resolve(root, 'package.json');
const placeholder = '__YINGXU_SW_BUILD__';

if (!fs.existsSync(swPath)) {
  throw new Error(`Missing built service worker: ${swPath}`);
}

const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
const version = String(pkg.version || '0.0.0').trim();
const hash = crypto.createHash('sha256');
hash.update(`version:${version}\n`);

if (fs.existsSync(indexPath)) {
  hash.update('index.html\n');
  hash.update(fs.readFileSync(indexPath));
}

const assetsDir = path.join(distDir, 'assets');
if (fs.existsSync(assetsDir)) {
  const entries = fs.readdirSync(assetsDir).sort();
  for (const name of entries) {
    const filePath = path.join(assetsDir, name);
    if (fs.statSync(filePath).isFile()) {
      hash.update(`assets/${name}\n`);
      hash.update(fs.readFileSync(filePath));
    }
  }
}

const buildId = `${version}-${hash.digest('hex').slice(0, 10)}`;
const source = fs.readFileSync(swPath, 'utf8');
if (!source.includes(placeholder)) {
  throw new Error(`Service worker placeholder ${placeholder} not found in ${swPath}`);
}

const stamped = source.replace(placeholder, buildId);
fs.writeFileSync(swPath, stamped, 'utf8');
console.log(`Stamped dist/sw.js cache version: ${buildId}`);
