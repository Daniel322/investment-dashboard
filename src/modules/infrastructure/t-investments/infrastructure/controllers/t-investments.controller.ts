import { randomUUID } from 'node:crypto';
import {
  Controller,
  Get,
  Headers,
  Inject,
  InternalServerErrorException,
  Param,
  Query,
} from '@nestjs/common';
import { Context } from '@common/context/context';
import { Price } from '@common/value-objects/price';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import {
  ITInvestmentsService,
  TInvestAccount,
  TInvestInstrumentPosition,
  TInvestMoneyPosition,
  TInvestmentsInstrumentShort,
} from '@infrastructure/t-investments/application/t-investments.service.interface';
import {
  T_INVESTMENTS_GOLD_TICKER,
  TInvestmentsAssetPriceAdapter,
} from '@infrastructure/t-investments/infrastructure/adapters/t-investments-asset-price.adapter';
import { ITInvestmentsAssetPriceAdapter } from '@infrastructure/t-investments/infrastructure/adapters/t-investments-asset-price.adapter.provider';
import { GetPriceDto } from '@infrastructure/t-investments/infrastructure/controllers/dto/get-price.dto';

/** Отладочные ручки Т-Инвестиций: поиск инструментов и цена через адаптер. */
@Controller('api/v1/mod/t-investments')
export class TInvestmentsController {
  constructor(
    @Inject(ITInvestmentsService)
    private readonly service: ITInvestmentsService,
    @Inject(ITInvestmentsAssetPriceAdapter)
    private readonly adapter: TInvestmentsAssetPriceAdapter,
  ) {}

  @Get('instruments/:query')
  public async findInstruments(
    @Param('query') query: string,
    @Headers('x-request-id') requestId?: string,
  ): Promise<{ instruments: TInvestmentsInstrumentShort[] }> {
    const context = new Context(requestId ?? randomUUID());

    const result = await this.service.findInstruments(context, query);
    if (result.isExceptional()) {
      throw new InternalServerErrorException(result.exception.message);
    }

    return { instruments: result.value };
  }

  @Get('prices/:ticker')
  public async getPrice(
    @Param('ticker') ticker: string,
    @Query() query: GetPriceDto,
    @Headers('x-request-id') requestId?: string,
  ): Promise<{ ticker: string; type: EAssetType; price: Price }> {
    const context = new Context(requestId ?? randomUUID());

    const result = await this.adapter.getPrice(
      context,
      debugAsset(ticker, query.type),
    );
    if (result.isExceptional()) {
      throw new InternalServerErrorException(result.exception.message);
    }

    // Для золота слаг не используется: адаптер всегда берёт пару к рублю.
    const priced =
      query.type === EAssetType.Gold
        ? T_INVESTMENTS_GOLD_TICKER
        : ticker.toUpperCase();

    return { ticker: priced, type: query.type, price: result.value };
  }

  @Get('accounts')
  public async getAccounts(
    @Headers('x-request-id') requestId?: string,
  ): Promise<{ accounts: TInvestAccount[] }> {
    const context = new Context(requestId ?? randomUUID());

    const result = await this.service.getAccounts(context);
    if (result.isExceptional()) {
      throw new InternalServerErrorException(result.exception.message);
    }

    return { accounts: result.value };
  }

  @Get('positions/:accountId')
  public async getPositions(
    @Param('accountId') accountId: string,
    @Headers('x-request-id') requestId?: string,
  ): Promise<{
    instruments: TInvestInstrumentPosition[];
    money: TInvestMoneyPosition[];
  }> {
    const context = new Context(requestId ?? randomUUID());

    const portfolio = await this.service.getPortfolio(context, accountId);
    if (portfolio.isExceptional()) {
      throw new InternalServerErrorException(portfolio.exception.message);
    }

    const money = await this.service.getMoneyPositions(context, accountId);
    if (money.isExceptional()) {
      throw new InternalServerErrorException(money.exception.message);
    }

    return { instruments: portfolio.value, money: money.value };
  }
}

/** Ассет, под которым адаптер получает цену: для отладки хватает тикера и типа. */
function debugAsset(ticker: string, type: EAssetType): AssetRecord {
  const now = new Date();

  return {
    id: `debug-${ticker}`,
    name: ticker,
    slug: ticker.toLowerCase(),
    type,
    price: 0,
    rate: 0,
    created_at: now,
    updated_at: now,
  };
}
