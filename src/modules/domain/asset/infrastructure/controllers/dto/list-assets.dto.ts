import { IsEnum, IsOptional } from 'class-validator';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { AssetPageDto } from './asset-page.dto';

/** Параметры GET api/v1/assets/list. */
export class ListAssetsDto extends AssetPageDto {
  /** Тип ассета; без него — все ассеты. */
  @IsOptional()
  @IsEnum(EAssetType)
  public readonly type?: EAssetType;
}
