import { createRoot } from 'react-dom/client';
import './styles/index.css';
import { App } from './app';

// After a new version was published, an open page may ask for a file that is gone. Loading the page
// again brings the new one. Once: if that does not help, the page says so.
addEventListener('vite:preloadError', (e) => {
  const KEY = 'wakeful.reloaded';
  try {
    if (!navigator.onLine || Date.now() - Number(sessionStorage.getItem(KEY)) < 60_000) return;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    return; // without storage there is no way to know that it was tried
  }
  e.preventDefault();
  location.reload();
});

createRoot(document.getElementById('app') as HTMLElement).render(<App />);
