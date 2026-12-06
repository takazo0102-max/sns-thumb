/* サムネ工房のサービスワーカー
   - アプリ本体: ネットにつながるときは毎回最新を取り、つながらないときは保存しておいたものを出す
   - Google Fonts: 一度読んだフォントを保存しておき、オフラインでも使えるようにする */
const VERSION = 'v10';
const APP_CACHE = 'sns-thumb-app-' + VERSION;
const FONT_CACHE = 'sns-thumb-fonts';
const APP_FILES = ['./', 'index.html', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP_CACHE).then(c => c.addAll(APP_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('sns-thumb-app-') && k !== APP_CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // フォントのファイル本体：保存済みならそれを使う
  if (url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONT_CACHE).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') c.put(req, res.clone());
      return res;
    }));
    return;
  }
  // フォントの CSS：保存済みをすぐ返し、裏で新しいものに入れ替える
  if (url.hostname === 'fonts.googleapis.com') {
    e.respondWith(caches.open(FONT_CACHE).then(async c => {
      const hit = await c.match(req);
      // <link> の読み込みは中身の見えない応答（opaque）になるので、それも保存する
      const net = fetch(req).then(res => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  // アプリ本体（同じ場所のファイル）：ネット優先、だめなら保存済み
  if (url.origin === self.location.origin) {
    e.respondWith((async () => {
      const c = await caches.open(APP_CACHE);
      try {
        const res = await fetch(req, {cache: 'no-cache'});
        if (res.ok) c.put(req, res.clone());
        return res;
      } catch (err) {
        return (await c.match(req, {ignoreSearch: true})) ||
          (req.mode === 'navigate' ? await c.match('index.html') : Response.error());
      }
    })());
  }
});
