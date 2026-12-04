import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  InternalServerErrorException,
  Post,
} from '@nestjs/common';
import { Context } from '@common/context/context';
import { Price } from '@common/value-objects/price';
import { Slug } from '@common/value-objects/slug';
import type { AssetRecord } from '../../domain/asset.record';
import { CreateAssetCommand } from '../../application/commands/create-asset.cmd';
import { CreateAssetCommandHandler } from '../../application/command-handlers/create-asset.handler';
import { ICreateAssetCommandHandler } from '../../application/command-handlers/create-asset.handler.provider';
import { CreateAssetDto } from './create-asset.dto';

type AssetResponse = Omit<AssetRecord, 'price'> & { price: Price };

@Controller('api/v1/assets')
export class AssetController {
  constructor(
    @Inject(ICreateAssetCommandHandler)
    private readonly createAssetHandler: CreateAssetCommandHandler,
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

    return { ...result.value, price: Price.fromMinor(result.value.price) };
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

    return price.value;
  }
}
