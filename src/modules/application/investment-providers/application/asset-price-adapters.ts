import { AppError } from '@common/errors/app.error';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import type { IAssetPriceAdapter } from './asset-price.adapter.interface';
import type { IAssetPriceAdapters } from './asset-price-adapters.interface';

export class AssetPriceAdapters implements IAssetPriceAdapters {
  private readonly byType = new Map<EAssetType, IAssetPriceAdapter>();

  /** Повтор типа — ошибка сборки, поэтому бросается исключение. */
  constructor(adapters: readonly IAssetPriceAdapter[]) {
    for (const adapter of adapters) {
      for (const type of adapter.assetTypes) {
        if (this.byType.has(type)) {
          throw new AppError(`Two price adapters claim asset type "${type}"`);
        }

        this.byType.set(type, adapter);
      }
    }
  }

  public get types(): readonly EAssetType[] {
    return [...this.byType.keys()];
  }

  public forType(type: EAssetType): IAssetPriceAdapter | undefined {
    return this.byType.get(type);
  }
}
