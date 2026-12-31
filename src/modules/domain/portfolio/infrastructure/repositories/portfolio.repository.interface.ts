import { IContext } from '@common/context/context.interface';
import { Result } from '@common/utils/result';
import { PortfolioRecord } from '@domain/portfolio/domain/portfolio.record';

export const IPortfolioRepository = Symbol('IPortfolioRepository');

export type IPortfolioRepository = {
  save(
    context: IContext,
    record: PortfolioRecord,
  ): Promise<Result<PortfolioRecord, Error>>;
  findById(
    context: IContext,
    id: PortfolioRecord['id'],
  ): Promise<Result<PortfolioRecord | undefined, Error>>;
  /** Все балансы в порядке создания: корни раньше дочерних. */
  list(context: IContext): Promise<Result<PortfolioRecord[], Error>>;
  /** Балансы, привязанные к счетам приложений, в порядке создания. */
  listBound(context: IContext): Promise<Result<PortfolioRecord[], Error>>;
  /** Удаляет баланс и возвращает его; undefined, если строки не было. */
  deleteById(
    context: IContext,
    id: PortfolioRecord['id'],
  ): Promise<Result<PortfolioRecord | undefined, Error>>;
  /** id всех потомков баланса без самого баланса. */
  findDescendantIds(
    context: IContext,
    id: PortfolioRecord['id'],
  ): Promise<Result<string[], Error>>;
  /**
   * Рекомендательная блокировка изменений дерева; имеет смысл только
   * в транзакции.
   */
  lockTree(context: IContext): Promise<Result<void, Error>>;
};
