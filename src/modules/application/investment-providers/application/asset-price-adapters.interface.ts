import { EAssetType } from '@domain/asset/domain/e-asset-type';
import type { IAssetPriceAdapter } from './asset-price.adapter.interface';

export const IAssetPriceAdapters = Symbol('IAssetPriceAdapters');

/** Адаптеры цен по типу ассета: на каждый тип приходится не больше одного. */
export type IAssetPriceAdapters = {
  /** Типы ассетов, для которых есть адаптер. */
  readonly types: readonly EAssetType[];
  /** Адаптер типа или undefined, если цену такого типа получать не умеют. */
  forType(type: EAssetType): IAssetPriceAdapter | undefined;
};
