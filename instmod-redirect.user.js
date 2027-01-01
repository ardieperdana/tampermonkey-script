// ==UserScript==
// @name         #day InstaMod - Buka Link Download Langsung
// @namespace    https://github.com/ardieperdana
// @version      1.6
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

    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    /* ============================================================
       Kumpulkan link asli dari container .app_l details
       (dipakai untuk HTML hasil fetch maupun DOM halaman aktif)
       ============================================================ */
    // fallback kalau struktur halaman berubah: ambil semua anchor berisi link asli
    const collectLoose = (root) => {
        const out = [];
        const seen = new Set();
        root.querySelectorAll('a[href]').forEach(a => {
            const real = realLinks(a.getAttribute('href'));
            if (!real.length) return;
            const url = real[0];
            if (seen.has(url)) return;
            seen.add(url);
            const det = a.closest('details');
            const title = (det?.querySelector('.t')?.textContent || det?.querySelector('summary')?.textContent || '')
                .replace(/\s+/g, ' ').trim().slice(0, 80);
            const server = (det?.querySelector('.i span')?.textContent || '').trim();
            out.push({ server, title, label: a.textContent.trim(), url });
        });
        return out;
    };

    const collectFrom = (root) => {
        const out = [];
        const seen = new Set();
        root.querySelectorAll('.app_l details').forEach(d => {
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
        return out.length ? out : collectLoose(root);
    };

    // grup per versi/judul APK
    const groupBy = (links) => {
        const map = new Map();
        links.forEach(l => {
            const k = l.title || 'lainnya';
            if (!map.has(k)) map.set(k, []);
            map.get(k).push(l);
        });
        return [...map.entries()];
    };

    const parse = (html) => collectFrom(new DOMParser().parseFromString(html, 'text/html'));

    /* ============================================================
       PANEL + TOMBOL (gaya sama dengan 4play / heavenlydistrict)
       ============================================================ */

    function showPanel(text, links) {
        let panel = document.getElementById('day-instmod-panel');
        if (!panel) {
            panel = document.createElement('div');
            panel.id = 'day-instmod-panel';
            panel.style.cssText = `position:fixed;right:20px;bottom:20px;z-index:2147483647;width:min(92vw,420px);
                background:#111;color:#eee;border:1px solid #333;border-radius:14px;padding:14px;
                font:13px/1.45 ui-monospace,Menlo,Consolas,monospace;box-shadow:0 10px 30px rgba(0,0,0,.5)`;
            document.body.appendChild(panel);
        }
        const groups = groupBy(links);
        const rows = groups.map(([title, ls]) => `
            <div style="margin:10px 0 4px;color:#ff4d6d;font-weight:bold">${esc(title)} <span style="color:#666">(${ls.length})</span></div>
            ${ls.map(l => `
            <div style="display:flex;gap:8px;align-items:center;margin:6px 0">
                <a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer nofollow"
                   style="flex:1;color:#7fd1ff;word-break:break-all;text-decoration:none">${esc(l.server ? '[' + l.server + '] ' : '')}${esc(l.url)}</a>
                <button data-copy="${esc(l.url)}" style="background:#ff4d6d;border:0;color:#fff;border-radius:8px;padding:6px 10px;cursor:pointer">copy</button>
            </div>`).join('')}`).join('');
        panel.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
                <strong style="color:#ff4d6d">INSTAMOD</strong>
                <span id="day-instmod-close" style="cursor:pointer;color:#888">tutup ✕</span>
            </div>
            <div style="color:#aaa;margin-bottom:8px">${esc(text)}</div>
            <div style="max-height:60vh;overflow:auto">${rows}</div>`;
        panel.querySelector('#day-instmod-close').onclick = () => panel.remove();
        panel.querySelectorAll('button[data-copy]').forEach(b => {
            b.onclick = () => navigator.clipboard.writeText(b.dataset.copy)
                .then(() => { b.textContent = 'copied'; setTimeout(() => (b.textContent = 'copy'), 1200); })
                .catch(() => {});
        });
        if (links[0]) navigator.clipboard.writeText(links[0].url).catch(() => {});
    }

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

    const fetchLinks = () => gmFetch('https://www.instamod.app/').then(parse);

    async function run(btn) {
        btn.disabled = true; btn.textContent = '...';
        try {
            const links = isInstamod ? collectFrom(document) : await fetchLinks();
            if (!links.length) return showPanel('link tidak ditemukan', []);
            if (isInstmod) render(links);
            showPanel(`${links.length} link & sudah dicopy`, links);
        } catch (e) {
            showPanel('error: ' + e.message, []);
        } finally {
            btn.disabled = false; btn.textContent = '🚀 INSTAMOD';
        }
    }

    function ensureButton() {
        if (!document.body || document.getElementById('day-instmod-btn')) return;
        const btn = document.createElement('button');
        btn.id = 'day-instmod-btn';
        btn.textContent = '🚀 INSTAMOD';
        btn.style.cssText = `position:fixed;right:20px;top:60%;z-index:2147483647;padding:12px 16px;
            background:#ff4d6d;color:#fff;border:0;border-radius:30px;cursor:pointer;font-weight:bold;
            box-shadow:0 4px 10px rgba(0,0,0,.3)`;
        btn.onclick = () => run(btn);
        document.body.appendChild(btn);
    }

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
            ensureButton();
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
       lalu tampilkan link asli langsung di halaman ini
       ============================================================ */
    if (!isInstmod) return;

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
        fetchLinks()
            .then(links => render(links))
            .catch(() => {
                const el = box();
                el.innerHTML = '';
                const a = document.createElement('a');
                a.href = 'https://www.instamod.app/';
                a.textContent = 'Gagal ambil link. Buka instamod.app →';
                el.appendChild(a);
            });
    };

    ensureButton();
    setInterval(ensureButton, 1500);

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
    } else {
        start();
    }
})();
