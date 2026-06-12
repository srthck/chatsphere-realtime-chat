// ─── Notification Helper ──────────────────────────────────────────────────────
const NotificationService = (() => {
  let permission = 'default';

  async function request() {
    if (!('Notification' in window)) return;
    if (Notification.permission === 'granted') { permission = 'granted'; return; }
    if (Notification.permission !== 'denied') {
      const result = await Notification.requestPermission();
      permission = result;
    }
  }

  function send(title, body, icon = '💬') {
    if (document.hasFocus()) return; // don't notify when tab is active
    if (permission !== 'granted') return;
    const n = new Notification(title, { body, icon: '/favicon.ico' });
    setTimeout(() => n.close(), 4000);
  }

  return { request, send };
})();
