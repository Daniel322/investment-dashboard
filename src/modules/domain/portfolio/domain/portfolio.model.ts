import { randomUUID } from 'node:crypto';
import { PortfolioRecord } from './portfolio.record';

type CreatePortfolioData = {
  name: PortfolioRecord['name'];
  parentId?: PortfolioRecord['parent_id'];
};

export class Portfolio {
  public readonly id: string;
  public name: string;
  public parentId: PortfolioRecord['parent_id'];
  public readonly createdAt: Date;
  private _updatedAt: Date;

  constructor({
    id = randomUUID(),
    name,
    parent_id,
    created_at = new Date(),
    updated_at = new Date(),
  }: PortfolioRecord) {
    this.id = id;
    this.name = name;
    this.parentId = parent_id;
    this.createdAt = created_at;
    this._updatedAt = updated_at;
  }

  public static create(data: CreatePortfolioData): Portfolio {
    return new Portfolio({
      id: randomUUID(),
      name: data.name,
      parent_id: data.parentId ?? null,
      created_at: new Date(),
      updated_at: new Date(),
    });
  }

  public static fromRecord(record: PortfolioRecord): Portfolio {
    return new Portfolio(record);
  }

  public get updatedAt(): Date {
    return this._updatedAt;
  }

  /** Переименовывает баланс и отмечает время изменения. */
  public rename(name: string): void {
    this.name = name;
    this._updatedAt = new Date();
  }

  /** Переносит баланс под другого родителя или в корень (null). */
  public moveTo(parentId: PortfolioRecord['parent_id']): void {
    this.parentId = parentId;
    this._updatedAt = new Date();
  }

  public toRecord(): PortfolioRecord {
    return {
      id: this.id,
      name: this.name,
      parent_id: this.parentId,
      created_at: this.createdAt,
      updated_at: this.updatedAt,
    };
  }
}
