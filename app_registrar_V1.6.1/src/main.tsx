import './patch-fetch';
import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { initFontOfflineFallback } from './utils/fontOfflineFallback';
import App from './App.tsx';
import './index.css';

// Initialize network availability and Material Symbols font offline fallback
initFontOfflineFallback();

// Register Service Worker for PWA Offline mode with automatic reload on update
const updateSW = registerSW({
  onNeedRefresh() {
    console.log('[PWA] New version detected, updating Service Worker...');
    updateSW(true);
  },
  onOfflineReady() {
    console.log('[PWA] App is ready to work offline');
  },
  onRegisteredSW(swUrl, registration) {
    if (registration) {
      // Check for SW updates every 15 minutes
      setInterval(() => {
        registration.update().catch(() => {});
      }, 15 * 60 * 1000);

      // Check for updates immediately whenever the user switches back to the app tab
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          registration.update().catch(() => {});
        }
      });
    }
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
