import { Portfolio } from './portfolio.model';
import { PortfolioRecord } from './portfolio.record';

const now = new Date('2024-06-01T00:00:00.000Z');
const later = new Date('2024-07-01T00:00:00.000Z');

describe('Portfolio', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(now);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('creates a root portfolio with generated id and current timestamps', () => {
    const portfolio = Portfolio.create({ name: 'Broker' });

    expect(portfolio.id).toEqual(expect.any(String));
    expect(portfolio.name).toBe('Broker');
    expect(portfolio.parentId).toBeNull();
    expect(portfolio.createdAt).toEqual(now);
    expect(portfolio.updatedAt).toEqual(now);
  });

  it('creates a child portfolio under the given parent', () => {
    const portfolio = Portfolio.create({
      name: 'Account',
      parentId: 'parent-1',
    });

    expect(portfolio.parentId).toBe('parent-1');
  });

  it('wraps a record without changing it', () => {
    const record = createRecord();

    const portfolio = Portfolio.fromRecord(record);

    expect(portfolio.id).toBe(record.id);
    expect(portfolio.name).toBe(record.name);
    expect(portfolio.parentId).toBe(record.parent_id);
    expect(portfolio.createdAt).toBe(record.created_at);
    expect(portfolio.updatedAt).toBe(record.updated_at);
  });

  it('renames and touches updated_at', () => {
    const portfolio = Portfolio.fromRecord(createRecord());
    jest.setSystemTime(later);

    portfolio.rename('Broker 2');

    expect(portfolio.name).toBe('Broker 2');
    expect(portfolio.createdAt).toBe(now);
    expect(portfolio.updatedAt).toEqual(later);
  });

  it('moves under a parent and touches updated_at', () => {
    const portfolio = Portfolio.fromRecord(createRecord());
    jest.setSystemTime(later);

    portfolio.moveTo('parent-1');

    expect(portfolio.parentId).toBe('parent-1');
    expect(portfolio.createdAt).toBe(now);
    expect(portfolio.updatedAt).toEqual(later);
  });

  it('moves to the root and touches updated_at', () => {
    const portfolio = Portfolio.fromRecord(
      createRecord({ parent_id: 'parent-1' }),
    );
    jest.setSystemTime(later);

    portfolio.moveTo(null);

    expect(portfolio.parentId).toBeNull();
    expect(portfolio.updatedAt).toEqual(later);
  });

  it('returns the record with the current state', () => {
    const portfolio = Portfolio.fromRecord(createRecord());
    jest.setSystemTime(later);
    portfolio.rename('Broker 2');
    portfolio.moveTo(null);

    expect(portfolio.toRecord()).toEqual({
      id: 'portfolio-1',
      name: 'Broker 2',
      parent_id: null,
      created_at: now,
      updated_at: later,
    });
  });
});

function createRecord(
  overrides: Partial<PortfolioRecord> = {},
): PortfolioRecord {
  return {
    id: 'portfolio-1',
    name: 'Broker',
    parent_id: null,
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}
