import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { Context } from '@common/context/context';
import { toHttpException } from '@common/errors/to-http-exception';
import { PortfolioRecord } from '@domain/portfolio/domain/portfolio.record';
import { CreatePortfolioCommand } from '@domain/portfolio/application/commands/create-portfolio.cmd';
import { DeletePortfolioCommand } from '@domain/portfolio/application/commands/delete-portfolio.cmd';
import { UpdatePortfolioCommand } from '@domain/portfolio/application/commands/update-portfolio.cmd';
import { CreatePortfolioCommandHandler } from '@domain/portfolio/application/command-handlers/create-portfolio.handler';
import { ICreatePortfolioCommandHandler } from '@domain/portfolio/application/command-handlers/create-portfolio.handler.provider';
import { DeletePortfolioCommandHandler } from '@domain/portfolio/application/command-handlers/delete-portfolio.handler';
import { IDeletePortfolioCommandHandler } from '@domain/portfolio/application/command-handlers/delete-portfolio.handler.provider';
import { UpdatePortfolioCommandHandler } from '@domain/portfolio/application/command-handlers/update-portfolio.handler';
import { IUpdatePortfolioCommandHandler } from '@domain/portfolio/application/command-handlers/update-portfolio.handler.provider';
import { GetPortfolioQuery } from '@domain/portfolio/application/queries/get-portfolio.query';
import { GetPortfolioTreeQuery } from '@domain/portfolio/application/queries/get-portfolio-tree.query';
import { ListPortfoliosQuery } from '@domain/portfolio/application/queries/list-portfolios.query';
import { GetPortfolioQueryHandler } from '@domain/portfolio/application/query-handlers/get-portfolio.handler';
import { IGetPortfolioQueryHandler } from '@domain/portfolio/application/query-handlers/get-portfolio.handler.provider';
import { GetPortfolioTreeQueryHandler } from '@domain/portfolio/application/query-handlers/get-portfolio-tree.handler';
import { IGetPortfolioTreeQueryHandler } from '@domain/portfolio/application/query-handlers/get-portfolio-tree.handler.provider';
import { ListPortfoliosQueryHandler } from '@domain/portfolio/application/query-handlers/list-portfolios.handler';
import { IListPortfoliosQueryHandler } from '@domain/portfolio/application/query-handlers/list-portfolios.handler.provider';
import { GetBalancesQueryHandler } from '@domain/portfolio/application/query-handlers/get-balances.handler';
import { IGetBalancesQueryHandler } from '@domain/portfolio/application/query-handlers/get-balances.handler.provider';
import { GetBalancesQuery } from '@domain/portfolio/application/queries/get-balances.query';
import { BalancesView } from '@domain/portfolio/application/queries/balances';
import { CreatePortfolioDto } from '@domain/portfolio/infrastructure/controllers/dto/create-portfolio.dto';
import { UpdatePortfolioDto } from '@domain/portfolio/infrastructure/controllers/dto/update-portfolio.dto';

type PortfolioResponse = PortfolioRecord;
type PortfolioNodeResponse = PortfolioRecord & {
  children: PortfolioNodeResponse[];
};

