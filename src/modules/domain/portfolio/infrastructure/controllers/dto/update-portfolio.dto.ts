import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  ValidateIf,
} from 'class-validator';

export class UpdatePortfolioDto {
  /**
   * Поле без изменения — undefined, поэтому ValidateIf, а не IsOptional:
   * тот пропускает и null, а name: null должно давать 400.
   */
  @ValidateIf((_object, value) => value !== undefined)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : (value as string),
  )
  @IsString()
  @IsNotEmpty()
  @Length(1, 100)
  public readonly name?: string;

  /** undefined — родителя не трогать, null — сделать корнем, UUID — перенести. */
  @IsOptional()
  @IsUUID()
  public readonly parentId?: string | null;
}
