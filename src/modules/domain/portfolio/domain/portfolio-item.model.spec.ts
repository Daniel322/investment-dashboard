import { PortfolioItem } from './portfolio-item.model';
import { PortfolioItemRecord } from './portfolio-item.record';
import { Quantity } from '@common/value-objects/quantity';

const now = new Date('2024-06-01T00:00:00.000Z');
const later = new Date('2024-07-01T00:00:00.000Z');

describe('PortfolioItem', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(now);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('creates an item with generated id and current timestamps', () => {
    const item = PortfolioItem.create({
      portfolioId: 'portfolio-1',
      assetId: 'asset-1',
      quantity: Quantity.fromDecimal('0.5')?.value as Quantity,
    });

    expect(item.id).toEqual(expect.any(String));
    expect(item.portfolioId).toBe('portfolio-1');
    expect(item.assetId).toBe('asset-1');
    expect(item.quantity.toString()).toBe('0.5');
    expect(item.createdAt).toEqual(now);
    expect(item.updatedAt).toEqual(now);
  });

  it('wraps a record and normalizes the stored quantity', () => {
    const record = createRecord({ quantity: '0.500000000000000000' });

    const item = PortfolioItem.fromRecord(record);

    expect(item.id).toBe(record.id);
    expect(item.portfolioId).toBe(record.portfolio_id);
    expect(item.assetId).toBe(record.asset_id);
    expect(item.quantity.toString()).toBe('0.5');
    expect(item.createdAt).toBe(record.created_at);
    expect(item.updatedAt).toBe(record.updated_at);
  });

  it('changes the quantity and touches updated_at', () => {
    const item = PortfolioItem.fromRecord(createRecord());
    jest.setSystemTime(later);

    item.changeQuantity(Quantity.fromDecimal('2')?.value as Quantity);

    expect(item.quantity.toString()).toBe('2');
    expect(item.createdAt).toBe(now);
    expect(item.updatedAt).toEqual(later);
  });

  it('returns the record with the current state', () => {
    const item = PortfolioItem.fromRecord(
      createRecord({ quantity: '0.500000000000000000' }),
    );

    expect(item.toRecord()).toEqual({
      id: 'item-1',
      portfolio_id: 'portfolio-1',
      asset_id: 'asset-1',
      quantity: '0.5',
      created_at: now,
      updated_at: now,
    });
  });
});

function createRecord(
  overrides: Partial<PortfolioItemRecord> = {},
): PortfolioItemRecord {
  return {
    id: 'item-1',
    portfolio_id: 'portfolio-1',
    asset_id: 'asset-1',
    quantity: '0.5',
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}
