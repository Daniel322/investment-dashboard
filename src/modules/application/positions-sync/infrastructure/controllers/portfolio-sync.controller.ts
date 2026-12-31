import { randomUUID } from 'node:crypto';
import {
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { Context } from '@common/context/context';
import { toHttpException } from '@common/errors/to-http-exception';
import { SyncPortfolioCommand } from '@application/positions-sync/application/commands/sync-portfolio.cmd';
import { ISyncPortfolioCommandHandler } from '@application/positions-sync/application/command-handlers/sync-portfolio.handler.provider';
import {
  SyncPortfolioCommandHandler,
  SyncReport,
} from '@application/positions-sync/application/command-handlers/sync-portfolio.handler';

/** Ручная сверка баланса с его источником позиций. */
@Controller('api/v1/portfolios')
export class PortfolioSyncController {
  constructor(
    @Inject(ISyncPortfolioCommandHandler)
    private readonly syncHandler: SyncPortfolioCommandHandler,
  ) {}

  @Post(':portfolioId/sync')
  @HttpCode(HttpStatus.OK)
  public async sync(
    @Param('portfolioId', ParseUUIDPipe) portfolioId: string,
    @Headers('x-request-id') requestId?: string,
  ): Promise<SyncReport> {
    const context = new Context(requestId ?? randomUUID());

    const result = await this.syncHandler.handle(
      context,
      new SyncPortfolioCommand(portfolioId),
    );
    if (result.isExceptional()) {
      throw toHttpException(result.exception);
    }

    return result.value;
  }
}
