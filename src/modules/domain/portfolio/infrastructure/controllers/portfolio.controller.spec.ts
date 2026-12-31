import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { Result } from '@common/utils/result';
import { ConflictError } from '@common/errors/conflict.error';
import { NotFoundError } from '@common/errors/not-found.error';
import { PortfolioRecord } from '@domain/portfolio/domain/portfolio.record';
import { CreatePortfolioCommand } from '@domain/portfolio/application/commands/create-portfolio.cmd';
import { DeletePortfolioCommand } from '@domain/portfolio/application/commands/delete-portfolio.cmd';
import { UpdatePortfolioCommand } from '@domain/portfolio/application/commands/update-portfolio.cmd';
import { CreatePortfolioCommandHandler } from '@domain/portfolio/application/command-handlers/create-portfolio.handler';
import { DeletePortfolioCommandHandler } from '@domain/portfolio/application/command-handlers/delete-portfolio.handler';
import { UpdatePortfolioCommandHandler } from '@domain/portfolio/application/command-handlers/update-portfolio.handler';
import { GetPortfolioQuery } from '@domain/portfolio/application/queries/get-portfolio.query';
import { GetPortfolioTreeQuery } from '@domain/portfolio/application/queries/get-portfolio-tree.query';
import { ListPortfoliosQuery } from '@domain/portfolio/application/queries/list-portfolios.query';
import { GetPortfolioQueryHandler } from '@domain/portfolio/application/query-handlers/get-portfolio.handler';
import { GetPortfolioTreeQueryHandler } from '@domain/portfolio/application/query-handlers/get-portfolio-tree.handler';
import { GetBalancesQueryHandler } from '@domain/portfolio/application/query-handlers/get-balances.handler';
import { GetBalancesQuery } from '@domain/portfolio/application/queries/get-balances.query';
import { ListPortfoliosQueryHandler } from '@domain/portfolio/application/query-handlers/list-portfolios.handler';
import { PortfolioController } from './portfolio.controller';
import { CreatePortfolioDto } from '@domain/portfolio/infrastructure/controllers/dto/create-portfolio.dto';
import { UpdatePortfolioDto } from '@domain/portfolio/infrastructure/controllers/dto/update-portfolio.dto';

