#!/usr/bin/env node
/**
 * seed-adblock.mjs — tulis daftar situs yang dijaga ke Firebase.
 *
 *   node seed-adblock.mjs                # tulis daftar default
 *   node seed-adblock.mjs --dry-run      # cuma tampilkan
 *   node seed-adblock.mjs foo.com bar.tv # tambah situs lain
 *
 * Butuh rules Firebase yang sudah punya path `adBlockDomains`
 * (lihat z_firebase-rules.json). Tanpa itu Firebase balas 401.
 *
 * Normalnya situs didaftarkan lewat ikon "ADS dicoret" di
 * Universal Video Jump. Script ini hanya untuk seed awal /
 * memindahkan daftar yang dulu hardcoded di redirectguard.
 */
const API_KEY = 'AIzaSyBEsFzzLnEJdOQLqlFyE3yqIJD69WIs32k';
const DB = 'https://test-36da0.firebaseio.com';
const PATH = 'adBlockDomains';

// Daftar lama yang tadinya hardcoded di redirectguard @match + SITES
const DEFAULT_HOSTS = [
    'aaceimg.com',
    'acezimg.com',
    'slicedrive.my.id',
    'slicedrive.cloud',
];

const argv = process.argv.slice(2);
const dryRun = argv.includes('--dry-run');
const extra = argv.filter((a) => !a.startsWith('--'));

const hosts = [...new Set([...DEFAULT_HOSTS, ...extra])]
    .map((h) => h.trim().toLowerCase().replace(/^www\./, ''))
    .filter(Boolean);

const ok = (b) => (b ? '\x1b[32mOK\x1b[0m' : '\x1b[31mGAGAL\x1b[0m');

async function jfetch(url, opts) {
    const r = await fetch(url, opts);
    const t = await r.text();
    let body;
    try { body = JSON.parse(t); } catch { body = t; }
    return { status: r.status, body };
}

const auth = await jfetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${API_KEY}`,
    {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ returnSecureToken: true }),
    }
);

const token = auth.body && auth.body.idToken;
if (!token) {
    console.error('Auth gagal:', JSON.stringify(auth.body).slice(0, 200));
    process.exit(1);
}
console.log('auth ok, token len', token.length);

const authQ = '?auth=' + encodeURIComponent(token);

console.log(`\nMenulis ${hosts.length} situs ke ${PATH}/:`);
for (const h of hosts) {
    const key = h.replace(/\./g, '_');
    if (dryRun) {
        console.log(`  [dry] ${h} -> ${key}`);
        continue;
    }
    const r = await jfetch(`${DB}/${PATH}/${key}.json${authQ}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(h),
    });
    console.log(`  ${ok(r.status === 200)} ${h}  HTTP ${r.status}`);
    if (r.status !== 200) console.log('       ', JSON.stringify(r.body).slice(0, 160));
}

if (!dryRun) {
    const back = await jfetch(`${DB}/${PATH}.json${authQ}`);
    const list = back.body && typeof back.body === 'object' ? Object.values(back.body) : [];
    console.log(`\nIsi ${PATH}/ sekarang (${list.length}):`);
    for (const v of list) console.log('  -', v);
}
