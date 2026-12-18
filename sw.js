// 首次打开后把页面缓存到手机，之后没网也能用。改了页面就把版本号加一。
const CACHE = "collector-v90-f3b691c0";
// 页面本身必须缓存成功；位置库、地图这些大文件单独缓存，失败了也不影响页面更新（否则新版会装不上、一直停在旧版）
const FILES = ["./", "index.html", "zxing-reader.js", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png"];
const BIG = ["zxing_reader.wasm", "locations.js", "marks.js", "makers.js", "devices.js", "items.js", "maps/v1-2f.webp", "maps/v2-2f.webp", "maps/v2-3f.webp", "maps/v3-2f.webp", "maps/v3-2f-mofang.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(async c => {
    // cache:"reload" skips the 10-minute HTTP cache, otherwise a new worker can store the old page
    const fresh = f => new Request(f, { cache: "reload" });
    await c.addAll(FILES.map(fresh));
    await Promise.allSettled(BIG.map(f => c.add(fresh(f))));
  }).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  // 设备核对清单每次发布都会变：有网就取最新的（并更新缓存）；没网、或网络太慢（3 秒还没回来）就先用缓存里上一次的，
  // 不让页面干等着、也不让清单一直是空的（空清单 = 扫到重复也不报警）。慢的那次请求继续跑，回来后更新缓存，下次刷新就是新的
  const fresh = /\/(devices|items)\.js$/.exec(new URL(e.request.url).pathname);       // items.js (the parts and where they are) changes as often
  if (fresh) {
    const key = fresh[1] + ".js";
    const net = fetch(e.request, { cache: "no-store" }).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(key, copy)); }
      return res;
    });
    const slow = new Promise(ok => setTimeout(() => ok(null), 3000));
    e.respondWith(Promise.race([net.catch(() => null), slow]).then(res => res || caches.match(key).then(hit => hit || net)));
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request)));
});
