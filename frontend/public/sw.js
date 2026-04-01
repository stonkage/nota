// sw.js — Custom service worker for KeepClone
// next-pwa injects its own runtime; this file adds background-sync + offline fallback.

const CACHE_NAME = "keepclone-v1";
const OFFLINE_URL = "/offline";
const STATIC_CACHE = "keepclone-static-v1";
const SYNC_TAG = "keepclone-sync";

// ── Install: pre-cache the offline fallback page ──────────────────────────
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll([OFFLINE_URL, "/"])),
  );
  self.skipWaiting();
});

// ── Activate: clean up old caches ─────────────────────────────────────────
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k !== STATIC_CACHE)
          .map((k) => caches.delete(k)),
      ),
    ),
  );
  self.clients.claim();
});

// ── In-memory queue for offline mutations ─────────────────────────────────
const bgQueue = [];

// ── Fetch strategy ────────────────────────────────────────────────────────
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // 1. API requests → Network-first; queue mutations when offline
  if (url.pathname.startsWith("/api/")) {
    if (["POST", "PUT", "DELETE", "PATCH"].includes(request.method)) {
      event.respondWith(handleMutation(request));
    } else {
      event.respondWith(networkFirst(request));
    }
    return;
  }

  // 2. Next.js static assets → Cache-first
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(request, STATIC_CACHE));
    return;
  }

  // 3. Navigation requests → Network-first with /offline fallback
  if (request.mode === "navigate") {
    event.respondWith(navigationHandler(request));
    return;
  }

  // 4. Everything else → Network-first
  event.respondWith(networkFirst(request));
});

// ── Strategy: Network-first ───────────────────────────────────────────────
async function networkFirst(request) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(CACHE_NAME);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await caches.match(request);
    return cached ?? new Response("Network error", { status: 503 });
  }
}

// ── Strategy: Cache-first ─────────────────────────────────────────────────
async function cacheFirst(request, cacheName = CACHE_NAME) {
  const cached = await caches.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(cacheName);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    return new Response("Not available offline", { status: 503 });
  }
}

// ── Strategy: Navigation with offline fallback ────────────────────────────
async function navigationHandler(request) {
  try {
    const response = await fetch(request);
    return response;
  } catch {
    const cached = await caches.match(OFFLINE_URL);
    return cached ?? new Response("Offline", { status: 503 });
  }
}

// ── Strategy: Mutation with background sync queue ─────────────────────────
async function handleMutation(request) {
  try {
    return await fetch(request);
  } catch {
    // Store request details for background sync
    const body = await request.text().catch(() => "");
    bgQueue.push({
      url: request.url,
      method: request.method,
      headers: Object.fromEntries(request.headers.entries()),
      body,
      timestamp: Date.now(),
    });

    // Register background sync if available
    if ("sync" in self.registration) {
      await self.registration.sync.register(SYNC_TAG);
    }

    return new Response(
      JSON.stringify({ queued: true, message: "Request queued for sync" }),
      { status: 202, headers: { "Content-Type": "application/json" } },
    );
  }
}

// ── Background sync: flush queue when online ──────────────────────────────
self.addEventListener("sync", (event) => {
  if (event.tag === SYNC_TAG) {
    event.waitUntil(flushQueue());
  }
});

async function flushQueue() {
  const pending = [...bgQueue];
  bgQueue.length = 0;

  for (const req of pending) {
    try {
      await fetch(req.url, {
        method: req.method,
        headers: req.headers,
        body: req.body || undefined,
      });
    } catch {
      // Re-queue on failure
      bgQueue.push(req);
    }
  }
}

// ── Online event fallback (for browsers without Background Sync API) ───────
self.addEventListener("message", (event) => {
  if (event.data?.type === "FLUSH_QUEUE") {
    flushQueue();
  }
});
