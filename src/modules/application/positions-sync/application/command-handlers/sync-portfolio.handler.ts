import { Inject } from '@nestjs/common';
import { IContext } from '@common/context/context.interface';
import { ConflictError } from '@common/errors/conflict.error';
import { NotFoundError } from '@common/errors/not-found.error';
import { Price } from '@common/value-objects/price';
import { Quantity } from '@common/value-objects/quantity';
import { Result } from '@common/utils/result';
import {
  AccountPositionRecord,
  IPositionSources,
} from '@application/investment-providers/application/position-source.interface';
import { CreateAssetCommandHandler } from '@domain/asset/application/command-handlers/create-asset.handler';
import { ICreateAssetCommandHandler } from '@domain/asset/application/command-handlers/create-asset.handler.provider';
import { CreateAssetCommand } from '@domain/asset/application/commands/create-asset.cmd';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { IAssetRepository } from '@domain/asset/infrastructure/repositories/asset.repository.interface';
import { CreatePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/create-portfolio-item.handler';
import { ICreatePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/create-portfolio-item.handler.provider';
import { DeletePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/delete-portfolio-item.handler';
import { IDeletePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/delete-portfolio-item.handler.provider';
import { UpdatePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/update-portfolio-item.handler';
import { IUpdatePortfolioItemCommandHandler } from '@domain/portfolio/application/command-handlers/update-portfolio-item.handler.provider';
import { CreatePortfolioItemCommand } from '@domain/portfolio/application/commands/create-portfolio-item.cmd';
import { DeletePortfolioItemCommand } from '@domain/portfolio/application/commands/delete-portfolio-item.cmd';
import { UpdatePortfolioItemCommand } from '@domain/portfolio/application/commands/update-portfolio-item.cmd';
import { PortfolioItemRecord } from '@domain/portfolio/domain/portfolio-item.record';
import { PortfolioRecord } from '@domain/portfolio/domain/portfolio.record';
import { IPortfolioItemRepository } from '@domain/portfolio/infrastructure/repositories/portfolio-item.repository.interface';
import { IPortfolioRepository } from '@domain/portfolio/infrastructure/repositories/portfolio.repository.interface';
import { Slug } from '@common/value-objects/slug';
import { SyncPortfolioCommand } from '../commands/sync-portfolio.cmd';

/** Строка отчёта о созданном или обновлённом элементе. */
export type SyncChangedEntry = {
  assetId: string;
  quantity: string;
};

/** Строка отчёта о записи, которую синхронизировать не удалось. */
export type SyncFailedEntry = {
  /** Слаг записи счёта, если он у неё есть. */
  slug?: string;
  /** Ассет элемента, если сбой случился на исчезнувшем элементе. */
  assetId?: string;
  reason: string;
};

/** Итог сверки баланса с источником позиций. */
export type SyncReport = {
  /** Ассеты, созданные синхронизацией. */
  createdAssets: string[];
  /** Новые элементы баланса (ассет мог быть создан автоматически). */
  created: SyncChangedEntry[];
  /** Элементы с изменившимся количеством. */
  updated: SyncChangedEntry[];
  /** Удалённые исчезнувшие элементы. */
  deleted: Array<{ assetId: string }>;
  /** Исчезнувшие элементы, оставленные из-за выключенного auto_delete. */
  left: Array<{ assetId: string }>;
  /** Записи без ассета, пропущенные из-за выключенного auto_add. */
  withoutAsset: Array<{ slug: string }>;
  /** Записи, которые синхронизировать не удалось. */
  failed: SyncFailedEntry[];
};

/** Тип записи счёта в тип ассета; неизвестный ключ — в отчёт failed. */
const TYPE_BY_RECORD: Record<string, EAssetType> = {
  crypto: EAssetType.Crypto,
  stock: EAssetType.Stock,
  bond: EAssetType.Bond,
  gold: EAssetType.Gold,
  cash: EAssetType.Cash,
};

/**
 * Сверяет привязанный баланс с его источником позиций: создаёт отсутствующие
 * ассеты и элементы (auto_add), обновляет количества, удаляет или оставляет
 * исчезнувшие элементы (auto_delete). Часть изменений может пройти, а часть —
 * нет: каждая запись независима, сбой отдельной записи попадает в отчёт.
 */
export class SyncPortfolioCommandHandler {
  constructor(
    @Inject(IPortfolioRepository)
    private readonly portfolios: IPortfolioRepository,
    @Inject(IPortfolioItemRepository)
    private readonly items: IPortfolioItemRepository,
    @Inject(IAssetRepository)
    private readonly assets: IAssetRepository,
    @Inject(ICreateAssetCommandHandler)
    private readonly createAssetHandler: CreateAssetCommandHandler,
    @Inject(ICreatePortfolioItemCommandHandler)
    private readonly createItemHandler: CreatePortfolioItemCommandHandler,
    @Inject(IUpdatePortfolioItemCommandHandler)
    private readonly updateItemHandler: UpdatePortfolioItemCommandHandler,
    @Inject(IDeletePortfolioItemCommandHandler)
    private readonly deleteItemHandler: DeletePortfolioItemCommandHandler,
    @Inject(IPositionSources)
    private readonly sources: IPositionSources,
  ) {}

  public async handle(
    context: IContext,
    command: SyncPortfolioCommand,
  ): Promise<Result<SyncReport, Error>> {
    context.startSection('sync-portfolio.handler.handle');

    try {
      const found = await this.portfolios.findById(
        context,
        command.portfolioId,
      );
      if (found.isExceptional()) {
        return Result.fail(found.exception);
      }
      if (found.value === undefined) {
        return Result.fail(
          new NotFoundError(`Portfolio ${command.portfolioId} not found`),
        );
      }
      const portfolio = found.value;

      const report = await this.sync(context, portfolio);
      return report;
    } finally {
      context.endSection('sync-portfolio.handler.handle');
    }
  }

  private async sync(
    context: IContext,
    portfolio: PortfolioRecord,
  ): Promise<Result<SyncReport, Error>> {
    if (
      portfolio.position_source === 'bybit' &&
      portfolio.account_id !== null &&
      portfolio.account_id !== undefined
    ) {
      return Result.fail(
        new ConflictError(
          'Account id must be empty for the bybit position source',
        ),
      );
    }

    if (
      portfolio.position_source === 'bybit' &&
      portfolio.account_id !== null &&
      portfolio.account_id !== undefined
    ) {
      return Result.fail(
        new ConflictError(
          'Account id must be empty for the bybit position source',
        ),
      );
    }

    // undefined в записи означает то же, что и null: привязки нет.
    if (
      portfolio.position_source === null ||
      portfolio.position_source === undefined
    ) {
      return Result.fail(
        new ConflictError(
          `Portfolio ${portfolio.id} is not bound to a position source`,
        ),
      );
    }

    const source = this.sources.forSource(portfolio.position_source);
    if (source === undefined) {
      return Result.fail(
        new ConflictError(
          `Position source "${portfolio.position_source}" is not registered`,
        ),
      );
    }

    const records = await source.positions(
      context,
      portfolio.account_id ?? null,
    );
    if (records.isExceptional()) {
      return Result.fail(records.exception);
    }

    const existing = await this.items.findByPortfolio(context, portfolio.id);
    if (existing.isExceptional()) {
      return Result.fail(existing.exception);
    }

    const itemsByAsset = new Map<string, PortfolioItemRecord>();
    for (const item of existing.value) {
      itemsByAsset.set(item.asset_id, item);
    }

    const report: SyncReport = {
      createdAssets: [],
      created: [],
      updated: [],
      deleted: [],
      left: [],
      withoutAsset: [],
      failed: [],
    };
    const matchedAssets = new Set<string>();

    for (const record of records.value) {
      await this.applyRecord(
        context,
        portfolio,
        record,
        itemsByAsset,
        matchedAssets,
        report,
      );
    }

    for (const item of existing.value) {
      if (matchedAssets.has(item.asset_id)) {
        continue;
      }
      await this.retireItem(context, portfolio, item, report);
    }

    return Result.success(report);
  }

  /** Одна запись счёта: ассет, элемент и отчёт; сбой записи не мешает остальным. */
  private async applyRecord(
    context: IContext,
    portfolio: PortfolioRecord,
    record: AccountPositionRecord,
    itemsByAsset: Map<string, PortfolioItemRecord>,
    matchedAssets: Set<string>,
    report: SyncReport,
  ): Promise<void> {
    const type = TYPE_BY_RECORD[record.type];
    if (type === undefined) {
      report.failed.push({
        slug: record.slug,
        reason: `Unknown asset type: ${record.type}`,
      });
      return;
    }

    // У золота слага нет: ассет ищется по типу, поэтому слаг не проверяется.
    let slug: Slug | undefined;
    if (type !== EAssetType.Gold) {
      const slugResult = Slug.create(record.slug);
      if (slugResult.isExceptional()) {
        report.failed.push({
          slug: record.slug,
          reason: slugResult.exception.message,
        });
        return;
      }
      slug = slugResult.value;
    }

    const quantity = Quantity.fromDecimal(record.quantity);
    if (quantity.isExceptional()) {
      report.failed.push({
        slug: record.slug,
        reason: quantity.exception.message,
      });
      return;
    }

    // Пыль с нулевым количеством: ассет зря не создаётся, элемент, если он
    // был, уйдёт в ветку исчезнувших.
    if (!quantity.value.isPositive()) {
      report.failed.push({
        slug: record.slug,
        reason: 'Quantity must be positive',
      });
      return;
    }

    const asset = await this.findOrCreateAsset(
      context,
      portfolio,
      record,
      slug,
      type,
      report,
    );
    if (asset === undefined) {
      return;
    }

    matchedAssets.add(asset.id);

    const item = itemsByAsset.get(asset.id);
    if (item === undefined) {
      const created = await this.createItemHandler.handle(
        context,
        new CreatePortfolioItemCommand(portfolio.id, asset.id, quantity.value),
      );
      if (created.isExceptional()) {
        report.failed.push({
          slug: record.slug,
          reason: created.exception.message,
        });
        return;
      }

      itemsByAsset.set(asset.id, created.value);
      report.created.push({
        assetId: asset.id,
        quantity: quantity.value.toString(),
      });
      return;
    }

    const current = Quantity.fromDecimal(item.quantity);
    if (current.isExceptional()) {
      report.failed.push({
        slug: record.slug,
        reason: `Unreadable quantity of item ${item.id}`,
      });
      return;
    }

    // Сравнение как чисел: "2" и "2.000" равны.
    if (current.value.toString() === quantity.value.toString()) {
      return;
    }

    const updated = await this.updateItemHandler.handle(
      context,
      new UpdatePortfolioItemCommand(portfolio.id, item.id, quantity.value),
    );
    if (updated.isExceptional()) {
      report.failed.push({
        slug: record.slug,
        reason: updated.exception.message,
      });
      return;
    }

    report.updated.push({
      assetId: asset.id,
      quantity: quantity.value.toString(),
    });
  }

  /** Ассет записи: существующий по слагу и типу или созданный при auto_add. */
  private async findOrCreateAsset(
    context: IContext,
    portfolio: PortfolioRecord,
    record: AccountPositionRecord,
    slug: Slug | undefined,
    type: EAssetType,
    report: SyncReport,
  ): Promise<AssetRecord | undefined> {
    // У золота слага нет: единственный ассет золота ищется по типу,
    // автосоздание золота — вне рамок карточки.
    if (type === EAssetType.Gold) {
      const found = await this.assets.findByType(context, type);
      if (found.isExceptional()) {
        report.failed.push({
          slug: record.slug,
          reason: found.exception.message,
        });
        return undefined;
      }

      const existing = found.value[0];
      if (existing !== undefined) {
        return existing;
      }

      report.withoutAsset.push({ slug: record.slug });
      return undefined;
    }

    const found = await this.assets.findBySlug(context, slug!.toString());
    if (found.isExceptional()) {
      report.failed.push({
        slug: slug!.toString(),
        reason: found.exception.message,
      });
      return undefined;
    }

    const existing = found.value.find((asset) => asset.type === type);
    if (existing !== undefined) {
      return existing;
    }

    if (!portfolio.auto_add) {
      report.withoutAsset.push({ slug: slug!.toString() });
      return undefined;
    }

    const created = await this.createAssetHandler.handle(
      context,
      new CreateAssetCommand(record.name, slug!, type, Price.fromMinor(0), 0),
    );
    if (created.isExceptional()) {
      report.failed.push({
        slug: slug!.toString(),
        reason: created.exception.message,
      });
      return undefined;
    }

    report.createdAssets.push(slug!.toString());
    return created.value;
  }

  /** Исчезнувший элемент: удаление при auto_delete, иначе остаётся с отчётом. */
  private async retireItem(
    context: IContext,
    portfolio: PortfolioRecord,
    item: PortfolioItemRecord,
    report: SyncReport,
  ): Promise<void> {
    if (!portfolio.auto_delete) {
      report.left.push({ assetId: item.asset_id });
      return;
    }

    const deleted = await this.deleteItemHandler.handle(
      context,
      new DeletePortfolioItemCommand(portfolio.id, item.id),
    );
    if (deleted.isExceptional()) {
      report.failed.push({
        assetId: item.asset_id,
        reason: deleted.exception.message,
      });
      return;
    }

    report.deleted.push({ assetId: item.asset_id });
  }
}
