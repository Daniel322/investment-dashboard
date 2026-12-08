import type { IContext } from '@common/context/context.interface';
import { Price } from '@common/value-objects/price';
import { Result } from '@common/utils/result';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { EAssetType } from '@domain/asset/domain/e-asset-type';

export const IAssetPriceAdapter = Symbol('IAssetPriceAdapter');

/**
 * Источник цены для ассетов определённых типов.
 *
 * Цена всегда в USD: пересчёт из валюты источника — забота адаптера.
 */
export type IAssetPriceAdapter = {
  /** Типы ассетов, цену которых адаптер умеет получать. */
  readonly assetTypes: readonly EAssetType[];
  getPrice(
    context: IContext,
    asset: AssetRecord,
  ): Promise<Result<Price, Error>>;
};
