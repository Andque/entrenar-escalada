/**
 * Alpine Tracker - Service Worker Background Sync & Connectivity Messaging
 * 
 * Provides background sync capabilities via Service Worker messaging,
 * Background Sync API (sync event), and multi-window sync orchestration.
 */

const SW_SYNC_TAG = 'alpine-sync-queue';
let cachedPendingCount = 0;

/**
 * Broadcast a message to all connected window clients
 */
async function broadcastToClients(message) {
  try {
    const clients = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true,
    });
    for (const client of clients) {
      client.postMessage(message);
    }
  } catch (err) {
    console.error('[SW BackgroundSync] Error broadcasting to clients:', err);
  }
}

/**
 * Background Sync API: triggered when device returns online
 */
self.addEventListener('sync', (event) => {
  if (event.tag === SW_SYNC_TAG || event.tag === 'sync-activity-logs') {
    console.log('[SW BackgroundSync] Background sync event triggered for tag:', event.tag);
    event.waitUntil(
      broadcastToClients({
        type: 'SW_BACKGROUND_SYNC_TRIGGER',
        tag: event.tag,
        timestamp: Date.now(),
      })
    );
  }
});

/**
 * Periodic Background Sync (if supported by the browser)
 */
self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'alpine-periodic-sync') {
    console.log('[SW BackgroundSync] Periodic sync event triggered');
    event.waitUntil(
      broadcastToClients({
        type: 'SW_BACKGROUND_SYNC_TRIGGER',
        tag: event.tag,
        timestamp: Date.now(),
      })
    );
  }
});

/**
 * Listen for messages from window clients
 */
self.addEventListener('message', (event) => {
  if (!event.data || !event.data.type) return;

  const { type, payload } = event.data;

  switch (type) {
    case 'PING_SW_SYNC':
      if (event.source) {
        event.source.postMessage({
          type: 'PONG_SW_SYNC',
          cachedPendingCount,
          timestamp: Date.now(),
        });
      }
      break;

    case 'QUEUE_COUNT_UPDATE':
      cachedPendingCount = typeof payload?.count === 'number' ? payload.count : 0;
      broadcastToClients({
        type: 'PENDING_UPLOADS_UPDATED',
        count: cachedPendingCount,
        timestamp: Date.now(),
      });
      break;

    case 'CLIENT_ONLINE_DETECTED':
      console.log('[SW BackgroundSync] Client reported network online restored. Broadcasting sync trigger...');
      broadcastToClients({
        type: 'SW_ONLINE_SYNC_TRIGGER',
        source: 'client_online_report',
        timestamp: Date.now(),
      });
      break;

    case 'REQUEST_SYNC_NOW':
      broadcastToClients({
        type: 'SW_ONLINE_SYNC_TRIGGER',
        source: 'manual_request',
        timestamp: Date.now(),
      });
      break;

    case 'SYNC_COMPLETED':
      cachedPendingCount = typeof payload?.remainingCount === 'number' ? payload.remainingCount : 0;
      broadcastToClients({
        type: 'SYNC_COMPLETED',
        remainingCount: cachedPendingCount,
        timestamp: Date.now(),
      });
      break;

    default:
      break;
  }
});
