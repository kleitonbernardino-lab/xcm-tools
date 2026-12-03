import type { PolkadotApi } from '@paraspell/sdk-core';
import { UnsupportedOperationError } from '@paraspell/sdk-core';
import { createChainClient, type TChain } from '@paraspell/sdk-pjs';
import { describe, expect, it, vi } from 'vitest';

import type { TPapiSwapOptions } from '../types';
import BifrostExchange from './Bifrost/BifrostExchange';
import HydrationExchange from './Hydration/HydrationExchange';

const ALICE_SUBSTRATE = '5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY'; // prefix 42
const ALICE_HYDRATION = '7NPoMQbiA6trJKkjB35uk96MeJD4PGWkLQLH7k7hXEkZpiba'; // prefix 63
const BOB_SUBSTRATE = '5FHneW46xGXgs5mUiveU4sbTyGBzmstUspZC92UhjJM694ty';

const mockApi = {
  accountToHex: vi.fn((addr: string) => {
    if (addr === ALICE_SUBSTRATE || addr === ALICE_HYDRATION) {
      return '0xd43593c715fdd31c61141abd04a99fd6822c8558854ccde39a5684e7a56da27d';
    }
    if (addr === BOB_SUBSTRATE) {
      return '0x8eaf04151687736326c9fea17e25fc5287613693c912909cb226aa4794f26a48';
    }
    return '0x00';
  }),
} as unknown as PolkadotApi<unknown, unknown, unknown>;

vi.mock('@paraspell/sdk-pjs', async () => {
  const actual = await vi.importActual('@paraspell/sdk-pjs');
  return {
    ...actual,
    createChainClient: vi.fn().mockResolvedValue('mockApiPromise'),
  };
});

describe('ExchangeChain', () => {
  it('should create an Api instance correctly', async () => {
    const mockChain: TChain = 'BifrostPolkadot';
    const exchangeChain = new BifrostExchange(mockChain);
    const apiInstance = await exchangeChain.createApiInstance();
    expect(createChainClient).toHaveBeenCalledWith(mockChain, undefined);
    expect(apiInstance).toBe('mockApiPromise');
  });

  it('rejects a swap recipient different from the sender when the exchange does not support it', async () => {
    const exchangeChain = new HydrationExchange('Hydration');

    await expect(
      exchangeChain.swapCurrency(
        { sender: 'sender', recipient: 'recipient' } as TPapiSwapOptions<unknown, unknown, unknown>,
        0n,
      ),
    ).rejects.toThrow(UnsupportedOperationError);
  });

  it('accepts a swap recipient with a different SS58 prefix representing the same account', async () => {
    const exchangeChain = new HydrationExchange('Hydration');
    const buildSwapSpy = vi
      .spyOn(exchangeChain as unknown as { buildSwap: () => Promise<unknown> }, 'buildSwap')
      .mockResolvedValue({ tx: {}, amountOut: 100n });

    await expect(
      exchangeChain.swapCurrency(
        {
          sender: ALICE_SUBSTRATE,
          recipient: ALICE_HYDRATION,
          api: mockApi,
        } as TPapiSwapOptions<unknown, unknown, unknown>,
        0n,
      ),
    ).resolves.toBeDefined();

    expect(buildSwapSpy).toHaveBeenCalledWith(
      expect.objectContaining({ recipient: ALICE_HYDRATION }),
      0n,
    );
  });

  it('rejects a swap recipient when accounts are different and exchange does not support it', async () => {
    const exchangeChain = new HydrationExchange('Hydration');

    await expect(
      exchangeChain.swapCurrency(
        {
          sender: ALICE_SUBSTRATE,
          recipient: BOB_SUBSTRATE,
          api: mockApi,
        } as TPapiSwapOptions<unknown, unknown, unknown>,
        0n,
      ),
    ).rejects.toThrow(UnsupportedOperationError);
  });
});
