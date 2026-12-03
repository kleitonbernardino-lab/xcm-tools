import type { PolkadotApi, TAssetInfo } from '@paraspell/sdk-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type ExchangeChain from '../exchanges/ExchangeChain';
import type { TBuildTransactionsOptions } from '../types';

const createApiForChainSpy = vi.fn().mockResolvedValue({ getApi: vi.fn().mockReturnValue({}) });
const mockApi = {
  createApiForChain: createApiForChainSpy,
} as unknown as PolkadotApi<unknown, unknown, unknown>;
import { MOCK_TRANSFER_OPTIONS } from '../utils/testUtils';
import { calculateFromExchangeFee } from './createSwapTx';
import { selectBestExchange } from './selectBestExchange';
import { selectBestExchangeCommon } from './selectBestExchangeCommon';

vi.mock('./createSwapTx');
vi.mock('./selectBestExchangeCommon');

const dummyDex = (supportsRecipient = false): ExchangeChain =>
  ({
    chain: 'Acala',
    exchangeChain: 'Acala',
    supportsRecipient,
    createApiInstance: vi.fn().mockResolvedValue({}),
    createApiInstancePapi: vi.fn().mockResolvedValue({}),
    swapCurrency: vi.fn().mockResolvedValue({ amountOut: '123' }),
  }) as unknown as ExchangeChain;

const fee = 10n;

describe('selectBestExchange', () => {
  let baseOptions: TBuildTransactionsOptions<unknown, unknown, unknown>;

  beforeEach(() => {
    vi.resetAllMocks();

    createApiForChainSpy.mockResolvedValue({
      getApi: vi.fn().mockReturnValue({}),
    });

    baseOptions = {
      ...MOCK_TRANSFER_OPTIONS,
      currencyFrom: { id: '18446744073709551619' },
      currencyTo: { symbol: 'HDX' },
      exchange: 'Acala',
      api: mockApi,
    };

    // fee helper always returns the same deterministic value
    vi.mocked(calculateFromExchangeFee).mockResolvedValue(fee);
  });

  it('resolves with the “best” exchange and forwards the fee to swapCurrency', async () => {
    const dex = dummyDex();

    vi.mocked(selectBestExchangeCommon).mockImplementation(
      async (_options, _originApi, candidateFn) => {
        await candidateFn(
          dex,
          baseOptions.currencyFrom as TAssetInfo,
          baseOptions.currencyTo as TAssetInfo,
          _options,
          '0',
        );

        return dex;
      },
    );

    const spy = vi.spyOn(dex, 'swapCurrency');

    const originApi = undefined;

    const result = await selectBestExchange(baseOptions, originApi);

    expect(selectBestExchangeCommon).toHaveBeenCalledWith(
      baseOptions,
      originApi,
      expect.any(Function),
    );

    expect(result).toBe(dex);

    expect(calculateFromExchangeFee).toHaveBeenCalledTimes(1);

    expect(vi.mocked(spy).mock.calls[0][1]).toBe(fee);
  });

  it('propagates errors from selectBestExchangeCommon (e.g. unsupported asset)', async () => {
    const failingOptions: TBuildTransactionsOptions<unknown, unknown, unknown> & {
      api: PolkadotApi<unknown, unknown, unknown>;
    } = {
      ...MOCK_TRANSFER_OPTIONS,
      currencyFrom: { id: 'xyz' },
      currencyTo: { id: '1000099' },
      exchange: 'Acala',
      api: mockApi,
    };

    const err = new Error(
      `Currency ${JSON.stringify(failingOptions.currencyFrom)} is not supported`,
    );

    vi.mocked(selectBestExchangeCommon).mockRejectedValue(err);

    const originApi = undefined;

    await expect(selectBestExchange(failingOptions, originApi)).rejects.toThrow(err);
  });

  it('preserves recipient when exchange does not support recipient and execute/destination is unavailable', async () => {
    const dex = dummyDex(false);

    const optionsWithRecipient: TBuildTransactionsOptions<unknown, unknown, unknown> = {
      ...baseOptions,
      from: undefined,
      to: undefined,
      recipient: '5FHneW46xGXgs5mUiveU4sbTyGBzmstUspZC92UhjJM694ty',
    };

    vi.mocked(selectBestExchangeCommon).mockImplementation(
      async (_options, _originApi, candidateFn) => {
        await candidateFn(
          dex,
          optionsWithRecipient.currencyFrom as TAssetInfo,
          optionsWithRecipient.currencyTo as TAssetInfo,
          _options,
          '0',
        );

        return dex;
      },
    );

    const spy = vi.spyOn(dex, 'swapCurrency');
    await selectBestExchange(optionsWithRecipient, undefined);

    expect(spy).toHaveBeenCalledTimes(1);
    const swapOptions = vi.mocked(spy).mock.calls[0][0];
    expect(swapOptions.recipient).toBe(optionsWithRecipient.recipient);
  });

  it('masks recipient to sender during quote evaluation when exchange supports recipient', async () => {
    const dex = dummyDex(true);

    const optionsWithRecipient: TBuildTransactionsOptions<unknown, unknown, unknown> = {
      ...baseOptions,
      recipient: '5FHneW46xGXgs5mUiveU4sbTyGBzmstUspZC92UhjJM694ty',
    };

    vi.mocked(selectBestExchangeCommon).mockImplementation(
      async (_options, _originApi, candidateFn) => {
        await candidateFn(
          dex,
          optionsWithRecipient.currencyFrom as TAssetInfo,
          optionsWithRecipient.currencyTo as TAssetInfo,
          _options,
          '0',
        );

        return dex;
      },
    );

    const spy = vi.spyOn(dex, 'swapCurrency');
    await selectBestExchange(optionsWithRecipient, undefined);

    expect(spy).toHaveBeenCalledTimes(1);
    const swapOptions = vi.mocked(spy).mock.calls[0][0];
    expect(swapOptions.recipient).toBe(optionsWithRecipient.sender);
  });

  it('masks recipient to sender when destination is specified even if exchange lacks recipient support', async () => {
    const dex = dummyDex(false);

    const optionsWithDest: TBuildTransactionsOptions<unknown, unknown, unknown> = {
      ...baseOptions,
      to: 'Polkadot',
      recipient: '5FHneW46xGXgs5mUiveU4sbTyGBzmstUspZC92UhjJM694ty',
    };

    vi.mocked(selectBestExchangeCommon).mockImplementation(
      async (_options, _originApi, candidateFn) => {
        await candidateFn(
          dex,
          optionsWithDest.currencyFrom as TAssetInfo,
          optionsWithDest.currencyTo as TAssetInfo,
          _options,
          '0',
        );

        return dex;
      },
    );

    const spy = vi.spyOn(dex, 'swapCurrency');
    await selectBestExchange(optionsWithDest, undefined);

    expect(spy).toHaveBeenCalledTimes(1);
    const swapOptions = vi.mocked(spy).mock.calls[0][0];
    expect(swapOptions.recipient).toBe(optionsWithDest.sender);
  });
});
