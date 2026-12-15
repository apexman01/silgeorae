// 앱 설치(PWA)용 최소 서비스 워커. 시세 자료는 항상 최신이어야 하므로 아무것도 저장(캐시)하지 않고 그대로 통과시킨다.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
