self.addEventListener('push', (event) =>
  event.waitUntil(
    self.registration.showNotification('Whoville', {
      body: event.data.json().body,
      icon: '/art/12.webp',
    }),
  ),
)
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(clients.openWindow('/?notifications=1'))
})
