import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import type { AgentSettings, AgentState, ChartRange, MarketHistory, MonitoringMode, SignalAlert } from '../types';

export function useAgent() {
  const [state, setState] = useState<AgentState | null>(null);
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [liveAlert, setLiveAlert] = useState<SignalAlert | null>(null);

  useEffect(() => {
    let mounted = true;
    api.state().then((next) => mounted && setState(next)).catch((reason) => mounted && setError(reason.message));
    const stream = new EventSource('/api/stream');
    stream.onopen = () => mounted && setConnected(true);
    stream.onerror = () => mounted && setConnected(false);
    stream.addEventListener('state', (event) => {
      if (!mounted) return;
      setState(JSON.parse((event as MessageEvent).data));
      setConnected(true);
    });
    stream.addEventListener('alert', (event) => {
      if (mounted) setLiveAlert(JSON.parse((event as MessageEvent).data));
    });
    const fallbackPoll = setInterval(() => {
      api.state().then((next) => mounted && setState(next)).catch(() => {});
    }, 20_000);
    return () => {
      mounted = false;
      stream.close();
      clearInterval(fallbackPoll);
    };
  }, []);

  const execute = useCallback(async (key: string, action: () => Promise<AgentState>) => {
    setBusy(key);
    setError(null);
    try {
      const next = await action();
      setState(next);
      return next;
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'The action could not be completed.';
      setError(message);
      throw reason;
    } finally {
      setBusy(null);
    }
  }, []);

  const actions = {
    control: (running: boolean) => execute('control', () => api.control(running)),
    setMode: (mode: MonitoringMode) => execute('mode', () => api.mode(mode)),
    analyze: () => execute('analyze', api.analyze),
    retryFeed: () => execute('retry', api.retryFeed),
    connectNvidia: (key: string, model: string) => execute('nvidia', () => api.connectNvidia(key, model)),
    disconnectNvidia: () => execute('nvidia', api.disconnectNvidia),
    saveSettings: (settings: Partial<AgentSettings>) => execute('settings', () => api.settings(settings)),
    markAlertsRead: () => execute('alerts', api.markAlertsRead),
  };

  return { state, connected, busy, error, setError, liveAlert, setLiveAlert, actions };
}

export function useMarketHistory(state: AgentState | null, range: ChartRange) {
  const [history, setHistory] = useState<MarketHistory | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);
  const isDemo = state?.isDemo;
  const initialized = Boolean(state && !state.initializing);

  const load = useCallback(async (quiet = false) => {
    if (!initialized) return;
    const id = ++requestId.current;
    if (!quiet) setLoading(true);
    try {
      const next = await api.history(range);
      if (id === requestId.current) {
        setHistory(next);
        setError(null);
      }
    } catch (reason) {
      if (id === requestId.current) setError(reason instanceof Error ? reason.message : 'Chart data is unavailable.');
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [initialized, range, isDemo]);

  useEffect(() => {
    setHistory(null);
    load();
    const refresh = setInterval(() => load(true), 5 * 60_000);
    return () => clearInterval(refresh);
  }, [load]);

  const quoteTimestamp = state?.quote?.timestamp;
  const quotePrice = state?.quote?.price;
  useEffect(() => {
    if (!quoteTimestamp || !quotePrice || !history || history.range !== range) return;
    setHistory((current) => {
      if (!current || !current.points.length) return current;
      const points = [...current.points];
      const last = points.at(-1)!;
      const bucketMs = range === '1H' ? 60_000 : range === '1D' ? 15 * 60_000 : 60 * 60_000;
      if (quoteTimestamp - last.timestamp < bucketMs) {
        points[points.length - 1] = { timestamp: Math.max(last.timestamp, quoteTimestamp), price: quotePrice };
      } else if (quoteTimestamp > last.timestamp) {
        points.push({ timestamp: quoteTimestamp, price: quotePrice });
      }
      return { ...current, points: points.slice(-240) };
    });
    // Only react to a new market observation, not to unrelated agent state updates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quoteTimestamp, quotePrice]);

  return { history, loading, error, reload: () => load() };
}
