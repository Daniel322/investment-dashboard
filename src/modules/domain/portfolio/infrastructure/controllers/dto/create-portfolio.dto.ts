import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsString,
  IsUUID,
  IsOptional,
  Length,
} from 'class-validator';

export class CreatePortfolioDto {
  /** Непустая строка до 100 знаков после обрезки пробелов. */
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : (value as string),
  )
  @IsString()
  @IsNotEmpty()
  @Length(1, 100)
  public readonly name!: string;

  /** UUID родительского баланса; без него или с null баланс становится корнем. */
  @IsOptional()
  @IsUUID()
  public readonly parentId?: string | null;
}