@Controller('api/v1/portfolios')
export class PortfolioController {
  constructor(
    @Inject(ICreatePortfolioCommandHandler)
    private readonly createPortfolioHandler: CreatePortfolioCommandHandler,
    @Inject(IUpdatePortfolioCommandHandler)
    private readonly updatePortfolioHandler: UpdatePortfolioCommandHandler,
    @Inject(IDeletePortfolioCommandHandler)
    private readonly deletePortfolioHandler: DeletePortfolioCommandHandler,
    @Inject(IGetPortfolioQueryHandler)
    private readonly getPortfolioHandler: GetPortfolioQueryHandler,
    @Inject(IListPortfoliosQueryHandler)
    private readonly listPortfoliosHandler: ListPortfoliosQueryHandler,
    @Inject(IGetPortfolioTreeQueryHandler)
    private readonly getPortfolioTreeHandler: GetPortfolioTreeQueryHandler,
    @Inject(IGetBalancesQueryHandler)
    private readonly getBalancesHandler: GetBalancesQueryHandler,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  public async create(
    @Body() body: CreatePortfolioDto,
    @Headers('x-request-id') requestId?: string,
  ): Promise<PortfolioResponse> {
    const context = new Context(requestId ?? randomUUID());
    const command = new CreatePortfolioCommand(body.name, body.parentId);

    const result = await this.createPortfolioHandler.handle(context, command);
    if (result.isExceptional()) {
      throw toHttpException(result.exception);
    }

    return result.value;
  }

  // list и tree объявлены раньше :id, иначе попадут в него и получат 400.
  @Get('list')
  public async list(
    @Headers('x-request-id') requestId?: string,
  ): Promise<PortfolioResponse[]> {
    const context = new Context(requestId ?? randomUUID());

    const result = await this.listPortfoliosHandler.handle(
      context,
      new ListPortfoliosQuery(),
    );
    if (result.isExceptional()) {
      throw toHttpException(result.exception);
    }

    return result.value;
  }

  @Get('tree')
  public async tree(
    @Headers('x-request-id') requestId?: string,
  ): Promise<PortfolioNodeResponse[]> {
    const context = new Context(requestId ?? randomUUID());

    const result = await this.getPortfolioTreeHandler.handle(
      context,
      new GetPortfolioTreeQuery(),
    );
    if (result.isExceptional()) {
      throw toHttpException(result.exception);
    }

    return result.value;
  }

  @Get('balances')
  public async balances(
    @Headers('x-request-id') requestId?: string,
  ): Promise<BalancesView> {
    const context = new Context(requestId ?? randomUUID());

    const result = await this.getBalancesHandler.handle(
      context,
      new GetBalancesQuery(),
    );
    if (result.isExceptional()) {
      throw toHttpException(result.exception);
    }

    return result.value;
  }

  @Get(':id')
  public async get(
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('x-request-id') requestId?: string,
  ): Promise<PortfolioResponse> {
    const context = new Context(requestId ?? randomUUID());

    const result = await this.getPortfolioHandler.handle(
      context,
      new GetPortfolioQuery(id),
    );
    if (result.isExceptional()) {
      throw toHttpException(result.exception);
    }

    return result.value;
  }

  @Patch(':id')
  public async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdatePortfolioDto,
    @Headers('x-request-id') requestId?: string,
  ): Promise<PortfolioResponse> {
    if (
      body.name === undefined &&
      body.parentId === undefined &&
      body.positionSource === undefined &&
      body.accountId === undefined &&
      body.autoAdd === undefined &&
      body.autoDelete === undefined
    ) {
      throw new BadRequestException(
        'Nothing to update: pass a name or a parent',
      );
    }

    if (body.accountId && body.positionSource === undefined) {
      throw new BadRequestException('Account id requires a position source');
    }

    if (body.positionSource === 'bybit' && body.accountId) {
      throw new BadRequestException(
        'Account id must be empty for the bybit position source',
      );
    }

    if (body.positionSource === 'tinvest' && !body.accountId) {
      throw new BadRequestException(
        'Account id is required for the tintvest position source',
      );
    }

    const context = new Context(requestId ?? randomUUID());
    const command = new UpdatePortfolioCommand(
      id,
      body.name,
      body.parentId,
      body.positionSource,
      body.accountId,
      body.autoAdd,
      body.autoDelete,
    );

    const result = await this.updatePortfolioHandler.handle(context, command);
    if (result.isExceptional()) {
      throw toHttpException(result.exception);
    }

    return result.value;
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  public async delete(
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('x-request-id') requestId?: string,
  ): Promise<void> {
    const context = new Context(requestId ?? randomUUID());

    const result = await this.deletePortfolioHandler.handle(
      context,
      new DeletePortfolioCommand(id),
    );
    if (result.isExceptional()) {
      throw toHttpException(result.exception);
    }
  }
}
