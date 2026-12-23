# BA6 AI

Private intelligence layer for Apple devices.

This repo has two things in it:

- **`/ios`** — the native iOS app. SwiftUI + Liquid Glass, MLX on-device
  inference, Secure Enclave identity, local SQLite memory, Metal +
  AVFoundation video pipeline. This is the product.
- **`/` (root)** — a minimal informational landing page (this file
  and `index.html`, `src/`). React via import maps, Tailwind,
  zero backend. Points people at the iOS waitlist.
- **`/archive/web-v1`** — the original Supabase + Venice + Stripe +
  Farcaster web app, preserved for reference. No longer built or
  deployed.

## iOS app

See `/ios/README.md` for build + run instructions.

## Landing site

### Local

```bash
npm install
npm run build:css
npx serve .
```

Open <http://localhost:3000> and you should see the BA6 marketing page.
The Crypto table lives at <http://localhost:3000/crypto>. Use a static
server with SPA fallback so a refresh on `/crypto` still serves `index.html`
(Netlify already does this via `_redirects`).

### Deploy (Netlify)

- Build command: `npm run build:css`
- Publish directory: `.`
- No environment variables required.
- `archive/` and `ios/` are blocked from public access by `_redirects`.

### Crypto dataset (weekly)

The `/crypto` page reads `src/data/coinbase_tokens.json`. To refresh it:

1. Replace `src/data/coinbase_tokens.csv` with the new Coinbase spot export.
2. Run:

```bash
node scripts/import_coinbase_csv.mjs --updated-at YYYY-MM-DD
```

Or, if the new CSV is elsewhere:

```bash
node scripts/import_coinbase_csv.mjs path/to/coinbase_tokens_supply_unlocks.csv --updated-at YYYY-MM-DD
```

The importer validates columns, writes JSON metadata (`updated_at`, token
counts, combined market cap), and keeps the CSV in `src/data/` as the
source of truth.

### Waitlist

The form in the hero submits via `mailto:` for now. Swap it for Formspree,
ConvertKit, or a Netlify native form when you're ready to collect emails
at scale.
