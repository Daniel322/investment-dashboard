import { Inject, Injectable } from '@nestjs/common';
import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';
import {
  ITInvestmentsService,
  TInvestInstrumentPosition,
} from '@infrastructure/t-investments/application/t-investments.service.interface';
import {
  AccountPositionRecord,
  IPositionSource,
} from '@application/investment-providers/application/position-source.interface';

/** Типы инструментов, которые мапятся в ассеты. */
const SUPPORTED_KINDS: Record<string, string> = {
  INSTRUMENT_TYPE_SHARE: 'stock',
  INSTRUMENT_TYPE_ETF: 'stock',
  INSTRUMENT_TYPE_BOND: 'bond',
  INSTRUMENT_TYPE_CURRENCY: 'gold',
};

const GOLD_TICKER = 'GLDRUB_TOM';

/**
 * Источник позиций Т-Инвестиций.
 *
 * Инструменты портфеля мапятся в ассеты по FIGI: тикер и название достаются
 * из полного описания инструмента. Валютные позиции портфеля пропускаются —
 * наличные уже приходят из денежного блока счёта; исключение — золото
 * GLDRUB_TOM, единственный инструмент типа currency, который считается
 * ассетом. Деньги счёта (доступные плюс заблокированные) отдаются как
 * записи типа cash с кодом валюты в слаге.
 */
@Injectable()
export class TInvestmentsPositionSource implements IPositionSource {
  public readonly name = 'tinvest';

  constructor(
    @Inject(ITInvestmentsService)
    private readonly service: ITInvestmentsService,
  ) {}

  public async positions(
    context: IContext,
    accountId: string | null,
  ): Promise<Result<AccountPositionRecord[], Error>> {
    if (accountId === null || accountId === '') {
      return Result.fail(
        new Error('The tintvest source requires an account id'),
      );
    }

    const portfolio = await this.service.getPortfolio(context, accountId);
    if (portfolio.isExceptional()) {
      return Result.fail(portfolio.exception);
    }

    const records: AccountPositionRecord[] = [];
    for (const position of portfolio.value) {
      const record = await this.instrumentRecord(context, position);
      if (record !== undefined) {
        records.push(record);
      }
    }

    const money = await this.service.getMoneyPositions(context, accountId);
    if (money.isExceptional()) {
      return Result.fail(money.exception);
    }

    for (const position of money.value) {
      records.push({
        name: position.currency,
        slug: position.currency,
        type: 'cash',
        quantity: position.quantity,
      });
    }

    return Result.success(records);
  }

  /** Запись счёта по инструменту; валюты пропускаются, кроме золота. */
  private async instrumentRecord(
    context: IContext,
    position: TInvestInstrumentPosition,
  ): Promise<AccountPositionRecord | undefined> {
    const instrument = await this.service.getInstrument(
      context,
      position.figi,
    );
    if (instrument.isExceptional() || instrument.value === undefined) {
      return undefined;
    }

    const kind = instrument.value.type;
    if (kind === 'INSTRUMENT_TYPE_CURRENCY' && instrument.value.ticker !== GOLD_TICKER) {
      // Валютная пара портфеля: наличные этой валюты уже в денежном блоке.
      return undefined;
    }

    const type = SUPPORTED_KINDS[kind];
    if (type === undefined) {
      // Фьючерсы, опционы, ноты: не поддерживаются, попадут в отчёт.
      return {
        name: instrument.value.name,
        slug: instrument.value.ticker.toLowerCase(),
        type: kind,
        quantity: position.quantity,
      };
    }

    return {
      name: instrument.value.name,
      slug: instrument.value.ticker.toLowerCase(),
      type,
      quantity: position.quantity,
    };
  }
}
