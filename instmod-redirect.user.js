// ==UserScript==
// @name         #day Redirect InstMod to InstaMod.app
// @namespace    http://tampermonkey.net/
// @version      1.1
// @description  Secara otomatis mengalihkan domain instmod.com (+ subdomain) ke instamod.app
// @author       Kamu
// @icon         https://www.instamod.app/favicon.ico
// @updateURL    https://raw.githubusercontent.com/ardieperdana/tampermonkey-script/main/instmod-redirect.user.js
// @downloadURL  https://raw.githubusercontent.com/ardieperdana/tampermonkey-script/main/instmod-redirect.user.js
// @match        *://instmod.com/*
// @match        *://*.instmod.com/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    const FROM = 'instmod.com';
    const TO   = 'instamod.app';

    let url;
    try {
        url = new URL(location.href);
    } catch (e) {
        return;
    }

    const host = url.hostname.toLowerCase();

    // Cocokkan hostname secara utuh / akhiran domain, bukan substring.
    const isApex    = host === FROM;
    const isSubdom  = host.endsWith('.' + FROM);
    if (!isApex && !isSubdom) return;

    // Hanya ganti BAGIAN HOSTNAME. Path, query string, dan hash tidak disentuh,
    // jadi ?ref=instmod.com atau /instmod.com/foo tetap utuh.
    const newHost = host.slice(0, host.length - FROM.length) + TO;

    if (newHost === host) return;

    try {
        url.hostname = newHost;
    } catch (e) {
        // hostname tidak valid (mis. ada karakter aneh) -> biarkan halaman apa adanya
        return;
    }

    // Hindari loop kalau target ternyata masih mengandung instmod.com
    if (url.href === location.href) return;

    location.replace(url.href);
})();
