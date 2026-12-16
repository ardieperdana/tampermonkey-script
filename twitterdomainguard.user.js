// ==UserScript==
// @name         #day Twitter Anti ads Firebase
// @namespace    twitterFirebaseGuard
// @version      4.6
// @icon         https://x.com/favicon.ico
// @updateURL    https://raw.githubusercontent.com/ardieperdana/tampermonkey-script/main/twitterdomainguard.user.js
// @downloadURL  https://raw.githubusercontent.com/ardieperdana/tampermonkey-script/main/twitterdomainguard.user.js
// @match        https://twitter.com/*
// @match        https://x.com/*
// @match        *://*.shopee.co.id/*
// @match        *://shopee.co.id/*
// @match        *://shp.ee/*
// @match        *://*.tokopedia.com/*
// @match        *://tokopedia.com/*
// @match        *://tokopedia.link/*
// @match        *://*.tiktok.com/*
// @match        *://tiktok.com/*
// @match        *://*.blibli.com/*
// @match        *://blibli.com/*
// @match        *://blib.li/*
// @match        *://*.lazada.co.id/*
// @match        *://lazada.co.id/*
// @match        *://*.bukalapak.com/*
// @match        *://bukalapak.com/*
// @grant        GM_xmlhttpRequest
// @grant        GM_setValue
// @grant        GM_getValue
// @connect      test-36da0.firebaseio.com
// @connect      identitytoolkit.googleapis.com
// @run-at       document-end
// ==/UserScript==

