/* 동신 설비 수리 전·후 보고서 — 오프라인 서비스워커
   라벨검사 루트 SW(scope: ../)와 캐시 이름·범위를 분리한다.
   한 번 열면 아래 파일을 모두 캐시해서 현장에서 와이파이가 없어도 실행된다.
   사진과 작성 이력은 서버로 보내지 않고 사용자 폰(IndexedDB)에만 저장된다. */
const CACHE_NAME = "dongshin-repair-v10"; /* v10: 설비 메인 사진(대표 사진) 등록·저장(IndexedDB equip_photos) + 보고서 메타 카드 오른쪽 자동 첨부 + 보고서에 포함 토글 */
const ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      // cache: "reload" — GitHub Pages CDN 에 옛 파일이 남아 있어도 새 파일을 받아온다
      .then((cache) => cache.addAll(ASSETS.map((u) => new Request(u, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    // 이 앱의 옛 캐시(dongshin-repair-*)만 정리한다. 라벨검사 캐시는 건드리지 않는다.
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== CACHE_NAME && k.startsWith("dongshin-repair-")).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

// 페이지가 온라인으로 열릴 때마다 캐시를 최신 파일로 다시 채운다.
// (라벨검사 루트 SW가 업데이트되며 다른 캐시를 지운 경우에도 스스로 복구)
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "warm") {
    event.waitUntil(
      caches.open(CACHE_NAME)
        .then((cache) => cache.addAll(ASSETS.map((u) => new Request(u, { cache: "reload" }))))
        .catch(() => {})
    );
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;
  // 범위 밖(루트 라벨검사 등) 요청에는 관여하지 않는다
  if (!url.pathname.includes("/repair/")) return;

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
