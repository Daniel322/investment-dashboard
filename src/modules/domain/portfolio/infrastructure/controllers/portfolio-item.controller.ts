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
import { Price } from '@common/value-objects/price';
import { Quantity } from '@common/value-objects/quantity';
import { toHttpException } from '@common/errors/to-http-exception';
import { PortfolioItemRecord } from '@domain/portfolio/domain/portfolio-item.record';
import { CreatePortfolioItemCommand } from '@domain/portfolio/application/commands/create-portfolio-item.cmd';
import { DeletePortfolioItemCommand } from '@domain/portfolio/application/commands/delete-portfolio-item.cmd';
import { UpdatePortfolioItemCommand } from '@domain/portfolio/application/commands/update-portfolio-item.cmd';
import { CreatePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/create-portfolio-item.handler';
import { ICreatePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/create-portfolio-item.handler.provider';
import { DeletePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/delete-portfolio-item.handler';
import { IDeletePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/delete-portfolio-item.handler.provider';
import { UpdatePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/update-portfolio-item.handler';
import { IUpdatePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/update-portfolio-item.handler.provider';
import { GetPortfolioItemQuery } from '@domain/portfolio/application/queries/get-portfolio-item.query';
import { ListPortfolioItemsQuery } from '@domain/portfolio/application/queries/list-portfolio-items.query';
import { GetPortfolioItemQueryHandler } from '@domain/portfolio/application/query-handlers/get-portfolio-item.handler';
import { IGetPortfolioItemQueryHandler } from '@domain/portfolio/application/query-handlers/get-portfolio-item.handler.provider';
import { ListPortfolioItemsQueryHandler } from '@domain/portfolio/application/query-handlers/list-portfolio-items.handler';
import { IListPortfolioItemsQueryHandler } from '@domain/portfolio/application/query-handlers/list-portfolio-items.handler.provider';
import { CreatePortfolioItemDto } from '@domain/portfolio/infrastructure/controllers/dto/create-portfolio-item.dto';
import { UpdatePortfolioItemDto } from '@domain/portfolio/infrastructure/controllers/dto/update-portfolio-item.dto';

type PortfolioItemResponse = Omit<PortfolioItemRecord, 'quantity'> & {
  quantity: string;
};

@Controller('api/v1/portfolios/:portfolioId/items')
export class PortfolioItemController {
  constructor(
    @Inject(ICreatePortfolioItemCommandHandler)
    private readonly createItemHandler: CreatePortfolioItemCommandHandler,
    @Inject(IUpdatePortfolioItemCommandHandler)
    private readonly updateItemHandler: UpdatePortfolioItemCommandHandler,
    @Inject(IDeletePortfolioItemCommandHandler)
    private readonly deleteItemHandler: DeletePortfolioItemCommandHandler,
    @Inject(IGetPortfolioItemQueryHandler)
    private readonly getItemHandler: GetPortfolioItemQueryHandler,
    @Inject(IListPortfolioItemsQueryHandler)
    private readonly listItemsHandler: ListPortfolioItemsQueryHandler,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  public async create(
    @Param('portfolioId', ParseUUIDPipe) portfolioId: string,
    @Body() body: CreatePortfolioItemDto,
    @Headers('x-request-id') requestId?: string,
  ): Promise<PortfolioItemResponse> {
    const context = new Context(requestId ?? randomUUID());
    const command = new CreatePortfolioItemCommand(
      portfolioId,
      body.assetId,
      this.parseQuantity(body.quantity),
      this.parsePrice(body.price),
      this.parsePurchasedAt(body.purchasedAt),
    );

    const result = await this.createItemHandler.handle(context, command);
    if (result.isExceptional()) {
      throw toHttpException(result.exception);
    }

    return toItemResponse(result.value);
  }

  // list объявлен раньше :id, иначе попадёт в него и получит 400.
  @Get('list')
  public async list(
    @Param('portfolioId', ParseUUIDPipe) portfolioId: string,
    @Headers('x-request-id') requestId?: string,
  ): Promise<PortfolioItemResponse[]> {
    const context = new Context(requestId ?? randomUUID());

    const result = await this.listItemsHandler.handle(
      context,
      new ListPortfolioItemsQuery(portfolioId),
    );
    if (result.isExceptional()) {
      throw toHttpException(result.exception);
    }

    return result.value.map(toItemResponse);
  }

  @Get(':id')
  public async get(
    @Param('portfolioId', ParseUUIDPipe) portfolioId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('x-request-id') requestId?: string,
  ): Promise<PortfolioItemResponse> {
    const context = new Context(requestId ?? randomUUID());

    const result = await this.getItemHandler.handle(
      context,
      new GetPortfolioItemQuery(portfolioId, id),
    );
    if (result.isExceptional()) {
      throw toHttpException(result.exception);
    }

    return toItemResponse(result.value);
  }

  @Patch(':id')
  public async update(
    @Param('portfolioId', ParseUUIDPipe) portfolioId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdatePortfolioItemDto,
    @Headers('x-request-id') requestId?: string,
  ): Promise<PortfolioItemResponse> {
    const context = new Context(requestId ?? randomUUID());
    const command = new UpdatePortfolioItemCommand(
      portfolioId,
      id,
      this.parseQuantity(body.quantity),
    );

    const result = await this.updateItemHandler.handle(context, command);
    if (result.isExceptional()) {
      throw toHttpException(result.exception);
    }

    return toItemResponse(result.value);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  public async delete(
    @Param('portfolioId', ParseUUIDPipe) portfolioId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('x-request-id') requestId?: string,
  ): Promise<void> {
    const context = new Context(requestId ?? randomUUID());

    const result = await this.deleteItemHandler.handle(
      context,
      new DeletePortfolioItemCommand(portfolioId, id),
    );
    if (result.isExceptional()) {
      throw toHttpException(result.exception);
    }
  }

  private parseQuantity(input: string): Quantity {
    const quantity = Quantity.fromDecimal(input);
    if (quantity.isExceptional() || !quantity.value.isPositive()) {
      throw new BadRequestException(
        'Portfolio item quantity must be a positive decimal',
      );
    }

    return quantity.value;
  }

  private parsePrice(input: string | undefined): Price | undefined {
    if (input === undefined) {
      return undefined;
    }

    const price = Price.fromDecimal(input);
    if (price.isExceptional()) {
      throw new BadRequestException(`Invalid price: ${input}`);
    }

    if (price.value.isNegative()) {
      throw new BadRequestException('Portfolio item price cannot be negative');
    }

    return price.value;
  }

  private parsePurchasedAt(input: string | undefined): Date | undefined {
    if (input === undefined) {
      return undefined;
    }

    const purchasedAt = new Date(input);
    if (Number.isNaN(purchasedAt.getTime())) {
      throw new BadRequestException(`Invalid purchased_at: ${input}`);
    }

    if (purchasedAt.getTime() > Date.now()) {
      throw new BadRequestException('purchased_at cannot be in the future');
    }

    return purchasedAt;
  }
}

/** Количество отдаётся строкой без хвостовых нулей. */
function toItemResponse(record: PortfolioItemRecord): PortfolioItemResponse {
  const quantity = Quantity.fromDecimal(record.quantity);

  return {
    ...record,
    quantity: quantity.isExceptional()
      ? record.quantity
      : quantity.value.toString(),
  };
}