describe('PortfolioController', () => {
  let createPortfolio: jest.MockedFunction<
    CreatePortfolioCommandHandler['handle']
  >;
  let updatePortfolio: jest.MockedFunction<
    UpdatePortfolioCommandHandler['handle']
  >;
  let deletePortfolio: jest.MockedFunction<
    DeletePortfolioCommandHandler['handle']
  >;
  let getPortfolio: jest.MockedFunction<GetPortfolioQueryHandler['handle']>;
  let listPortfolios: jest.MockedFunction<ListPortfoliosQueryHandler['handle']>;
  let getPortfolioTree: jest.MockedFunction<
    GetPortfolioTreeQueryHandler['handle']
  >;
  let getBalances: jest.MockedFunction<GetBalancesQueryHandler['handle']>;
  let controller: PortfolioController;

  beforeEach(() => {
    createPortfolio = jest
      .fn()
      .mockResolvedValue(Result.success(createRecord()));
    updatePortfolio = jest
      .fn()
      .mockResolvedValue(Result.success(createRecord()));
    deletePortfolio = jest
      .fn()
      .mockResolvedValue(Result.success(createRecord()));
    getPortfolio = jest.fn().mockResolvedValue(Result.success(createRecord()));
    listPortfolios = jest
      .fn()
      .mockResolvedValue(Result.success([createRecord()]));
    getPortfolioTree = jest.fn().mockResolvedValue(Result.success([]));
    getBalances = jest.fn().mockResolvedValue(
      Result.success({
        currency: 'usd',
        total: '5',
        unpriced_items: [],
        nodes: [],
      }),
    );
    controller = new PortfolioController(
      handlerStub<CreatePortfolioCommandHandler>(createPortfolio),
      handlerStub<UpdatePortfolioCommandHandler>(updatePortfolio),
      handlerStub<DeletePortfolioCommandHandler>(deletePortfolio),
      handlerStub<GetPortfolioQueryHandler>(getPortfolio),
      handlerStub<ListPortfoliosQueryHandler>(listPortfolios),
      handlerStub<GetPortfolioTreeQueryHandler>(getPortfolioTree),
      handlerStub<GetBalancesQueryHandler>(getBalances),
    );
  });

  describe('create', () => {
    it('passes the name and the parent to the command with the request id', async () => {
      const response = await controller.create(
        createDto({
          name: 'Broker',
          parentId: '01890a5d-ac96-774b-bcce-b302099a8057',
        }),
        'request-1',
      );

      const [context, command] = createPortfolio.mock.calls[0] ?? [];
      expect(context?.requestId).toBe('request-1');
      expect(command).toEqual(
        new CreatePortfolioCommand(
          'Broker',
          '01890a5d-ac96-774b-bcce-b302099a8057',
        ),
      );
      expect(response.id).toBe('portfolio-1');
    });

    it('creates a root portfolio when the parent is missing', async () => {
      await controller.create(createDto({ name: 'Broker' }), 'request-1');

      expect(createPortfolio.mock.calls[0]?.[1]).toEqual(
        new CreatePortfolioCommand('Broker', undefined),
      );
    });
  });

  describe('update', () => {
    it.each([
      ['without the parent field', 'Broker 2', undefined, undefined],
      ['with the null parent', 'Broker 2', null, null],
      [
        'with the parent id',
        undefined,
        '01890a5d-ac96-774b-bcce-b302099a8057',
        '01890a5d-ac96-774b-bcce-b302099a8057',
      ],
    ])(
      'passes the name and the parent %s',
      async (_case, name, parentId, expectedParentId) => {
        await controller.update(
          'portfolio-1',
          updateDto({ name, parentId }),
          'request-1',
        );

        expect(updatePortfolio).toHaveBeenCalledWith(
          expect.objectContaining({ requestId: 'request-1' }),
          new UpdatePortfolioCommand('portfolio-1', name, expectedParentId),
        );
      },
    );

    it('rejects a patch without a name and a parent with 400', async () => {
      await expect(
        controller.update('portfolio-1', updateDto({}), 'request-1'),
      ).rejects.toThrow(BadRequestException);

      expect(updatePortfolio).not.toHaveBeenCalled();
    });
  });

  describe('delete', () => {
    it('passes the id to the command', async () => {
      await controller.delete('portfolio-1', 'request-1');

      const [context, command] = deletePortfolio.mock.calls[0] ?? [];
      expect(context?.requestId).toBe('request-1');
      expect(command).toEqual(new DeletePortfolioCommand('portfolio-1'));
    });
  });

  describe('get', () => {
    it('asks the handler for the portfolio in the caller context', async () => {
      await controller.get('portfolio-1', 'request-1');

      expect(getPortfolio).toHaveBeenCalledWith(
        expect.objectContaining({ requestId: 'request-1' }),
        new GetPortfolioQuery('portfolio-1'),
      );
    });
  });

  describe('list and tree', () => {
    it('lists the portfolios', async () => {
      const response = await controller.list('request-1');

      expect(listPortfolios).toHaveBeenCalledWith(
        expect.objectContaining({ requestId: 'request-1' }),
        new ListPortfoliosQuery(),
      );
      expect(response).toEqual([createRecord()]);
    });

    it('returns the tree', async () => {
      const response = await controller.tree('request-1');

      expect(getPortfolioTree).toHaveBeenCalledWith(
        expect.objectContaining({ requestId: 'request-1' }),
        new GetPortfolioTreeQuery(),
      );
      expect(response).toEqual([]);
    });
  });

  describe('balances', () => {
    it('returns the balances view from the handler', async () => {
      const view = {
        currency: 'usd',
        total: '5',
        unpriced_items: [],
        nodes: [],
      };

      getBalances = jest.fn().mockResolvedValue(Result.success(view));
      controller = new PortfolioController(
        handlerStub<CreatePortfolioCommandHandler>(createPortfolio),
        handlerStub<UpdatePortfolioCommandHandler>(updatePortfolio),
        handlerStub<DeletePortfolioCommandHandler>(deletePortfolio),
        handlerStub<GetPortfolioQueryHandler>(getPortfolio),
        handlerStub<ListPortfoliosQueryHandler>(listPortfolios),
        handlerStub<GetPortfolioTreeQueryHandler>(getPortfolioTree),
        handlerStub<GetBalancesQueryHandler>(getBalances),
      );

      const response = await controller.balances('request-1');

      expect(getBalances).toHaveBeenCalledWith(
        expect.objectContaining({ requestId: 'request-1' }),
        new GetBalancesQuery(),
      );
      expect(response).toEqual(view);
    });

    it('responds with 500 when the handler fails', async () => {
      getBalances.mockResolvedValue(Result.fail(new Error('select failed')));

      await expect(controller.balances('request-1')).rejects.toThrow(
        new InternalServerErrorException('select failed'),
      );
    });
  });

  describe('exceptional results', () => {
    it('responds with 404 when the portfolio is not found', async () => {
      getPortfolio.mockResolvedValue(
        Result.fail(new NotFoundError('Portfolio missing not found')),
      );

      await expect(controller.get('missing', 'request-1')).rejects.toThrow(
        new NotFoundException('Portfolio missing not found'),
      );
    });

    it('responds with 409 when the update conflicts', async () => {
      updatePortfolio.mockResolvedValue(
        Result.fail(new ConflictError('Cannot move a portfolio under itself')),
      );

      await expect(
        controller.update(
          'portfolio-1',
          updateDto({ parentId: 'portfolio-1' }),
          'request-1',
        ),
      ).rejects.toThrow(
        new ConflictException('Cannot move a portfolio under itself'),
      );
    });

    it('responds with 409 when the delete conflicts', async () => {
      deletePortfolio.mockResolvedValue(
        Result.fail(
          new ConflictError('Cannot delete a portfolio with children'),
        ),
      );

      await expect(
        controller.delete('portfolio-1', 'request-1'),
      ).rejects.toThrow(
        new ConflictException('Cannot delete a portfolio with children'),
      );
    });

    it('responds with 500 when the handler fails otherwise', async () => {
      createPortfolio.mockResolvedValue(Result.fail(new Error('save failed')));

      await expect(controller.create(createDto(), 'request-1')).rejects.toThrow(
        new InternalServerErrorException('save failed'),
      );
    });
  });
});

function handlerStub<T>(handle: unknown): T {
  return { handle } as unknown as T;
}

function createDto(
  overrides: Partial<CreatePortfolioDto> = {},
): CreatePortfolioDto {
  return { name: 'Broker', ...overrides };
}

function updateDto(
  overrides: Partial<UpdatePortfolioDto> = {},
): UpdatePortfolioDto {
  return { ...overrides };
}

function createRecord(): PortfolioRecord {
  return {
    id: 'portfolio-1',
    name: 'Broker',
    parent_id: null,
    created_at: new Date('2024-06-01T00:00:00.000Z'),
    updated_at: new Date('2024-06-01T00:00:00.000Z'),
  };
}
