import { IsNotEmpty, IsString } from 'class-validator';

export class UpdatePortfolioItemDto {
  /** Десятичная строка больше нуля, например "0.5". */
  @IsString()
  @IsNotEmpty()
  public readonly quantity!: string;
}
