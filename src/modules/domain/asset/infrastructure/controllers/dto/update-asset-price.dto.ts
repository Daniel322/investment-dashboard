import { IsNotEmpty, IsString } from 'class-validator';

/** Тело PATCH api/v1/assets/:id/price. */
export class UpdateAssetPriceDto {
  /** Новая цена — десятичная строка в USD, неотрицательная. */
  @IsString()
  @IsNotEmpty()
  public readonly price!: string;
}
