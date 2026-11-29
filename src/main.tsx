import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { dbClear } from './lib/db';
import { initPwa } from './lib/pwa';
import './styles.css';

// Offline downloads moved to the Android app: free the space older web versions used.
try {
  localStorage.removeItem('hi360.downloads.v1');
} catch {
  /* storage unavailable */
}
void dbClear('downloads');

initPwa();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
