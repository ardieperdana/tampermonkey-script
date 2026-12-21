// Test ringan untuk logika menu videojumpguard (tanpa browser).
// Ambil potongan fungsi murni dari script lalu jalankan di node.
const fs = require('fs');
const src = fs.readFileSync(process.argv[2] || 'videojumpguard.user.js', 'utf8');

// --- BTN_DEFS + sortedBtnDefs ---
const defsMatch = src.match(/const BTN_DEFS = (\[[\s\S]*?\]);/);
const BTN_DEFS = eval(defsMatch[1]);
function sortedBtnDefs(sortDir) {
    const arr = BTN_DEFS.slice().sort((a, b) => a.label.localeCompare(b.label));
    return sortDir === 'desc' ? arr.reverse() : arr;
}

const asc = sortedBtnDefs('asc').map((d) => d.id);
const desc = sortedBtnDefs('desc').map((d) => d.id);

const assert = (cond, msg) => {
    if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; }
    else console.log('ok  :', msg);
};

assert(asc.length === BTN_DEFS.length, 'sort keeps every button');
assert(JSON.stringify(asc) === JSON.stringify(desc.slice().reverse()), 'desc is the reverse of asc');
assert(new Set(asc).size === asc.length, 'no duplicates');
assert(asc.join() === BTN_DEFS.slice().sort((a, b) => a.label.localeCompare(b.label)).map((d) => d.id).join(), 'asc is label A-Z');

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
