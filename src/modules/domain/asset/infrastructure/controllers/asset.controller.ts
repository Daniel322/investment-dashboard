import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  InternalServerErrorException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Context } from '@common/context/context';
import { toHttpException } from '@common/errors/to-http-exception';
import { Price } from '@common/value-objects/price';
import { Slug } from '@common/value-objects/slug';
import type { AssetRecord } from '@domain/asset/domain/asset.record';
import { SetAssetPriceCommand } from '@domain/asset/application/commands/set-asset-price.cmd';
import { SetAssetPriceCommandHandler } from '@domain/asset/application/command-handlers/set-asset-price.handler';
import { ISetAssetPriceCommandHandler } from '@domain/asset/application/command-handlers/set-asset-price.handler.provider';
import { UpdateAssetPriceDto } from '@domain/asset/infrastructure/controllers/dto/update-asset-price.dto';
import { ECurrency } from '@domain/asset/domain/e-currency';
import { CreateAssetCommand } from '@domain/asset/application/commands/create-asset.cmd';
import { CreateAssetCommandHandler } from '@domain/asset/application/command-handlers/create-asset.handler';
import { ICreateAssetCommandHandler } from '@domain/asset/application/command-handlers/create-asset.handler.provider';
import { ListAssetsQuery } from '@domain/asset/application/queries/list-assets.query';
import { SearchAssetsQuery } from '@domain/asset/application/queries/search-assets.query';
import { ListAssetsQueryHandler } from '@domain/asset/application/query-handlers/list-assets.handler';
import { IListAssetsQueryHandler } from '@domain/asset/application/query-handlers/list-assets.handler.provider';
import { AssetView } from '@domain/asset/application/currency/convert-price';
import { SearchAssetsQueryHandler } from '@domain/asset/application/query-handlers/search-assets.handler';
import { ISearchAssetsQueryHandler } from '@domain/asset/application/query-handlers/search-assets.handler.provider';
import { parseSort } from '@domain/asset/infrastructure/controllers/dto/asset-page.dto';
import { CreateAssetDto } from '@domain/asset/infrastructure/controllers/dto/create-asset.dto';
import { ListAssetsDto } from '@domain/asset/infrastructure/controllers/dto/list-assets.dto';
import { SearchAssetsDto } from '@domain/asset/infrastructure/controllers/dto/search-assets.dto';

type AssetResponse = Omit<AssetRecord, 'price'> & {
  price: Price;
  currency: ECurrency;
};

@Controller('api/v1/assets')
export class AssetController {
  constructor(
    @Inject(ICreateAssetCommandHandler)
    private readonly createAssetHandler: CreateAssetCommandHandler,
    @Inject(ISetAssetPriceCommandHandler)
    private readonly setAssetPriceHandler: SetAssetPriceCommandHandler,
    @Inject(IListAssetsQueryHandler)
    private readonly listAssetsHandler: ListAssetsQueryHandler,
    @Inject(ISearchAssetsQueryHandler)
    private readonly searchAssetsHandler: SearchAssetsQueryHandler,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  public async create(
    @Body() body: CreateAssetDto,
    @Headers('x-request-id') requestId?: string,
  ): Promise<AssetResponse> {
    const context = new Context(requestId ?? randomUUID());
    const command = new CreateAssetCommand(
      body.name,
      this.parseSlug(body.slug),
      body.type,
      this.parsePrice(body.price),
      body.rate,
    );

    const result = await this.createAssetHandler.handle(context, command);
    if (result.isExceptional()) {
      throw new InternalServerErrorException(result.exception.message);
    }

    return toAssetResponse(result.value);
  }

  /** Единственный маршрут ассетов, переводящий «не найдено» в 404. */
  @Patch(':id/price')
  public async setPrice(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateAssetPriceDto,
    @Headers('x-request-id') requestId?: string,
  ): Promise<AssetResponse> {
    const context = new Context(requestId ?? randomUUID());
    const command = new SetAssetPriceCommand(id, this.parsePrice(body.price));

    const result = await this.setAssetPriceHandler.handle(context, command);
    if (result.isExceptional()) {
      throw toHttpException(result.exception);
    }

    return toAssetResponse(result.value);
  }

  @Get('list')
  public async list(
    @Query() query: ListAssetsDto,
    @Headers('x-request-id') requestId?: string,
  ): Promise<AssetView[]> {
    const context = new Context(requestId ?? randomUUID());
    const result = await this.listAssetsHandler.handle(
      context,
      new ListAssetsQuery(
        query.type,
        query.limit,
        query.offset,
        parseSort(query.sort),
        query.currency,
      ),
    );
    if (result.isExceptional()) {
      throw new InternalServerErrorException(result.exception.message);
    }

    return result.value;
  }

  @Get('search')
  public async search(
    @Query() query: SearchAssetsDto,
    @Headers('x-request-id') requestId?: string,
  ): Promise<AssetView[]> {
    const context = new Context(requestId ?? randomUUID());
    const result = await this.searchAssetsHandler.handle(
      context,
      new SearchAssetsQuery(
        query.text,
        query.limit,
        query.offset,
        parseSort(query.sort),
        query.currency,
      ),
    );
    if (result.isExceptional()) {
      throw new InternalServerErrorException(result.exception.message);
    }

    return result.value;
  }

  private parseSlug(input: string): Slug {
    const slug = Slug.create(input);
    if (slug.isExceptional()) {
      throw new BadRequestException(slug.exception.message);
    }

    return slug.value;
  }

  private parsePrice(input: string): Price {
    const price = Price.fromDecimal(input);
    if (price.isExceptional()) {
      throw new BadRequestException(price.exception.message);
    }

    if (price.value.isNegative()) {
      throw new BadRequestException('Asset price cannot be negative');
    }

    // Цена должна помещаться в единицы 1e-8 USD: иначе Price.minor бросит
    // TypeError уже в обработчике, и запрос получит 500 вместо 400.
    try {
      void price.value.minor;
    } catch (error) {
      throw new BadRequestException((error as TypeError).message);
    }

    return price.value;
  }
}

function toAssetResponse(record: AssetRecord): AssetResponse {
  return {
    ...record,
    price: Price.fromMinor(record.price),
    currency: ECurrency.Usd,
  };
}
