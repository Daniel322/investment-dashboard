import { Price } from '@common/value-objects/price';
import { Quantity } from '@common/value-objects/quantity';
import { Result } from '@common/utils/result';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { PortfolioItemRecord } from '@domain/portfolio/domain/portfolio-item.record';
import { PortfolioRecord } from '@domain/portfolio/domain/portfolio.record';

/** Элемент без цены: баланс, ассет, количество. */
export type UnpricedItemView = {
  portfolio_id: string;
  asset_id: string;
  quantity: string;
};

/** Узел дерева балансов с итогами по себе и всем дочерним. */
export type BalanceNodeView = {
  id: string;
  name: string;
  parent_id: string | null;
  created_at: Date;
  updated_at: Date;
  /** Свои элементы плюс элементы дочерних, десятичной строкой. */
  total: string;
  /** Элементов без цены здесь и в дочерних. */
  unpriced: number;
  /** Самое старое время обновления цены среди элементов узла; null, если цен нет. */
  prices_updated_at: Date | null;
  children: BalanceNodeView[];
};

/** Ответ ручки балансов: всё в USD. */
export type BalancesView = {
  currency: 'usd';
  total: string;
  unpriced_items: UnpricedItemView[];
  nodes: BalanceNodeView[];
};

/**
 * Считает стоимость каждого баланса и общий итог.
 *
 * Стоимость элемента — количество × текущая цена ассета, округлённая до
 * 1e-8 USD. Элемент с ценой 0 или с потерявшимся ассетом в итог не входит:
 * он попадает в unpriced_items и в счётчик unpriced узла. Итог узла — свои
 * элементы плюс элементы дочерних, свёрнутые снизу вверх; каждый элемент
 * считается один раз, потому что лежит ровно в одном балансе.
 */
export function buildBalances(
  portfolios: readonly PortfolioRecord[],
  items: readonly PortfolioItemRecord[],
  assets: readonly AssetRecord[],
): Result<BalancesView, Error> {
  const assetsById = new Map(assets.map((asset) => [asset.id, asset]));

  const unpricedItems: UnpricedItemView[] = [];
  const ownTotals = new Map<string, Price>();
  const ownUnpriced = new Map<string, number>();
  const ownPriceUpdatedAt = new Map<string, Date>();

  const quantities: Quantity[] = [];
  for (const item of items) {
    const quantity = Quantity.fromDecimal(item.quantity);
    if (quantity.isExceptional()) {
      return Result.fail(quantity.exception);
    }

    quantities.push(quantity.value);
  }

  for (const [index, item] of items.entries()) {
    const asset = assetsById.get(item.asset_id);
    const unpriced = asset === undefined || asset.price === 0;

    if (unpriced) {
      unpricedItems.push({
        portfolio_id: item.portfolio_id,
        asset_id: item.asset_id,
        quantity: quantities[index].toString(),
      });
      ownUnpriced.set(
        item.portfolio_id,
        (ownUnpriced.get(item.portfolio_id) ?? 0) + 1,
      );
      continue;
    }

    const value = Price.fromMinor(asset.price).times(quantities[index]);
    ownTotals.set(
      item.portfolio_id,
      value.plus(ownTotals.get(item.portfolio_id) ?? Price.fromMinor(0)),
    );

    const updatedAt = ownPriceUpdatedAt.get(item.portfolio_id);
    if (
      updatedAt === undefined ||
      asset.updated_at.getTime() < updatedAt.getTime()
    ) {
      ownPriceUpdatedAt.set(item.portfolio_id, asset.updated_at);
    }
  }

  const nodesById = new Map<string, BalanceNodeView>();
  for (const portfolio of portfolios) {
    nodesById.set(portfolio.id, {
      id: portfolio.id,
      name: portfolio.name,
      parent_id: portfolio.parent_id,
      created_at: portfolio.created_at,
      updated_at: portfolio.updated_at,
      total: (ownTotals.get(portfolio.id) ?? Price.fromMinor(0)).toString(),
      unpriced: ownUnpriced.get(portfolio.id) ?? 0,
      prices_updated_at: ownPriceUpdatedAt.get(portfolio.id) ?? null,
      children: [],
    });
  }

  const childrenOf = new Map<string, BalanceNodeView[]>();
  const roots: BalanceNodeView[] = [];
  for (const portfolio of portfolios) {
    const node = nodesById.get(portfolio.id);
    if (node === undefined) {
      continue;
    }

    const parent =
      portfolio.parent_id === null
        ? undefined
        : nodesById.get(portfolio.parent_id);
    if (parent === undefined) {
      roots.push(node);
      continue;
    }

    const siblings = childrenOf.get(parent.id) ?? [];
    siblings.push(node);
    childrenOf.set(parent.id, siblings);
  }

  // Свёртка снизу вверх: дети прибавляются к родителю до того, как родитель
  // прибавится к своему, — порядок списка балансов не важен.
  const fold = (node: BalanceNodeView): void => {
    for (const child of childrenOf.get(node.id) ?? []) {
      fold(child);
      node.total = Price.fromDecimal(node.total)
        .value.plus(Price.fromDecimal(child.total).value)
        .toString();
      node.unpriced += child.unpriced;
      node.prices_updated_at = oldest(
        node.prices_updated_at,
        child.prices_updated_at,
      );
      node.children.push(child);
    }
  };
  for (const root of roots) {
    fold(root);
  }

  let total = Price.fromMinor(0);
  for (const root of roots) {
    total = total.plus(Price.fromDecimal(root.total).value);
  }

  return Result.success({
    currency: 'usd',
    total: total.toString(),
    unpriced_items: unpricedItems,
    nodes: roots,
  });
}

/** Раньшая из двух дат; null не старше любой даты. */
function oldest(left: Date | null, right: Date | null): Date | null {
  if (left === null || right === null) {
    return left ?? right;
  }

  return left.getTime() < right.getTime() ? left : right;
}
