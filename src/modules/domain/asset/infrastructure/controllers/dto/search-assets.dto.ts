import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { AssetPageDto } from './asset-page.dto';

/** Параметры GET api/v1/assets/search. */
export class SearchAssetsDto extends AssetPageDto {
  /** Искомая подстрока: ищется в type, slug и name без учёта регистра. */
  @Transform(({ value }: { value: unknown }): unknown =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  public readonly text!: string;
}
