#!/usr/bin/env node
/**
 * Convert a Coinbase spot tokens CSV into the static JSON the /crypto page loads.
 *
 * Usage:
 *   node scripts/import_coinbase_csv.mjs
 *   node scripts/import_coinbase_csv.mjs path/to/updated.csv
 *   node scripts/import_coinbase_csv.mjs path/to/updated.csv --updated-at 2026-12-29
 *
 * Defaults:
 *   input  src/data/coinbase_tokens.csv
 *   output src/data/coinbase_tokens.json
 */

import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_INPUT = resolve(ROOT, 'src/data/coinbase_tokens.csv');
const DEFAULT_OUTPUT = resolve(ROOT, 'src/data/coinbase_tokens.json');

const REQUIRED_COLUMNS = [
  'rank_by_market_cap',
  'symbol',
  'name',
  'price_usd',
  'market_cap_usd',
  'circulating_supply',
  'total_supply',
  'max_supply',
  'pct_circulating',
  'pct_circulating_basis',
  'unlock_status',
  'next_unlock_date',
  'next_unlock_datetime_et',
  'next_unlock_type',
  'next_unlock_amount',
  'next_unlock_usd',
  'next_unlock_pct_of_circulating',
  'next_unlock_allocations',
  'unlock_source',
  'market_data_source',
  'price_source',
  'coingecko_id',
  'coinbase_pairs',
  'notes'
];

const NUMBER_FIELDS = new Set([
  'rank_by_market_cap',
  'price_usd',
  'market_cap_usd',
  'circulating_supply',
  'total_supply',
  'max_supply',
  'pct_circulating',
  'next_unlock_amount',
  'next_unlock_usd',
  'next_unlock_pct_of_circulating'
]);

function parseArgs(argv) {
  const args = { input: DEFAULT_INPUT, output: DEFAULT_OUTPUT, updatedAt: null };
  const positional = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--updated-at') {
      args.updatedAt = argv[i + 1];
      i += 1;
    } else if (arg === '--output') {
      args.output = resolve(argv[i + 1]);
      i += 1;
    } else if (arg === '--help' || arg === '-h') {
      args.help = true;
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown flag: ${arg}`);
    } else {
      positional.push(arg);
    }
  }
  if (positional[0]) args.input = resolve(positional[0]);
  return args;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  const pushField = () => {
    row.push(field);
    field = '';
  };
  const pushRow = () => {
    if (row.length === 1 && row[0] === '') {
      row = [];
      return;
    }
    rows.push(row);
    row = [];
  };

  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      pushField();
    } else if (ch === '\n') {
      pushField();
      pushRow();
    } else if (ch === '\r') {
      // ignore CR; LF handles the row break
    } else {
      field += ch;
    }
  }
  if (inQuotes) throw new Error('CSV ended inside a quoted field');
  if (field.length || row.length) {
    pushField();
    pushRow();
  }
  return rows;
}

function toNumber(value, column, line) {
  if (value === '' || value == null) return null;
  const n = Number(value);
  if (!Number.isFinite(n)) {
    throw new Error(`Invalid number in ${column} on data row ${line}: ${value}`);
  }
  return n;
}

function emptyToNull(value) {
  return value === '' || value == null ? null : value;
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(`Usage: node scripts/import_coinbase_csv.mjs [csv] [--updated-at YYYY-MM-DD] [--output path]`);
    return;
  }

  const csvText = readFileSync(args.input, 'utf8');
  const table = parseCsv(csvText);
  if (table.length < 2) throw new Error('CSV has no data rows');

  const headers = table[0].map((h) => h.trim());
  for (const col of REQUIRED_COLUMNS) {
    if (!headers.includes(col)) {
      throw new Error(`CSV is missing required column: ${col}`);
    }
  }

  const tokens = table.slice(1).map((cells, idx) => {
    const raw = {};
    headers.forEach((header, i) => {
      raw[header] = cells[i] == null ? '' : String(cells[i]).trim();
    });
    if (!raw.symbol) {
      throw new Error(`Row ${idx + 2} is missing a symbol`);
    }

    const token = {};
    for (const col of REQUIRED_COLUMNS) {
      token[col] = NUMBER_FIELDS.has(col)
        ? toNumber(raw[col], col, idx + 2)
        : emptyToNull(raw[col]);
    }
    token.has_upcoming_unlock = Boolean(token.next_unlock_date) || token.unlock_status === 'Upcoming unlock';
    token.max_supply_capped = token.max_supply != null;
    return token;
  });

  const symbols = new Set();
  for (const token of tokens) {
    if (symbols.has(token.symbol)) {
      throw new Error(`Duplicate symbol in CSV: ${token.symbol}`);
    }
    symbols.add(token.symbol);
  }

  const upcoming = tokens.filter((t) => t.has_upcoming_unlock);
  const dated = upcoming
    .filter((t) => t.next_unlock_date)
    .sort((a, b) => a.next_unlock_date.localeCompare(b.next_unlock_date) || (a.rank_by_market_cap ?? 1e9) - (b.rank_by_market_cap ?? 1e9));

  const combinedMarketCap = tokens.reduce((sum, t) => sum + (t.market_cap_usd || 0), 0);
  const unlockStatuses = [...new Set(tokens.map((t) => t.unlock_status).filter(Boolean))].sort();

  const payload = {
    updated_at: args.updatedAt || todayIso(),
    token_count: tokens.length,
    upcoming_unlock_count: upcoming.length,
    combined_market_cap_usd: combinedMarketCap,
    next_upcoming_unlock: dated[0]
      ? {
          symbol: dated[0].symbol,
          name: dated[0].name,
          date: dated[0].next_unlock_date,
          datetime_et: dated[0].next_unlock_datetime_et,
          usd: dated[0].next_unlock_usd
        }
      : null,
    unlock_statuses: unlockStatuses,
    source_file: 'src/data/coinbase_tokens.csv',
    tokens
  };

  mkdirSync(dirname(args.output), { recursive: true });
  writeFileSync(args.output, `${JSON.stringify(payload)}\n`);

  if (resolve(args.input) !== DEFAULT_INPUT) {
    mkdirSync(dirname(DEFAULT_INPUT), { recursive: true });
    copyFileSync(args.input, DEFAULT_INPUT);
  }

  console.log(`Wrote ${tokens.length} tokens to ${args.output}`);
  console.log(`updated_at=${payload.updated_at} upcoming=${payload.upcoming_unlock_count} market_cap=${Math.round(combinedMarketCap)}`);
}

try {
  main();
} catch (err) {
  console.error(err.message || err);
  process.exit(1);
}
