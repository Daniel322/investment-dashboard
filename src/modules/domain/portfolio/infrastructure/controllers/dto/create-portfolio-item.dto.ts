import {
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';

export class CreatePortfolioItemDto {
  @IsUUID()
  public readonly assetId!: string;

  /** Десятичная строка больше нуля, например "0.5". */
  @IsString()
  @IsNotEmpty()
  public readonly quantity!: string;

  /** Неотрицательная десятичная строка в USD; без неё берётся рыночная цена. */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  public readonly price?: string;

  /** Дата и время покупки в ISO 8601; без неё датой покупки считается момент записи. */
  @IsOptional()
  @IsISO8601()
  public readonly purchasedAt?: string;
}
