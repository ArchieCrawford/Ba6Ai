import React from 'react';
import { html } from '../ui/html.js';

export const SiteFooter = () => html`
  <footer className="px-4 md:px-6 py-10 border-t border-white/5 text-xs text-neutral-500">
    <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
      <div>© ${new Date().getFullYear()} BA6 AI. Private intelligence layer for Apple devices.</div>
      <div className="flex gap-5">
        <a href="/crypto" className="hover:text-white transition">Crypto</a>
        <a href="mailto:hello@ba6ai.com" className="hover:text-white transition">Contact</a>
      </div>
    </div>
  </footer>
`;
