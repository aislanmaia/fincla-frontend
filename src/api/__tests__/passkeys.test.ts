import { AxiosError } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../client', () => ({ default: { post: vi.fn(), get: vi.fn(), delete: vi.fn() } }));

import apiClient from '../client';
import { getLoginOptions, getRegistrationOptions } from '../passkeys';

const post = vi.mocked(apiClient.post);
const OPTIONS = { challenge_id: 'c1', options: {} };
const gatewayError = () => new AxiosError('bad gateway', 'ERR_BAD_RESPONSE', undefined, undefined, { status: 503, data: {} } as never);
const wrongError = () => new AxiosError('nope', 'ERR_BAD_REQUEST', undefined, undefined, { status: 401, data: {} } as never);

beforeEach(() => { vi.useFakeTimers(); post.mockReset(); });
afterEach(() => { vi.useRealTimers(); });

describe('getLoginOptions', () => {
  it('retries a transient failure like the password login does', async () => {
    post.mockRejectedValueOnce(gatewayError()).mockResolvedValueOnce({ data: OPTIONS });
    const pending = getLoginOptions();
    await vi.advanceTimersByTimeAsync(10_000);
    await expect(pending).resolves.toEqual(OPTIONS);
    expect(post).toHaveBeenCalledTimes(2);
    expect(post.mock.calls[0][2]).toEqual({ skipAuthExpired: true });
  });

  it('does not retry a definitive failure', async () => {
    post.mockRejectedValue(wrongError());
    await expect(getLoginOptions()).rejects.toBeTruthy();
    expect(post).toHaveBeenCalledTimes(1);
  });
});

const statusError = (status: number, data: unknown = {}) => new AxiosError('x', 'ERR_BAD_REQUEST', undefined, undefined, { status, data } as never);

describe('getLoginOptions with 429 / 403', () => {
  it.each([429, 403])('does not retry a %s (waiting is the backend’s ask)', async (status) => {
    post.mockRejectedValue(statusError(status, { detail: { code: 'too_many_attempts', retry_after: 60 } }));
    await expect(getLoginOptions()).rejects.toBeTruthy();
    expect(post).toHaveBeenCalledTimes(1);
  });
});

describe('getRegistrationOptions', () => {
  it('sends no body at first', async () => {
    post.mockResolvedValue({ data: OPTIONS });
    await expect(getRegistrationOptions()).resolves.toEqual(OPTIONS);
    expect(post).toHaveBeenCalledWith('/auth/passkeys/registration/options');
  });

  it('sends current_password when given', async () => {
    post.mockResolvedValue({ data: OPTIONS });
    await getRegistrationOptions('s3nha');
    expect(post).toHaveBeenCalledWith('/auth/passkeys/registration/options', { current_password: 's3nha' });
  });

  it('lets a 403 / 429 reach the caller untouched (no retry here)', async () => {
    const reauth = statusError(403, { detail: { code: 'passkey_reauth_required', message: 'x' } });
    post.mockRejectedValue(reauth);
    await expect(getRegistrationOptions()).rejects.toBe(reauth);
    expect(post).toHaveBeenCalledTimes(1);
  });
});

describe('getLoginOptions quick', () => {
  it('makes a single attempt (the tap would expire during retries)', async () => {
    post.mockRejectedValue(gatewayError());
    await expect(getLoginOptions({ quick: true })).rejects.toBeTruthy();
    expect(post).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[0][2]).toEqual({ skipAuthExpired: true });
  });
});
