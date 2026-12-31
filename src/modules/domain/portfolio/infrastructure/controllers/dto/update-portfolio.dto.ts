import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  ValidateIf,
} from 'class-validator';
import { PortfolioPositionSource } from '@domain/portfolio/domain/portfolio.record';

const POSITION_SOURCES: readonly string[] = ['bybit', 'tinvest'];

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

  /** undefined — не трогать, null — отвязать, строка — привязать. */
  @ValidateIf((_object, value) => value !== undefined && value !== null)
  @IsIn(POSITION_SOURCES)
  public readonly positionSource?: PortfolioPositionSource | null;

  /** Для tintvest обязателен; null сбрасывает счёт. */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  public readonly accountId?: string | null;

  @IsOptional()
  @IsBoolean()
  public readonly autoAdd?: boolean;

  @IsOptional()
  @IsBoolean()
  public readonly autoDelete?: boolean;
}
