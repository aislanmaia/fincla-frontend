import { beforeEach, describe, expect, it, vi } from 'vitest';

import apiClient from '../client';
import {
  createPersonalKey,
  listConnectorGrants,
  revokeConnectorGrant,
  setConnectorGrantPaused,
} from '../connector';

vi.mock('../client', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

describe('connector API client', () => {
  beforeEach(() => {
    vi.mocked(apiClient.get).mockReset();
    vi.mocked(apiClient.post).mockReset();
    vi.mocked(apiClient.patch).mockReset();
    vi.mocked(apiClient.delete).mockReset();
  });

  it('lists grants', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { items: [], personal_keys_allowed: false } });
    const out = await listConnectorGrants();
    expect(apiClient.get).toHaveBeenCalledWith('/connector/grants');
    expect(out.personal_keys_allowed).toBe(false);
  });

  it('pauses and resumes with the paused flag only', async () => {
    vi.mocked(apiClient.patch).mockResolvedValue({ data: { id: 'g1', status: 'paused' } });
    await setConnectorGrantPaused('g1', true);
    expect(apiClient.patch).toHaveBeenLastCalledWith('/connector/grants/g1', { paused: true });
    await setConnectorGrantPaused('g1', false);
    expect(apiClient.patch).toHaveBeenLastCalledWith('/connector/grants/g1', { paused: false });
  });

  it('revokes with DELETE', async () => {
    vi.mocked(apiClient.delete).mockResolvedValueOnce({ data: undefined });
    await revokeConnectorGrant('g1');
    expect(apiClient.delete).toHaveBeenCalledWith('/connector/grants/g1');
  });

  it('creates a personal key', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { key: 'fcl_pat_x' } });
    const out = await createPersonalKey({ label: 'Bot', organization_ids: ['o1'] });
    expect(apiClient.post).toHaveBeenCalledWith('/connector/personal-keys', { label: 'Bot', organization_ids: ['o1'] });
    expect(out.key).toBe('fcl_pat_x');
  });
});
