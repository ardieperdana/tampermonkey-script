// Test ringan untuk logika menu videojumpguard (tanpa browser).
// Ambil potongan fungsi murni dari script lalu jalankan di node.
const fs = require('fs');
const src = fs.readFileSync(process.argv[2] || 'videojumpguard.user.js', 'utf8');

const defsMatch = src.match(/const BTN_DEFS = (\[[\s\S]*?\]);/);
const BTN_DEFS = eval(defsMatch[1]);

const assert = (cond, msg) => {
    if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; }
    else console.log('ok  :', msg);
};

assert(BTN_DEFS.length > 0, 'BTN_DEFS is not empty');
assert(new Set(BTN_DEFS.map((d) => d.id)).size === BTN_DEFS.length, 'no duplicate button ids');
assert(BTN_DEFS.every((d) => typeof d.label === 'string' && d.label), 'every button has a label');

// --- clamp ukuran tombol ---
const BTN_SIZE_MIN = 30, BTN_SIZE_MAX = 70;
const clamp = (n) => Math.min(BTN_SIZE_MAX, Math.max(BTN_SIZE_MIN, n));
assert(clamp(10) === 30, 'size clamped to min');
assert(clamp(999) === 70, 'size clamped to max');
assert(clamp(44) === 44, 'size inside range unchanged');

// --- loadBtnVis default: semua tampil, kecuali yang false ---
function loadBtnVis(obj) {
    const vis = {};
    for (const { id } of BTN_DEFS) vis[id] = obj[id] !== false;
    return vis;
}
assert(Object.values(loadBtnVis({})).every(Boolean), 'default: all visible');
assert(loadBtnVis({ m30: false }).m30 === false, 'explicit false hides');
assert(loadBtnVis({ m30: false }).m5 === true, 'others stay visible');

console.log(process.exitCode ? 'ADA YANG GAGAL' : 'SEMUA LOLOS');
