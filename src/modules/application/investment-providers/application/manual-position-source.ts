import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';
import { AccountPositionRecord } from './position-source.interface';

/** Ручная заглушка: источник позиций, вызываемый напрямую тестами. */
export class ManualPositionSource {
  constructor(
    public readonly name: string,
    private readonly positionsResult: () => Promise<
      Result<AccountPositionRecord[], Error>
    >,
  ) {}

  public positions(
    _context: IContext,
  ): Promise<Result<AccountPositionRecord[], Error>> {
    return this.positionsResult();
  }
}
