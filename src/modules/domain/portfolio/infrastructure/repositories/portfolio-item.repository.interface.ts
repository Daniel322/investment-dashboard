import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';
import { PortfolioItemRecord } from '@domain/portfolio/domain/portfolio-item.record';

export const IPortfolioItemRepository = Symbol('IPortfolioItemRepository');

export type IPortfolioItemRepository = {
  save(
    context: IContext,
    record: PortfolioItemRecord,
  ): Promise<Result<PortfolioItemRecord, Error>>;
  findById(
    context: IContext,
    id: PortfolioItemRecord['id'],
  ): Promise<Result<PortfolioItemRecord | undefined, Error>>;
  /** Читает элемент под блокировкой строки: мутирующие обработчики защищают так состояние от гонок. */
  findByIdForUpdate(
    context: IContext,
    id: PortfolioItemRecord['id'],
  ): Promise<Result<PortfolioItemRecord | undefined, Error>>;
  /** Все элементы разом, в порядке баланса и создания. */
  list(context: IContext): Promise<Result<PortfolioItemRecord[], Error>>;
  /** Элементы портфеля в порядке создания. */
  findByPortfolio(
    context: IContext,
    portfolioId: PortfolioItemRecord['portfolio_id'],
  ): Promise<Result<PortfolioItemRecord[], Error>>;
  /** Удаляет элемент и возвращает его; undefined, если строки не было. */
  deleteById(
    context: IContext,
    id: PortfolioItemRecord['id'],
  ): Promise<Result<PortfolioItemRecord | undefined, Error>>;
};
