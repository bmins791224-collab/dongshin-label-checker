/* 동신 라벨 혼입방지 스캐너 — 오프라인 서비스워커
   한 번 열면 아래 파일을 모두 캐시해서 와이파이가 끊겨도 100% 오프라인으로 실행됩니다. */
const CACHE_NAME = "dongshin-label-checker-v6"; /* v6: 2026-12-21 v5 UI (바코드 12D 날짜 점(.) 등 형식 불량 NG 차단) */
const ASSETS = [
  "./",
  "./index.html",
  "./zxing.min.js",
  "./jsQR.js",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      // cache: "reload" — GitHub Pages CDN 에 옛 index.html 이 남아 있어도 새 파일을 받아온다
      .then((cache) => cache.addAll(ASSETS.map((u) => new Request(u, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    // 이전 캐시(v5 이하) 모두 삭제 후 즉시 이 페이지를 제어
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    // 1) 캐시 우선 — 오프라인에서도 바로 열림
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    // 2) 없으면 네트워크에서 받아 캐시에 저장
    try {
      const res = await fetch(req);
      if (res && res.ok && res.type === "basic") {
        cache.put(req, res.clone()).catch(() => {});
      }
      return res;
    } catch (err) {
      // 3) 오프라인인데 페이지 요청이면 index.html 로 대체
      if (req.mode === "navigate") {
        const idx = await cache.match("./index.html");
        if (idx) return idx;
      }
      throw err;
    }
  })());
});
