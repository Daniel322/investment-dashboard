import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Controller,
  Get,
  Headers,
  Inject,
  Param,
  ParseUUIDPipe,
  Query,
} from '@nestjs/common';
import { Context } from '@common/context/context';
import { toHttpException } from '@common/errors/to-http-exception';
import { HistoryQuery } from '@application/history/application/history.query';
import { AssetHistory } from '@application/history/application/query-handlers/get-asset-history.handler';
import { GetAssetHistoryQueryHandler } from '@application/history/application/query-handlers/get-asset-history.handler';
import { IGetAssetHistoryQueryHandler } from '@application/history/application/query-handlers/get-asset-history.handler.provider';
import { GetAssetHistoryQuery } from '@application/history/application/queries/get-asset-history.query';
import { HistoryQueryDto } from './dto/history-query.dto';

/** Ручка истории цены актива для графика на фронте. */
@Controller('api/v1/assets')
export class HistoryController {
  constructor(
    @Inject(IGetAssetHistoryQueryHandler)
    private readonly handler: GetAssetHistoryQueryHandler,
  ) {}

  @Get(':id/history')
  public async history(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() dto: HistoryQueryDto,
    @Headers('x-request-id') requestId?: string,
  ): Promise<AssetHistory> {
    const query = HistoryQuery.create(dto, new Date());
    if (query.isExceptional()) {
      throw new BadRequestException(query.exception.message);
    }

    const context = new Context(requestId ?? randomUUID());
    const result = await this.handler.handle(
      context,
      new GetAssetHistoryQuery(id, query.value),
    );
    if (result.isExceptional()) {
      throw toHttpException(result.exception);
    }

    return result.value;
  }
}
