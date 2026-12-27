import { INestApplication, Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ScheduleModule, SchedulerRegistry } from '@nestjs/schedule';
import { Context } from '@common/context/context';
import { Result } from '@common/utils/result';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import {
  UpdateAssetPricesCommandHandler,
  UpdateAssetPricesResult,
} from '@application/scheduler/application/command-handlers/update-asset-prices.handler';
import { IUpdateAssetPricesCommandHandler } from '@application/scheduler/application/command-handlers/update-asset-prices.handler.provider';
import { UpdateAssetPricesCommand } from '@application/scheduler/application/commands/update-asset-prices.cmd';
import { UpdateStockPricesCron } from './update-stock-prices.cron';

const JOB_NAME = 'update-stock-prices';

describe('UpdateStockPricesCron', () => {
  let handle: jest.MockedFunction<UpdateAssetPricesCommandHandler['handle']>;
  let registry: SchedulerRegistry;
  let error: jest.SpyInstance;
  let app: INestApplication;

  beforeEach(async () => {
    handle = jest.fn().mockResolvedValue(Result.success(createResult()));
    error = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({
      imports: [ScheduleModule.forRoot()],
      providers: [
        UpdateStockPricesCron,
        { provide: IUpdateAssetPricesCommandHandler, useValue: { handle } },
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
    const job = registry.getCronJob(JOB_NAME);

    expect(job.isActive).toBe(true);
    expect(job.cronTime.source).toBe('*/5 * * * *');
    expect(job.cronTime.timeZone).toBe('UTC');
    expect(job.waitForCompletion).toBe(true);
  });

  it('runs the handler in a fresh context on every tick', async () => {
    const job = registry.getCronJob(JOB_NAME);

    await job.fireOnTick();
    await job.fireOnTick();

    const [firstContext, firstCommand] = handle.mock.calls[0] ?? [];
    const [secondContext] = handle.mock.calls[1] ?? [];
    expect(firstContext).toBeInstanceOf(Context);
    expect(secondContext).toBeInstanceOf(Context);
    expect(firstContext?.requestId).toEqual(expect.any(String));
    expect(secondContext?.requestId).not.toBe(firstContext?.requestId);
    expect(firstCommand).toEqual(
      new UpdateAssetPricesCommand(EAssetType.Stock),
    );
    expect(error).not.toHaveBeenCalled();
  });

  it('logs an error when the handler returns an exceptional result', async () => {
    handle.mockResolvedValueOnce(Result.fail(new Error('select failed')));

    await registry.getCronJob(JOB_NAME).fireOnTick();

    expect(error).toHaveBeenCalledWith(
      `Cron job "${JOB_NAME}" failed: select failed`,
      expect.any(String),
    );
  });
});

function createResult(): UpdateAssetPricesResult {
  return { published: [], failedPrices: [], unpublishedEvents: [] };
}
