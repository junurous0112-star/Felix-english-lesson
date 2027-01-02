/* ==========================================================================
   Felix English — Service Worker
   - 설치 시 페이지·매니페스트·아이콘을 미리 캐시 (오프라인에서도 열림)
   - 페이지 이동은 네트워크 우선, 실패하면 캐시된 index.html
   - JSON 데이터(data/*.json · *.json)는 네트워크 우선 (no-store) → 성공 시 캐시 갱신, 실패 시 캐시 폴백
     (v75: 날짜 쿼리가 같으면 캐시 우선으로 옛 JSON 이 남던 버그 수정)
   - 그 밖의 같은 출처 GET 요청은 캐시 우선 + 네트워크 보충
   HTTPS 또는 localhost에서만 등록됩니다.
   ========================================================================== */

const CACHE_NAME = 'felix-english-v83';
const PRECACHE = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  /* 페이지 이동: 네트워크 우선 → 오프라인이면 캐시된 첫 화면 */
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
          }
          return res;
        })
        .catch(() =>
          caches.match('./index.html').then((cached) => cached || caches.match('./'))
        )
    );
    return;
  }

  /* JSON 데이터: 네트워크 우선(no-store) → 성공 시 캐시 갱신, 실패 시 캐시 폴백 */
  if (url.pathname.endsWith('.json') || url.pathname.includes('/data/')) {
    event.respondWith(
      fetch(new Request(req, { cache: 'no-store' }))
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then((cached) => cached || caches.match(req, { ignoreSearch: true }))
        )
    );
    return;
  }

  /* 정적 파일: 캐시 우선 → 없으면 네트워크에서 받아 캐시에 저장 */
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req)
        .then((res) => {
          if (res && res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
    })
  );
});
