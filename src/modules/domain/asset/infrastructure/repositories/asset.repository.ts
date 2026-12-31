import { Inject, Injectable } from '@nestjs/common';
import { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { Result } from '@common/utils/result';
import { IDatabaseConnection } from '@infrastructure/database/database.interface';
import { EAssetSortField } from '@domain/asset/application/queries/asset-sort';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { IAssetRepository } from './asset.repository.interface';
import type { AssetPage } from './asset.repository.interface';
import { ASSET_INSERT_QUERY, ASSET_UPDATE_QUERY } from './asset.queries';

type AssetColumn = keyof AssetRecord;

type AssetValues<Columns extends readonly AssetColumn[]> = Array<
  AssetRecord[Columns[number]]
>;

/** Колонки сортировки: в SQL подставляется только значение из этого списка. */
const SORT_COLUMNS: Record<EAssetSortField, string> = {
  [EAssetSortField.Name]: 'name',
  [EAssetSortField.Price]: 'price',
  [EAssetSortField.Rate]: 'rate',
  [EAssetSortField.CreatedAt]: 'created_at',
  [EAssetSortField.UpdatedAt]: 'updated_at',
};

@Injectable()
export class AssetRepository implements IAssetRepository {
  constructor(
    @Inject(IDatabaseConnection)
    private readonly database: IDatabaseConnection,
  ) {}
  // TODO: подумать про флаг forUpdate для блокировки и добавить метод update
  public async save(
    context: IContext,
    record: AssetRecord,
  ): Promise<Result<AssetRecord, Error>> {
    context.startSection('asset.repository.save');
    try {
      const existing = await this.select(context, 'id', record.id, true);

      if (existing.isExceptional()) {
        return Result.fail(existing.exception);
      }

      const saved = existing.value[0]
        ? await this.database.query<AssetRecord>(
            context,
            ASSET_UPDATE_QUERY,
            this.values(record, [
              'id',
              'name',
              'slug',
              'type',
              'price',
              'rate',
              'updated_at',
            ]),
          )
        : await this.database.query<AssetRecord>(
            context,
            ASSET_INSERT_QUERY,
            this.values(record, [
              'id',
              'name',
              'slug',
              'type',
              'price',
              'rate',
              'created_at',
              'updated_at',
            ]),
          );

      if (saved.isExceptional()) {
        return Result.fail(saved.exception);
      }

      const row = saved.value[0];
      if (!row) {
        return Result.fail(new AppError(`Asset ${record.id} was not saved`));
      }

      return Result.success(row);
    } finally {
      context.endSection('asset.repository.save');
    }
  }

  public async findById(
    context: IContext,
    id: AssetRecord['id'],
  ): Promise<Result<AssetRecord | undefined, Error>> {
    const result = await this.select(context, 'id', id);

    if (result.isExceptional()) return Result.fail(result.exception);

    return Result.success(result.value[0]);
  }

  public async findByIds(
    context: IContext,
    ids: readonly AssetRecord['id'][],
  ): Promise<Result<AssetRecord[], Error>> {
    if (ids.length === 0) {
      return Result.success([]);
    }

    context.startSection('asset.repository.find-by-ids');
    try {
      const result = await this.database.query<AssetRecord>(
        context,
        `
          SELECT
            id,
            name,
            slug,
            type,
            price,
            rate,
            created_at,
            updated_at
          FROM assets
          WHERE id = ANY($1)
        `,
        [[...ids]],
      );
      if (result.isExceptional()) {
        return Result.fail(result.exception);
      }

      return Result.success(result.value);
    } finally {
      context.endSection('asset.repository.find-by-ids');
    }
  }

  public async findBySlug(
    context: IContext,
    slug: AssetRecord['slug'],
  ): Promise<Result<AssetRecord[], Error>> {
    return this.select(context, 'slug', slug);
  }

  public async findByName(
    context: IContext,
    name: AssetRecord['name'],
  ): Promise<Result<AssetRecord[], Error>> {
    return this.select(context, 'name', name);
  }

  public async findByType(
    context: IContext,
    type: AssetRecord['type'],
  ): Promise<Result<AssetRecord[], Error>> {
    return this.select(context, 'type', type);
  }

  public async list(
    context: IContext,
    page: AssetPage & { type?: EAssetType },
  ): Promise<Result<AssetRecord[], Error>> {
    return page.type === undefined
      ? this.selectPage(context, '', [], page)
      : this.selectPage(context, 'WHERE type = $1', [page.type], page);
  }

  public async search(
    context: IContext,
    page: AssetPage & { text: string },
  ): Promise<Result<AssetRecord[], Error>> {
    return this.selectPage(
      context,
      `
            WHERE type ILIKE $1 ESCAPE '\\'
              OR slug ILIKE $1 ESCAPE '\\'
              OR name ILIKE $1 ESCAPE '\\'
          `,
      [`%${escapeLike(page.text)}%`],
      page,
    );
  }

  /** Страница отсортированных строк; при равных значениях порядок идёт по id. */
  private async selectPage(
    context: IContext,
    where: string,
    whereParams: unknown[],
    page: AssetPage,
  ): Promise<Result<AssetRecord[], Error>> {
    context.startSection('asset.repository.select-page');
    try {
      const column: string | undefined = SORT_COLUMNS[page.sort.field];
      if (column === undefined) {
        return Result.fail(
          new AppError(`Assets cannot be sorted by ${page.sort.field}`),
        );
      }

      const result = await this.database.query<AssetRecord>(
        context,
        `
          SELECT
            id,
            name,
            slug,
            type,
            price,
            rate,
            created_at,
            updated_at
          FROM assets
          ${where}
          ORDER BY ${column} ${page.sort.descending ? 'DESC' : 'ASC'}, id ASC
          LIMIT $${whereParams.length + 1} OFFSET $${whereParams.length + 2}
        `,
        [...whereParams, page.limit, page.offset],
      );
      if (result.isExceptional()) {
        return Result.fail(result.exception);
      }

      return Result.success(result.value);
    } finally {
      context.endSection('asset.repository.select-page');
    }
  }

  private async select(
    context: IContext,
    filter: keyof AssetRecord,
    value: AssetRecord[keyof AssetRecord],
    isForUpdate: boolean = false,
  ): Promise<Result<AssetRecord[], Error>> {
    context.startSection(`asset.repository.select.${filter}`);

    try {
      const result = await this.database.query<AssetRecord>(
        context,
        `
          SELECT
            id,
            name,
            slug,
            type,
            price,
            rate,
            created_at,
            updated_at
          FROM assets
          WHERE ${filter} = $1
          ORDER BY name ASC, id ASC
          ${isForUpdate ? 'FOR UPDATE' : ''}
        `,
        [value],
      );
      if (result.isExceptional()) {
        return Result.fail(result.exception);
      }

      return Result.success(result.value);
    } finally {
      context.endSection(`asset.repository.select.${filter}`);
    }
  }

  private values<const Columns extends readonly AssetColumn[]>(
    record: AssetRecord,
    columns: Columns,
  ): AssetValues<Columns> {
    return columns.map((column) => record[column]) as AssetValues<Columns>;
  }
}

/** Экранирует спецсимволы LIKE, чтобы % и _ искались как обычные символы. */
function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, '\\$&');
}
