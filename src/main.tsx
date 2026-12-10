import '@fontsource-variable/inter';
import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/jetbrains-mono';
import './index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import { db } from './db/db';
import { seedIfNeeded } from './db/seed';

registerSW({ immediate: true });

const root = createRoot(document.getElementById('root')!);

seedIfNeeded(db)
  .catch((e) => console.error('Seeding failed', e))
  .finally(() => {
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
    // Ask the browser not to evict our IndexedDB under storage pressure (granted for installed apps).
    void navigator.storage?.persist?.();
  });
