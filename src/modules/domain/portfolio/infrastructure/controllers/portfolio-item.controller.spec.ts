import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { Result } from '@common/utils/result';
import { ConflictError } from '@common/errors/conflict.error';
import { NotFoundError } from '@common/errors/not-found.error';
import { PortfolioItemRecord } from '@domain/portfolio/domain/portfolio-item.record';
import { DeletePortfolioItemCommand } from '@domain/portfolio/application/commands/delete-portfolio-item.cmd';
import { CreatePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/create-portfolio-item.handler';
import { DeletePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/delete-portfolio-item.handler';
import { UpdatePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/update-portfolio-item.handler';
import { GetPortfolioItemQuery } from '@domain/portfolio/application/queries/get-portfolio-item.query';
import { ListPortfolioItemsQuery } from '@domain/portfolio/application/queries/list-portfolio-items.query';
import { GetPortfolioItemQueryHandler } from '@domain/portfolio/application/query-handlers/get-portfolio-item.handler';
import { ListPortfolioItemsQueryHandler } from '@domain/portfolio/application/query-handlers/list-portfolio-items.handler';
import { PortfolioItemController } from './portfolio-item.controller';
import { CreatePortfolioItemDto } from '@domain/portfolio/infrastructure/controllers/dto/create-portfolio-item.dto';
import { UpdatePortfolioItemDto } from '@domain/portfolio/infrastructure/controllers/dto/update-portfolio-item.dto';

const PORTFOLIO_ID = '01890a5d-ac96-774b-bcce-b302099a8057';

describe('PortfolioItemController', () => {
  let createItem: jest.MockedFunction<
    CreatePortfolioItemCommandHandler['handle']
  >;
  let updateItem: jest.MockedFunction<
    UpdatePortfolioItemCommandHandler['handle']
  >;
  let deleteItem: jest.MockedFunction<
    DeletePortfolioItemCommandHandler['handle']
  >;
  let getItem: jest.MockedFunction<GetPortfolioItemQueryHandler['handle']>;
  let listItems: jest.MockedFunction<ListPortfolioItemsQueryHandler['handle']>;
  let controller: PortfolioItemController;

  beforeEach(() => {
    createItem = jest.fn().mockResolvedValue(Result.success(createRecord()));
    updateItem = jest.fn().mockResolvedValue(Result.success(createRecord()));
    deleteItem = jest.fn().mockResolvedValue(Result.success(createRecord()));
    getItem = jest.fn().mockResolvedValue(Result.success(createRecord()));
    listItems = jest.fn().mockResolvedValue(Result.success([createRecord()]));
    controller = new PortfolioItemController(
      handlerStub<CreatePortfolioItemCommandHandler>(createItem),
      handlerStub<UpdatePortfolioItemCommandHandler>(updateItem),
      handlerStub<DeletePortfolioItemCommandHandler>(deleteItem),
      handlerStub<GetPortfolioItemQueryHandler>(getItem),
      handlerStub<ListPortfolioItemsQueryHandler>(listItems),
    );
  });

  describe('create', () => {
    it('parses quantity, price and purchased_at into the command', async () => {
      const response = await controller.create(
        PORTFOLIO_ID,
        createDto({
          quantity: '0.500000000000000000',
          price: '100.5',
          purchasedAt: '2024-01-15T12:00:00.000Z',
        }),
        'request-1',
      );

      const [context, command] = createItem.mock.calls[0] ?? [];
      expect(context?.requestId).toBe('request-1');
      expect(command.portfolioId).toBe(PORTFOLIO_ID);
      expect(command.assetId).toBe('asset-1');
      expect(command.quantity?.toString()).toBe('0.5');
      expect(command.price?.minor).toBe(10050000000);
      expect(command.purchasedAt?.toISOString()).toBe(
        '2024-01-15T12:00:00.000Z',
      );
      expect(response.quantity).toBe('0.5');
      expect(response.id).toBe('item-1');
    });

    it('keeps the raw quantity when the stored value is not decimal-parseable', async () => {
      createItem.mockResolvedValue(
        Result.success(createRecord({ quantity: 'not-a-number' })),
      );

      const response = await controller.create(PORTFOLIO_ID, createDto());

      expect(response.quantity).toBe('not-a-number');
    });

    it('responds with 404 when the handler does not find the object', async () => {
      createItem.mockResolvedValue(
        Result.fail(new NotFoundError('Portfolio missing not found')),
      );

      await expect(
        controller.create(PORTFOLIO_ID, createDto()),
      ).rejects.toThrow(new NotFoundException('Portfolio missing not found'));
    });

    it('responds with 409 when the asset already exists in the portfolio', async () => {
      createItem.mockResolvedValue(
        Result.fail(new ConflictError('Asset asset-1 already exists')),
      );

      await expect(
        controller.create(PORTFOLIO_ID, createDto()),
      ).rejects.toThrow(new ConflictException('Asset asset-1 already exists'));
    });

    it('responds with 500 when the handler fails otherwise', async () => {
      createItem.mockResolvedValue(Result.fail(new Error('save failed')));

      await expect(
        controller.create(PORTFOLIO_ID, createDto()),
      ).rejects.toThrow(new InternalServerErrorException('save failed'));
    });

    it.each([
      ['a non-numeric quantity', { quantity: 'abc' }],
      ['a zero quantity', { quantity: '0' }],
      ['a negative quantity', { quantity: '-1' }],
      ['a whitespace quantity', { quantity: '   ' }],
      ['a non-numeric price', { price: 'abc' }],
      ['a negative price', { price: '-1' }],
      ['a non-date purchased_at', { purchasedAt: 'nope' }],
      ['a future purchased_at', { purchasedAt: '2099-01-01T00:00:00.000Z' }],
    ])('rejects %s with 400', async (_case, overrides) => {
      await expect(
        controller.create(PORTFOLIO_ID, createDto(overrides)),
      ).rejects.toThrow(BadRequestException);

      expect(createItem).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('passes the portfolio, the item and the quantity to the command', async () => {
      await controller.update(
        PORTFOLIO_ID,
        'item-1',
        updateDto({ quantity: '2' }),
        'request-1',
      );

      const [context, command] = updateItem.mock.calls[0] ?? [];
      expect(context?.requestId).toBe('request-1');
      expect(command.portfolioId).toBe(PORTFOLIO_ID);
      expect(command.id).toBe('item-1');
      expect(command.quantity?.toString()).toBe('2');
    });

    it.each([
      ['a non-numeric quantity', { quantity: 'abc' }],
      ['a zero quantity', { quantity: '0' }],
    ])('rejects %s with 400', async (_case, overrides) => {
      await expect(
        controller.update(PORTFOLIO_ID, 'item-1', updateDto(overrides)),
      ).rejects.toThrow(BadRequestException);

      expect(updateItem).not.toHaveBeenCalled();
    });
  });

  describe('delete', () => {
    it('passes the portfolio and the item to the command', async () => {
      await controller.delete(PORTFOLIO_ID, 'item-1', 'request-1');

      const [context, command] = deleteItem.mock.calls[0] ?? [];
      expect(context?.requestId).toBe('request-1');
      expect(command).toEqual(
        new DeletePortfolioItemCommand(PORTFOLIO_ID, 'item-1'),
      );
    });

    it('responds with 404 when the item is not found', async () => {
      deleteItem.mockResolvedValue(
        Result.fail(new NotFoundError('Portfolio item missing not found')),
      );

      await expect(
        controller.delete(PORTFOLIO_ID, 'missing', 'request-1'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('get and list', () => {
    it('asks the handler for the item inside the path portfolio', async () => {
      await controller.get(PORTFOLIO_ID, 'item-1', 'request-1');

      expect(getItem).toHaveBeenCalledWith(
        expect.objectContaining({ requestId: 'request-1' }),
        new GetPortfolioItemQuery(PORTFOLIO_ID, 'item-1'),
      );
    });

    it('lists the items of the portfolio', async () => {
      const response = await controller.list(PORTFOLIO_ID, 'request-1');

      expect(listItems).toHaveBeenCalledWith(
        expect.objectContaining({ requestId: 'request-1' }),
        new ListPortfolioItemsQuery(PORTFOLIO_ID),
      );
      expect(response).toHaveLength(1);
      expect(response[0]?.quantity).toBe('0.5');
    });

    it('responds with 500 when the list handler fails', async () => {
      listItems.mockResolvedValue(Result.fail(new Error('select failed')));

      await expect(controller.list(PORTFOLIO_ID)).rejects.toThrow(
        new InternalServerErrorException('select failed'),
      );
    });
  });
});

function handlerStub<T>(handle: unknown): T {
  return { handle } as unknown as T;
}

function createDto(
  overrides: Partial<CreatePortfolioItemDto> = {},
): CreatePortfolioItemDto {
  return plainToInstance(CreatePortfolioItemDto, {
    assetId: 'asset-1',
    quantity: '0.5',
    ...overrides,
  });
}

function updateDto(
  overrides: Partial<UpdatePortfolioItemDto> = {},
): UpdatePortfolioItemDto {
  return plainToInstance(UpdatePortfolioItemDto, {
    quantity: '0.5',
    ...overrides,
  });
}

function createRecord(
  overrides: Partial<PortfolioItemRecord> = {},
): PortfolioItemRecord {
  return {
    id: 'item-1',
    portfolio_id: PORTFOLIO_ID,
    asset_id: 'asset-1',
    quantity: '0.500000000000000000',
    created_at: new Date('2024-06-01T00:00:00.000Z'),
    updated_at: new Date('2024-06-01T00:00:00.000Z'),
    ...overrides,
  };
}
