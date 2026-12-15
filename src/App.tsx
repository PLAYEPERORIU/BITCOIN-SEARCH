import { RefreshCw, ServerCrash } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AlertToast } from './components/AlertToast';
import { AnalysisModal } from './components/AnalysisModal';
import { SettingsDrawer } from './components/SettingsDrawer';
import { Shell } from './components/Shell';
import { useAgent, useMarketHistory } from './hooks/useAgent';
import { HistoryPage } from './pages/History';
import { LogsPage } from './pages/Logs';
import { DashboardSkeleton, OverviewPage } from './pages/Overview';
import { SignalsPage } from './pages/Signals';
import type { Analysis, ChartRange, PageId } from './types';

const validPages: PageId[] = ['overview', 'signals', 'history', 'logs'];
const initialPage = validPages.includes(window.location.hash.slice(1) as PageId)
  ? window.location.hash.slice(1) as PageId
  : 'overview';

function readPreference(key: string, fallback: boolean) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : value === 'true';
  } catch {
    return fallback;
  }
}

function playAlertTone(side: 'BUY' | 'SELL' | 'TEST' = 'TEST') {
  const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) return;
  const context = new AudioContextClass();
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.11, context.currentTime + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.65);
  gain.connect(context.destination);
  const notes = side === 'BUY' ? [523.25, 659.25, 783.99] : side === 'SELL' ? [659.25, 523.25, 392] : [523.25, 659.25];
  notes.forEach((frequency, index) => {
    const oscillator = context.createOscillator();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    oscillator.connect(gain);
    oscillator.start(context.currentTime + index * 0.14);
    oscillator.stop(context.currentTime + 0.65);
  });
  setTimeout(() => context.close().catch(() => {}), 900);
}

