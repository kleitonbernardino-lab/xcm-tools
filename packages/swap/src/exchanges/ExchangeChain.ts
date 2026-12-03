import type { TPapiApi } from '@paraspell/sdk';
import { createChainClient as createChainClientPapi } from '@paraspell/sdk';
import type { TApiOrUrl, TBuilderOptions, TExchangeChain } from '@paraspell/sdk-core';
import { compareAddresses, type PolkadotApi, UnsupportedOperationError } from '@paraspell/sdk-core';
import type { TPjsApi } from '@paraspell/sdk-pjs';
import { createChainClient } from '@paraspell/sdk-pjs';
import type { ApiPromise } from '@polkadot/api';

import type {
  TDexConfigStored,
  TExchangeApiType,
  TGetAmountOutOptionsFor,
  TGetDexConfigApi,
  TSwapOptionsFor,
  TSwapResult,
} from '../types';

const isSameRecipient = <TApi, TRes, TSigner, TCustomChain extends string = never>(
  api: PolkadotApi<TApi, TRes, TSigner, TCustomChain> | undefined,
  recipient: string,
  sender: string,
): boolean => {
  if (recipient === sender) return true;
  if (!api) return false;
  try {
    return compareAddresses(api, recipient, sender);
  } catch {
    return false;
  }
};

abstract class ExchangeChain<TApiType extends TExchangeApiType = TExchangeApiType> {
  private readonly _chain: TExchangeChain;

  constructor(chain: TExchangeChain) {
    this._chain = chain;
  }

  get chain(): TExchangeChain {
    return this._chain;
  }

  abstract readonly apiType: TApiType;

  readonly supportsRecipient: boolean = false;

  async swapCurrency<TApi, TRes, TSigner, TCustomChain extends string = never>(
    options: TSwapOptionsFor<TApi, TRes, TSigner, TApiType, TCustomChain>,
    toDestTransactionFee: bigint,
  ): Promise<TSwapResult<TRes>> {
    const { sender, destination, api } = options;
    const recipient = destination ? sender : options.recipient;

    if (!this.supportsRecipient && !isSameRecipient(api, recipient, sender)) {
      throw new UnsupportedOperationError(
        `${this.chain} cannot deposit swapped tokens to a different recipient.`,
      );
    }

    return this.buildSwap({ ...options, recipient }, toDestTransactionFee);
  }

  protected abstract buildSwap<TApi, TRes, TSigner, TCustomChain extends string = never>(
    options: TSwapOptionsFor<TApi, TRes, TSigner, TApiType, TCustomChain>,
    toDestTransactionFee: bigint,
  ): Promise<TSwapResult<TRes>>;

  abstract getAmountOut<TApi, TRes, TSigner, TCustomChain extends string = never>(
    options: TGetAmountOutOptionsFor<TApi, TRes, TSigner, TApiType, TCustomChain>,
  ): Promise<bigint>;

  abstract getDexConfig(api: TGetDexConfigApi<TApiType>): Promise<TDexConfigStored>;

  async createApiInstance(
    builderOptions?: TBuilderOptions<TApiOrUrl<TPjsApi>>,
  ): Promise<ApiPromise> {
    return createChainClient(this.chain, builderOptions);
  }

  async createApiInstancePapi(
    builderOptions?: TBuilderOptions<TApiOrUrl<TPapiApi>>,
  ): Promise<TPapiApi> {
    return createChainClientPapi(this.chain, builderOptions);
  }
}

export default ExchangeChain;
