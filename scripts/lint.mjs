import { promises as fs } from 'node:fs';
import { join } from 'node:path';
const roots = ['src', 'tests', 'scripts'];
const errors = [];
async function walk(dir) {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) await walk(p);
    else if (/\.(ts|mjs)$/.test(entry.name)) {
      const s = await fs.readFile(p, 'utf8');
      if (p.endsWith('lint.mjs')) continue;
      if (/\bTODO\b|\bFIXME\b/.test(s)) errors.push(`${p}: contains TODO/FIXME`);
      if (/console\.log\([^\n]*(access[_ -]?token|refresh[_ -]?token|client[_ -]?secret|authorization)/i.test(s)) errors.push(`${p}: possible secret logging`);
      if (/\beval\s*\(/.test(s)) errors.push(`${p}: eval is forbidden`);
      if (/child_process/.test(s) && !p.endsWith('cli.ts')) errors.push(`${p}: unexpected child_process use`);
    }
  }
}
for (const r of roots) await walk(r);
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log('lint: clean');
