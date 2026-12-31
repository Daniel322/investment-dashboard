import { Inject, Injectable } from '@nestjs/common';
import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';
import {
  AccountPositionRecord,
  IPositionSource,
} from '@application/investment-providers/application/position-source.interface';
import { IBybitService } from '@infrastructure/bybit/application/bybit.service.interface';

/** Источник позиций Bybit: каждая монета — запись счёта типа crypto. */
@Injectable()
export class BybitPositionSource implements IPositionSource {
  public readonly name = 'bybit';

  constructor(
    @Inject(IBybitService)
    private readonly bybitService: IBybitService,
  ) {}

  public async positions(
    context: IContext,
    _accountId: string | null,
  ): Promise<Result<AccountPositionRecord[], Error>> {
    const positions = await this.bybitService.getPositions(context);
    if (positions.isExceptional()) {
      return Result.fail(positions.exception);
    }

    return Result.success(
      positions.value.map((position) => ({
        name: position.coin,
        slug: position.coin.toLowerCase(),
        type: 'crypto',
        quantity: position.quantity,
      })),
    );
  }
}
