import { randomUUID } from 'node:crypto';
import {
  Controller,
  Get,
  Headers,
  Inject,
  InternalServerErrorException,
  Param,
} from '@nestjs/common';
import { Context } from '@common/context/context';
import { Price } from '@common/value-objects/price';
import {
  BybitBalance,
  BybitPosition,
  IBybitService,
} from '@infrastructure/bybit/application/bybit.service.interface';

@Controller('api/v1/mod/bybit')
export class BybitController {
  constructor(
    @Inject(IBybitService)
    private readonly bybitService: IBybitService,
  ) {}

  @Get('prices/:symbol')
  public async getPrice(
    @Param('symbol') symbol: string,
    @Headers('x-request-id') requestId?: string,
  ): Promise<{ symbol: string; price: Price }> {
    const context = new Context(requestId ?? randomUUID());

    const result = await this.bybitService.getPrice(context, symbol);
    if (result.isExceptional()) {
      throw new InternalServerErrorException(result.exception.message);
    }

    return { symbol, price: result.value };
  }

  @Get('balance')
  public async getBalance(
    @Headers('x-request-id') requestId?: string,
  ): Promise<BybitBalance> {
    const context = new Context(requestId ?? randomUUID());

    const result = await this.bybitService.getBalance(context);
    if (result.isExceptional()) {
      throw new InternalServerErrorException(result.exception.message);
    }

    return result.value;
  }

  @Get('positions')
  public async getPositions(
    @Headers('x-request-id') requestId?: string,
  ): Promise<{ positions: BybitPosition[] }> {
    const context = new Context(requestId ?? randomUUID());

    const result = await this.bybitService.getPositions(context);
    if (result.isExceptional()) {
      throw new InternalServerErrorException(result.exception.message);
    }

    return { positions: result.value };
  }
}
