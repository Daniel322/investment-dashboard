import { PortfolioRecord } from '@domain/portfolio/domain/portfolio.record';
import {
  buildPortfolioTree,
  flattenPortfolioTree,
  PortfolioTreeNode,
} from './portfolio-tree';

describe('buildPortfolioTree', () => {
  it('builds nested roots from the sorted flat list', () => {
    const records = [
      createRecord({ id: 'root-1', name: 'Broker', created_at: at(1) }),
      createRecord({
        id: 'child-1',
        name: 'Account 1',
        parent_id: 'root-1',
        created_at: at(2),
      }),
      createRecord({
        id: 'grandchild-1',
        name: 'Subaccount',
        parent_id: 'child-1',
        created_at: at(3),
      }),
      createRecord({ id: 'root-2', name: 'Exchange', created_at: at(4) }),
    ];

    const tree = buildPortfolioTree(records);

    expect(tree).toEqual([
      {
        ...records[0],
        children: [
          {
            ...records[1],
            children: [{ ...records[2], children: [] }],
          },
        ],
      },
      { ...records[3], children: [] },
    ]);
  });

  it('keeps the brothers in the input order', () => {
    const records = [
      createRecord({ id: 'root-1', name: 'Broker', created_at: at(1) }),
      createRecord({
        id: 'child-2',
        name: 'Account 2',
        parent_id: 'root-1',
        created_at: at(2),
      }),
      createRecord({
        id: 'child-1',
        name: 'Account 1',
        parent_id: 'root-1',
        created_at: at(3),
      }),
    ];

    const tree = buildPortfolioTree(records);

    const root = tree[0] as PortfolioTreeNode;
    expect(root.children.map((node) => node.id)).toEqual([
      'child-2',
      'child-1',
    ]);
  });

  it('returns an empty array for an empty input', () => {
    expect(buildPortfolioTree([])).toEqual([]);
  });
});

describe('flattenPortfolioTree', () => {
  it('unfolds the tree with every parent before its children', () => {
    const records = [
      createRecord({ id: 'root-1', name: 'Broker', created_at: at(1) }),
      createRecord({
        id: 'child-1',
        name: 'Account 1',
        parent_id: 'root-1',
        created_at: at(2),
      }),
      createRecord({
        id: 'grandchild-1',
        name: 'Subaccount',
        parent_id: 'child-1',
        created_at: at(3),
      }),
      createRecord({ id: 'root-2', name: 'Exchange', created_at: at(4) }),
    ];
    const tree = buildPortfolioTree(records);

    const flat = flattenPortfolioTree(tree);

    expect(flat).toEqual(records);
    expect(flat.map((record) => record.id)).toEqual([
      'root-1',
      'child-1',
      'grandchild-1',
      'root-2',
    ]);
  });

  it('returns an empty array for an empty tree', () => {
    expect(flattenPortfolioTree([])).toEqual([]);
  });
});

function createRecord(overrides: Partial<PortfolioRecord>): PortfolioRecord {
  return {
    id: 'portfolio-1',
    name: 'Broker',
    parent_id: null,
    created_at: at(1),
    updated_at: at(1),
    ...overrides,
  };
}

function at(day: number): Date {
  return new Date(Date.UTC(2024, 5, day));
}
