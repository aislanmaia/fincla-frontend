// @vitest-environment jsdom
import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { login, logout } from '../auth';
import apiClient from '../client';
import { verifyLogin } from '../passkeys';
import { ACCOUNT_SWITCHED_EVENT, AccountSwitchedError, clearSession, endSession, refreshAfterEntitlementChange, refreshSession, sessionHttp, storedTokenEntitlement, storeSession } from '../session';

const ok = (config: InternalAxiosRequestConfig, data: unknown, status = 200): AxiosResponse => ({ data, status, statusText: '', headers: {}, config });
const fail = (config: InternalAxiosRequestConfig, status: number) => Promise.reject(new AxiosError('x', 'ERR_BAD_REQUEST', config, null, ok(config, {}, status)));
const jwt = (sub: string) => `h.${btoa(JSON.stringify({ sub })).replace(/=+$/, '')}.s`;

let sessionCalls: InternalAxiosRequestConfig[] = [];
let sessionAdapter: (config: InternalAxiosRequestConfig) => Promise<AxiosResponse>;
const originalApi = apiClient.defaults.adapter;
const originalSession = sessionHttp.defaults.adapter;
const refreshCount = () => sessionCalls.filter((c) => c.url?.endsWith('/auth/session/refresh')).length;

beforeEach(() => {
  sessionCalls = [];
  sessionAdapter = async (config) => ok(config, { token: jwt('a'), expires_in: 900 });
  sessionHttp.defaults.adapter = async (config) => { sessionCalls.push(config); return sessionAdapter(config); };
});
afterEach(() => {
  clearSession();
  localStorage.clear();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  apiClient.defaults.adapter = originalApi;
  sessionHttp.defaults.adapter = originalSession;
});

const clientHeader = (config: InternalAxiosRequestConfig) => config.headers.get('X-Session-Client');

describe('one cookie per client (X-Session-Client)', () => {
  it('the admin sends the header on login, passkey verify, refresh and logout', async () => {
    vi.stubEnv('VITE_ADMIN_MODE', 'true');
    const seen: InternalAxiosRequestConfig[] = [];
    apiClient.defaults.adapter = async (config) => { seen.push(config); return ok(config, { token: jwt('a'), expires_in: 900 }); };
    await login('a@b.c', 'pw');
    await verifyLogin({ challenge_id: 'c', credential: {} });
    expect(seen.map(clientHeader)).toEqual(['admin', 'admin']);
    await refreshSession(null);
    await logout();
    expect(sessionCalls.map(clientHeader)).toEqual(['admin', 'admin']);
  });

  it('the normal app sends no header at all', async () => {
    const seen: InternalAxiosRequestConfig[] = [];
    apiClient.defaults.adapter = async (config) => { seen.push(config); return ok(config, { token: jwt('a'), expires_in: 900 }); };
    await login('a@b.c', 'pw');
    await verifyLogin({ challenge_id: 'c', credential: {} });
    await refreshSession(null);
    await logout();
    for (const config of [...seen, ...sessionCalls]) expect(clientHeader(config)).toBeFalsy();
  });

  it('a renewed token for a different person ends the session and is never stored', async () => {
    localStorage.setItem('auth_token', jwt('a'));
    sessionAdapter = async (config) => ok(config, { token: jwt('b'), expires_in: 900 });
    const onExpired = vi.fn();
    window.addEventListener('fincla:auth-expired', onExpired);
    await expect(refreshSession()).rejects.toBeTruthy();
    window.removeEventListener('fincla:auth-expired', onExpired);
    expect(onExpired).toHaveBeenCalledOnce();
    expect(localStorage.getItem('auth_token')).toBeNull();
  });
});

describe('session routes never trigger a refresh', () => {
  it('a wrong password makes one login call and zero refreshes', async () => {
    localStorage.setItem('auth_token', 'leftover');
    let logins = 0;
    apiClient.defaults.adapter = (config) => { logins += 1; return fail(config, 401); };
    await expect(login('a@b.c', 'bad')).rejects.toBeTruthy();
    expect(logins).toBe(1);
    expect(refreshCount()).toBe(0);
  });

  it('a 401 on passkey verify does not refresh either', async () => {
    localStorage.setItem('auth_token', 'leftover');
    apiClient.defaults.adapter = (config) => fail(config, 401);
    await expect(verifyLogin({ challenge_id: 'c', credential: {} })).rejects.toBeTruthy();
    expect(refreshCount()).toBe(0);
  });

  it('a request that left without Authorization does not refresh', async () => {
    let calls = 0;
    await expect(apiClient.get('/x', { adapter: (config) => { calls += 1; return fail(config, 401); } })).rejects.toBeTruthy();
    expect(calls).toBe(1);
    expect(refreshCount()).toBe(0);
  });
});

