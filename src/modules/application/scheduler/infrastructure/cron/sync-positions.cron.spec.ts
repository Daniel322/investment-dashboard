import { INestApplication, Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ScheduleModule, SchedulerRegistry } from '@nestjs/schedule';
import { Context } from '@common/context/context';
import { Result } from '@common/utils/result';
import { PortfolioRecord } from '@domain/portfolio/domain/portfolio.record';
import { IPortfolioRepository } from '@domain/portfolio/infrastructure/repositories/portfolio.repository.interface';
import { SyncPortfolioCommand } from '@application/positions-sync/application/commands/sync-portfolio.cmd';
import { ISyncPortfolioCommandHandler } from '@application/positions-sync/application/command-handlers/sync-portfolio.handler.provider';
import { SyncPortfolioCommandHandler } from '@application/positions-sync/application/command-handlers/sync-portfolio.handler';
import { SyncPositionsCron } from './sync-positions.cron';

describe('SyncPositionsCron', () => {
  const bound = (id: string): PortfolioRecord => ({
    id,
    name: id,
    parent_id: null,
    position_source: 'bybit',
    account_id: null,
    auto_add: true,
    auto_delete: false,
    created_at: new Date('2024-01-01T00:00:00.000Z'),
    updated_at: new Date('2024-01-01T00:00:00.000Z'),
  });

  let listBound: jest.MockedFunction<IPortfolioRepository['listBound']>;
  let handle: jest.MockedFunction<SyncPortfolioCommandHandler['handle']>;
  let registry: SchedulerRegistry;
  let error: jest.SpyInstance;
  let app: INestApplication;

  beforeEach(async () => {
    listBound = jest
      .fn()
      .mockResolvedValue(
        Result.success([bound('portfolio-1'), bound('portfolio-2')]),
      );
    handle = jest.fn().mockResolvedValue(
      Result.success({
        createdAssets: [],
        created: [],
        updated: [],
        deleted: [],
        left: [],
        withoutAsset: [],
        failed: [],
      }),
    );
    error = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({
      imports: [ScheduleModule.forRoot()],
      providers: [
        SyncPositionsCron,
        { provide: IPortfolioRepository, useValue: { listBound } },
        {
          provide: ISyncPortfolioCommandHandler,
          useValue: { handle },
        },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    registry = app.get(SchedulerRegistry);
  });

  afterEach(async () => {
    await app.close();
    jest.restoreAllMocks();
  });

  it('registers the job to run every 5 minutes in UTC', () => {
    const job = registry.getCronJob('sync-positions');

    expect(job.isActive).toBe(true);
    expect(job.cronTime.source).toBe('*/5 * * * *');
    expect(job.cronTime.timeZone).toBe('UTC');
    expect(job.waitForCompletion).toBe(true);
  });

  it('syncs every bound portfolio in its own context', async () => {
    await registry.getCronJob('sync-positions').fireOnTick();

    expect(listBound).toHaveBeenCalledWith(expect.any(Context));
    expect(handle).toHaveBeenCalledTimes(2);
    expect(handle.mock.calls[0][1]).toEqual(
      new SyncPortfolioCommand('portfolio-1'),
    );
    expect(handle.mock.calls[1][1]).toEqual(
      new SyncPortfolioCommand('portfolio-2'),
    );
    expect(handle.mock.calls[0][0].requestId).not.toBe(
      handle.mock.calls[1][0].requestId,
    );
    expect(error).not.toHaveBeenCalled();
  });

  it('keeps syncing and logs when one portfolio fails', async () => {
    handle
      .mockResolvedValueOnce(Result.fail(new Error('bybit down')))
      .mockResolvedValueOnce(
        Result.success({
          createdAssets: [],
          created: [],
          updated: [],
          deleted: [],
          left: [],
          withoutAsset: [],
          failed: [],
        }),
      );

    await registry.getCronJob('sync-positions').fireOnTick();

    expect(handle).toHaveBeenCalledTimes(2);
    expect(error).toHaveBeenCalledWith(
      'Cron job "sync-positions" failed for portfolio "portfolio-1": bybit down',
      expect.any(String),
    );
  });

  it('keeps syncing and logs when the handler throws', async () => {
    handle.mockRejectedValueOnce(new Error('bug')).mockResolvedValueOnce(
      Result.success({
        createdAssets: [],
        created: [],
        updated: [],
        deleted: [],
        left: [],
        withoutAsset: [],
        failed: [],
      }),
    );

    await registry.getCronJob('sync-positions').fireOnTick();

    expect(handle).toHaveBeenCalledTimes(2);
    expect(error).toHaveBeenCalledWith(
      'Cron job "sync-positions" failed for portfolio "portfolio-1": bug',
      expect.any(String),
    );
    expect(error).not.toHaveBeenCalledWith(
      expect.stringContaining('portfolio-2'),
      expect.any(String),
    );
  });

  it('logs when the bound portfolios cannot be listed', async () => {
    listBound.mockResolvedValue(Result.fail(new Error('select failed')));

    await registry.getCronJob('sync-positions').fireOnTick();

    expect(handle).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledWith(
      'Cron job "sync-positions" failed: select failed',
      expect.any(String),
    );
  });
});
