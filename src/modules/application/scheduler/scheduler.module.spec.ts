import { INestApplication, Logger, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { SchedulerRegistry } from '@nestjs/schedule';
import { IAssetPriceAdapters } from '@application/investment-providers/application/asset-price-adapters.interface';
import { InvestmentProvidersModule } from '@application/investment-providers/investment-providers.module';
import { AssetModule } from '@domain/asset/asset.module';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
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
  const JOBS: ReadonlyArray<readonly [name: string, type: EAssetType]> = [
    ['update-crypto-prices', EAssetType.Crypto],
    ['update-stock-prices', EAssetType.Stock],
    ['update-bond-prices', EAssetType.Bond],
    ['update-cash-prices', EAssetType.Cash],
  ];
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
    for (const [name] of JOBS) {
      expect(registry.getCronJob(name).isActive).toBe(true);
    }
    expect([...registry.getCronJobs().keys()].sort()).toEqual(
      JOBS.map(([name]) => name).sort(),
    );
  });

  it('sends every price job to the handler with its own asset type', async () => {
    for (const [name] of JOBS) {
      await registry.getCronJob(name).fireOnTick();
    }

    expect(askedTypes).toEqual(JOBS.map(([, type]) => type));
  });
});

/** Типы, которые обработчик запросил у фабрики адаптеров: по одному на тик. */
const askedTypes: EAssetType[] = [];

/** Заглушка вместо модуля ассетов: репозиторий не нужен, тики до него не доходят. */
@Module({
  providers: [{ provide: IAssetRepository, useValue: {} }],
  exports: [IAssetRepository],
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
  ],
  exports: [IAssetPriceAdapters],
})
class InvestmentProvidersModuleStub {}
