import type { AgentSettings, AgentState, ChartRange, MarketHistory, MonitoringMode } from '../types';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...options,
    headers: {
      ...(options?.body ? { 'Content-Type': 'application/json' } : {}),
      ...options?.headers,
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status}).`);
  return body as T;
}

export const api = {
  state: () => request<AgentState>('/api/state'),
  history: (range: ChartRange) => request<MarketHistory>(`/api/history?range=${range}`),
  control: (running: boolean) => request<AgentState>('/api/agent/control', {
    method: 'POST',
    body: JSON.stringify({ running }),
  }),
  mode: (mode: MonitoringMode) => request<AgentState>('/api/agent/mode', {
    method: 'PUT',
    body: JSON.stringify({ mode }),
  }),
  analyze: () => request<AgentState>('/api/agent/analyze', { method: 'POST' }),
  retryFeed: () => request<AgentState>('/api/feed/retry', { method: 'POST' }),
  connectNvidia: (apiKey: string, model: string) => request<AgentState>('/api/settings/nvidia', {
    method: 'POST',
    body: JSON.stringify({ apiKey, model }),
  }),
  disconnectNvidia: () => request<AgentState>('/api/settings/nvidia', { method: 'DELETE' }),
  settings: (settings: Partial<AgentSettings>) => request<AgentState>('/api/settings', {
    method: 'PATCH',
    body: JSON.stringify(settings),
  }),
  markAlertsRead: () => request<AgentState>('/api/alerts/read', { method: 'POST' }),
};
