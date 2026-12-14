import { Bitcoin, LineChart, RefreshCw } from 'lucide-react';
import { useId } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { chartTime, cn, formatFullDate, formatPercent, formatUsd } from '../lib/format';
import type { ChartRange, MarketHistory } from '../types';
import { Skeleton, StatusDot } from './ui';

const ranges: Array<{ id: ChartRange; label: string; period: string }> = [
  { id: '1H', label: '1H', period: 'Past hour' },
  { id: '1D', label: '24H', period: 'Past 24 hours' },
  { id: '7D', label: '7D', period: 'Past 7 days' },
];

function ChartTooltip({ active, payload, label, range }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <span>{formatFullDate(label)}</span>
      <strong>{formatUsd(payload[0].value)}</strong>
      <small>{range === '1H' ? '1 hour' : range === '1D' ? '24 hour' : '7 day'} BTC/USD</small>
    </div>
  );
}

export function PriceChart({ history, range, onRangeChange, loading, error, onRetry, large = false, live = true, isDemo = false }: {
  history: MarketHistory | null;
  range: ChartRange;
  onRangeChange: (range: ChartRange) => void;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  large?: boolean;
  live?: boolean;
  isDemo?: boolean;
}) {
  const gradientId = `btc-gradient-${useId().replaceAll(':', '')}`;
  const points = history?.points || [];
  const first = points[0]?.price || 0;
  const last = points.at(-1)?.price || 0;
  const periodChange = first ? ((last - first) / first) * 100 : 0;
  const high = points.length ? Math.max(...points.map((point) => point.price)) : 0;
  const low = points.length ? Math.min(...points.map((point) => point.price)) : 0;
  const padding = Math.max((high - low) * 0.18, last * 0.0008);
  const selectedRange = ranges.find((item) => item.id === range)!;

  return (
    <section className={cn('card price-chart-card', large && 'price-chart-large')}>
      <div className="chart-card-header">
        <div className="asset-title">
          <span className="asset-icon"><Bitcoin size={21} /></span>
          <div>
            <div className="asset-name-row">
              <h2>Bitcoin</h2>
              <span className="asset-pair">BTC / USD</span>
            </div>
            <span className="chart-source"><StatusDot status={isDemo ? 'demo' : live ? 'online' : 'paused'} pulse={live && !isDemo} /> {isDemo ? 'Simulated market preview' : 'CoinMarketCap · Real-time spot price'}</span>
          </div>
        </div>
        <div className="range-tabs" role="group" aria-label="Chart timeframe">
          {ranges.map((item) => (
            <button type="button" key={item.id} className={range === item.id ? 'active' : ''} onClick={() => onRangeChange(item.id)} aria-pressed={range === item.id}>
              {item.label}
            </button>
          ))}
        </div>
      </div>
      <div className="chart-price-line">
        <strong>{last ? formatUsd(last) : '—'}</strong>
        {points.length > 1 && <span className={cn('change-chip', periodChange >= 0 ? 'positive' : 'negative')}>{formatPercent(periodChange)}</span>}
        <small>{selectedRange.period}</small>
      </div>
      <div className={cn('chart-wrap', large && 'chart-wrap-large')}>
        {loading && !points.length ? (
          <div className="chart-loading"><Skeleton className="chart-skeleton" /><span>Loading Bitcoin market history…</span></div>
        ) : error && !points.length ? (
          <div className="chart-empty">
            <LineChart size={26} />
            <strong>Chart history is temporarily unavailable</strong>
            <p>{error}</p>
            <button type="button" className="button button-secondary" onClick={onRetry}><RefreshCw size={14} /> Retry chart</button>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={points} margin={{ top: 12, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f7931a" stopOpacity={0.28} />
                  <stop offset="60%" stopColor="#f7931a" stopOpacity={0.055} />
                  <stop offset="100%" stopColor="#f7931a" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="rgba(148, 163, 184, 0.08)" strokeDasharray="3 5" vertical={false} />
              <XAxis
                dataKey="timestamp"
                type="number"
                domain={['dataMin', 'dataMax']}
                tickFormatter={(value: number) => chartTime(value, range)}
                tick={{ fill: '#68768a', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                tickLine={false}
                axisLine={false}
                minTickGap={44}
                tickMargin={12}
                tickCount={6}
              />
              <YAxis
                domain={[low - padding, high + padding]}
                orientation="right"
                tickFormatter={(value: number) => `$${(value / 1000).toFixed(1)}k`}
                tick={{ fill: '#68768a', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                tickLine={false}
                axisLine={false}
                width={54}
                tickCount={5}
              />
              {first > 0 && <ReferenceLine y={first} stroke="rgba(148, 163, 184, 0.20)" strokeDasharray="4 5" />}
              <Tooltip
                content={<ChartTooltip range={range} />}
                cursor={{ stroke: 'rgba(247, 147, 26, 0.38)', strokeWidth: 1, strokeDasharray: '4 4' }}
              />
              <Area
                type="monotone"
                dataKey="price"
                stroke="#f7931a"
                strokeWidth={2.25}
                fill={`url(#${gradientId})`}
                dot={false}
                activeDot={{ r: 4.5, fill: '#f7931a', stroke: '#121923', strokeWidth: 3 }}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
      <div className="chart-footer">
        <div><span>PERIOD LOW</span><strong>{low ? formatUsd(low) : '—'}</strong></div>
        <div><span>PERIOD HIGH</span><strong>{high ? formatUsd(high) : '—'}</strong></div>
        <div className="chart-update-note"><StatusDot status={isDemo ? 'demo' : live ? 'online' : 'paused'} /><span>{isDemo ? 'Demo updates' : live ? 'Auto-updating' : 'Updates paused'}</span></div>
      </div>
    </section>
  );
}
