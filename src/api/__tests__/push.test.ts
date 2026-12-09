import { beforeEach, describe, expect, it, vi } from 'vitest';

import apiClient from '../client';
import { getPushBadge, getPushConfig, registerPushSubscription, removePushSubscription } from '../push';

vi.mock('../client', () => ({ default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } }));

describe('push API client', () => {
  beforeEach(() => {
    vi.mocked(apiClient.get).mockReset();
    vi.mocked(apiClient.post).mockReset();
    vi.mocked(apiClient.delete).mockReset();
  });

  it('getPushConfig normalizes the response', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { enabled: true, vapid_public_key: 'K' } });
    expect(await getPushConfig()).toEqual({ enabled: true, vapid_public_key: 'K' });
    expect(apiClient.get).toHaveBeenCalledWith('/push/config');
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: {} });
    expect(await getPushConfig()).toEqual({ enabled: false, vapid_public_key: null });
  });

  it('registerPushSubscription posts the body', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { id: 'x' } });
    const body = { endpoint: 'e', keys: { p256dh: 'p', auth: 'a' }, user_agent: 'ua' };
    expect(await registerPushSubscription(body)).toEqual({ id: 'x' });
    expect(apiClient.post).toHaveBeenCalledWith('/push/subscriptions', body);
  });

  it('removePushSubscription sends the endpoint as body and an explicit token when given', async () => {
    vi.mocked(apiClient.delete).mockResolvedValue({ data: undefined });
    await removePushSubscription('e');
    expect(apiClient.delete).toHaveBeenLastCalledWith('/push/subscriptions', { data: { endpoint: 'e' } });
    await removePushSubscription('e', { token: 't' });
    expect(apiClient.delete).toHaveBeenLastCalledWith('/push/subscriptions', { data: { endpoint: 'e' }, headers: { Authorization: 'Bearer t' }, skipAuthExpired: true });
  });

  it('getPushBadge clamps to a non negative integer', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { count: 4 } });
    expect(await getPushBadge()).toEqual({ count: 4 });
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { count: null } });
    expect(await getPushBadge()).toEqual({ count: 0 });
  });
});
