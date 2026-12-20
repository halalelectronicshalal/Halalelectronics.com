importScripts('https://www.gstatic.com/firebasejs/12.16.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/12.16.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "AIzaSyAZ7MU2B58bWcu-8jH9Pvv5Ob9XGQyx4NU",
  authDomain: "halal-report-2.firebaseapp.com",
  projectId: "halal-report-2",
  storageBucket: "halal-report-2.firebasestorage.app",
  messagingSenderId: "242965792260",
  appId: "1:242965792260:web:8dd83989172924f8c5d751"
});

const fcm = firebase.messaging();
// 🔔 ገጹ ዝግ/ዳራ ላይ ሲሆን የሚደርስ push። Worker data-only መልእክት ይልካል (title/body/url/tag)።
// payload.notification ካለ (የድሮ መላኪያ) SDK ራሱ ያሳያል → እዚህ እንደገና አናሳይም (ድርብ እንዳይሆን)።
fcm.onBackgroundMessage((payload)=>{
  if (payload && payload.notification) return;
  const d = (payload && payload.data) || {};
  const title = d.title || 'መልእክት ደርሶዎታል';
  const opts = {
    body: d.body || '',
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    data: { url: d.url || '', page: d.page || '' }
  };
  if (d.tag) { opts.tag = d.tag; opts.renotify = true; }
  return self.registration.showNotification(title, opts);
});

self.addEventListener('notificationclick', (event) => {
  const data = event.notification && event.notification.data;
  try { event.notification.close(); } catch (e) {}   // ሲነኩት ሁልጊዜ ከስክሪን ይጠፋል
  if (data && data.FCM_MSG) return; // የ FCM SDK ራሱ የሚያሳየውን ራሱ ያስተናግዳል (መክፈቱን)
  // ክፍት ገጽ፦ data.url (ሙሉ አድራሻ) → data.page (ለምሳሌ admin.html፣ ከ SW ማህደር ጋር ይዋሃዳል) → የመጨረሻ አማራጭ ማህደሩ
  let url = (data && data.url) || '';
  if (!url && data && data.page) { try { url = new URL(data.page, self.registration.scope).href; } catch (e) {} }
  if (!url) url = self.registration.scope;
  const path = (u) => { try { const x = new URL(u); return x.origin + x.pathname; } catch (e) { return u; } };
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) { if (path(c.url) === path(url) && 'focus' in c) return c.focus(); }
      return self.clients.openWindow(url);
    })
  );
});

const CACHE_NAME = 'halal-report-v1.6.12-conduct-agree2';
const CORE_ASSETS = [
  './index.html', './admin.html', './technician.html', './customer.html', './manifest.json', './admin-manifest.json', './operator.html', './finance.html', './new-orders.html', './new-entry.html', './he-common.js', './he-common.css', './he-extras.js', './he-agree.js', './operator-manifest.json', './customer-manifest.json',
  './icon-192.png', './icon-512.png', './hero-bg.jpg', './offline.html'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).catch(()=>{})
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Network-first for everything (this app is live data via Firestore/Telegram),
// falling back to cache, and finally to an offline page for full-page navigations.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  // Only handle requests to our own origin. Cross-origin requests (Firestore's
  // long-polling/streaming channel, Firebase Storage, fonts, etc.) must pass
  // straight through untouched - wrapping them here breaks the streaming
  // connection ("FetchEvent ... resulted in a network error response" /
  // "transport errored") and made the shop/inventory data never arrive.
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        const resClone = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, resClone)).catch(()=>{});
        return res;
      })
      .catch(async () => {
        const cached = await caches.match(event.request);
        if (cached) return cached;
        if (event.request.mode === 'navigate' || event.request.destination === 'document') {
          return caches.match('./offline.html');
        }
        return Response.error();
      })
  );
});
