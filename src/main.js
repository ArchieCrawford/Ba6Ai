import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { html } from './ui/html.js';
import { LandingPage } from './pages/LandingPage.js';
import { CryptoPage } from './pages/CryptoPage.js';

function normalizePath(pathname) {
  const trimmed = pathname.replace(/\/+$/, '');
  return trimmed || '/';
}

function App() {
  const [path, setPath] = useState(() => normalizePath(window.location.pathname));

  useEffect(() => {
    const onPop = () => setPath(normalizePath(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    const onClick = (event) => {
      const anchor = event.target.closest('a');
      if (!anchor) return;
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (anchor.target && anchor.target !== '_self') return;

      const href = anchor.getAttribute('href');
      if (!href || href.startsWith('mailto:') || href.startsWith('http')) return;

      const url = new URL(href, window.location.origin);
      if (url.origin !== window.location.origin) return;

      const nextPath = normalizePath(url.pathname);
      const currentPath = normalizePath(window.location.pathname);

      if (nextPath === currentPath && url.hash) return;

      event.preventDefault();
      window.history.pushState({}, '', `${url.pathname}${url.search}${url.hash}`);
      setPath(nextPath);

      if (url.hash) {
        requestAnimationFrame(() => {
          document.querySelector(url.hash)?.scrollIntoView();
        });
      } else {
        window.scrollTo(0, 0);
      }
    };

    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);

  useEffect(() => {
    if (path === '/' && window.location.hash) {
      document.querySelector(window.location.hash)?.scrollIntoView();
    }
  }, [path]);

  if (path === '/crypto') return html`<${CryptoPage} />`;
  return html`<${LandingPage} />`;
}

const container = document.getElementById('root');
createRoot(container).render(html`<${App} />`);
