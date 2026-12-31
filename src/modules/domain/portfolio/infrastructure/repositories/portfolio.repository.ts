import { Inject, Injectable } from '@nestjs/common';
import { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { Result } from '@common/utils/result';
import { IDatabaseConnection } from '@infrastructure/database/database.interface';
import { PortfolioRecord } from '@domain/portfolio/domain/portfolio.record';
import { IPortfolioRepository } from './portfolio.repository.interface';
import {
  PORTFOLIO_DELETE_QUERY,
  PORTFOLIO_DESCENDANTS_QUERY,
  PORTFOLIO_INSERT_QUERY,
  PORTFOLIO_TREE_LOCK_KEY,
  PORTFOLIO_TREE_LOCK_QUERY,
  PORTFOLIO_UPDATE_QUERY,
} from './portfolio.queries';

type PortfolioColumn = keyof PortfolioRecord;

type PortfolioValues<Columns extends readonly PortfolioColumn[]> = Array<
  PortfolioRecord[Columns[number]]
>;

@Injectable()
export class PortfolioRepository implements IPortfolioRepository {
  constructor(
    @Inject(IDatabaseConnection)
    private readonly database: IDatabaseConnection,
  ) {}

  public async save(
    context: IContext,
    record: PortfolioRecord,
  ): Promise<Result<PortfolioRecord, Error>> {
    context.startSection('portfolio.repository.save');
    try {
      const existing = await this.selectById(context, record.id, true);
      if (existing.isExceptional()) {
        return Result.fail(existing.exception);
      }

      const saved = existing.value[0]
        ? await this.database.query<PortfolioRecord>(
            context,
            PORTFOLIO_UPDATE_QUERY,
            this.values(record, [
              'id',
              'name',
              'parent_id',
              'position_source',
              'account_id',
              'auto_add',
              'auto_delete',
              'updated_at',
            ]),
          )
        : await this.database.query<PortfolioRecord>(
            context,
            PORTFOLIO_INSERT_QUERY,
            this.values(record, [
              'id',
              'name',
              'parent_id',
              'position_source',
              'account_id',
              'auto_add',
              'auto_delete',
              'created_at',
              'updated_at',
            ]),
          );

      if (saved.isExceptional()) {
        return Result.fail(saved.exception);
      }

      const row = saved.value[0];
      if (!row) {
        return Result.fail(
          new AppError(`Portfolio ${record.id} was not saved`),
        );
      }

      return Result.success(row);
    } finally {
      context.endSection('portfolio.repository.save');
    }
  }

  public async findById(
    context: IContext,
    id: PortfolioRecord['id'],
  ): Promise<Result<PortfolioRecord | undefined, Error>> {
    const result = await this.selectById(context, id);
    if (result.isExceptional()) return Result.fail(result.exception);

    return Result.success(result.value[0]);
  }

  public async list(
    context: IContext,
  ): Promise<Result<PortfolioRecord[], Error>> {
    context.startSection('portfolio.repository.list');
    try {
      const result = await this.database.query<PortfolioRecord>(
        context,
        `
          SELECT
            id,
            name,
            parent_id,
            position_source,
            account_id,
            auto_add,
            auto_delete,
            created_at,
            updated_at
          FROM portfolios
          ORDER BY created_at ASC, id ASC
        `,
        [],
      );
      if (result.isExceptional()) {
        return Result.fail(result.exception);
      }

      return Result.success(result.value);
    } finally {
      context.endSection('portfolio.repository.list');
    }
  }

  public async listBound(
    context: IContext,
  ): Promise<Result<PortfolioRecord[], Error>> {
    context.startSection('portfolio.repository.list-bound');
    try {
      const result = await this.database.query<PortfolioRecord>(
        context,
        `
          SELECT
            id,
            name,
            parent_id,
            position_source,
            account_id,
            auto_add,
            auto_delete,
            created_at,
            updated_at
          FROM portfolios
          WHERE position_source IS NOT NULL
          ORDER BY created_at ASC, id ASC
        `,
        [],
      );
      if (result.isExceptional()) {
        return Result.fail(result.exception);
      }

      return Result.success(result.value);
    } finally {
      context.endSection('portfolio.repository.list-bound');
    }
  }

  public async deleteById(
    context: IContext,
    id: PortfolioRecord['id'],
  ): Promise<Result<PortfolioRecord | undefined, Error>> {
    context.startSection('portfolio.repository.delete-by-id');
    try {
      const result = await this.database.query<PortfolioRecord>(
        context,
        PORTFOLIO_DELETE_QUERY,
        [id],
      );
      if (result.isExceptional()) {
        return Result.fail(result.exception);
      }

      return Result.success(result.value[0]);
    } finally {
      context.endSection('portfolio.repository.delete-by-id');
    }
  }

  public async findDescendantIds(
    context: IContext,
    id: PortfolioRecord['id'],
  ): Promise<Result<string[], Error>> {
    context.startSection('portfolio.repository.find-descendant-ids');
    try {
      const result = await this.database.query<{ id: string }>(
        context,
        PORTFOLIO_DESCENDANTS_QUERY,
        [id],
      );
      if (result.isExceptional()) {
        return Result.fail(result.exception);
      }

      return Result.success(result.value.map((row) => row.id));
    } finally {
      context.endSection('portfolio.repository.find-descendant-ids');
    }
  }

  public async lockTree(context: IContext): Promise<Result<void, Error>> {
    context.startSection('portfolio.repository.lock-tree');
    try {
      const result = await this.database.query(
        context,
        PORTFOLIO_TREE_LOCK_QUERY,
        [PORTFOLIO_TREE_LOCK_KEY],
      );
      if (result.isExceptional()) {
        return Result.fail(result.exception);
      }

      return Result.success();
    } finally {
      context.endSection('portfolio.repository.lock-tree');
    }
  }

  private async selectById(
    context: IContext,
    id: PortfolioRecord['id'],
    isForUpdate: boolean = false,
  ): Promise<Result<PortfolioRecord[], Error>> {
    context.startSection('portfolio.repository.select.id');
    try {
      const result = await this.database.query<PortfolioRecord>(
        context,
        `
          SELECT
            id,
            name,
            parent_id,
            position_source,
            account_id,
            auto_add,
            auto_delete,
            created_at,
            updated_at
          FROM portfolios
          WHERE id = $1
          ${isForUpdate ? 'FOR UPDATE' : ''}
        `,
        [id],
      );
      if (result.isExceptional()) {
        return Result.fail(result.exception);
      }

      return Result.success(result.value);
    } finally {
      context.endSection('portfolio.repository.select.id');
    }
  }

  private values<const Columns extends readonly PortfolioColumn[]>(
    record: PortfolioRecord,
    columns: Columns,
  ): PortfolioValues<Columns> {
    return columns.map((column) => record[column]) as PortfolioValues<Columns>;
  }
}
