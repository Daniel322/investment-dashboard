import { INestApplication, Logger, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { SchedulerRegistry } from '@nestjs/schedule';
import { IAssetPriceAdapters } from '@application/investment-providers/application/asset-price-adapters.interface';
import { InvestmentProvidersModule } from '@application/investment-providers/investment-providers.module';
import { IPositionSources } from '@application/investment-providers/application/position-source.interface';
import { AssetModule } from '@domain/asset/asset.module';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
import { ICreateAssetCommandHandler } from '@domain/asset/application/command-handlers/create-asset.handler.provider';
import { PortfolioModule } from '@domain/portfolio/portfolio.module';
import { IPortfolioRepository } from '@domain/portfolio/infrastructure/repositories/portfolio.repository.interface';
import { IPortfolioItemRepository } from '@domain/portfolio/infrastructure/repositories/portfolio-item.repository.interface';
import { ICreatePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/create-portfolio-item.handler.provider';
import { IUpdatePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/update-portfolio-item.handler.provider';
import { IDeletePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/delete-portfolio-item.handler.provider';
import { IEventPublisher } from '@domain/event/application/publishers/event.publisher.interface';
import { EventModule } from '@domain/event/event.module';
import { SchedulerModule } from './scheduler.module';

// Пакет @nestjs/config собран как ESM и не загружается в Jest.
jest.mock('@nestjs/config', () => ({
  ConfigService: class {},
}));

/**
 * Проверяет сборку модуля, а не классы джобов: их тесты не видят, если джоб
 * забыли добавить в providers или дали ему чужое имя — в @nestjs/schedule джоб
 * с повторным именем молча затирает предыдущий.
 */
describe('SchedulerModule', () => {
  /** [имя джоба, тип ассета] в порядке регистрации. */
  const PRICE_JOBS: ReadonlyArray<readonly [name: string, type: EAssetType]> = [
    ['update-crypto-prices', EAssetType.Crypto],
    ['update-stock-prices', EAssetType.Stock],
    ['update-bond-prices', EAssetType.Bond],
    ['update-cash-prices', EAssetType.Cash],
  ];
  /** Все джобы модуля, включая синхронизацию позиций. */
  const ALL_JOB_NAMES = [...PRICE_JOBS.map(([name]) => name), 'sync-positions'];
  let registry: SchedulerRegistry;
  let app: INestApplication;

  beforeEach(async () => {
    askedTypes.length = 0;
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({
      imports: [SchedulerModule],
    })
      .overrideModule(AssetModule)
      .useModule(AssetModuleStub)
      .overrideModule(EventModule)
      .useModule(EventModuleStub)
      .overrideModule(InvestmentProvidersModule)
      .useModule(InvestmentProvidersModuleStub)
      .overrideModule(PortfolioModule)
      .useModule(PortfolioModuleStub)
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    registry = app.get(SchedulerRegistry);
  });

  afterEach(async () => {
    await app.close();
    jest.restoreAllMocks();
  });

  it('registers every price job under its own name', () => {
    for (const [name] of PRICE_JOBS) {
      expect(registry.getCronJob(name).isActive).toBe(true);
    }
    expect(registry.getCronJob('sync-positions').isActive).toBe(true);
    expect([...registry.getCronJobs().keys()].sort()).toEqual(
      ALL_JOB_NAMES.sort(),
    );
  });

  it('sends every price job to the handler with its own asset type', async () => {
    for (const [name] of PRICE_JOBS) {
      await registry.getCronJob(name).fireOnTick();
    }

    expect(askedTypes).toEqual(PRICE_JOBS.map(([, type]) => type));
  });
});

/** Типы, которые обработчик запросил у фабрики адаптеров: по одному на тик. */
const askedTypes: EAssetType[] = [];

/** Заглушка вместо модуля ассетов: репозиторий не нужен, тики до него не доходят. */
@Module({
  providers: [
    { provide: IAssetRepository, useValue: {} },
    { provide: ICreateAssetCommandHandler, useValue: {} },
  ],
  exports: [IAssetRepository, ICreateAssetCommandHandler],
})
class AssetModuleStub {}

/** Заглушка вместо модуля событий: издатель не нужен, тики до него не доходят. */
@Module({
  providers: [{ provide: IEventPublisher, useValue: {} }],
  exports: [IEventPublisher],
})
class EventModuleStub {}

/** Заглушка вместо источников цен: адаптеров нет, поэтому тик останавливается на выборе типа. */
@Module({
  providers: [
    {
      provide: IAssetPriceAdapters,
      useValue: {
        types: [],
        forType: (type: EAssetType) => {
          askedTypes.push(type);
          return undefined;
        },
      },
    },
    {
      provide: IPositionSources,
      useValue: { names: [], forSource: () => undefined },
    },
  ],
  exports: [IAssetPriceAdapters, IPositionSources],
})
class InvestmentProvidersModuleStub {}

/**
 * Заглушка вместо модуля балансов: репозитории и обработчики элементов не
 * нужны, тики джобов цен до них не доходят.
 */
@Module({
  providers: [
    { provide: IPortfolioRepository, useValue: {} },
    { provide: IPortfolioItemRepository, useValue: {} },
    { provide: ICreatePortfolioItemCommandHandler, useValue: {} },
    { provide: IUpdatePortfolioItemCommandHandler, useValue: {} },
    { provide: IDeletePortfolioItemCommandHandler, useValue: {} },
  ],
  exports: [
    IPortfolioRepository,
    IPortfolioItemRepository,
    ICreatePortfolioItemCommandHandler,
    IUpdatePortfolioItemCommandHandler,
    IDeletePortfolioItemCommandHandler,
  ],
})
class PortfolioModuleStub {}
