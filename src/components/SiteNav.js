import React from 'react';
import { html } from '../ui/html.js';
import { ASSETS } from '../assets/index.js';

export const SiteNav = ({ current = 'home' }) => {
  const onCrypto = current === 'crypto';
  const sectionHref = (hash) => (onCrypto ? `/${hash}` : hash);

  return html`
    <nav className="border-b border-white/5 px-4 md:px-6 py-3 md:py-4 flex justify-between items-center backdrop-blur-md sticky top-0 z-50 bg-black/80">
      <a href="/" className="flex items-center gap-2 font-bold text-xl tracking-tight">
        <img src=${ASSETS.mascot} alt="BA6 AI" className="w-8 h-8 rounded-lg" />
        BA6 AI
      </a>
      <div className="flex items-center gap-3 md:gap-6">
        <a href=${sectionHref('#how')} className="hidden md:inline text-sm text-neutral-400 hover:text-white transition">How it works</a>
        <a href=${sectionHref('#features')} className="hidden md:inline text-sm text-neutral-400 hover:text-white transition">Features</a>
        <a href=${sectionHref('#pricing')} className="hidden md:inline text-sm text-neutral-400 hover:text-white transition">Pricing</a>
        <a
          href="/crypto"
          className=${`text-sm transition ${onCrypto ? 'text-white font-semibold' : 'text-neutral-400 hover:text-white'}`}
        >
          Crypto
        </a>
        <a href=${sectionHref('#waitlist')} className="bg-white text-black px-4 py-1.5 rounded-full text-sm font-semibold hover:bg-neutral-200 transition">Join waitlist</a>
      </div>
    </nav>
  `;
};
