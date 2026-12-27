import { INestApplication, Global, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { IDatabaseConnection } from '@infrastructure/database/database.interface';
import { IEventPublisher } from '@domain/event/application/publishers/event.publisher.interface';
import { IEventRepository } from '@domain/event/infrastructure/repositories/event.repository.interface';
import { EventModule } from '@domain/event/event.module';
import { AssetModule } from '@domain/asset/asset.module';
import { ICreatePortfolioCommandHandler } from './application/command-handlers/create-portfolio.handler.provider';
import { ICreatePortfolioItemCommandHandler } from './application/command-handlers/create-portfolio-item.handler.provider';
import { IDeletePortfolioCommandHandler } from './application/command-handlers/delete-portfolio.handler.provider';
import { IDeletePortfolioItemCommandHandler } from './application/command-handlers/delete-portfolio-item.handler.provider';
import { IUpdatePortfolioCommandHandler } from './application/command-handlers/update-portfolio.handler.provider';
import { IUpdatePortfolioItemCommandHandler } from './application/command-handlers/update-portfolio-item.handler.provider';
import { IGetPortfolioQueryHandler } from './application/query-handlers/get-portfolio.handler.provider';
import { IGetPortfolioItemQueryHandler } from './application/query-handlers/get-portfolio-item.handler.provider';
import { IGetPortfolioTreeQueryHandler } from './application/query-handlers/get-portfolio-tree.handler.provider';
import { IListPortfoliosQueryHandler } from './application/query-handlers/list-portfolios.handler.provider';
import { IListPortfolioItemsQueryHandler } from './application/query-handlers/list-portfolio-items.handler.provider';
import { IPortfolioRepository } from './infrastructure/repositories/portfolio.repository.interface';
import { IPortfolioItemRepository } from './infrastructure/repositories/portfolio-item.repository.interface';
import { PortfolioController } from './infrastructure/controllers/portfolio.controller';
import { PortfolioItemController } from './infrastructure/controllers/portfolio-item.controller';
import { PortfolioModule } from './portfolio.module';

// Пакет @nestjs/config собран как ESM и не загружается в Jest.
jest.mock('@nestjs/config', () => ({
  ConfigService: class {},
}));

/**
 * Проверяет сборку модуля: ловит провайдер, забыли добавить в providers
 * или не экспортировали токен.
 */
describe('PortfolioModule', () => {
  let app: INestApplication;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [PortfolioModule, AssetModule, DatabaseModuleStub],
    })
      .overrideModule(EventModule)
      .useModule(EventModuleStub)
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('resolves the controllers and every token', () => {
    expect(app.get(PortfolioController)).toBeDefined();
    expect(app.get(PortfolioItemController)).toBeDefined();
    expect(app.get(IPortfolioRepository)).toBeDefined();
    expect(app.get(IPortfolioItemRepository)).toBeDefined();
    expect(app.get(ICreatePortfolioCommandHandler)).toBeDefined();
    expect(app.get(IUpdatePortfolioCommandHandler)).toBeDefined();
    expect(app.get(IDeletePortfolioCommandHandler)).toBeDefined();
    expect(app.get(ICreatePortfolioItemCommandHandler)).toBeDefined();
    expect(app.get(IUpdatePortfolioItemCommandHandler)).toBeDefined();
    expect(app.get(IDeletePortfolioItemCommandHandler)).toBeDefined();
    expect(app.get(IGetPortfolioQueryHandler)).toBeDefined();
    expect(app.get(IListPortfoliosQueryHandler)).toBeDefined();
    expect(app.get(IGetPortfolioTreeQueryHandler)).toBeDefined();
    expect(app.get(IGetPortfolioItemQueryHandler)).toBeDefined();
    expect(app.get(IListPortfolioItemsQueryHandler)).toBeDefined();
  });
});

/** Заглушка вместо модуля событий: издатель не нужен, контроллер до него не доходит. */
@Module({
  providers: [
    { provide: IEventPublisher, useValue: {} },
    { provide: IEventRepository, useValue: {} },
  ],
  exports: [IEventPublisher, IEventRepository],
})
class EventModuleStub {}

/** Заглушка вместо глобального модуля базы: соединение нужен только Transactional. */
@Global()
@Module({
  providers: [
    {
      provide: IDatabaseConnection,
      useValue: {
        query: jest.fn(),
        startTransaction: jest.fn(),
        commitTransaction: jest.fn(),
        rollbackTransaction: jest.fn(),
      },
    },
  ],
  exports: [IDatabaseConnection],
})
class DatabaseModuleStub {}
