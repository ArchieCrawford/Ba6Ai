import React, { useEffect, useMemo, useState } from 'react';
import { html } from '../ui/html.js';
import { SiteNav } from '../components/SiteNav.js';
import { SiteFooter } from '../components/SiteFooter.js';
import { ArrowDown, ArrowUp, ArrowUpDown, Search } from 'lucide-react';
import {
  EMPTY_FILTERS,
  MARKET_CAP_PRESETS,
  UNLOCK_STATUSES,
  filtersAreActive,
  formatDate,
  formatPct,
  formatPrice,
  formatSupply,
  formatUsd,
  sortTokens,
  summarize,
  tokenMatches
} from '../lib/cryptoFormat.js';

const DATA_URL = '/src/data/coinbase_tokens.json';
const PAGE_SIZES = [50, 100, 'all'];

const SORT_COLUMNS = [
  { key: 'rank_by_market_cap', label: 'Rank', align: 'left' },
  { key: 'symbol', label: 'Token', align: 'left', sticky: true },
  { key: 'price_usd', label: 'Price', align: 'right' },
  { key: 'market_cap_usd', label: 'Market cap', align: 'right' },
  { key: 'circulating_supply', label: 'Circulating', align: 'right' },
  { key: 'total_supply', label: 'Total supply', align: 'right' },
  { key: 'max_supply', label: 'Max supply', align: 'right' },
  { key: 'pct_circulating', label: '% circ.', align: 'right' },
  { key: 'unlock_status', label: 'Unlock status', align: 'left' },
  { key: 'next_unlock_date', label: 'Next unlock', align: 'left' },
  { key: 'next_unlock_usd', label: 'Unlock USD', align: 'right' }
];

const inputClass = 'w-full px-3 py-2 rounded-xl bg-neutral-950 border border-white/10 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-white/30';
const chipClass = (active) =>
  `px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
    active ? 'bg-white text-black border-white' : 'border-white/10 text-neutral-300 hover:border-white/30 hover:text-white'
  }`;

const Field = ({ label, children }) => html`
  <label className="block">
    <span className="block text-[10px] font-bold tracking-widest uppercase text-neutral-500 mb-1.5">${label}</span>
    ${children}
  </label>
`;

const Kpi = ({ label, value, hint }) => html`
  <div className="p-4 md:p-5 rounded-2xl border border-white/10 bg-neutral-950">
    <p className="text-[10px] font-bold tracking-widest uppercase text-neutral-500 mb-2">${label}</p>
    <p className="text-xl md:text-2xl font-bold tracking-tight">${value}</p>
    ${hint ? html`<p className="text-xs text-neutral-500 mt-1">${hint}</p>` : null}
  </div>
`;

const SortIcon = ({ active, dir }) => {
  if (!active) return html`<${ArrowUpDown} size=${12} className="opacity-40" />`;
  return dir === 'asc'
    ? html`<${ArrowUp} size=${12} />`
    : html`<${ArrowDown} size=${12} />`;
};

function unlockTooltip(token) {
  const parts = [
    token.unlock_status,
    token.next_unlock_datetime_et,
    token.next_unlock_type,
    token.next_unlock_allocations,
    token.unlock_source,
    token.notes
  ].filter(Boolean);
  return parts.join(' · ');
}

