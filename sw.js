/* Coffee AI · екран баристи — service worker (офлайн-режим).
   Сторінка: спершу мережа (нова версія підхоплюється сама), без мережі — збережена копія.
   Іконки, маніфест, шрифти: з кешу. Запити до сервера (n8n) не кешуються й не перехоплюються.
   Нова версія сайту: змініть VERSION разом з APP_VER в index.html. */
const VERSION = 'bar-2026-12-11b';
const RT = 'bar-runtime';
const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Onest:wght@400;500;600;700;800&display=swap';
const PAGE = new URL('./', self.registration.scope).href;
const STATIC = ['manifest.webmanifest', 'icon-192.png', 'icon-512.png'].map(u => new URL(u, self.registration.scope).href);

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    try { const r = await fetch(PAGE, { cache: 'reload' }); if (r.ok && !r.redirected) await c.put(PAGE, r); } catch (err) {}
    const rt = await caches.open(RT);
    await Promise.all(STATIC.map(u => fetch(u, { cache: 'reload' }).then(r => r.ok ? rt.put(u, r) : null).catch(() => null)));
    try {
      const r = await fetch(FONT_CSS);
      if (r.ok) { const css = await r.clone().text(); await rt.put(FONT_CSS, r); await Promise.all((css.match(/https:\/\/fonts\.gstatic\.com\/[^)'"]+/g) || []).map(u => rt.add(u).catch(() => null))); }
    } catch (err) {}
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    const old = keys.filter(k => k !== VERSION && k !== RT && k.startsWith('bar-'));
    // the page of the old version is kept until the new one is stored
    if (!(await (await caches.open(VERSION)).match(PAGE))) for (const k of old) { const m = await (await caches.open(k)).match(PAGE); if (m) { await (await caches.open(VERSION)).put(PAGE, m); break; } }
    await Promise.all(old.map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

async function page(req) {
  const c = await caches.open(VERSION);
  try {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 5000);
    const r = await fetch(req.url, { cache: 'no-cache', credentials: 'same-origin', signal: ctl.signal });
    clearTimeout(t);
    if (r.redirected) return Response.redirect(r.url, 302);
    if (r.ok && (r.headers.get('content-type') || '').includes('text/html')) await c.put(PAGE, r.clone());
    return r;
  } catch (err) {
    const m = (await c.match(PAGE)) || (await caches.match(PAGE));
    return m || new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body style="background:#0F0C0A;color:#F5ECE1;font:18px system-ui;padding:40px">Немає зв’язку, а збереженої копії екрана баристи ще немає. Відкрийте сторінку один раз з інтернетом.</body>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }
}

async function cached(req) {
  const m = await caches.match(req, { ignoreVary: true });
  const net = fetch(req).then(async r => { if (r.ok || r.type === 'opaque') await (await caches.open(RT)).put(req, r.clone()); return r; });
  if (m) { net.catch(() => null); return m; }
  return net.catch(() => new Response('', { status: 504 }));
}

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (r.mode === 'navigate' && u.origin === self.location.origin) { e.respondWith(page(r)); return; }
  if (u.origin === self.location.origin && STATIC.includes(u.href.split('?')[0])) { e.respondWith(cached(r)); return; }
  if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') { e.respondWith(cached(r)); return; }
});
