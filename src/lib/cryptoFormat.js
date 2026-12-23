export const UNLOCK_STATUSES = [
  'Upcoming unlock',
  'Continuous emissions',
  'Fully unlocked',
  'No scheduled unlock tracked'
];

export const MARKET_CAP_PRESETS = [
  { id: 'all', label: 'All', min: '', max: '' },
  { id: 'gt10b', label: '>$10B', min: '10000000000', max: '' },
  { id: '1b10b', label: '$1B–$10B', min: '1000000000', max: '10000000000' },
  { id: '100m1b', label: '$100M–$1B', min: '100000000', max: '1000000000' },
  { id: 'lt100m', label: '<$100M', min: '', max: '100000000' }
];

export const EMPTY_FILTERS = {
  query: '',
  unlockStatuses: [],
  upcomingOnly: false,
  unlockFrom: '',
  unlockTo: '',
  marketCapMin: '',
  marketCapMax: '',
  marketCapPreset: 'all',
  priceMin: '',
  priceMax: '',
  pctMin: '',
  pctMax: '',
  circulatingMin: '',
  circulatingMax: '',
  totalMin: '',
  totalMax: '',
  maxSupplyMode: 'all',
  maxSupplyMin: '',
  maxSupplyMax: '',
  nextUnlockUsdMin: '',
  nextUnlockPctMin: ''
};

export function parseBound(value) {
  if (value === '' || value == null) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function formatUsd(value, { compact = true } = {}) {
  if (value == null || !Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  if (compact) {
    if (abs >= 1e12) return `$${(value / 1e12).toFixed(2)}T`;
    if (abs >= 1e9) return `$${(value / 1e9).toFixed(1)}B`;
    if (abs >= 1e6) return `$${(value / 1e6).toFixed(1)}M`;
    if (abs >= 1e3) return `$${(value / 1e3).toFixed(1)}K`;
  }
  if (abs >= 1) return `$${value.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  if (abs >= 0.01) return `$${value.toFixed(4)}`;
  if (abs === 0) return '$0';
  return `$${value.toPrecision(3)}`;
}

export function formatPrice(value) {
  if (value == null || !Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  if (abs >= 1000) return `$${value.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  if (abs >= 1) return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
  if (abs >= 0.01) return `$${value.toFixed(4)}`;
  if (abs === 0) return '$0';
  return `$${value.toPrecision(4)}`;
}

export function formatSupply(value) {
  if (value == null || !Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  if (abs >= 1e12) return `${(value / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${(value / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${(value / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${(value / 1e3).toFixed(1)}K`;
  if (abs >= 1) return value.toLocaleString('en-US', { maximumFractionDigits: 2 });
  return value.toPrecision(3);
}

export function formatPct(value) {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${value.toFixed(1)}%`;
}

export function formatDate(value) {
  if (!value) return '—';
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

export function compareNullable(a, b, dir) {
  const aMissing = a == null || a === '';
  const bMissing = b == null || b === '';
  if (aMissing && bMissing) return 0;
  if (aMissing) return 1;
  if (bMissing) return -1;
  if (typeof a === 'string' || typeof b === 'string') {
    return String(a).localeCompare(String(b), 'en', { sensitivity: 'base' }) * dir;
  }
  if (a === b) return 0;
  return (a < b ? -1 : 1) * dir;
}

function inRange(value, min, max) {
  if (min == null && max == null) return true;
  if (value == null) return false;
  if (min != null && value < min) return false;
  if (max != null && value > max) return false;
  return true;
}

export function tokenMatches(token, filters) {
  const q = filters.query.trim().toLowerCase();
  if (q) {
    const hay = `${token.symbol || ''} ${token.name || ''} ${token.coinbase_pairs || ''}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }

  if (filters.unlockStatuses.length && !filters.unlockStatuses.includes(token.unlock_status)) {
    return false;
  }

  if (filters.upcomingOnly && !token.has_upcoming_unlock) return false;

  if (filters.unlockFrom || filters.unlockTo) {
    if (!token.next_unlock_date) return false;
    if (filters.unlockFrom && token.next_unlock_date < filters.unlockFrom) return false;
    if (filters.unlockTo && token.next_unlock_date > filters.unlockTo) return false;
  }

  if (!inRange(token.market_cap_usd, parseBound(filters.marketCapMin), parseBound(filters.marketCapMax))) return false;
  if (!inRange(token.price_usd, parseBound(filters.priceMin), parseBound(filters.priceMax))) return false;
  if (!inRange(token.pct_circulating, parseBound(filters.pctMin), parseBound(filters.pctMax))) return false;
  if (!inRange(token.circulating_supply, parseBound(filters.circulatingMin), parseBound(filters.circulatingMax))) return false;
  if (!inRange(token.total_supply, parseBound(filters.totalMin), parseBound(filters.totalMax))) return false;

  if (filters.maxSupplyMode === 'capped' && !token.max_supply_capped) return false;
  if (filters.maxSupplyMode === 'uncapped' && token.max_supply_capped) return false;
  if (!inRange(token.max_supply, parseBound(filters.maxSupplyMin), parseBound(filters.maxSupplyMax))) return false;

  const usdMin = parseBound(filters.nextUnlockUsdMin);
  if (usdMin != null && (token.next_unlock_usd == null || token.next_unlock_usd < usdMin)) return false;

  const pctMin = parseBound(filters.nextUnlockPctMin);
  if (pctMin != null && (token.next_unlock_pct_of_circulating == null || token.next_unlock_pct_of_circulating < pctMin)) return false;

  return true;
}

export function sortTokens(tokens, sortKey, sortDir) {
  const dir = sortDir === 'desc' ? -1 : 1;
  const copy = tokens.slice();
  copy.sort((a, b) => {
    if (sortKey === 'symbol') {
      const bySymbol = compareNullable(a.symbol, b.symbol, dir);
      if (bySymbol) return bySymbol;
      return compareNullable(a.name, b.name, dir);
    }
    return compareNullable(a[sortKey], b[sortKey], dir);
  });
  return copy;
}

export function summarize(tokens) {
  const upcoming = tokens.filter((t) => t.has_upcoming_unlock && t.next_unlock_date);
  upcoming.sort((a, b) => a.next_unlock_date.localeCompare(b.next_unlock_date) || (a.rank_by_market_cap ?? 1e9) - (b.rank_by_market_cap ?? 1e9));
  return {
    total: tokens.length,
    combinedMarketCap: tokens.reduce((sum, t) => sum + (t.market_cap_usd || 0), 0),
    upcomingCount: tokens.filter((t) => t.has_upcoming_unlock).length,
    nextUnlock: upcoming[0] || null
  };
}

export function filtersAreActive(filters) {
  return JSON.stringify(filters) !== JSON.stringify(EMPTY_FILTERS);
}
