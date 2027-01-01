// ==UserScript==
// @name         #day 4Play AUTO (ONE-CLICK)
// @namespace    ardie
// @version      9.0
// @icon         https://4play.to/assets/logo-gafv6ktz.png
// @match        *://4play.to/*
// @match        *://*.4play.to/*
// @updateURL    https://raw.githubusercontent.com/ardieperdana/tampermonkey-script/main/4play.to-quick.user.js
// @downloadURL  https://raw.githubusercontent.com/ardieperdana/tampermonkey-script/main/4play.to-quick.user.js
// @grant        none
// @run-at       document-end
// ==/UserScript==

(function () {
    'use strict';

    /* ============ 1. ANTI ADBLOCK (sama, tetap ringan) ============ */
    function safeRemove(el) {
        if (!el || !el.parentElement || el.id === 'day-4play-btn') return;
        if (el.querySelector('textarea, form, video, input[type="text"]')) return;
        el.remove();
    }

    function nukeAds() {
        document.querySelectorAll('#aads-banner-slot, iframe[src*="a-ads.com"], iframe[src*="aads.com"]').forEach(safeRemove);
        document.querySelectorAll('body > div[style*="position: fixed"], body > div[style*="position:fixed"]').forEach(el => {
            const cs = getComputedStyle(el);
            if (parseInt(cs.zIndex || '0', 10) >= 999 &&
                el.offsetWidth >= innerWidth * 0.9 && el.offsetHeight >= innerHeight * 0.9) safeRemove(el);
        });
        if (document.body) {
            document.body.style.overflow = 'auto';
            document.body.style.pointerEvents = 'auto';
        }
    }

    let nukeTimer = null;
    new MutationObserver(() => {
        if (nukeTimer) return;
        nukeTimer = setTimeout(() => { nukeTimer = null; nukeAds(); }, 400);
    }).observe(document.documentElement, { childList: true, subtree: true });

    /* ============ 2. UNLOCK LEWAT API (tanpa klik balas, tanpa reload) ============ */

    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const TPL = [
        "mantap, izin simpen ya", "keren banget ini, thanks bro", "izin ambil gan",
        "akhirnya nemu juga, makasih", "gas download", "mantap parah, save dulu",
        "wah harta karun, thanks ya", "izin analisa abangku", "nice share, kepake nih",
        "langsung amankan sebelum hilang"
    ];
    const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    const csrf = () => (window.app && app.session && app.session.csrfToken) || '';
    const discussionId = () => {
        const m = location.pathname.match(/\/(?:koleksi|d|t)\/(\d+)/);
        return m ? m[1] : (window.app && app.discussion ? String(app.discussion.id()) : null);
    };

    async function firstPostHtml(id) {
        const r = await fetch(`/api/posts?filter%5Bdiscussion%5D=${id}&sort=number&page%5Blimit%5D=1`, {
            credentials: 'include',
            headers: { Accept: 'application/json, text/plain, */*' }
        });
        const j = await r.json();
        return j.data?.[0]?.attributes?.contentHtml || '';
    }

    async function postComment(id, content) {
        const r = await fetch('/api/posts', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/plain, */*', 'X-CSRF-Token': csrf() },
            body: JSON.stringify({
                data: {
                    type: 'posts',
                    attributes: { content },
                    relationships: { discussion: { data: { type: 'discussions', id } } }
                }
            })
        });
        return { ok: r.ok, status: r.status, body: r.ok ? '' : (await r.text()).slice(0, 200) };
    }

    const linksFrom = html => {
        const box = html.match(/reply2see unlocked[\s\S]*?(?=<\/div>\s*$|$)/);
        const scope = box ? box[0] : html;
        return [...new Set((scope.match(/href="(https?:\/\/[^"]+)"/g) || [])
            .map(h => h.slice(6, -1))
            .filter(u => !/4play\.to|t\.me|discord/.test(u)))];
    };

    /* ============ 3. UI HASIL ============ */

    function showPanel(text, links) {
        let panel = document.getElementById('day-4play-panel');
        if (!panel) {
            panel = document.createElement('div');
            panel.id = 'day-4play-panel';
            panel.style.cssText = `position:fixed;right:20px;bottom:20px;z-index:2147483647;width:min(92vw,420px);
                background:#111;color:#eee;border:1px solid #333;border-radius:14px;padding:14px;
                font:13px/1.45 ui-monospace,Menlo,Consolas,monospace;box-shadow:0 10px 30px rgba(0,0,0,.5)`;
            document.body.appendChild(panel);
        }
        const rows = links.map(u => `
            <div style="display:flex;gap:8px;align-items:center;margin:8px 0">
                <a href="${esc(u)}" target="_blank" rel="noopener"
                   style="flex:1;color:#7fd1ff;word-break:break-all;text-decoration:none">${esc(u)}</a>
                <button data-copy="${esc(u)}" style="background:#ff4d6d;border:0;color:#fff;border-radius:8px;padding:6px 10px;cursor:pointer">copy</button>
            </div>`).join('');
        panel.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
                <strong style="color:#ff4d6d">4PLAY</strong>
                <span id="day-4play-close" style="cursor:pointer;color:#888">tutup ✕</span>
            </div>
            <div style="color:#aaa;margin-bottom:8px">${esc(text)}</div>
            ${rows || ''}`;
        panel.querySelector('#day-4play-close').onclick = () => panel.remove();
        panel.querySelectorAll('button[data-copy]').forEach(b => {
            b.onclick = () => {
                navigator.clipboard.writeText(b.dataset.copy).then(() => {
                    b.textContent = 'copied';
                    setTimeout(() => (b.textContent = 'copy'), 1200);
                }).catch(() => {});
            };
        });
        if (links[0]) navigator.clipboard.writeText(links[0]).catch(() => {});
    }

    /* ============ 4. MAIN ============ */

    async function run(btn) {
        const id = discussionId();
        if (!id) return showPanel('buka halaman thread dulu', []);
        btn.disabled = true; btn.textContent = '...';
        try {
            let html = await firstPostHtml(id);
            let links = linksFrom(html);

            if (!links.length) {
                const res = await postComment(id, TPL[Math.floor(Math.random() * TPL.length)]);
                if (!res.ok && res.status !== 422 && res.status !== 403) {
                    return showPanel(`komentar gagal (${res.status}) ${res.body}`, []);
                }
                for (let i = 0; i < 10 && !links.length; i++) {
                    await sleep(500);
                    html = await firstPostHtml(id);
                    links = linksFrom(html);
                }
            }

            if (links.length) showPanel(`${links.length} link & sudah dicopy`, links);
            else showPanel('masih terkunci — cek apakah akun kena limit komentar', []);
        } catch (e) {
            showPanel('error: ' + e.message, []);
        } finally {
            btn.disabled = false; btn.textContent = '🚀 4PLAY';
        }
    }

    /* ============ 5. BUTTON ============ */

    function ensureButton() {
        if (!document.body || document.getElementById('day-4play-btn')) return;
        if (!document.querySelector('.reply2see')) return; // cuma di thread berkunci
        const btn = document.createElement('button');
        btn.id = 'day-4play-btn';
        btn.textContent = '🚀 4PLAY';
        btn.style.cssText = `position:fixed;right:20px;top:60%;z-index:2147483647;padding:12px 16px;
            background:#ff4d6d;color:#fff;border:0;border-radius:30px;cursor:pointer;font-weight:bold;
            box-shadow:0 4px 10px rgba(0,0,0,.3)`;
        btn.onclick = () => run(btn);
        document.body.appendChild(btn);
    }

    nukeAds();
    setInterval(ensureButton, 1500);
})();
