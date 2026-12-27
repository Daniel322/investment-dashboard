import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import type { IAssetPriceAdapter } from '@application/investment-providers/application/asset-price.adapter.interface';
import { NominalAssetPriceAdapter } from './nominal-asset-price.adapter';

describe('NominalAssetPriceAdapter', () => {
  const context = createContext();

  it('keeps the types it is created for', () => {
    const adapter = new NominalAssetPriceAdapter([
      EAssetType.Cash,
      EAssetType.Usd,
    ]);

    expect(adapter.assetTypes).toEqual([EAssetType.Cash, EAssetType.Usd]);
  });

  it('prices any asset at one dollar', async () => {
    const adapter: IAssetPriceAdapter = new NominalAssetPriceAdapter([
      EAssetType.Cash,
    ]);

    const result = await adapter.getPrice(context, createRecord());

    expect(result.value.minor).toBe(100000000);
  });
});

function createContext(): IContext {
  return {
    requestId: 'request-1',
    getClient: () => undefined,
    setClient: () => Result.success(),
    clearClient: () => Result.success(),
    startSection: () => Result.success(),
    endSection: () => Result.success(),
  };
}

function createRecord(): AssetRecord {
  return {
    id: 'asset-1',
    name: 'Ruble cash',
    slug: 'rub',
    type: EAssetType.Cash,
    price: 100,
    rate: 0,
    created_at: new Date('2024-06-01T00:00:00.000Z'),
    updated_at: new Date('2024-06-01T00:00:00.000Z'),
  };
}
