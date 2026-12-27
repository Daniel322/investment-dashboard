import { PortfolioRecord } from '@domain/portfolio/domain/portfolio.record';

/** Узел дерева балансов: запись баланса и его дочерние. */
export type PortfolioTreeNode = PortfolioRecord & {
  children: PortfolioTreeNode[];
};

/**
 * Собирает корни с вложенными children из плоского списка. Вход уже
 * отсортирован базой, порядок братьев сохраняется.
 */
export function buildPortfolioTree(
  records: PortfolioRecord[],
): PortfolioTreeNode[] {
  const nodes = new Map<string, PortfolioTreeNode>(
    records.map((record) => [record.id, { ...record, children: [] }]),
  );

  const roots: PortfolioTreeNode[] = [];
  for (const record of records) {
    const node = nodes.get(record.id);
    if (node === undefined) continue;

    const parent =
      record.parent_id === null ? undefined : nodes.get(record.parent_id);
    if (parent === undefined) {
      roots.push(node);
    } else {
      parent.children.push(node);
    }
  }

  return roots;
}

/**
 * Разворачивает дерево в плоский список: родитель всегда раньше своих
 * дочерних.
 */
export function flattenPortfolioTree(
  nodes: PortfolioTreeNode[],
): PortfolioRecord[] {
  const records: PortfolioRecord[] = [];
  const visit = (node: PortfolioTreeNode): void => {
    const { children, ...record } = node;
    records.push(record);
    children.forEach(visit);
  };
  nodes.forEach(visit);

  return records;
}
