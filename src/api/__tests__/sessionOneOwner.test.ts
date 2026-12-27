// @vitest-environment jsdom
// Invariant: a request never leaves with the badge of a person other than the one who owns this tab.
import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import apiClient from '../client';
import { ACCOUNT_SWITCHED_EVENT, AccountSwitchedError, clearSession, fetchWithSession, refreshSession, sessionHttp, storeSession } from '../session';

const ok = (config: InternalAxiosRequestConfig, data: unknown, status = 200): AxiosResponse => ({ data, status, statusText: '', headers: {}, config });
const tokenOf = (sub: string, extra = 'v1') => `h.${btoa(JSON.stringify({ sub, extra })).replace(/=+$/, '')}.s`;
const X = tokenOf('x');
const Y = tokenOf('y');

let switched = 0;
const onSwitched = () => { switched += 1; };
let refreshRelease: (() => void) | undefined;
const originalApi = apiClient.defaults.adapter;
const originalSession = sessionHttp.defaults.adapter;

beforeEach(() => {
  switched = 0;
  refreshRelease = undefined;
  window.addEventListener(ACCOUNT_SWITCHED_EVENT, onSwitched);
  // renewal held until the test releases it
  sessionHttp.defaults.adapter = (config) => new Promise((resolve) => { refreshRelease = () => resolve(ok(config, { token: X, expires_in: 900 })); });
});
afterEach(() => {
  window.removeEventListener(ACCOUNT_SWITCHED_EVENT, onSwitched);
  clearSession();
  localStorage.clear();
  vi.useRealTimers();
  apiClient.defaults.adapter = originalApi;
  sessionHttp.defaults.adapter = originalSession;
});

const otherTabSignsInAs = (token: string) => {
  localStorage.setItem('auth_token', token);
  localStorage.setItem('auth_expires_at', String(Date.now() + 900_000));
};

describe('one owner per tab', () => {
  it('the checkout fetch with a switch during the renewal never leaves with the new person', async () => {
    storeSession(X, 30); // about to expire: renews before sending
    const sent: Array<string | null> = [];
    const pending = fetchWithSession(async (token) => { sent.push(token); return new Response('{}', { status: 200 }); }).then((v) => v, (e) => e);
    await new Promise((r) => setTimeout(r, 0));
    otherTabSignsInAs(Y);
    refreshRelease?.();
    expect(await pending).toBeInstanceOf(AccountSwitchedError);
    expect(sent).toEqual([]);
    expect(switched).toBeGreaterThanOrEqual(1);
    expect(localStorage.getItem('auth_token')).toBe(Y);
  });

  it('the checkout fetch whose 401 renewal meets a switch does not repeat the request', async () => {
    storeSession(X, 900);
    const sent: Array<string | null> = [];
    const pending = fetchWithSession(async (token) => {
      sent.push(token);
      if (sent.length === 1) { otherTabSignsInAs(Y); queueMicrotask(() => refreshRelease?.()); }
      return new Response('{}', { status: 401 });
    }).then((v) => v, (e) => e);
    await new Promise((r) => setTimeout(r, 10));
    refreshRelease?.();
    await pending;
    expect(sent).toEqual([X]);
    expect(sent).not.toContain(Y);
  });

  it('an ordinary request with an expired badge and a switch during the renewal never leaves', async () => {
    storeSession(X, 900);
    localStorage.setItem('auth_expires_at', String(Date.now() - 1000));
    const calls: string[] = [];
    apiClient.defaults.adapter = async (config) => { calls.push(String(config.headers.Authorization)); return ok(config, {}); };
    const pending = apiClient.post('/things', {}).then((v) => v, (e) => e);
    await new Promise((r) => setTimeout(r, 0));
    otherTabSignsInAs(Y);
    refreshRelease?.();
    expect(await pending).toBeInstanceOf(AccountSwitchedError);
    expect(calls).toEqual([]);
  });

  it('with the storage holding another person, any request through apiClient is refused before leaving and announces the switch', async () => {
    storeSession(X, 900);
    otherTabSignsInAs(Y);
    const calls: string[] = [];
    apiClient.defaults.adapter = async (config) => { calls.push(String(config.url)); return ok(config, {}); };
    for (const method of ['get', 'post', 'delete'] as const) {
      const outcome = await (method === 'get' ? apiClient.get('/a') : method === 'post' ? apiClient.post('/a', {}) : apiClient.delete('/a')).then((v) => v, (e) => e);
      expect(outcome).toBeInstanceOf(AccountSwitchedError);
    }
    expect(calls).toEqual([]);
    expect(switched).toBeGreaterThanOrEqual(1);
  });

  it('the same person with only the expiry changing: requests go out and no event fires', async () => {
    storeSession(X, 900);
    otherTabSignsInAs(tokenOf('x', 'renewed'));
    window.dispatchEvent(new StorageEvent('storage', { key: 'auth_token' }));
    const sent: string[] = [];
    apiClient.defaults.adapter = async (config) => { sent.push(String(config.headers.Authorization)); return ok(config, {}); };
    await apiClient.get('/a');
    expect(sent).toEqual([`Bearer ${tokenOf('x', 'renewed')}`]);
    expect(switched).toBe(0);
  });

  it('a tab without a known owner adopts the person of its first read', async () => {
    otherTabSignsInAs(Y);
    const sent: string[] = [];
    apiClient.defaults.adapter = async (config) => { sent.push(String(config.headers.Authorization)); return ok(config, {}); };
    await apiClient.get('/a');
    expect(sent).toEqual([`Bearer ${Y}`]);
    expect(switched).toBe(0);
  });

  it('a renewal that starts with the storage already on another person writes nothing, announces and fails', async () => {
    storeSession(X, 900);
    // another tab signed in as Y; the storage event has not reached this tab yet
    otherTabSignsInAs(Y);
    sessionHttp.defaults.adapter = async (config) => ok(config, { token: Y, expires_in: 900 });
    expect(await refreshSession().then((v) => v, (e) => e)).toBeInstanceOf(AccountSwitchedError);
    expect(switched).toBeGreaterThanOrEqual(1);
    expect(localStorage.getItem('auth_token')).toBe(Y);
    const calls: string[] = [];
    apiClient.defaults.adapter = async (config) => { calls.push(String(config.url)); return ok(config, {}); };
    expect(await apiClient.get('/a').then((v) => v, (e) => e)).toBeInstanceOf(AccountSwitchedError);
    expect(calls).toEqual([]);
  });
});
