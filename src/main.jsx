import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';

if (location.hostname === '127.0.0.1') {
  fetch('/api/settings').then(r => r.json()).then(s => {
    if (!s.practice) return;
    document.title = 'PRACTICE • Lifelong LIMS';
    const notice = document.createElement('div');
    notice.textContent = 'PRACTICE ONLY • Fictional patients only • No WhatsApp or analyzer • Login details in launcher';
    notice.style.cssText = 'position:fixed;bottom:0;left:50%;transform:translateX(-50%);pointer-events:none;background:#862806;color:white;font:600 11px system-ui;padding:3px 10px;z-index:99999;border-radius:5px 5px 0 0';
    document.body.append(notice);
  }).catch(() => {});
}
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
