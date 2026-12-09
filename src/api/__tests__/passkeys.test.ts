import { AxiosError } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../client', () => ({ default: { post: vi.fn(), get: vi.fn(), delete: vi.fn() } }));

import apiClient from '../client';
import { getLoginOptions } from '../passkeys';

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
