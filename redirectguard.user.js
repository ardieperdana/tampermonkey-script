// ==UserScript==
// @name         #day Redirect Guard (Video Player)
// @namespace    https://github.com/ardieperdana
// @version      1.4
// @description  Blokir redirect iklan + popunder di player video (aaceimg/acezimg dan situs sejenis). Tambah situs baru cukup 1 baris @match; entri SITES opsional.
// @author       day
// @updateURL    https://raw.githubusercontent.com/ardieperdana/tampermonkey-script/main/redirectguard.user.js
// @downloadURL  https://raw.githubusercontent.com/ardieperdana/tampermonkey-script/main/redirectguard.user.js
// @match        *://aaceimg.com/*
// @match        *://*.aaceimg.com/*
// @match        *://acezimg.com/*
// @match        *://*.acezimg.com/*
// @match        *://slicedrive.my.id/*
// @match        *://*.slicedrive.my.id/*
// @match        *://slicedrive.cloud/*
// @match        *://*.slicedrive.cloud/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

/* ============================================================================
   CARA MENAMBAH SITUS BARU (biar tidak perlu bongkar kode)

   1. Tambah satu baris @match di header, contoh:
        // @match        *://cdn.situsbaru.com/*

   2. Tambah satu entri di SITES di bawah, contoh:
        { id: 'situsbaru', hosts: ['cdn.situsbaru.com'] },

      Entri ini OPSIONAL. Kalau @match sudah ada tapi tidak ada entri SITES,
      script tetap jalan pakai config default (mute timeupdate+ended,
      blokir semua origin lain). Entri SITES hanya perlu kalau situsnya
      butuh pengecualian (allow) atau mute event yang berbeda.

   3. Naikkan @version (1.0 -> 1.1). Tampermonkey akan auto-update.

   YANG DIBLOKIR OTOMATIS (tanpa config tambahan)
   - window.location.href / assign / replace ke origin lain
     (lewat Navigation API; Chromium. Di Firefox yang belum punya
     Navigation API, yang menahan adalah mute event media + window.open)
   - window.open (popunder / tab baru)
   - klik <a target="_blank"> / form target="_blank" ke luar origin
     (popunder yang tidak lewat window.open)
   - listener timeupdate & ended pada <video>/<audio> (pemicu redirect
     ala aaceimg: "kalau currentTime >= 8, pindah ke Shopee")
   - <meta http-equiv="refresh"> yang mengarah ke luar
   - submit form ke luar origin

   OPSI PER SITUS
     hosts            wajib. hostname persis atau subdomain-nya.
     muteMediaEvents  daftar event media yang dibisukan.
                      default ['timeupdate', 'ended'].
                      isi [] kalau situsnya butuh timeupdate (progress bar JS).
     block            array RegExp/string untuk memblokir URL SAMA-origin
                      yang tetap iklan, contoh: [/\/ads?\//i]
     allow            array RegExp/string untuk mengizinkan origin lain
                      (mis. domain pemutar video/CDN lain), contoh: [/\.situsbaru\.com$/]
   ============================================================================ */

