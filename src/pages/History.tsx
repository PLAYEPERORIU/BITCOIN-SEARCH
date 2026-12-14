import { Check, Database, Download, Globe2, Info, ShieldCheck } from 'lucide-react';
import { PriceChart } from '../components/PriceChart';
import { formatCompactUsd, formatNumber, formatPercent, formatUsd, downloadCsv } from '../lib/format';
import type { AgentState, ChartRange, MarketHistory } from '../types';

export function HistoryPage({ state, history, range, onRangeChange, loading, error, onRetry }: {
  state: AgentState;
  history: MarketHistory | null;
  range: ChartRange;
  onRangeChange: (range: ChartRange) => void;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  const quote = state.quote;
  const exportHistory = () => {
    if (!history) return;
    downloadCsv(`bitcoin-search-btc-${range.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Timestamp (UTC)', 'BTC Price (USD)', 'Source', 'Demo'],
      ...history.points.map((point) => [new Date(point.timestamp).toISOString(), point.price, history.source, history.isDemo ? 'YES' : 'NO']),
    ]);
  };
  const stats = [
    { label: '1H CHANGE', value: formatPercent(quote?.change1h), tone: (quote?.change1h || 0) >= 0 ? 'positive' : 'negative' },
    { label: '24H CHANGE', value: formatPercent(quote?.change24h), tone: (quote?.change24h || 0) >= 0 ? 'positive' : 'negative' },
    { label: '7D CHANGE', value: formatPercent(quote?.change7d), tone: (quote?.change7d || 0) >= 0 ? 'positive' : 'negative' },
    { label: '24H HIGH', value: formatUsd(quote?.high24h), tone: '' },
    { label: '24H LOW', value: formatUsd(quote?.low24h), tone: '' },
    { label: 'MARKET CAP', value: formatCompactUsd(quote?.marketCap), tone: '' },
  ];

  return (
    <div className="page-container page-enter">
      <div className="page-header standard-page-header">
        <div><div className="eyebrow"><span className="eyebrow-line" /> MARKET DATA</div><h1>Bitcoin market history</h1><p>Live BTC/USD market data from CoinMarketCap — no API key required.</p></div>
        <button type="button" className="button button-secondary" onClick={exportHistory} disabled={!history?.points.length}><Download size={15} /> Export {range} data</button>
      </div>
      {state.isDemo && <div className="history-demo-note"><Info size={15} /> This chart uses simulated preview data until CoinMarketCap is reachable from the server.</div>}
      <PriceChart history={history} range={range} onRangeChange={onRangeChange} loading={loading} error={error} onRetry={onRetry} large live={state.running && state.coinmarketcap.status === 'online'} isDemo={state.isDemo} />
      <div className="market-stat-grid">
        {stats.map((stat) => <section className="card market-stat" key={stat.label}><span>{stat.label}</span><strong className={stat.tone ? `text-${stat.tone}` : ''}>{stat.value}</strong></section>)}
      </div>
      <div className="market-detail-grid">
        <section className="card asset-details-card">
          <div className="section-card-header"><div><h2>Bitcoin market profile</h2><p>Snapshot fundamentals from the latest quote</p></div><Globe2 size={19} /></div>
          <dl className="asset-detail-list">
            <div><dt>Asset</dt><dd>Bitcoin (BTC) <span className="rank-badge">Rank #1</span></dd></div>
            <div><dt>Trading pair</dt><dd>BTC / USD</dd></div>
            <div><dt>Circulating supply</dt><dd>{formatNumber(quote?.circulatingSupply)} BTC</dd></div>
            <div><dt>24h trading volume</dt><dd>{formatCompactUsd(quote?.volume24h)}</dd></div>
            <div><dt>Volume / market cap</dt><dd>{quote?.marketCap ? `${((quote.volume24h / quote.marketCap) * 100).toFixed(2)}%` : '—'}</dd></div>
          </dl>
        </section>
        <section className="card data-source-card">
          <span className="source-large-icon"><Database size={23} /></span>
          <div className="source-title"><h2>Powered by CoinMarketCap</h2><span><Check size={12} /> API key not required</span></div>
          <p>BITCOIN SEARCH uses CoinMarketCap&apos;s public website data endpoint for Bitcoin asset ID 1, denominated in USD. Your monitoring cadence controls how often new snapshots are requested.</p>
          <ul><li><ShieldCheck size={14} /> No CoinMarketCap credentials to manage</li><li><ShieldCheck size={14} /> Server-side requests protect your NVIDIA key</li><li><ShieldCheck size={14} /> Cached historical charts reduce extra calls</li></ul>
          <small>The unauthenticated website endpoint has no uptime SLA and may change. Automatic backoff handles temporary limits.</small>
        </section>
      </div>
    </div>
  );
}
