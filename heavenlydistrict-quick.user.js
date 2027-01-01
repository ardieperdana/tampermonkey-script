// ==UserScript==
// @name         #day HeavenlyDistrict Auto + Anti Adblock
// @icon         https://heavenlydistrict.vip/assets/logo-gfyiumpz.png
// @namespace    http://tampermonkey.net/
// @version      7.0
// @updateURL    https://raw.githubusercontent.com/ardieperdana/tampermonkey-script/main/heavenlydistrict-quick.user.js
// @downloadURL  https://raw.githubusercontent.com/ardieperdana/tampermonkey-script/main/heavenlydistrict-quick.user.js
// @match        https://heavenlydistrict.vip/*
// @grant        none
// @run-at       document-end
// ==/UserScript==

(function () {
    'use strict';

    /* ============ 1. ANTI ADBLOCK ============ */
    function safeRemove(el) {
        if (!el || !el.parentElement || el.id === 'day-hd-btn') return;
        if (el.querySelector('textarea, form, video, input[type="text"]')) return;
        el.remove();
    }

    function nukeAdblock() {
        document.querySelectorAll('#aads-banner-slot, iframe[src*="a-ads.com"]').forEach(safeRemove);
        document.querySelectorAll('#adbock-wall-heavenly').forEach(safeRemove);
        document.querySelectorAll('body > div[style*="position: fixed"], body > div[style*="position:fixed"]').forEach(el => {
            const cs = getComputedStyle(el);
            if (parseInt(cs.zIndex || '0', 10) >= 999 &&
                el.offsetWidth >= innerWidth * 0.9 && el.offsetHeight >= innerHeight * 0.9) safeRemove(el);
        });
        document.querySelectorAll('script[src*="warpcapessecretly"]').forEach(safeRemove);
        if (document.body) {
            document.body.classList.remove('no-touch');
            document.body.style.overflow = 'auto';
            document.body.style.pointerEvents = 'auto';
        }
    }

    let timer = null;
    new MutationObserver((ms) => {
        if (timer || !ms.some(m => m.addedNodes.length)) return;
        timer = setTimeout(() => { timer = null; nukeAdblock(); ensureButton(); }, 300);
    }).observe(document.documentElement, { childList: true, subtree: true });

    /* ============ 2. UNLOCK VIA API ============ */

    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const TPL = [
        "mantap, izin sedot gan", "keren banget ini, thanks bro", "izin ambil gan",
        "akhirnya nemu juga, makasih", "gas download", "mantap parah, save dulu",
        "wah harta karun, thanks ya", "izin analisa abangku", "nice share, kepake nih",
        "langsung amankan sebelum hilang"
    ];
    const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const csrf = () => (window.app && app.session && app.session.csrfToken) || '';
    const discId = () => {
        const m = location.pathname.match(/\/d\/(\d+)/);
        return m ? m[1] : (window.app && app.discussion ? String(app.discussion.id()) : null);
    };
    const NOISE = /heavenlydistrict\.vip|t\.me|discord|imagebam|a-ads|warpcapessecretly/;

    async function firstPost(id) {
        const r = await fetch(`/api/posts?filter%5Bdiscussion%5D=${id}&sort=number&page%5Blimit%5D=1`, {
            credentials: 'include',
            headers: { Accept: 'application/json, text/plain, */*' }
        });
        return (await r.json()).data?.[0] || null;
    }

    function linksFrom(html) {
        return [...new Set((html.match(/href="(https?:\/\/[^"]+)"/g) || [])
            .map(h => h.slice(6, -1))
            .filter(u => !NOISE.test(u)))];
    }
    const locked = html => /bb-hide|xx2see|reply2see|Log in to see/i.test(html);

    async function api(path, method, body) {
        const r = await fetch(path, {
            method, credentials: 'include',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/plain, */*', 'X-CSRF-Token': csrf() },
            body: body ? JSON.stringify(body) : undefined
        });
        return { ok: r.ok, status: r.status, body: r.ok ? null : (await r.text()).slice(0, 200) };
    }

    async function unlock(id) {
        let post = await firstPost(id);
        if (!post) throw new Error('post tidak ditemukan');
        if (!locked(post.attributes.contentHtml)) return { links: linksFrom(post.attributes.contentHtml), commented: false };

        // komentar
        const c = await api('/api/posts', 'POST', {
            data: {
                type: 'posts',
                attributes: { content: TPL[Math.floor(Math.random() * TPL.length)] },
                relationships: { discussion: { data: { type: 'discussions', id } } }
            }
        });
        const commented = c.ok || c.status === 422;

        // like post #1 (wajib di HD)
        const like = await api(`/api/posts/${post.id}/likes`, 'POST', {});
        let liked = like.ok;
        if (!liked) {
            const btn = [...document.querySelectorAll('button.Button--link span.Button-label')]
                .find(el => /suka|like/i.test(el.textContent.trim()));
            if (btn) { btn.closest('button').click(); liked = true; }
        }

        const links = [];
        for (let i = 0; i < 12 && !links.length; i++) {
            await sleep(500);
            post = await firstPost(id);
            if (post && !locked(post.attributes.contentHtml)) links.push(...linksFrom(post.attributes.contentHtml));
        }
        return { links, commented, liked, csrfMissing: !csrf() };
    }

    /* ============ 3. PANEL ============ */

    function showPanel(text, links) {
        let panel = document.getElementById('day-hd-panel');
        if (!panel) {
            panel = document.createElement('div');
            panel.id = 'day-hd-panel';
            panel.style.cssText = `position:fixed;right:20px;bottom:20px;z-index:2147483647;width:min(92vw,420px);
                background:#111;color:#eee;border:1px solid #333;border-radius:14px;padding:14px;
                font:13px/1.45 ui-monospace,Menlo,Consolas,monospace;box-shadow:0 10px 30px rgba(0,0,0,.5)`;
            document.body.appendChild(panel);
        }
        panel.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
                <strong style="color:#ff4d6d">HEAVENLY</strong>
                <span id="day-hd-close" style="cursor:pointer;color:#888">tutup ✕</span>
            </div>
            <div style="color:#aaa;margin-bottom:8px">${esc(text)}</div>
            ${links.map(u => `<div style="display:flex;gap:8px;align-items:center;margin:8px 0">
                <a href="${esc(u)}" target="_blank" rel="noopener" style="flex:1;color:#7fd1ff;word-break:break-all;text-decoration:none">${esc(u)}</a>
                <button data-copy="${esc(u)}" style="background:#ff4d6d;border:0;color:#fff;border-radius:8px;padding:6px 10px;cursor:pointer">copy</button>
            </div>`).join('')}`;
        panel.querySelector('#day-hd-close').onclick = () => panel.remove();
        panel.querySelectorAll('button[data-copy]').forEach(b => {
            b.onclick = () => navigator.clipboard.writeText(b.dataset.copy)
                .then(() => { b.textContent = 'copied'; setTimeout(() => (b.textContent = 'copy'), 1200); })
                .catch(() => {});
        });
        if (links[0]) navigator.clipboard.writeText(links[0]).catch(() => {});
    }

    async function run(btn) {
        const id = discId();
        if (!id) return showPanel('buka halaman thread dulu', []);
        btn.disabled = true; btn.textContent = '...';
        try {
            const r = await unlock(id);
            if (r.links.length) showPanel(`${r.links.length} link & sudah dicopy`, r.links);
            else if (r.csrfMissing) showPanel('harus login dulu', []);
            else showPanel(`masih terkunci (komentar: ${r.commented ? 'ok' : 'gagal'}, like: ${r.liked ? 'ok' : 'gagal'})`, []);
        } catch (e) {
            showPanel('error: ' + e.message, []);
        } finally {
            btn.disabled = false; btn.textContent = '🚀 AUTO';
        }
    }

    /* ============ 4. BUTTON ============ */

    function ensureButton() {
        if (!document.body || document.getElementById('day-hd-btn')) return;
        if (!location.pathname.startsWith('/d/')) return;
        const btn = document.createElement('button');
        btn.id = 'day-hd-btn';
        btn.textContent = '🚀 AUTO';
        btn.style.cssText = `position:fixed;right:20px;top:50%;transform:translateY(-50%);padding:12px 16px;
            background:#ff4d6d;color:#fff;border:0;border-radius:30px;cursor:pointer;z-index:2147483647;
            font-weight:bold;box-shadow:0 4px 10px rgba(0,0,0,.3)`;
        btn.onclick = () => run(btn);
        document.body.appendChild(btn);
    }

    nukeAdblock();
    let tries = 0;
    const warmup = setInterval(() => {
        nukeAdblock(); ensureButton();
        if (++tries >= 10) clearInterval(warmup);
    }, 1000);

})();
