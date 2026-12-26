// ==UserScript==
// @name         #day InstaMod - Buka Link Download Langsung
// @namespace    https://github.com/ardieperdana
// @version      1.2
// @description  Buka link download asli instamod.app tanpa countdown & iklan + lewati redirect instmod.com
// @author       ardieperdana
// @icon         https://www.instamod.app/favicon.ico
// @match        *://instmod.com/*
// @match        *://*.instmod.com/*
// @match        *://instamod.app/*
// @match        *://*.instamod.app/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    /* ============================================================
       1) instmod.com -> langsung ke instamod.app (tidak ada countdown)
       ============================================================ */
    if (/(^|\.)instmod\.com$/i.test(location.hostname)) {
        location.replace('https://www.instamod.app/');
        return;
    }

    /* ============================================================
       2) instamod.app: semua link download asli ada di .app_l a[href],
          dipisah koma: iklan, iklan, LINK-ASLI.
          Halaman cuma menyembunyikan .app_l sampai cookie _DL / _DLo diset
          (lewat klik countdown). Kita buka paksa:
            - set cookie _DL & _DLo
            - tambah class onDL ke body
            - ganti href setiap link jadi link asli (buang segmen iklan)
            - buka <details> supaya semua link kelihatan
       ============================================================ */
    if (/(^|\.)instamod\.app$/i.test(location.hostname)) {
        const AD = /do\.fantastindents\.com/i;

        // inject CSS & cookie-setter secepat mungkin (sebelum DOMContentLoaded)
        const unlock = () => {
            try {
                document.cookie = '_DL=true; path=/; secure; max-age=86400';
                document.cookie = '_DLo=true; path=/; secure; max-age=86400';
            } catch (e) {}
            if (document.body) {
                document.body.classList.add('onDL', 'onDLo');
            }
        };

        unlock();
        document.addEventListener('DOMContentLoaded', unlock);

        const realLinks = (href) => (href || '').split(',')
            .map(s => s.trim())
            .filter(u => /^https?:\/\//i.test(u) && !AD.test(u));

        const fix = () => {
            unlock();
            document.querySelectorAll('.app_l').forEach(box => {
                box.querySelectorAll('details').forEach(d => d.open = true);
                box.querySelectorAll('a[href]').forEach(a => {
                    if (a.dataset.ardieFixed) return;
                    const real = realLinks(a.getAttribute('href'));
                    if (!real.length) return;
                    a.dataset.ardieFixed = '1';
                    a.setAttribute('href', real[0]);
                    a.target = '_blank';
                    a.rel = 'noopener noreferrer nofollow';
                    // tampilkan URL asli biar gampang di-copy
                    const urlBox = document.createElement('div');
                    urlBox.style.cssText = 'font-size:11px;opacity:.7;word-break:break-all;margin:0 0 8px';
                    const copy = document.createElement('a');
                    copy.href = real[0];
                    copy.textContent = real[0];
                    copy.target = '_blank';
                    copy.rel = 'noopener noreferrer nofollow';
                    urlBox.appendChild(copy);
                    a.closest('details')?.appendChild(urlBox);
                });
            });
        };

        fix();
        document.addEventListener('DOMContentLoaded', fix);
        setInterval(fix, 1500);
        new MutationObserver(fix).observe(document.documentElement, { childList: true, subtree: true });
    }
})();
