import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

try {
  const ui = JSON.parse(localStorage.getItem('drillguard:ui') ?? '{}') as { state?: { theme?: string } };
  document.documentElement.dataset.theme = ui.state?.theme === 'light' ? 'light' : 'dark';
} catch {
  document.documentElement.dataset.theme = 'dark';
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
