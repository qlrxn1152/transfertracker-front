import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import './veyro-theme.css';
import './veyro-reference.css';
import './mobile-experience.css';
import './veyro-editorial.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);

const isAppsInToss = import.meta.env.VITE_APP_PLATFORM === 'toss';

if (!isAppsInToss && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(error => {
      console.error('Service worker registration failed:', error);
    });
  });
}
