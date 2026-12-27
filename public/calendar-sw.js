// Part of the service worker. Serves one reminder as a calendar file from a real address on this site, because an
// iPhone opens its "add event" sheet for those and not for files made inside a page. The file itself never leaves the
// phone: calendar.ts puts it in this cache, and the address holds nothing but a random name.
self.addEventListener('fetch', (event) => {
  if (!/\/calendar\/[\w-]+\.ics$/.test(new URL(event.request.url).pathname)) return;
  event.stopImmediatePropagation();
  event.respondWith(
    caches
      .open('calendar')
      .then((cache) => cache.match(event.request.url))
      .then((found) => found ?? new Response('Not found', { status: 404 })),
  );
});