export const CryptoPage = () => {
  const [dataset, setDataset] = useState(null);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [sortKey, setSortKey] = useState('rank_by_market_cap');
  const [sortDir, setSortDir] = useState('asc');
  const [pageSize, setPageSize] = useState(50);
  const [page, setPage] = useState(1);

  useEffect(() => {
    document.title = 'Crypto · Coinbase spot tokens — BA6 AI';
    return () => {
      document.title = 'BA6 AI — Private intelligence for Apple devices';
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch(DATA_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`Could not load token data (${res.status})`);
        return res.json();
      })
      .then((json) => {
        if (!cancelled) setDataset(json);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Could not load token data');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const tokens = dataset?.tokens || [];

  const filtered = useMemo(
    () => tokens.filter((token) => tokenMatches(token, filters)),
    [tokens, filters]
  );

  const sorted = useMemo(
    () => sortTokens(filtered, sortKey, sortDir),
    [filtered, sortKey, sortDir]
  );

  const kpis = useMemo(() => summarize(filtered), [filtered]);

  const pageCount = pageSize === 'all' ? 1 : Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const visible = pageSize === 'all'
    ? sorted
    : sorted.slice((safePage - 1) * pageSize, safePage * pageSize);

  const updateFilter = (patch) => {
    setFilters((prev) => ({ ...prev, ...patch }));
    setPage(1);
  };

  const toggleStatus = (status) => {
    setFilters((prev) => {
      const has = prev.unlockStatuses.includes(status);
      return {
        ...prev,
        unlockStatuses: has
          ? prev.unlockStatuses.filter((s) => s !== status)
          : [...prev.unlockStatuses, status]
      };
    });
    setPage(1);
  };

  const applyPreset = (preset) => {
    updateFilter({
      marketCapPreset: preset.id,
      marketCapMin: preset.min,
      marketCapMax: preset.max
    });
  };

  const onSort = (key) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'rank_by_market_cap' || key === 'symbol' || key === 'unlock_status' || key === 'next_unlock_date' ? 'asc' : 'desc');
    }
  };

  const resetFilters = () => {
    setFilters(EMPTY_FILTERS);
    setSortKey('rank_by_market_cap');
    setSortDir('asc');
    setPage(1);
  };

  const totalCount = dataset?.token_count || tokens.length || 403;
  const nextUnlock = kpis.nextUnlock;

  return html`
    <div className="min-h-[100dvh] bg-black text-white selection:bg-white selection:text-black">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:bg-white focus:text-black focus:px-4 focus:py-2 focus:rounded-lg">
        Skip to content
      </a>
      <${SiteNav} current="crypto" />

      <main id="main" className="px-4 md:px-6 py-8 md:py-12">
        <div className="max-w-[1400px] mx-auto">
          <div className="max-w-3xl mb-8">
            <p className="text-xs font-bold tracking-widest uppercase text-neutral-500 mb-3">Crypto</p>
            <h1 className="text-3xl md:text-5xl font-bold tracking-tighter mb-4">Coinbase spot tokens.</h1>
            <p className="text-neutral-400 text-base md:text-lg font-light leading-relaxed">
              Live Coinbase spot listings with supply, circulating percentage, and tracked unlocks.
              Last updated ${dataset ? formatDate(dataset.updated_at) : '—'}.
            </p>
          </div>

          ${error ? html`
            <div className="p-4 rounded-2xl border border-white/10 bg-neutral-950 text-sm text-neutral-300 mb-6">${error}</div>
          ` : null}

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 md:gap-4 mb-8">
            <${Kpi} label="Total tokens" value=${dataset ? String(kpis.total) : '—'} hint=${dataset ? `of ${totalCount} listed` : 'Loading'} />
            <${Kpi} label="Combined market cap" value=${dataset ? formatUsd(kpis.combinedMarketCap) : '—'} hint="Filtered set" />
            <${Kpi} label="Upcoming unlocks" value=${dataset ? String(kpis.upcomingCount) : '—'} hint="Tracked next unlocks" />
            <${Kpi}
              label="Next upcoming unlock"
              value=${nextUnlock ? nextUnlock.symbol : '—'}
              hint=${nextUnlock ? `${formatDate(nextUnlock.next_unlock_date)} · ${formatUsd(nextUnlock.next_unlock_usd)}` : 'None in current filter'}
            />
            <${Kpi} label="Last updated" value=${dataset ? formatDate(dataset.updated_at) : '—'} hint="Weekly CSV refresh" />
          </div>

          <section className="p-4 md:p-6 rounded-2xl border border-white/10 bg-neutral-950 mb-6">
            <div className="flex flex-col md:flex-row md:items-end gap-3 mb-5">
              <div className="flex-1">
                <${Field} label="Search">
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500">
                      <${Search} size=${14} />
                    </span>
                    <input
                      type="search"
                      value=${filters.query}
                      onInput=${(e) => updateFilter({ query: e.target.value })}
                      placeholder="Symbol, name, or Coinbase pair"
                      className=${`${inputClass} pl-9`}
                    />
                  </div>
                <//>
              </div>
              <button
                type="button"
                onClick=${resetFilters}
                className="px-4 py-2 rounded-xl border border-white/10 text-sm font-semibold hover:bg-white/5 transition"
              >
                Reset filters
              </button>
            </div>

            <div className="mb-5">
              <p className="text-[10px] font-bold tracking-widest uppercase text-neutral-500 mb-2">Unlock status</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className=${chipClass(filters.unlockStatuses.length === 0)} onClick=${() => updateFilter({ unlockStatuses: [] })}>All</button>
                ${UNLOCK_STATUSES.map((status) => html`
                  <button
                    key=${status}
                    type="button"
                    className=${chipClass(filters.unlockStatuses.includes(status))}
                    onClick=${() => toggleStatus(status)}
                  >
                    ${status}
                  </button>
                `)}
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-4 mb-5">
              <div>
                <p className="text-[10px] font-bold tracking-widest uppercase text-neutral-500 mb-2">Upcoming unlocks</p>
                <button
                  type="button"
                  className=${chipClass(filters.upcomingOnly)}
                  onClick=${() => updateFilter({ upcomingOnly: !filters.upcomingOnly })}
                >
                  Has upcoming unlock
                </button>
              </div>
              <div>
                <p className="text-[10px] font-bold tracking-widest uppercase text-neutral-500 mb-2">Market cap</p>
                <div className="flex flex-wrap gap-2">
                  ${MARKET_CAP_PRESETS.map((preset) => html`
                    <button
                      key=${preset.id}
                      type="button"
                      className=${chipClass(filters.marketCapPreset === preset.id)}
                      onClick=${() => applyPreset(preset)}
                    >
                      ${preset.label}
                    </button>
                  `)}
                </div>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <${Field} label="Market cap min">
                <input type="number" min="0" value=${filters.marketCapMin} onInput=${(e) => updateFilter({ marketCapMin: e.target.value, marketCapPreset: 'custom' })} placeholder="USD" className=${inputClass} />
              <//>
              <${Field} label="Market cap max">
                <input type="number" min="0" value=${filters.marketCapMax} onInput=${(e) => updateFilter({ marketCapMax: e.target.value, marketCapPreset: 'custom' })} placeholder="USD" className=${inputClass} />
              <//>
              <${Field} label="Price min">
                <input type="number" min="0" step="any" value=${filters.priceMin} onInput=${(e) => updateFilter({ priceMin: e.target.value })} placeholder="USD" className=${inputClass} />
              <//>
              <${Field} label="Price max">
                <input type="number" min="0" step="any" value=${filters.priceMax} onInput=${(e) => updateFilter({ priceMax: e.target.value })} placeholder="USD" className=${inputClass} />
              <//>
              <${Field} label="% circulating min">
                <input type="number" min="0" step="any" value=${filters.pctMin} onInput=${(e) => updateFilter({ pctMin: e.target.value })} placeholder="0" className=${inputClass} />
              <//>
              <${Field} label="% circulating max">
                <input type="number" min="0" step="any" value=${filters.pctMax} onInput=${(e) => updateFilter({ pctMax: e.target.value })} placeholder="100" className=${inputClass} />
              <//>
              <${Field} label="Unlock from">
                <input type="date" value=${filters.unlockFrom} onInput=${(e) => updateFilter({ unlockFrom: e.target.value })} className=${inputClass} />
              <//>
              <${Field} label="Unlock to">
                <input type="date" value=${filters.unlockTo} onInput=${(e) => updateFilter({ unlockTo: e.target.value })} className=${inputClass} />
              <//>
              <${Field} label="Circulating min">
                <input type="number" min="0" step="any" value=${filters.circulatingMin} onInput=${(e) => updateFilter({ circulatingMin: e.target.value })} placeholder="Tokens" className=${inputClass} />
              <//>
              <${Field} label="Circulating max">
                <input type="number" min="0" step="any" value=${filters.circulatingMax} onInput=${(e) => updateFilter({ circulatingMax: e.target.value })} placeholder="Tokens" className=${inputClass} />
              <//>
              <${Field} label="Total supply min">
                <input type="number" min="0" step="any" value=${filters.totalMin} onInput=${(e) => updateFilter({ totalMin: e.target.value })} placeholder="Tokens" className=${inputClass} />
              <//>
              <${Field} label="Total supply max">
                <input type="number" min="0" step="any" value=${filters.totalMax} onInput=${(e) => updateFilter({ totalMax: e.target.value })} placeholder="Tokens" className=${inputClass} />
              <//>
              <${Field} label="Max supply">
                <select value=${filters.maxSupplyMode} onChange=${(e) => updateFilter({ maxSupplyMode: e.target.value })} className=${inputClass}>
                  <option value="all">All</option>
                  <option value="capped">Capped</option>
                  <option value="uncapped">Uncapped</option>
                </select>
              <//>
              <${Field} label="Max supply min">
                <input type="number" min="0" step="any" value=${filters.maxSupplyMin} onInput=${(e) => updateFilter({ maxSupplyMin: e.target.value })} placeholder="Tokens" className=${inputClass} />
              <//>
              <${Field} label="Max supply max">
                <input type="number" min="0" step="any" value=${filters.maxSupplyMax} onInput=${(e) => updateFilter({ maxSupplyMax: e.target.value })} placeholder="Tokens" className=${inputClass} />
              <//>
              <${Field} label="Next unlock USD min">
                <input type="number" min="0" step="any" value=${filters.nextUnlockUsdMin} onInput=${(e) => updateFilter({ nextUnlockUsdMin: e.target.value })} placeholder="USD" className=${inputClass} />
              <//>
              <${Field} label="Next unlock % circ. min">
                <input type="number" min="0" step="any" value=${filters.nextUnlockPctMin} onInput=${(e) => updateFilter({ nextUnlockPctMin: e.target.value })} placeholder="Percent" className=${inputClass} />
              <//>
            </div>
          </section>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
            <p className="text-sm text-neutral-400">
              Showing ${dataset ? sorted.length : 0} of ${totalCount} tokens
              ${filtersAreActive(filters) ? html`<span className="text-neutral-500"> · filters applied</span>` : null}
            </p>
            <div className="flex items-center gap-2">
              <span className="text-xs text-neutral-500">Rows</span>
              ${PAGE_SIZES.map((size) => html`
                <button
                  key=${String(size)}
                  type="button"
                  className=${chipClass(pageSize === size)}
                  onClick=${() => { setPageSize(size); setPage(1); }}
                >
                  ${size === 'all' ? 'All' : size}
                </button>
              `)}
            </div>
          </div>

          <div className="crypto-table-wrap rounded-2xl border border-white/10">
            <table className="crypto-table w-full text-sm">
              <thead>
                <tr>
                  ${SORT_COLUMNS.map((col) => html`
                    <th
                      key=${col.key}
                      className=${`${col.sticky ? 'sticky-col' : ''} ${col.align === 'right' ? 'text-right' : 'text-left'} cursor-pointer`}
                      onClick=${() => onSort(col.key)}
                    >
                      <button
                        type="button"
                        onClick=${(e) => { e.stopPropagation(); onSort(col.key); }}
                        className=${`inline-flex items-center gap-1.5 w-full text-[10px] font-bold tracking-widest uppercase ${col.align === 'right' ? 'justify-end' : 'justify-start'} ${sortKey === col.key ? 'text-white' : 'text-neutral-500 hover:text-white'}`}
                      >
                        ${col.label}
                        <${SortIcon} active=${sortKey === col.key} dir=${sortDir} />
                      </button>
                    </th>
                  `)}
                </tr>
              </thead>
              <tbody>
                ${!dataset && !error ? html`
                  <tr><td colSpan="11" className="px-4 py-10 text-center text-neutral-500">Loading tokens…</td></tr>
                ` : null}
                ${dataset && visible.length === 0 ? html`
                  <tr><td colSpan="11" className="px-4 py-10 text-center text-neutral-500">No tokens match these filters.</td></tr>
                ` : null}
                ${visible.map((token) => html`
                  <tr key=${token.symbol} className="border-t border-white/5 hover:bg-white/5">
                    <td className="text-neutral-400 tabular-nums">${token.rank_by_market_cap ?? '—'}</td>
                    <td className="sticky-col">
                      <div className="font-semibold tracking-tight">${token.symbol}</div>
                      <div className="text-xs text-neutral-500 truncate max-w-[160px]" title=${token.name}>${token.name}</div>
                    </td>
                    <td className="text-right tabular-nums">${formatPrice(token.price_usd)}</td>
                    <td className="text-right tabular-nums" title=${token.market_cap_usd != null ? `$${token.market_cap_usd.toLocaleString('en-US')}` : ''}>${formatUsd(token.market_cap_usd)}</td>
                    <td className="text-right tabular-nums" title=${token.circulating_supply != null ? token.circulating_supply.toLocaleString('en-US') : ''}>${formatSupply(token.circulating_supply)}</td>
                    <td className="text-right tabular-nums" title=${token.total_supply != null ? token.total_supply.toLocaleString('en-US') : ''}>${formatSupply(token.total_supply)}</td>
                    <td className="text-right tabular-nums" title=${token.max_supply != null ? token.max_supply.toLocaleString('en-US') : 'Uncapped'}>${token.max_supply_capped ? formatSupply(token.max_supply) : '∞'}</td>
                    <td className="text-right tabular-nums" title=${token.pct_circulating_basis ? `Basis: ${token.pct_circulating_basis}` : ''}>${formatPct(token.pct_circulating)}</td>
                    <td>
                      <span className="inline-flex px-2 py-0.5 rounded-full border border-white/10 text-xs text-neutral-300" title=${unlockTooltip(token)}>
                        ${token.unlock_status || '—'}
                      </span>
                    </td>
                    <td title=${unlockTooltip(token)}>
                      <div>${formatDate(token.next_unlock_date)}</div>
                      ${token.next_unlock_pct_of_circulating != null ? html`
                        <div className="text-xs text-neutral-500">${formatPct(token.next_unlock_pct_of_circulating)} of circ.</div>
                      ` : null}
                    </td>
                    <td className="text-right tabular-nums" title=${token.next_unlock_allocations || ''}>${formatUsd(token.next_unlock_usd)}</td>
                  </tr>
                `)}
              </tbody>
            </table>
          </div>

          ${pageSize !== 'all' && sorted.length > pageSize ? html`
            <div className="flex items-center justify-between mt-4">
              <button
                type="button"
                disabled=${safePage <= 1}
                onClick=${() => setPage((p) => Math.max(1, p - 1))}
                className="px-4 py-2 rounded-xl border border-white/10 text-sm font-semibold hover:bg-white/5 transition disabled:opacity-40"
              >
                Previous
              </button>
              <p className="text-sm text-neutral-400">Page ${safePage} of ${pageCount}</p>
              <button
                type="button"
                disabled=${safePage >= pageCount}
                onClick=${() => setPage((p) => Math.min(pageCount, p + 1))}
                className="px-4 py-2 rounded-xl border border-white/10 text-sm font-semibold hover:bg-white/5 transition disabled:opacity-40"
              >
                Next
              </button>
            </div>
          ` : null}

          <p className="text-xs text-neutral-500 mt-6 leading-relaxed">
            Market data from CoinGecko and Coinbase Exchange. Unlock schedules from DeFiLlama where tracked.
            Hover a status or unlock cell for source notes. Weekly updates: replace
            <span className="text-neutral-400"> src/data/coinbase_tokens.csv </span>
            and run
            <span className="text-neutral-400"> node scripts/import_coinbase_csv.mjs --updated-at YYYY-MM-DD</span>.
          </p>
        </div>
      </main>

      <${SiteFooter} />
    </div>
  `;
};
