// ==UserScript==
// @name         #day InstaMod - Buka Link Download Langsung
// @namespace    https://github.com/ardieperdana
// @version      1.4
// @description  Tampilkan link download asli instamod.app langsung di halaman instmod.com tanpa countdown & iklan
// @author       ardieperdana
// @icon         https://www.instamod.app/favicon.ico
// @updateURL    https://raw.githubusercontent.com/ardieperdana/tampermonkey-script/main/instmod-redirect.user.js
// @downloadURL  https://raw.githubusercontent.com/ardieperdana/tampermonkey-script/main/instmod-redirect.user.js
// @match        *://instmod.com/*
// @match        *://*.instmod.com/*
// @match        *://instamod.app/*
// @match        *://*.instamod.app/*
// @run-at       document-idle
// @grant        GM_xmlhttpRequest
// @connect      instamod.app
// ==/UserScript==

(function () {
    'use strict';

    const AD = /do\.fantastindents\.com/i;
    const isInstmod = /(^|\.)instmod\.com$/i.test(location.hostname);
    const isInstamod = /(^|\.)instamod\.app$/i.test(location.hostname);

    // href di halaman instamod.app formatnya "iklan,iklan,LINK-ASLI"
    const realLinks = (href) => (href || '').split(',')
        .map(s => s.trim())
        .filter(u => /^https?:\/\//i.test(u) && !AD.test(u));

    /* ============================================================
       instamod.app (dibuka langsung): paksa tampilkan link
       tanpa countdown 8 detik / cookie
       ============================================================ */
    if (isInstamod) {
        const unlock = () => {
            try {
                document.cookie = '_DL=true; path=/; secure; max-age=86400';
                document.cookie = '_DLo=true; path=/; secure; max-age=86400';
            } catch (e) {}
            if (document.body) document.body.classList.add('onDL', 'onDLo');
        };

        unlock();
        document.addEventListener('DOMContentLoaded', unlock);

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
        return;
    }

    /* ============================================================
       instmod.com: JANGAN redirect (halaman instamod.app berat).
       Ambil HTML instamod.app via GM_xmlhttpRequest, parsing,
       lalu tampilkan link asli langsung di halaman ini.
       ============================================================ */
    if (!isInstmod) return;

    const gmFetch = (url) => new Promise((resolve, reject) => {
        GM_xmlhttpRequest({
            method: 'GET',
            url,
            onload: r => (r.status >= 200 && r.status < 300) ? resolve(r.responseText) : reject(new Error('HTTP ' + r.status)),
            onerror: () => reject(new Error('network')),
            ontimeout: () => reject(new Error('timeout')),
            timeout: 20000
        });
    });

    const parse = (html) => {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const out = [];
        const seen = new Set();
        doc.querySelectorAll('.app_l details').forEach(d => {
            const server = (d.querySelector('.i span')?.textContent || '').trim();
            const title = (d.querySelector('.t')?.textContent || '').replace(/\s+/g, ' ').trim();
            d.querySelectorAll('a[href]').forEach(a => {
                const real = realLinks(a.getAttribute('href'));
                if (!real.length) return;
                const url = real[0];
                if (seen.has(url)) return;
                seen.add(url);
                out.push({ server, title, label: a.textContent.trim(), url });
            });
        });
        return out;
    };

    const box = () => {
        // di halaman instmod.com belum ada #MirrorLinks; buat container sendiri
        let el = document.getElementById('MirrorLinks');
        if (!el) {
            el = document.createElement('div');
            el.id = 'MirrorLinks';
            el.className = 'tabcontent';
            el.style.cssText = 'display:block;margin:16px 0;padding:12px;border:1px solid #ddd;border-radius:8px;background:#fafafa';
            const anchor = document.querySelector('#Download_InstaPro, #How_to_install_InstaPro, article, main') || document.body;
            anchor.prepend(el);
        }
        return el;
    };

    const render = (links) => {
        const el = box();
        el.innerHTML = '';
        const h = document.createElement('h4');
        h.textContent = 'Link langsung (tanpa countdown)';
        el.appendChild(h);

        if (!links.length) {
            el.appendChild(document.createTextNode('Link tidak ditemukan.'));
            return;
        }

        links.forEach(l => {
            const row = document.createElement('div');
            row.style.cssText = 'margin:6px 0;font-size:13px';
            const a = document.createElement('a');
            a.href = l.url;
            a.textContent = `${l.server ? '[' + l.server + '] ' : ''}${l.title ? l.title + ' - ' : ''}${l.label}`;
            a.target = '_blank';
            a.rel = 'noopener noreferrer nofollow';
            row.appendChild(a);
            const sub = document.createElement('div');
            sub.style.cssText = 'font-size:11px;opacity:.6;word-break:break-all';
            sub.textContent = l.url;
            row.appendChild(sub);
            el.appendChild(row);
        });
    };

    const showStatus = (text) => {
        const el = box();
        el.innerHTML = '';
        el.appendChild(document.createTextNode(text));
    };

    const start = () => {
        showStatus('Mengambil link...');
        gmFetch('https://www.instamod.app/')
            .then(html => render(parse(html)))
            .catch(() => {
                const el = box();
                el.innerHTML = '';
                const a = document.createElement('a');
                a.href = 'https://www.instamod.app/';
                a.textContent = 'Gagal ambil link. Buka instamod.app →';
                el.appendChild(a);
            });
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
    } else {
        start();
    }
})();