describe('logout while a refresh is in flight', () => {
  it('discards the answer: no token written, no timer scheduled', async () => {
    vi.useFakeTimers();
    localStorage.setItem('auth_token', jwt('a'));
    let release: (() => void) | undefined;
    sessionAdapter = (config) => new Promise((resolve) => { release = () => resolve(ok(config, { token: jwt('a'), expires_in: 900 })); });
    const pending = refreshSession().catch(() => 'discarded');
    await vi.advanceTimersByTimeAsync(0);
    sessionHttp.defaults.adapter = async (config) => { sessionCalls.push(config); return ok(config, {}, 204); };
    await endSession();
    release?.();
    await pending;
    expect(localStorage.getItem('auth_token')).toBeNull();
    await vi.advanceTimersByTimeAsync(2_000_000);
    expect(refreshCount()).toBe(1);
  });
});

describe('scheduling with several tabs', () => {
  it('a tab that finds the token already renewed by another tab does not refresh again, and reschedules', async () => {
    vi.useFakeTimers();
    storeSession(jwt('a'), 900);
    await vi.advanceTimersByTimeAsync(500_000);
    // another tab renewed: storage changes without any event reaching this tab
    localStorage.setItem('auth_token', 'from-other-tab');
    localStorage.setItem('auth_expires_at', String(Date.now() + 900_000));
    await vi.advanceTimersByTimeAsync(345_000);
    expect(refreshCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(500_000);
    expect(refreshCount()).toBe(1);
  });

  it('a storage event from another tab reschedules the timer', async () => {
    vi.useFakeTimers();
    storeSession(jwt('a'), 900);
    await vi.advanceTimersByTimeAsync(600_000);
    localStorage.setItem('auth_token', 'from-other-tab');
    localStorage.setItem('auth_expires_at', String(Date.now() + 900_000));
    window.dispatchEvent(new StorageEvent('storage', { key: 'auth_expires_at' }));
    await vi.advanceTimersByTimeAsync(300_000);
    expect(refreshCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(560_000);
    expect(refreshCount()).toBe(1);
  });
});

describe('first request after returning from the background', () => {
  it('waits for the renewal and leaves with the new token, without a 401', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    storeSession('old', 900);
    vi.setSystemTime(Date.now() + 1_000_000);
    sessionAdapter = async (config) => ok(config, { token: 'new', expires_in: 900 });
    let sent: unknown;
    let calls = 0;
    await apiClient.get('/x', { adapter: async (config) => { calls += 1; sent = config.headers.Authorization; return ok(config, {}); } });
    expect(sent).toBe('Bearer new');
    expect(calls).toBe(1);
  });

  it('waits for a refresh already in flight', async () => {
    localStorage.setItem('auth_token', 'old');
    let release: (() => void) | undefined;
    sessionAdapter = (config) => new Promise((resolve) => { release = () => resolve(ok(config, { token: 'new', expires_in: 900 })); });
    void refreshSession().catch(() => {});
    let sent: unknown;
    const request = apiClient.get('/x', { adapter: async (config) => { sent = config.headers.Authorization; return ok(config, {}); } });
    await Promise.resolve();
    release?.();
    await request;
    expect(sent).toBe('Bearer new');
  });
});

describe('refreshAfterEntitlementChange', () => {
  it('waits for a refresh already in flight and then makes a new one', async () => {
    localStorage.setItem('auth_token', 'old');
    const releases: Array<() => void> = [];
    sessionAdapter = (config) => new Promise((resolve) => { releases.push(() => resolve(ok(config, { token: `t${releases.length}`, expires_in: 900 }))); });
    void refreshSession().catch(() => {});
    const done = refreshAfterEntitlementChange();
    await new Promise((r) => setTimeout(r, 0));
    expect(refreshCount()).toBe(1);
    releases[0]();
    await new Promise((r) => setTimeout(r, 0));
    expect(refreshCount()).toBe(2);
    releases[1]();
    await done;
  });
});

describe('passkey verify', () => {
  it('sends credentials and stores expires_in', async () => {
    let seen: InternalAxiosRequestConfig | undefined;
    apiClient.defaults.adapter = async (config) => { seen = config; return ok(config, { token: 'tok', expires_in: 900 }); };
    await verifyLogin({ challenge_id: 'c', credential: {} });
    expect(seen?.withCredentials).toBe(true);
    expect(Number(localStorage.getItem('auth_expires_at'))).toBeGreaterThan(Date.now());
  });
});

describe('logout in another tab while a refresh is in flight', () => {
  it('discards the answer: nothing is written and no timer is scheduled', async () => {
    vi.useFakeTimers();
    storeSession(jwt('a'), 900);
    let release: (() => void) | undefined;
    sessionAdapter = (config) => new Promise((resolve) => { release = () => resolve(ok(config, { token: jwt('a'), expires_in: 900 })); });
    const pending = refreshSession().catch(() => 'discarded');
    await vi.advanceTimersByTimeAsync(0);
    // the other tab left: only localStorage changes here, `generation` is untouched
    localStorage.removeItem('auth_token');
    localStorage.removeItem('auth_expires_at');
    window.dispatchEvent(new StorageEvent('storage', { key: 'auth_token' }));
    release?.();
    await pending;
    expect(localStorage.getItem('auth_token')).toBeNull();
    await vi.advanceTimersByTimeAsync(2_000_000);
    expect(refreshCount()).toBe(1);
  });
});

describe('logout and login in another tab while a refresh is in flight', () => {
  const inFlight = async () => {
    storeSession(jwt('a'), 900);
    let release: (() => void) | undefined;
    sessionAdapter = (config) => new Promise((resolve) => { release = () => resolve(ok(config, { token: jwt('a'), expires_in: 900 })); });
    const pending = refreshSession().then((value) => value, () => 'discarded');
    await vi.advanceTimersByTimeAsync(0);
    return { release: () => release?.(), pending };
  };

  it('does not overwrite the token the other tab just stored, and hands that one back', async () => {
    vi.useFakeTimers();
    const { release, pending } = await inFlight();
    localStorage.setItem('auth_token', 'login-in-other-tab');
    localStorage.setItem('auth_expires_at', String(Date.now() + 900_000));
    release();
    expect(await pending).toBe('login-in-other-tab');
    expect(localStorage.getItem('auth_token')).toBe('login-in-other-tab');
  });

  it('with the storage empty it still fails, as before', async () => {
    vi.useFakeTimers();
    const { release, pending } = await inFlight();
    localStorage.removeItem('auth_token');
    release();
    expect(await pending).toBe('discarded');
    expect(localStorage.getItem('auth_token')).toBeNull();
  });
});

describe('storage listener (other tabs)', () => {
  it('a token written by another tab into a tab with no timer schedules the renewal', async () => {
    vi.useFakeTimers();
    localStorage.setItem('auth_token', jwt('a'));
    localStorage.setItem('auth_expires_at', String(Date.now() + 900_000));
    window.dispatchEvent(new StorageEvent('storage', { key: 'auth_token' }));
    await vi.advanceTimersByTimeAsync(830_000);
    expect(refreshCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(refreshCount()).toBe(1);
  });

  it('a logout in another tab cancels the scheduled renewal', async () => {
    vi.useFakeTimers();
    storeSession(jwt('a'), 900);
    localStorage.removeItem('auth_token');
    localStorage.removeItem('auth_expires_at');
    window.dispatchEvent(new StorageEvent('storage', { key: 'auth_token' }));
    await vi.advanceTimersByTimeAsync(2_000_000);
    expect(refreshCount()).toBe(0);
  });
});

describe('storedTokenEntitlement', () => {
  const withClaims = (claims: object) => `h.${btoa(JSON.stringify(claims)).replace(/=+$/, '')}.s`;
  it('reads ent from the stored token payload', () => {
    localStorage.setItem('auth_token', withClaims({ sub: 'a', ent: false }));
    expect(storedTokenEntitlement()).toBe(false);
    localStorage.setItem('auth_token', withClaims({ sub: 'a', ent: true }));
    expect(storedTokenEntitlement()).toBe(true);
  });
  it('is null without a token, with garbage or without the claim', () => {
    expect(storedTokenEntitlement()).toBeNull();
    localStorage.setItem('auth_token', 'garbage');
    expect(storedTokenEntitlement()).toBeNull();
    localStorage.setItem('auth_token', withClaims({ sub: 'a' }));
    expect(storedTokenEntitlement()).toBeNull();
  });
});

describe('another person signed in on another tab', () => {
  const tokenOf = (sub: string, extra = 'v1') => `h.${btoa(JSON.stringify({ sub, extra })).replace(/=+$/, '')}.s`;
  let switched = 0;
  const onSwitched = () => { switched += 1; };
  beforeEach(() => { switched = 0; window.addEventListener(ACCOUNT_SWITCHED_EVENT, onSwitched); });
  afterEach(() => window.removeEventListener(ACCOUNT_SWITCHED_EVENT, onSwitched));

  const inFlight = async (first: string) => {
    storeSession(first, 900);
    let release: (() => void) | undefined;
    let refuse: ((status: number) => void) | undefined;
    sessionAdapter = (config) => new Promise((resolve, reject) => {
      release = () => resolve(ok(config, { token: first, expires_in: 900 }));
      refuse = (status) => reject(new AxiosError('x', 'ERR_BAD_REQUEST', config, null, ok(config, {}, status)));
    });
    const pending = refreshSession().then((value) => value, (error) => error);
    await vi.advanceTimersByTimeAsync(0);
    return { release: () => release?.(), refuse: (status: number) => refuse?.(status), pending };
  };
  const otherTabSignsIn = (token: string) => {
    localStorage.setItem('auth_token', token);
    localStorage.setItem('auth_expires_at', String(Date.now() + 900_000));
  };

  it('an answer that arrives after another person signed in fails, announces the switch and keeps the new token', async () => {
    vi.useFakeTimers();
    const { release, pending } = await inFlight(tokenOf('x'));
    otherTabSignsIn(tokenOf('y'));
    release();
    expect(await pending).toBeInstanceOf(AccountSwitchedError);
    expect(switched).toBe(1);
    expect(localStorage.getItem('auth_token')).toBe(tokenOf('y'));
  });

  it('the same person signed in again: hands the stored token back, no switch', async () => {
    vi.useFakeTimers();
    const { release, pending } = await inFlight(tokenOf('x'));
    otherTabSignsIn(tokenOf('x', 'v2'));
    release();
    expect(await pending).toBe(tokenOf('x', 'v2'));
    expect(switched).toBe(0);
  });

  it('a refusal in flight does not erase the login of another tab (same person)', async () => {
    vi.useFakeTimers();
    const { refuse, pending } = await inFlight(tokenOf('x'));
    otherTabSignsIn(tokenOf('x', 'v2'));
    refuse(401);
    expect(await pending).toBe(tokenOf('x', 'v2'));
    expect(localStorage.getItem('auth_token')).toBe(tokenOf('x', 'v2'));
  });

  it('a refusal in flight after another person signed in announces the switch, not an expiry, and keeps the token', async () => {
    vi.useFakeTimers();
    const expired = vi.fn();
    window.addEventListener('fincla:auth-expired', expired);
    const { refuse, pending } = await inFlight(tokenOf('x'));
    otherTabSignsIn(tokenOf('y'));
    refuse(401);
    expect(await pending).toBeInstanceOf(AccountSwitchedError);
    window.removeEventListener('fincla:auth-expired', expired);
    expect(expired).not.toHaveBeenCalled();
    expect(switched).toBe(1);
    expect(localStorage.getItem('auth_token')).toBe(tokenOf('y'));
  });

  it('a request that left with the old person badge is not repeated with the new one', async () => {
    storeSession(tokenOf('x'), 900);
    const sent: string[] = [];
    apiClient.defaults.adapter = async (config) => {
      sent.push(String(config.headers.Authorization));
      return fail(config, 401);
    };
    otherTabSignsIn(tokenOf('y'));
    await expect(apiClient.post('/things', {}, { headers: { Authorization: `Bearer ${tokenOf('x')}` } })).rejects.toBeTruthy();
    expect(sent).toEqual([`Bearer ${tokenOf('x')}`]);
    expect(refreshCount()).toBe(0);
    expect(switched).toBe(1);
    expect(localStorage.getItem('auth_token')).toBe(tokenOf('y'));
  });

  it('a storage event that changes the token to another person announces the switch once', () => {
    storeSession(tokenOf('x'), 900);
    otherTabSignsIn(tokenOf('y'));
    window.dispatchEvent(new StorageEvent('storage', { key: 'auth_token' }));
    window.dispatchEvent(new StorageEvent('storage', { key: 'auth_expires_at' }));
    expect(switched).toBe(1);
  });

  it('a storage event with a renewed token of the same person announces nothing', () => {
    storeSession(tokenOf('x'), 900);
    otherTabSignsIn(tokenOf('x', 'v2'));
    window.dispatchEvent(new StorageEvent('storage', { key: 'auth_token' }));
    expect(switched).toBe(0);
  });
});
