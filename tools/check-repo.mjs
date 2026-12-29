#!/usr/bin/env node
/**
 * check-repo.mjs — validasi ringan isi repo userscript (tanpa browser).
 *
 *   node tools/check-repo.mjs
 *
 * Yang dicek:
 *  1. Setiap *.user.js punya metadata wajib: @name, @namespace, @version,
 *     @updateURL, @downloadURL, dan @match minimal satu.
 *  2. @updateURL / @downloadURL menunjuk ke raw GitHub repo ini, branch main,
 *     dengan nama file yang sama.
 *  3. @version valid format x.y atau x.y.z.
 *  4. Tabel "Scripts"/"Daftar script" di README.md dan z_readme.md memuat
 *     SEMUA *.user.js dengan @version yang sama persis (tidak ada script
 *     tertinggal / versi README basi).
 *  5. Script yang memakai GM_addValueChangeListener harus punya
 *     `@grant GM_addValueChangeListener`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW_BASE = 'https://raw.githubusercontent.com/ardieperdana/tampermonkey-script/main/';

// Script lama yang sudah dihapus/digantikan videojumpguard. Kalau file ini
// muncul lagi, gagal supaya tidak ada duplikat script yang membingungkan.
const REMOVED_FILES = ['universalvideojump.user.js', 'redirectguard.user.js'];

let failed = false;
const ok = (cond, msg) => {
  if (cond) console.log('ok  :', msg);
  else { console.error('FAIL:', msg); failed = true; }
};

const files = fs.readdirSync(ROOT).filter((f) => f.endsWith('.user.js')).sort();
ok(files.length > 0, 'ada file *.user.js');
for (const gone of REMOVED_FILES) {
  ok(!files.includes(gone), `${gone} sudah dihapus (digantikan videojumpguard)`);
}

const versions = {};
for (const file of files) {
  const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
  const meta = (name) => {
    const m = src.match(new RegExp(`^//\\s*@${name}\\s+(.+?)\\s*$`, 'm'));
    return m ? m[1].trim() : '';
  };
  const name = meta('name');
  const version = meta('version');
  const updateURL = meta('updateURL');
  const downloadURL = meta('downloadURL');
  const matches = (src.match(/^\/\/\s*@match\s+\S+/gm) || []).length;

  ok(!!name, `${file}: @name ada`);
  ok(!!meta('namespace'), `${file}: @namespace ada`);
  ok(/^\d+\.\d+(\.\d+)?$/.test(version), `${file}: @version valid (${version || 'kosong'})`);
  ok(matches > 0, `${file}: ada minimal satu @match`);
  ok(updateURL === RAW_BASE + file, `${file}: @updateURL menunjuk ke repo ini`);
  ok(downloadURL === RAW_BASE + file, `${file}: @downloadURL menunjuk ke repo ini`);

  const usesListener = src.includes('GM_addValueChangeListener');
  const grantsListener = /^\/\/\s*@grant\s+GM_addValueChangeListener\s*$/m.test(src);
  ok(!usesListener || grantsListener, `${file}: pakai GM_addValueChangeListener -> @grant ada`);

  versions[file] = version;
}

for (const readme of ['README.md', 'z_readme.md']) {
  const p = path.join(ROOT, readme);
  if (!fs.existsSync(p)) { ok(false, `${readme} ada`); continue; }
  const text = fs.readFileSync(p, 'utf8');
  for (const file of files) {
    const esc = file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`^\\|\\s*\`${esc}\`\\s*\\|\\s*([^|]+?)\\s*\\|`, 'm');
    const m = text.match(re);
    ok(!!m, `${readme}: baris tabel untuk ${file}`);
    if (m) {
      const v = m[1].replace(/[^\d.]/g, '');
      ok(v === versions[file], `${readme}: versi ${file} = ${versions[file]} (README: ${v})`);
    }
  }
}

console.log(failed ? '\nADA YANG GAGAL' : '\nSEMUA LOLOS');
process.exit(failed ? 1 : 0);
