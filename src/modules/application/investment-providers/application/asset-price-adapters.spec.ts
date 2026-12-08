import { AppError } from '@common/errors/app.error';
import { Price } from '@common/value-objects/price';
import { Result } from '@common/utils/result';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import type { IAssetPriceAdapter } from './asset-price.adapter.interface';
import { AssetPriceAdapters } from './asset-price-adapters';

describe('AssetPriceAdapters', () => {
  it('returns the adapter that serves the type', () => {
    const stock = adapter([EAssetType.Stock]);
    const gold = adapter([EAssetType.Gold]);
    const adapters = new AssetPriceAdapters([stock, gold]);

    expect(adapters.forType(EAssetType.Stock)).toBe(stock);
    expect(adapters.forType(EAssetType.Gold)).toBe(gold);
    expect(adapters.types).toEqual([EAssetType.Stock, EAssetType.Gold]);
  });

  it('returns undefined for a type nobody serves', () => {
    const adapters = new AssetPriceAdapters([adapter([EAssetType.Stock])]);

    expect(adapters.forType(EAssetType.Crypto)).toBeUndefined();
  });

  it('serves every type an adapter declares', () => {
    const multi = adapter([EAssetType.Stock, EAssetType.Gold]);
    const adapters = new AssetPriceAdapters([multi]);

    expect(adapters.forType(EAssetType.Gold)).toBe(multi);
  });

  it('fails at creation when two adapters claim the same type', () => {
    expect(
      () =>
        new AssetPriceAdapters([
          adapter([EAssetType.Crypto]),
          adapter([EAssetType.Cash, EAssetType.Crypto]),
        ]),
    ).toThrow(new AppError('Two price adapters claim asset type "crypto"'));
  });
});

function adapter(assetTypes: readonly EAssetType[]): IAssetPriceAdapter {
  return {
    assetTypes,
    getPrice: () => Promise.resolve(Result.success(Price.fromMinor(100))),
  };
}
