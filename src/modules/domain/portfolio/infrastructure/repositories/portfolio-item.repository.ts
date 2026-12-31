import { Inject, Injectable } from '@nestjs/common';
import { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { Result } from '@common/utils/result';
import { IDatabaseConnection } from '@infrastructure/database/database.interface';
import { PortfolioItemRecord } from '@domain/portfolio/domain/portfolio-item.record';
import { IPortfolioItemRepository } from './portfolio-item.repository.interface';
import {
  PORTFOLIO_ITEM_DELETE_QUERY,
  PORTFOLIO_ITEM_INSERT_QUERY,
  PORTFOLIO_ITEM_UPDATE_QUERY,
} from './portfolio-item.queries';

type PortfolioItemColumn = keyof PortfolioItemRecord;

type PortfolioItemValues<Columns extends readonly PortfolioItemColumn[]> =
  Array<PortfolioItemRecord[Columns[number]]>;

@Injectable()
export class PortfolioItemRepository implements IPortfolioItemRepository {
  constructor(
    @Inject(IDatabaseConnection)
    private readonly database: IDatabaseConnection,
  ) {}

  public async save(
    context: IContext,
    record: PortfolioItemRecord,
  ): Promise<Result<PortfolioItemRecord, Error>> {
    context.startSection('portfolio-item.repository.save');
    try {
      const existing = await this.selectById(context, record.id, true);
      if (existing.isExceptional()) {
        return Result.fail(existing.exception);
      }

      const saved = existing.value[0]
        ? await this.database.query<PortfolioItemRecord>(
            context,
            PORTFOLIO_ITEM_UPDATE_QUERY,
            this.values(record, [
              'id',
              'portfolio_id',
              'asset_id',
              'quantity',
              'updated_at',
            ]),
          )
        : await this.database.query<PortfolioItemRecord>(
            context,
            PORTFOLIO_ITEM_INSERT_QUERY,
            this.values(record, [
              'id',
              'portfolio_id',
              'asset_id',
              'quantity',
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
          new AppError(`Portfolio item ${record.id} was not saved`),
        );
      }

      return Result.success(row);
    } finally {
      context.endSection('portfolio-item.repository.save');
    }
  }

  public async findById(
    context: IContext,
    id: PortfolioItemRecord['id'],
  ): Promise<Result<PortfolioItemRecord | undefined, Error>> {
    const result = await this.selectById(context, id);
    if (result.isExceptional()) return Result.fail(result.exception);

    return Result.success(result.value[0]);
  }

  public async findByIdForUpdate(
    context: IContext,
    id: PortfolioItemRecord['id'],
  ): Promise<Result<PortfolioItemRecord | undefined, Error>> {
    const result = await this.selectById(context, id, true);
    if (result.isExceptional()) return Result.fail(result.exception);

    return Result.success(result.value[0]);
  }

  public async list(
    context: IContext,
  ): Promise<Result<PortfolioItemRecord[], Error>> {
    context.startSection('portfolio-item.repository.list');
    try {
      const result = await this.database.query<PortfolioItemRecord>(
        context,
        `
          SELECT
            id,
            portfolio_id,
            asset_id,
            quantity,
            created_at,
            updated_at
          FROM portfolio_items
          ORDER BY portfolio_id ASC, created_at ASC, id ASC
        `,
        [],
      );
      if (result.isExceptional()) {
        return Result.fail(result.exception);
      }

      return Result.success(result.value);
    } finally {
      context.endSection('portfolio-item.repository.list');
    }
  }

  public async findByPortfolio(
    context: IContext,
    portfolioId: PortfolioItemRecord['portfolio_id'],
  ): Promise<Result<PortfolioItemRecord[], Error>> {
    context.startSection('portfolio-item.repository.find-by-portfolio');
    try {
      const result = await this.database.query<PortfolioItemRecord>(
        context,
        `
          SELECT
            id,
            portfolio_id,
            asset_id,
            quantity,
            created_at,
            updated_at
          FROM portfolio_items
          WHERE portfolio_id = $1
          ORDER BY created_at ASC, id ASC
        `,
        [portfolioId],
      );
      if (result.isExceptional()) {
        return Result.fail(result.exception);
      }

      return Result.success(result.value);
    } finally {
      context.endSection('portfolio-item.repository.find-by-portfolio');
    }
  }

  public async deleteById(
    context: IContext,
    id: PortfolioItemRecord['id'],
  ): Promise<Result<PortfolioItemRecord | undefined, Error>> {
    context.startSection('portfolio-item.repository.delete-by-id');
    try {
      const result = await this.database.query<PortfolioItemRecord>(
        context,
        PORTFOLIO_ITEM_DELETE_QUERY,
        [id],
      );
      if (result.isExceptional()) {
        return Result.fail(result.exception);
      }

      return Result.success(result.value[0]);
    } finally {
      context.endSection('portfolio-item.repository.delete-by-id');
    }
  }

  private async selectById(
    context: IContext,
    id: PortfolioItemRecord['id'],
    isForUpdate: boolean = false,
  ): Promise<Result<PortfolioItemRecord[], Error>> {
    context.startSection('portfolio-item.repository.select.id');
    try {
      const result = await this.database.query<PortfolioItemRecord>(
        context,
        `
          SELECT
            id,
            portfolio_id,
            asset_id,
            quantity,
            created_at,
            updated_at
          FROM portfolio_items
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
      context.endSection('portfolio-item.repository.select.id');
    }
  }

  private values<const Columns extends readonly PortfolioItemColumn[]>(
    record: PortfolioItemRecord,
    columns: Columns,
  ): PortfolioItemValues<Columns> {
    return columns.map(
      (column) => record[column],
    ) as PortfolioItemValues<Columns>;
  }
}
