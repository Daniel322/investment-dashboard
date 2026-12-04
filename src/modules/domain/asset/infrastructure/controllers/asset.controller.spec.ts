import {
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';
import { Result } from '@common/utils/result';
import { AssetRecord } from '../../domain/asset.record';
import { CreateAssetCommand } from '../../application/commands/create-asset.cmd';
import { CreateAssetCommandHandler } from '../../application/command-handlers/create-asset.handler';
import { EAssetType } from '../../domain/e-asset-type';
import { AssetController } from './asset.controller';
import { CreateAssetDto } from './create-asset.dto';

describe('AssetController', () => {
  let handle: jest.MockedFunction<CreateAssetCommandHandler['handle']>;
  let controller: AssetController;

  beforeEach(() => {
    handle = jest.fn().mockResolvedValue(Result.success(createRecord()));
    controller = new AssetController({ handle });
  });

  it('parses the price from a decimal string and returns it as a string', async () => {
    const response = await controller.create(
      createDto({ price: '100.5' }),
      'request-1',
    );

    const command = passedCommand(handle);
    expect(command.name).toBe('Bitcoin');
    expect(command.slug.toString()).toBe('bitcoin');
    expect(command.type).toBe(EAssetType.Crypto);
    expect(command.price.minor).toBe(10050);
    expect(command.rate).toBe(1);
    expect(handle.mock.calls[0]?.[0].requestId).toBe('request-1');
    expect(response.id).toBe('asset-1');
    expect(response.rate).toBe(1);
    expect(response.price.minor).toBe(10000);
    expect(JSON.stringify(response)).toContain('"price":"100"');
  });

  it('rejects an invalid slug with 400', async () => {
    await expect(
      controller.create(createDto({ slug: 'btc usd' })),
    ).rejects.toThrow(new BadRequestException('Invalid slug: btc usd'));

    expect(handle).not.toHaveBeenCalled();
  });

  it('rejects an invalid price string with 400', async () => {
    await expect(
      controller.create(createDto({ price: 'abc' })),
    ).rejects.toThrow(new BadRequestException('Invalid price: abc'));

    expect(handle).not.toHaveBeenCalled();
  });

  it('rejects a negative price with 400', async () => {
    await expect(
      controller.create(createDto({ price: '-100' })),
    ).rejects.toThrow(
      new BadRequestException('Asset price cannot be negative'),
    );

    expect(handle).not.toHaveBeenCalled();
  });

  it('responds with 500 when the handler fails', async () => {
    handle.mockResolvedValue(Result.fail(new Error('save failed')));

    await expect(controller.create(createDto())).rejects.toThrow(
      new InternalServerErrorException('save failed'),
    );
  });
});

function createDto(overrides: Partial<CreateAssetDto> = {}): CreateAssetDto {
  return {
    name: 'Bitcoin',
    slug: 'bitcoin',
    type: EAssetType.Crypto,
    price: '100',
    rate: 1,
    ...overrides,
  };
}

function passedCommand(
  handle: jest.MockedFunction<CreateAssetCommandHandler['handle']>,
): CreateAssetCommand {
  const command = handle.mock.calls[0]?.[1];
  if (!(command instanceof CreateAssetCommand)) {
    throw new Error('Expected CreateAssetCommand to be handled');
  }

  return command;
}

function createRecord(): AssetRecord {
  return {
    id: 'asset-1',
    name: 'Bitcoin',
    slug: 'bitcoin',
    type: EAssetType.Crypto,
    price: 10000,
    rate: 1,
    created_at: new Date('2024-06-01T00:00:00.000Z'),
    updated_at: new Date('2024-06-01T00:00:00.000Z'),
  };
}