export default function App() {
  const { state, connected, busy, error, setError, liveAlert, setLiveAlert, actions } = useAgent();
  const [page, setPage] = useState<PageId>(initialPage);
  const [range, setRange] = useState<ChartRange>(() => {
    try {
      const stored = localStorage.getItem('bs-chart-range');
      return stored === '1H' || stored === '7D' ? stored : '1D';
    } catch {
      return '1D';
    }
  });
  const [now, setNow] = useState(Date.now());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [selectedAnalysis, setSelectedAnalysis] = useState<Analysis | null>(null);
  const [browserNotifications, setBrowserNotifications] = useState(() => (
    typeof Notification !== 'undefined' && Notification.permission === 'granted' && readPreference('bs-browser-notifications', false)
  ));
  const [soundEnabled, setSoundEnabled] = useState(() => readPreference('bs-sound-enabled', true));
  const { history, loading: historyLoading, error: historyError, reload: retryHistory } = useMarketHistory(state, range);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    document.title = `${page === 'overview' ? 'BITCOIN SEARCH' : `${page[0].toUpperCase()}${page.slice(1)} · BITCOIN SEARCH`} — AI Market Monitor`;
  }, [page]);

  const navigate = useCallback((next: PageId) => {
    setPage(next);
    window.history.replaceState(null, '', next === 'overview' ? window.location.pathname : `#${next}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const changeRange = (next: ChartRange) => {
    setRange(next);
    try { localStorage.setItem('bs-chart-range', next); } catch { /* Storage is optional. */ }
  };

  const safe = useCallback((action: Promise<unknown>) => {
    action.catch(() => {});
  }, []);

  const enableBrowserNotifications = useCallback(async (enabled: boolean) => {
    if (!enabled) {
      setBrowserNotifications(false);
      try { localStorage.setItem('bs-browser-notifications', 'false'); } catch { /* Optional. */ }
      return;
    }
    if (typeof Notification === 'undefined') throw new Error('This browser does not support native notifications.');
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') throw new Error('Notification permission was not granted. Check your browser site settings.');
    setBrowserNotifications(true);
    try { localStorage.setItem('bs-browser-notifications', 'true'); } catch { /* Optional. */ }
  }, []);

  const changeSound = (enabled: boolean) => {
    setSoundEnabled(enabled);
    try { localStorage.setItem('bs-sound-enabled', String(enabled)); } catch { /* Optional. */ }
  };

  useEffect(() => {
    if (!liveAlert) return;
    if (soundEnabled) playAlertTone(liveAlert.side);
    if (browserNotifications && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      const isBuy = liveAlert.side === 'BUY';
      const notification = new Notification(`BITCOIN SEARCH · Potential ${isBuy ? 'BUY entry' : 'SELL exit'} signal`, {
        body: `${liveAlert.message}\nBTC $${liveAlert.price.toLocaleString('en-US')} · ${isBuy ? 'Buy setup' : 'Exit risk'} ${liveAlert.score}/100`,
        tag: liveAlert.id,
        icon: '/favicon.svg',
      });
      notification.onclick = () => {
        window.focus();
        navigate('signals');
        notification.close();
      };
    }
    const timer = setTimeout(() => setLiveAlert(null), 15_000);
    return () => clearTimeout(timer);
  }, [liveAlert, browserNotifications, soundEnabled, navigate, setLiveAlert]);

  const testNotification = () => {
    playAlertTone();
    if (browserNotifications && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification('BITCOIN SEARCH · Test notification', {
        body: 'Notifications are ready. Live BUY and SELL alerts require confirmed Nemotron analysis.',
        icon: '/favicon.svg',
      });
    } else {
      enableBrowserNotifications(true).then(() => {
        new Notification('BITCOIN SEARCH · Notifications enabled', { body: 'Your browser is ready for confirmed BUY and SELL alerts.', icon: '/favicon.svg' });
      }).catch((reason) => setError(reason.message));
    }
  };

  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const closeAnalysis = useCallback(() => setSelectedAnalysis(null), []);

  return (
    <>
      <Shell page={page} onNavigate={navigate} state={state} connected={connected} now={now} onOpenSettings={() => setSettingsOpen(true)}>
        {!state ? (
          error ? (
            <div className="page-container server-error-state">
              <ServerCrash size={34} />
              <h1>Cannot reach the monitoring server</h1>
              <p>{error}</p>
              <button type="button" className="button button-primary" onClick={() => window.location.reload()}><RefreshCw size={15} /> Reconnect</button>
            </div>
          ) : <DashboardSkeleton />
        ) : page === 'overview' ? (
          <OverviewPage
            state={state}
            now={now}
            busy={busy}
            error={error}
            onDismissError={() => setError(null)}
            history={history}
            historyLoading={historyLoading}
            historyError={historyError}
            range={range}
            onRangeChange={changeRange}
            onRetryHistory={retryHistory}
            onControl={(running) => safe(actions.control(running))}
            onMode={(mode) => safe(actions.setMode(mode))}
            onAnalyze={() => safe(actions.analyze())}
            onRetryFeed={() => safe(actions.retryFeed())}
            onSelectAnalysis={setSelectedAnalysis}
            onOpenSettings={() => setSettingsOpen(true)}
            onNavigate={navigate}
          />
        ) : page === 'signals' ? (
          <SignalsPage state={state} now={now} onSelectAnalysis={setSelectedAnalysis} />
        ) : page === 'history' ? (
          <HistoryPage state={state} history={history} range={range} onRangeChange={changeRange} loading={historyLoading} error={historyError} onRetry={retryHistory} />
        ) : (
          <LogsPage state={state} now={now} onOpenSettings={() => setSettingsOpen(true)} />
        )}
      </Shell>
      <SettingsDrawer
        open={settingsOpen}
        state={state}
        busy={busy}
        onClose={closeSettings}
        onConnect={actions.connectNvidia}
        onDisconnect={actions.disconnectNvidia}
        onSave={actions.saveSettings}
        browserNotifications={browserNotifications}
        soundEnabled={soundEnabled}
        onBrowserNotifications={enableBrowserNotifications}
        onSoundEnabled={changeSound}
        onTestNotification={testNotification}
      />
      <AnalysisModal analysis={selectedAnalysis} onClose={closeAnalysis} />
      {liveAlert && <AlertToast alert={liveAlert} onClose={() => setLiveAlert(null)} onView={() => { navigate('signals'); setLiveAlert(null); }} />}
    </>
  );
}
