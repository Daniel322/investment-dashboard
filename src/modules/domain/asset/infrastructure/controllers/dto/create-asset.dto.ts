import { IsEnum, IsNotEmpty, IsNumber, IsString } from 'class-validator';
import { EAssetType } from '@domain/asset/domain/e-asset-type';

export class CreateAssetDto {
  @IsString()
  @IsNotEmpty()
  public readonly name!: string;

  @IsString()
  @IsNotEmpty()
  public readonly slug!: string;

  @IsEnum(EAssetType)
  public readonly type!: EAssetType;

  /** Десятичная строка в USD, например "97543.21". */
  @IsString()
  @IsNotEmpty()
  public readonly price!: string;

  @IsNumber()
  public readonly rate!: number;
}
