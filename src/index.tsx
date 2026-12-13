/* @refresh reload */
import { render } from 'solid-js/web';
import { registerSW } from 'virtual:pwa-register';
import './index.css';
import App from './App.tsx';

console.info(`LinkedInSnap build ${__BUILD_ID__}`);

// Installed (Home Screen) apps are usually resumed from the background rather
// than relaunched, so the browser rarely checks for a new service worker on its
// own. Check whenever the app returns to the foreground (and hourly while open);
// with registerType 'autoUpdate' a new version then activates and reloads.
const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000;

registerSW({
  immediate: true,
  onRegisteredSW(_swUrl, registration) {
    if (!registration) return;
    const checkForUpdate = () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine) return;
      registration.update().catch(() => {});
    };
    document.addEventListener('visibilitychange', checkForUpdate);
    setInterval(checkForUpdate, UPDATE_CHECK_INTERVAL_MS);
  },
});

const root = document.getElementById('root');

render(() => <App />, root!);