(() => {
    'use strict';

    /* ------------------------------ CONFIG ------------------------------ */

    const SITES = [
        {
            id: 'aaceimg',
            // Semua subdomain ikut (cdn, cdn2, ...).
            hosts: ['aaceimg.com'],
            // Player aaceimg memakai timeupdate untuk redirect iklan di detik 8 & 40.
            muteMediaEvents: ['timeupdate', 'ended'],
        },
        {
            id: 'acezimg',
            // Domain "kembaran" aaceimg; player + skrip redirect-nya sama.
            // cdn2.acezimg.com -> timeupdate -> boodka.org -> popunder.
            hosts: ['acezimg.com'],
            muteMediaEvents: ['timeupdate', 'ended'],
        },
        {
            id: 'slicedrive',
            // Mencakup slicedrive.my.id, slicedrive.cloud, dan subdomain-nya (cdn2, dll.).
            hosts: ['slicedrive.my.id', 'slicedrive.cloud'],
            muteMediaEvents: ['timeupdate', 'ended'],
        },
    ];

    // Dipakai kalau @match cocok tapi hostname tidak ada di SITES.
    // Ini yang dulu bikin script mati total setelah cuma menambah @match.
    const DEFAULT_SITE = {
        id: 'default',
        hosts: [],
        muteMediaEvents: ['timeupdate', 'ended'],
    };

    // true = log ke console tiap ada yang diblokir (buat debug situs baru)
    const DEBUG = false;

    /* ---------------------------- END CONFIG ---------------------------- */

    const log = (...a) => { if (DEBUG) console.info('[#day redirect-guard]', ...a); };

    const host = location.hostname.toLowerCase();
    // Jangan pernah `return` karena hostname tidak terdaftar: kalau @match
    // sudah cocok, Tampermonkey menganggap kita memang harus aktif di sini.
    const site = SITES.find((s) => (s.hosts || []).some((h) => host === h || host.endsWith('.' + h))) || DEFAULT_SITE;

    const MUTE = (site.muteMediaEvents || ['timeupdate', 'ended']).map((e) => String(e).toLowerCase());
    const toRe = (p) => (p instanceof RegExp ? p : new RegExp(p, 'i'));
    const EXTRA_BLOCK = (site.block || []).map(toRe);
    const ALLOW = (site.allow || []).map(toRe);

    // URL aman? Semua origin lain diblokir, kecuali cocok dengan site.allow.
    const isSafe = (raw) => {
        let u;
        try {
            u = new URL(raw, location.href);
        } catch (e) {
            return true; // bukan URL yang bisa diparse -> bukan redirect
        }

        if (u.protocol === 'about:' || u.protocol === 'blob:' ||
            u.protocol === 'javascript:' || u.protocol === 'data:') return true;

        const sameOrigin = u.origin === location.origin;
        const target = u.hostname.toLowerCase();

        if (!sameOrigin) {
            if (ALLOW.some((re) => re.test(target) || re.test(u.href))) return true;
            return false;
        }

        // origin sama tapi path-nya iklan (opsional, lewat site.block)
        return !EXTRA_BLOCK.some((re) => re.test(u.pathname + u.search + u.hash));
    };

    /* --------------------------- 1. window.open --------------------------- */

    const noopWin = new Proxy(function () {}, {
        get(t, p) {
            if (p === Symbol.toPrimitive) return () => '';
            if (p === 'then') return undefined; // jangan dianggap Promise
            if (p === 'closed') return false;
            return noopWin;
        },
        set() { return true; },
        apply() { return noopWin; },
    });

    try {
        window.open = function () {
            log('window.open diblokir');
            return noopWin;
        };
    } catch (e) {
        log('gagal menimpa window.open', e);
    }

    /* ------------- 1b. link / form target=_blank ke luar origin ------------- */

    // Banyak popunder tidak memakai window.open, tapi membuat <a target="_blank">
    // lalu memanggil .click() (atau memancing klik user). Itu jalur terpisah
    // yang tidak tersentuh Navigation API (tab baru, bukan navigasi dokumen).
    const isBlankTarget = (t) => {
        const v = String(t || '').toLowerCase();
        return v === '_blank' || v === '_new';
    };

    try {
        document.addEventListener('click', (e) => {
            // composedPath menembus shadow DOM; closest() dari target saja bisa meleset.
            const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
            let anchor = null;
            for (const n of path) {
                if (n && n.tagName === 'A') { anchor = n; break; }
                if (n === document) break;
            }
            if (!anchor) return;

            // Cukup target=_blank / _new. (rel=noopener tanpa target tetap tab sama.)
            const opensNewTab = isBlankTarget(anchor.getAttribute('target'));
            if (!opensNewTab) return;

            const href = anchor.getAttribute('href');
            if (!href || isSafe(href)) return;

            e.preventDefault();
            e.stopImmediatePropagation();
            log('a[target=_blank] diblokir ->', href);
        }, true);
    } catch (e) {
        log('gagal memasang guard link _blank', e);
    }

    try {
        document.addEventListener('submit', (e) => {
            const form = e.target;
            if (!form || !form.getAttribute) return;
            if (!isBlankTarget(form.getAttribute('target'))) return;
            const action = form.getAttribute('action');
            if (!action || isSafe(action)) return;

            e.preventDefault();
            e.stopImmediatePropagation();
            log('form[target=_blank] diblokir ->', action);
        }, true);
    } catch (e) {
        log('gagal memasang guard form _blank', e);
    }

    /* -------------------- 2. guard navigasi (Navigation API) -------------------- */

    // Ini penjaga utama di Chromium. Location.* tidak bisa di-override
    // (propertinya unforgeable), jadi pakai event 'navigate'.
    try {
        const nav = window.navigation;
        if (nav && typeof nav.addEventListener === 'function') {
            nav.addEventListener('navigate', (e) => {
                if (e.navigationType === 'traverse') return;          // Back/Forward jangan diganggu
                const dest = e.destination;
                if (!dest || dest.sameDocument || !dest.url) return;  // hash / SPA

                if (isSafe(dest.url)) return;

                if (e.cancelable) {
                    e.preventDefault();
                    log('navigasi diblokir ->', dest.url);
                } else {
                    log('navigasi TIDAK bisa dibatalkan ->', dest.url);
                }
            }, true);
        } else {
            log('Navigation API tidak tersedia; mengandalkan mute event + window.open');
        }
    } catch (e) {
        log('gagal memasang guard navigasi', e);
    }

    /* ------------------------ 3. mute event media ------------------------ */

    if (MUTE.length) {
        try {
            const add = HTMLMediaElement.prototype.addEventListener;
            HTMLMediaElement.prototype.addEventListener = function (type, ...rest) {
                if (MUTE.includes(String(type).toLowerCase())) {
                    log('event media dibisukan:', type);
                    return;
                }
                return add.apply(this, [type, ...rest]);
            };
        } catch (e) {
            log('gagal menimpa addEventListener', e);
        }

        // Jalur lain: video.ontimeupdate = fn tidak lewat addEventListener.
        for (const ev of MUTE) {
            try {
                const d = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'on' + ev);
                if (d && d.configurable) {
                    Object.defineProperty(HTMLMediaElement.prototype, 'on' + ev, {
                        configurable: true,
                        enumerable: d.enumerable,
                        get: () => null,
                        set: () => {},
                    });
                }
            } catch (e) {
                log('gagal menimpa on' + ev, e);
            }
        }
    }

    /* --------------------------- 4. submit form --------------------------- */

    try {
        document.addEventListener('submit', (e) => {
            const form = e.target;
            const action = form && form.getAttribute && form.getAttribute('action');
            if (!action || isSafe(action)) return;

            // Form target=_blank ke luar origin = popunder, bukan navigasi.
            // Sudah ditangani penuh oleh guard 1b; di sini cukup navigasi biasa.
            if (isBlankTarget(form.getAttribute('target'))) return;

            e.preventDefault();
            e.stopImmediatePropagation();
            log('submit form diblokir ->', action);
        }, true);
    } catch (e) {
        log('gagal memasang guard submit', e);
    }

    /* ------------------------ 5. meta refresh ------------------------ */

    const checkMeta = (el) => {
        if (!el || el.tagName !== 'META') return;
        if (String(el.getAttribute('http-equiv') || '').toLowerCase() !== 'refresh') return;

        const content = el.getAttribute('content') || '';
        const m = content.match(/url\s*=\s*['"]?([^'";]+)/i);
        if (m && !isSafe(m[1].trim())) {
            el.remove();
            log('meta refresh dihapus ->', m[1].trim());
        }
    };

    try {
        const obs = new MutationObserver((list) => {
            for (const mut of list) {
                for (const node of mut.addedNodes) {
                    if (node.nodeType !== 1) continue;
                    if (node.tagName === 'META') checkMeta(node);
                    else if (node.querySelectorAll) node.querySelectorAll('meta[http-equiv]').forEach(checkMeta);
                }
            }
        });
        obs.observe(document, { childList: true, subtree: true });
        document.querySelectorAll('meta[http-equiv]').forEach(checkMeta);
    } catch (e) {
        log('gagal memasang observer meta refresh', e);
    }
})();
