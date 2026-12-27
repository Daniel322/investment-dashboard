import { IsIn } from 'class-validator';
import { EAssetType } from '@domain/asset/domain/e-asset-type';

/** Параметры GET api/v1/mod/t-investments/prices/:ticker. */
export class GetPriceDto {
  /** Тип ассета: от него зависит, какие инструменты искать по тикеру. */
  @IsIn([EAssetType.Stock, EAssetType.Gold, EAssetType.Bond, EAssetType.Cash])
  public readonly type: EAssetType = EAssetType.Stock;
}
