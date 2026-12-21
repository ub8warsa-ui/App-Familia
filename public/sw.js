/* Service worker: recibe los avisos y abre la app al tocarlos */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch {
    d = { title: "Aviso", body: e.data ? e.data.text() : "" };
  }
  e.waitUntil(
    (async () => {
      await self.registration.showNotification(d.title || "Aviso", {
        body: d.body || "",
        icon: "/icon-192.png",
        badge: "/icon-192.png",
        tag: d.tag,
        data: { url: d.url || "/" },
      });
      await updateBadge(1);
    })(),
  );
});

/* Numerito rojo en el icono de la app: cuántos avisos hay sin abrir */
async function updateBadge(min = 0) {
  if (!self.navigator.setAppBadge) return;
  try {
    const n = Math.max((await self.registration.getNotifications()).length, min);
    if (n > 0) await self.navigator.setAppBadge(n);
    else await self.navigator.clearAppBadge();
  } catch {
    /* sin numerito en este móvil */
  }
}

self.addEventListener("notificationclose", (e) => e.waitUntil(updateBadge()));

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  updateBadge();
  const url = new URL((e.notification.data && e.notification.data.url) || "/", self.location.origin).href;
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ("focus" in c) {
          if ("navigate" in c) c.navigate(url);
          return c.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
