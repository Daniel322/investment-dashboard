import Decimal from 'decimal.js';
import { AssetRecord } from '@domain/asset/domain/asset.record';
import { EAssetType } from '@domain/asset/domain/e-asset-type';
import { PortfolioItemRecord } from '@domain/portfolio/domain/portfolio-item.record';
import { PortfolioRecord } from '@domain/portfolio/domain/portfolio.record';
import { buildBalances } from './balances';

const PORTFOLIO: PortfolioRecord = {
  id: 'portfolio-1',
  name: 'Broker',
  parent_id: null,
  created_at: new Date('2024-01-01T00:00:00.000Z'),
  updated_at: new Date('2024-01-01T00:00:00.000Z'),
};

const ASSET: AssetRecord = {
  id: 'asset-1',
  name: 'Bitcoin',
  slug: 'bitcoin',
  type: EAssetType.Crypto,
  price: 100000000, // $1
  rate: 1,
  created_at: new Date('2024-01-01T00:00:00.000Z'),
  updated_at: new Date('2024-06-01T00:00:00.000Z'),
};

const ITEM: PortfolioItemRecord = {
  id: 'item-1',
  portfolio_id: 'portfolio-1',
  asset_id: 'asset-1',
  quantity: '2',
  created_at: new Date('2024-02-01T00:00:00.000Z'),
  updated_at: new Date('2024-02-01T00:00:00.000Z'),
};

describe('buildBalances', () => {
  it('builds an empty view from empty data', () => {
    const view = buildBalances([], [], []);

    expect(view.isExceptional()).toBe(false);
    expect(view.value?.currency).toBe('usd');
    expect(view.value?.total).toBe('0');
    expect(view.value?.unpriced_items).toEqual([]);
    expect(view.value?.nodes).toEqual([]);
  });

  it('counts own items into the portfolio total', () => {
    // 2 × $1 = $2
    const view = buildBalances([PORTFOLIO], [ITEM], [ASSET]);

    expect(view.value?.total).toBe('2');
    expect(view.value?.nodes).toHaveLength(1);
    expect(view.value?.nodes[0]?.total).toBe('2');
    expect(view.value?.nodes[0]?.unpriced).toBe(0);
    expect(view.value?.nodes[0]?.prices_updated_at).toEqual(ASSET.updated_at);
    expect(view.value?.unpriced_items).toEqual([]);
  });

  it('sums a priced item and a zero-priced item into unpriced', () => {
    const zeroAsset = createAsset({ id: 'asset-2', price: 0 });
    const zeroItem = createItem({
      id: 'item-2',
      asset_id: 'asset-2',
      quantity: '5',
    });

    const view = buildBalances([PORTFOLIO], [ITEM, zeroItem], [ASSET, zeroAsset]);

    expect(view.value?.total).toBe('2');
    expect(view.value?.nodes[0]?.total).toBe('2');
    expect(view.value?.nodes[0]?.unpriced).toBe(1);
    expect(view.value?.unpriced_items).toEqual([
      {
        portfolio_id: 'portfolio-1',
        asset_id: 'asset-2',
        quantity: '5',
      },
    ]);
  });

  it('reports a missing asset as an unpriced item', () => {
    const lostItem = createItem({ id: 'item-2', asset_id: 'missing' });

    const view = buildBalances([PORTFOLIO], [ITEM, lostItem], [ASSET]);

    expect(view.value?.total).toBe('2');
    expect(view.value?.nodes[0]?.unpriced).toBe(1);
    expect(view.value?.unpriced_items).toEqual([
      {
        portfolio_id: 'portfolio-1',
        asset_id: 'missing',
        quantity: '2',
      },
    ]);
  });

  it('keeps the oldest price update time of the node items', () => {
    const oldAsset = createAsset({
      id: 'asset-2',
      updated_at: new Date('2024-03-01T00:00:00.000Z'),
    });
    const oldItem = createItem({
      id: 'item-2',
      asset_id: 'asset-2',
      quantity: '1',
    });

    const view = buildBalances([PORTFOLIO], [ITEM, oldItem], [ASSET, oldAsset]);

    expect(view.value?.nodes[0]?.prices_updated_at).toEqual(
      new Date('2024-03-01T00:00:00.000Z'),
    );
  });

  it('collapses child totals into the parent bottom-up', () => {
    const parent = PORTFOLIO;
    const child = createPortfolio({
      id: 'portfolio-2',
      name: 'Account',
      parent_id: 'portfolio-1',
    });
    const childItem = createItem({
      id: 'item-2',
      portfolio_id: 'portfolio-2',
      asset_id: 'asset-1',
      quantity: '3',
    });

    const view = buildBalances([parent, child], [ITEM, childItem], [ASSET]);

    expect(view.value?.total).toBe('5');
    expect(view.value?.nodes).toHaveLength(1);
    const parentNode = view.value?.nodes[0];
    expect(parentNode?.total).toBe('5');
    expect(parentNode?.unpriced).toBe(0);
    expect(parentNode?.children).toHaveLength(1);
    expect(parentNode?.children[0]?.total).toBe('3');
  });

  it('rounds an item value to 1e-8 usd', () => {
    // $1 × 0.123456789012345678 = 0.123456789012345678 → 0.12345679
    const item = createItem({ quantity: '0.123456789012345678' });

    const view = buildBalances([PORTFOLIO], [item], [ASSET]);

    expect(view.value?.total).toBe('0.12345679');
  });

  it('fails on an unreadable quantity', () => {
    const broken = createItem({ quantity: 'abc' });

    const view = buildBalances([PORTFOLIO], [broken], [ASSET]);

    expect(view.isExceptional()).toBe(true);
  });

  it('lists an unpriced item without prices_updated_at on the node', () => {
    const zeroAsset = createAsset({ id: 'asset-2', price: 0 });
    const zeroItem = createItem({
      id: 'item-2',
      asset_id: 'asset-2',
      quantity: '5',
    });

    const view = buildBalances(
      [PORTFOLIO],
      [zeroItem],
      [zeroAsset],
    );

    expect(view.value?.nodes[0]?.prices_updated_at).toBeNull();
  });
});

function createPortfolio(
  overrides: Partial<PortfolioRecord> = {},
): PortfolioRecord {
  return {
    id: 'portfolio-1',
    name: 'Broker',
    parent_id: null,
    created_at: new Date('2024-01-01T00:00:00.000Z'),
    updated_at: new Date('2024-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

function createAsset(overrides: Partial<AssetRecord> = {}): AssetRecord {
  return {
    id: 'asset-1',
    name: 'Bitcoin',
    slug: 'bitcoin',
    type: EAssetType.Crypto,
    price: 100000000,
    rate: 1,
    created_at: new Date('2024-01-01T00:00:00.000Z'),
    updated_at: new Date('2024-06-01T00:00:00.000Z'),
    ...overrides,
  };
}

function createItem(
  overrides: Partial<PortfolioItemRecord> = {},
): PortfolioItemRecord {
  return {
    id: 'item-1',
    portfolio_id: 'portfolio-1',
    asset_id: 'asset-1',
    quantity: '2',
    created_at: new Date('2024-02-01T00:00:00.000Z'),
    updated_at: new Date('2024-02-01T00:00:00.000Z'),
    ...overrides,
  };
}