(function () {
    'use strict';

    /* =======================================================
       KONFIGURASI — SATU PROJECT UNTUK SEMUA

       Semua tool di mesin ini pakai satu Firebase project,
       dipisah per path:

           <db>/notes/            -> notes (notes web app + video jump)
           <db>/blockedDomains/   -> domain blocker script ini

       Isi `apiKey` + `dbUrl` dari project yang sama dengan
       yang dipakai universalvideojump.user.js dan notes web app.

       Kalau keduanya KOSONG -> script otomatis pakai penyimpanan
       LOKAL (GM_setValue). Tidak ada data keluar sama sekali.
       ======================================================= */

    const FIREBASE = {
        apiKey: 'AIzaSyBEsFzzLnEJdOQLqlFyE3yqIJD69WIs32k',
        dbUrl: 'https://test-36da0.firebaseio.com',
        pathBlockedDomains: 'blockedDomains',
        pathVideos: 'videos'   // dipakai universalvideojump (catatan: konstanta ini tidak dipakai di sini)
    };

    const CLOUD = !!(FIREBASE.apiKey && FIREBASE.dbUrl);

    const LIST_URL = FIREBASE.dbUrl + '/' + FIREBASE.pathBlockedDomains + '.json';

    const TRAP_WINDOW_MS = 8000;   // jendela deteksi "kena gocek"

    const LOCAL_KEY = 'dayBlockedDomains';

    // Dideklarasikan di sini (bukan di bagian Twitter) supaya mode
    // e-commerce / jebakan juga bisa memakainya tanpa TDZ error.
    let domainList = [];

    /* =======================================================
       TOAST
       ======================================================= */

    let toastEl = null;

    function toast(msg, ms = 4000) {
        try {
            if (!toastEl) {
                toastEl = document.createElement('div');
                toastEl.id = 'day-guard-toast';
                toastEl.style.cssText = `
                    position: fixed; left: 50%; bottom: 24px;
                    transform: translateX(-50%);
                    background: rgba(20,20,24,.96); color: #fff;
                    font: 13px/1.5 system-ui, sans-serif;
                    padding: 10px 16px; border-radius: 10px;
                    z-index: 2147483647;
                    box-shadow: 0 6px 24px rgba(0,0,0,.45);
                    max-width: 80vw; pointer-events: none;
                `;
                document.body.appendChild(toastEl);
            }
            toastEl.textContent = msg;
            clearTimeout(toastEl._t);
            toastEl._t = setTimeout(() => { if (toastEl) toastEl.remove(); toastEl = null; }, ms);
        } catch (_) { /* ignore */ }
    }

    /* =======================================================
       DETEKSI SITUS
       ======================================================= */

    const hostname = location.hostname.toLowerCase();

    const isTwitter = hostname === 'x.com' || hostname.endsWith('.x.com') ||
                      hostname === 'twitter.com' || hostname.endsWith('.twitter.com');

    const ECOM = [
        { match: h => h.includes('shopee') || h === 'shp.ee', name: 'Shopee' },
        { match: h => h === 'tokopedia.com' || h.endsWith('.tokopedia.com') || h === 'tokopedia.link', name: 'Tokopedia' },
        { match: h => h === 'tiktok.com' || h.endsWith('.tiktok.com'), name: 'TikTok' },
        { match: h => h === 'blibli.com' || h.endsWith('.blibli.com') || h === 'blib.li', name: 'Blibli' },
        { match: h => h === 'lazada.co.id' || h.endsWith('.lazada.co.id'), name: 'Lazada' },
        { match: h => h === 'bukalapak.com' || h.endsWith('.bukalapak.com'), name: 'Bukalapak' }
    ];

    const ecomHit = ECOM.find(e => e.match(hostname));
    const isTrapSite = !!ecomHit;
    const ecomName = ecomHit ? ecomHit.name : 'E-Commerce';

    // domain yang TIDAK PERNAH di-block (marketplace-nya sendiri & X)
    const NEVER_BLOCK = [
        't.co', 'x.com', 'twitter.com',
        'shopee.co.id', 'shp.ee', 'tokopedia.com', 'tokopedia.link',
        'tiktok.com', 'blibli.com', 'blib.li', 'lazada.co.id', 'bukalapak.com'
    ];

    const isNeverBlock = (d) => NEVER_BLOCK.some(n => d === n || d.endsWith('.' + n));

    /* =======================================================
       NORMALISASI DOMAIN
       ======================================================= */

    function normalizeDomain(input) {
        if (!input) return null;
        let s = String(input).trim();
        if (!s) return null;
        if (!s.startsWith('http')) s = 'https://' + s;
        try {
            const url = new URL(s);
            const h = url.hostname.toLowerCase().replace(/^www\./, '');
            return h || null;
        } catch {
            return null;
        }
    }

    const safeKey = (domain) => domain.replace(/\./g, '_');

    /* =======================================================
       TRANSPORT
       ======================================================= */

    function gmRequest(opts) {
        return new Promise((resolve, reject) => {
            GM_xmlhttpRequest({
                timeout: 15000,
                ...opts,
                onload: resolve,
                onerror: () => reject(new Error('Koneksi gagal')),
                ontimeout: () => reject(new Error('Timeout'))
            });
        });
    }

    // Anonymous auth (Firebase). Token di-cache 1 jam.
    let tokenPromise = null;

    async function getIdToken(force) {
        if (!CLOUD) return null;

        const cached = GM_getValue('dayFbToken', null);
        if (!force && cached && cached.token && cached.exp > Date.now() + 60000) {
            return cached.token;
        }
        if (tokenPromise) return tokenPromise;

        tokenPromise = (async () => {
            const r = await gmRequest({
                method: 'POST',
                url: 'https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + FIREBASE.apiKey,
                data: JSON.stringify({ returnSecureToken: true }),
                headers: { 'Content-Type': 'application/json' }
            });
            if (r.status !== 200) throw new Error('Auth Firebase gagal (HTTP ' + r.status + ')');
            const j = JSON.parse(r.responseText);
            const ttl = (parseInt(j.expiresIn || '3600', 10) - 120) * 1000;
            const rec = { token: j.idToken, exp: Date.now() + ttl };
            GM_setValue('dayFbToken', rec);
            return rec.token;
        })();

        try {
            return await tokenPromise;
        } finally {
            tokenPromise = null;
        }
    }

    /* =======================================================
       DATA LAYER
       ======================================================= */

    // --- lokal ---
    function localList() {
        try {
            const raw = GM_getValue(LOCAL_KEY, '[]');
            const arr = JSON.parse(raw);
            return Array.isArray(arr) ? arr : [];
        } catch {
            return [];
        }
    }

    function localSave(arr) {
        GM_setValue(LOCAL_KEY, JSON.stringify(arr));
    }

    // --- operasi utama ---
    async function getList() {
        if (!CLOUD) return localList();

        const token = await getIdToken(false);
        const r = await gmRequest({
            method: 'GET',
            url: LIST_URL + '?auth=' + encodeURIComponent(token)
        });
        if (r.status !== 200) throw new Error('Baca Firebase gagal (HTTP ' + r.status + ')');
        const data = JSON.parse(r.responseText || 'null');
        return data ? Object.values(data).filter(v => typeof v === 'string') : [];
    }

    async function addDomain(domain) {
        const clean = normalizeDomain(domain);
        if (!clean) {
            toast('❌ Domain tidak valid');
            return false;
        }
        if (isNeverBlock(clean)) {
            toast('⏭ ' + clean + ' diabaikan (marketplace / X)');
            return false;
        }

        if (!CLOUD) {
            const arr = localList();
            if (arr.includes(clean)) {
                toast('ℹ️ ' + clean + ' sudah ada di daftar');
                return false;
            }
            arr.push(clean);
            localSave(arr);
            domainList = arr;
            return true;
        }

        const token = await getIdToken(false);
        const r = await gmRequest({
            method: 'PUT',
            url: FIREBASE.dbUrl + '/' + FIREBASE.pathBlockedDomains + '/' + safeKey(clean) + '.json?auth=' + encodeURIComponent(token),
            data: JSON.stringify(clean),
            headers: { 'Content-Type': 'application/json' }
        });
        if (r.status !== 200) throw new Error('Tulis Firebase gagal (HTTP ' + r.status + ')');

        if (!domainList.includes(clean)) domainList.push(clean);
        return true;
    }

    async function removeDomain(domain) {
        const clean = normalizeDomain(domain) || String(domain || '').trim().toLowerCase();
        if (!clean) return false;

        if (!CLOUD) {
            const arr = localList().filter(d => d !== clean);
            localSave(arr);
            domainList = arr;
            return true;
        }

        const token = await getIdToken(false);
        const r = await gmRequest({
            method: 'DELETE',
            url: FIREBASE.dbUrl + '/' + FIREBASE.pathBlockedDomains + '/' + safeKey(clean) + '.json?auth=' + encodeURIComponent(token)
        });
        if (r.status !== 200) throw new Error('Hapus Firebase gagal (HTTP ' + r.status + ')');

        domainList = domainList.filter(d => d !== clean);
        return true;
    }

    /* =======================================================
       MODE E-COMMERCE: EKSEKUSI JEBAKAN
       ======================================================= */

    if (isTrapSite) {

        const trap = GM_getValue('pendingTrap', null);

        // one-shot: hapus segera supaya tidak kena berkali-kali
        if (trap) GM_setValue('pendingTrap', null);

        const fresh = trap && typeof trap.time === 'number' &&
                      (Date.now() - trap.time) < TRAP_WINDOW_MS;

        if (!fresh) return;

        const ref = document.referrer || '';
        const fromX = /^https?:\/\/([a-z0-9-]+\.)*(x|twitter)\.com\//i.test(ref) || ref.includes('t.co');
        const noRef = ref === '';

        // Blokir hanya kalau navigasinya berasal dari X, atau referrer
        // disembunyikan (redirect chain). Referrer dari situs lain =
        // false positive, jangan blokir.
        if (!fromX && !noRef) {
            console.log('⏭ Dilewati, referrer bukan dari X:', ref);
            return;
        }

        const target = normalizeDomain(trap.domain);

        if (!target || isNeverBlock(target)) {
            console.log('⏭ Domain jebakan diabaikan:', trap.domain);
            return;
        }

        console.log('🚨 Kena gocek ke ' + ecomName + '. Domain biang kerok:', target);

        addDomain(target).then((added) => {
            if (added) {
                toast('🚨 ' + target + ' diblokir (' + ecomName + ') — ' +
                      (CLOUD ? 'tersimpan ke Firebase' : 'tersimpan lokal'), 6000);
            }
        }).catch(err => {
            console.error(err);
            toast('❌ Gagal menyimpan: ' + err.message, 6000);
        });

        return;
    }

    /* =======================================================
       MODE TWITTER
       ======================================================= */

    if (!isTwitter) return;

    let btnUnblockRef = null;

    function hasSubpathAfterHost() {
        const segments = location.pathname.split('/').filter(Boolean);
        return segments.length >= 1;
    }

    function getPageBlockedDomains() {
        const set = new Set();
        document.querySelectorAll('a[data-day-blocked]').forEach(link => {
            const d = (link.dataset.dayBlocked || '').trim().toLowerCase();
            if (d) set.add(d);
        });
        return [...set];
    }

    function updateUnblockVisibility() {
        if (!btnUnblockRef) return;
        const show = hasSubpathAfterHost() && getPageBlockedDomains().length > 0;
        btnUnblockRef.style.display = show ? 'block' : 'none';
    }

    function markBlocked(link, domain) {
        if (link.dataset.dayBlocked) return;
        link.dataset.dayBlocked = domain;
        link.dataset.dayOrigHref = link.getAttribute('href') || '';
        link.dataset.dayOrigStyle = link.getAttribute('style') || '';
        link.dataset.dayOrigTitle = link.getAttribute('title') || '';
        link.style.color = 'red';
        link.style.fontWeight = 'bold';
        link.style.pointerEvents = 'none';
        link.style.cursor = 'not-allowed';
        link.style.opacity = '0.7';
        link.title = 'Blocked: ' + domain + ' (dari script)';
        link.setAttribute('aria-disabled', 'true');
        link.removeAttribute('href');
    }

    function restoreBlockedLinksForDomain(domain) {
        const target = String(domain || '').toLowerCase();
        document.querySelectorAll('a[data-day-blocked]').forEach(link => {
            if ((link.dataset.dayBlocked || '').toLowerCase() !== target) return;
            if (link.dataset.dayOrigHref) {
                link.setAttribute('href', link.dataset.dayOrigHref);
            }
            if (link.dataset.dayOrigStyle) {
                link.setAttribute('style', link.dataset.dayOrigStyle);
            } else {
                link.removeAttribute('style');
            }
            if (link.dataset.dayOrigTitle) {
                link.setAttribute('title', link.dataset.dayOrigTitle);
            } else {
                link.removeAttribute('title');
            }
            link.removeAttribute('aria-disabled');
            delete link.dataset.dayBlocked;
            delete link.dataset.dayOrigHref;
            delete link.dataset.dayOrigStyle;
            delete link.dataset.dayOrigTitle;
        });
    }

    function matchDomain(link) {
        const href = link.getAttribute('href') || '';
        const text = (link.textContent || '').toLowerCase();

        // 1. Cocokkan HOSTNAME link (bukan substring URL)
        let host = '';
        try {
            host = new URL(link.href || href, location.href).hostname
                .toLowerCase().replace(/^www\./, '');
        } catch {
            host = '';
        }

        for (const d of domainList) {
            if (host && (host === d || host.endsWith('.' + d))) return d;
        }

        // 2. Link t.co menyembunyikan domain asli -> cek teks yang tampil.
        //    Pakai batas kata supaya "notbit.ly" tidak ikut match.
        for (const d of domainList) {
            const esc = d.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const re = new RegExp('(^|[^a-z0-9.-])' + esc + '(?![a-z0-9-])', 'i');
            if (re.test(text)) return d;
        }

        return null;
    }

    function scanRoot(root) {
        if (!root || root.nodeType !== 1) return;

        const links = [];
        if (root.tagName === 'A') links.push(root);
        root.querySelectorAll?.('a[href]').forEach(a => links.push(a));

        let changed = false;
        for (const link of links) {
            if (link.dataset.dayBlocked) continue;
            const d = matchDomain(link);
            if (d) {
                markBlocked(link, d);
                changed = true;
            }
        }
        if (changed) updateUnblockVisibility();
    }

    function highlightFull() {
        if (domainList.length) {
            document.querySelectorAll('a[href]').forEach(link => {
                if (link.dataset.dayBlocked) return;
                const d = matchDomain(link);
                if (d) markBlocked(link, d);
            });
        }
        updateUnblockVisibility();
    }

    async function loadDomains() {
        try {
            domainList = await getList();
            console.log('[Guard] ' + domainList.length + ' domain dimuat (' +
                        (CLOUD ? 'cloud' : 'lokal') + ')');
            highlightFull();
        } catch (err) {
            console.error(err);
            toast('❌ ' + err.message);
        }
    }

    function observeRouteChanges() {
        const notify = () => setTimeout(updateUnblockVisibility, 120);
        const origPush = history.pushState;
        const origReplace = history.replaceState;

        history.pushState = function (...args) {
            const res = origPush.apply(this, args);
            notify();
            return res;
        };
        history.replaceState = function (...args) {
            const res = origReplace.apply(this, args);
            notify();
            return res;
        };
        window.addEventListener('popstate', notify);
    }

    /* =======================================================
       INTEL: PANTAU KLIK
       ======================================================= */

    function observeClicksForTrap() {
        document.addEventListener('click', (e) => {
            const a = e.target.closest && e.target.closest('a');
            if (!a) return;

            let targetDomain = normalizeDomain(a.href);

            // t.co: gali domain asli dari teks / title
            if (targetDomain === 't.co' || targetDomain === 'x.com' || targetDomain === 'twitter.com') {
                const fromText = normalizeDomain((a.textContent || '').trim());
                const fromTitle = normalizeDomain(a.title);

                if (fromText && fromText.includes('.')) targetDomain = fromText;
                else if (fromTitle && fromTitle.includes('.')) targetDomain = fromTitle;
                else return;
            }

            if (!targetDomain) return;
            if (isNeverBlock(targetDomain)) return;

            GM_setValue('pendingTrap', { domain: targetDomain, time: Date.now() });
            console.log('[Guard] 👀 domain dicatat:', targetDomain);
        }, true);
    }

    /* =======================================================
       FLOATING BUTTONS
       ======================================================= */

    function makeBtn(label, bg) {
        const b = document.createElement('div');
        b.textContent = label;
        b.style.cssText = `
            background:${bg}; color:#fff; padding:8px 12px;
            border-radius:8px; cursor:pointer; font-size:12px;
            font-weight:bold; transition: transform .1s;
        `;
        b.onmousedown = () => b.style.transform = 'scale(.95)';
        b.onmouseup = () => b.style.transform = 'scale(1)';
        return b;
    }

    function buildUI() {
        if (document.getElementById('day-guard-ui')) return;

        const box = document.createElement('div');
        box.id = 'day-guard-ui';
        box.style.cssText = `
            position:fixed; bottom:90px; right:320px;
            display:flex; gap:8px; z-index:999999;
            align-items:center;
        `;

        const btnBlock = makeBtn('Block Shit Domain', '#fe6081');
        btnBlock.onclick = async () => {
            const input = prompt('Domain? (pisahkan dengan koma kalau lebih dari satu)');
            if (!input) return;

            const items = [...new Set(input.split(/[\s,;]+/).map(s => s.trim()).filter(Boolean))];
            let ok = 0;

            for (const item of items) {
                try {
                    if (await addDomain(item)) ok++;
                } catch (err) {
                    toast('❌ ' + item + ': ' + err.message);
                }
            }

            if (ok) {
                toast('✅ ' + ok + ' domain ditambahkan');
                highlightFull();
            }
        };

        const btnReload = makeBtn('Reload', '#fe6081');
        btnReload.onclick = async () => {
            const ori = btnReload.textContent;
            btnReload.textContent = 'Reloading...';
            await loadDomains();
            setTimeout(() => { btnReload.textContent = ori; }, 600);
        };

        const btnUnblock = makeBtn('Unblock', '#22a66f');
        btnUnblock.style.display = 'none';
        btnUnblock.onclick = async () => {
            const pageDomains = getPageBlockedDomains();
            if (!pageDomains.length) {
                updateUnblockVisibility();
                return;
            }

            let removed = 0;
            for (const d of pageDomains) {
                try {
                    if (await removeDomain(d)) {
                        restoreBlockedLinksForDomain(d);
                        removed++;
                    }
                } catch (err) {
                    toast('❌ Unblock ' + d + ': ' + err.message);
                }
            }

            if (removed) {
                toast('🔓 ' + removed + ' domain di-unblock');
                highlightFull();
            }
        };
        btnUnblockRef = btnUnblock;

        box.appendChild(btnBlock);
        box.appendChild(btnReload);
        box.appendChild(btnUnblock);

        document.body.appendChild(box);
        updateUnblockVisibility();
    }

    /* =======================================================
       OBSERVER (debounced, hanya node baru)
       ======================================================= */

    const scanNodes = [];
    let scanTimer = null;

    function scheduleScan() {
        if (scanTimer) return;
        scanTimer = setTimeout(() => {
            scanTimer = null;
            if (scanNodes.length) {
                for (const n of scanNodes) scanRoot(n);
                scanNodes.length = 0;
            }
        }, 300);
    }

    function observeTimeline() {
        new MutationObserver((mutations) => {
            for (const m of mutations) {
                if (!m.addedNodes) continue;
                for (const n of m.addedNodes) {
                    if (n.nodeType === 1) scanNodes.push(n);
                }
            }
            if (scanNodes.length) scheduleScan();
        }).observe(document.body, { childList: true, subtree: true });
    }

    /* =======================================================
       START
       ======================================================= */

    buildUI();
    observeRouteChanges();
    observeClicksForTrap();
    observeTimeline();
    loadDomains();

})();
