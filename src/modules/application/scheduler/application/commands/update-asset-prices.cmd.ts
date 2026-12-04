import { EAssetType } from '@domain/asset/domain/e-asset-type';

/** Обновляет цену каждого ассета заданного типа. Ассеты обработчик выбирает сам. */
export class UpdateAssetPricesCommand {
  constructor(public readonly type: EAssetType) {}
}
