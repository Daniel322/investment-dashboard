import { randomUUID } from 'node:crypto';
import { PortfolioPositionSource, PortfolioRecord } from './portfolio.record';

type CreatePortfolioData = {
  name: PortfolioRecord['name'];
  parentId?: PortfolioRecord['parent_id'];
};

export class Portfolio {
  public readonly id: string;
  public name: string;
  public parentId: PortfolioRecord['parent_id'];
  public positionSource: PortfolioRecord['position_source'];
  public accountId: PortfolioRecord['account_id'];
  public autoAdd: boolean;
  public autoDelete: boolean;
  public readonly createdAt: Date;
  private _updatedAt: Date;

  constructor({
    id = randomUUID(),
    name,
    parent_id,
    position_source = null,
    account_id = null,
    auto_add = true,
    auto_delete = false,
    created_at = new Date(),
    updated_at = new Date(),
  }: PortfolioRecord) {
    this.id = id;
    this.name = name;
    this.parentId = parent_id;
    this.positionSource = position_source;
    this.accountId = account_id;
    this.autoAdd = auto_add;
    this.autoDelete = auto_delete;
    this.createdAt = created_at;
    this._updatedAt = updated_at;
  }

  public static create(data: CreatePortfolioData): Portfolio {
    return new Portfolio({
      id: randomUUID(),
      name: data.name,
      parent_id: data.parentId ?? null,
      position_source: null,
      account_id: null,
      auto_add: true,
      auto_delete: false,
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

  /** Привязывает баланс к счёту приложения (null — отвязать) и отмечает изменение. */
  public bindPosition(
    source: PortfolioPositionSource | null,
    accountId: string | null,
  ): void {
    this.positionSource = source;
    this.accountId = source === null ? null : accountId;
    this._updatedAt = new Date();
  }

  /** Отвязывает баланс от счёта и отмечает время изменения. */
  public unbindPosition(): void {
    this.positionSource = null;
    this.accountId = null;
    this._updatedAt = new Date();
  }

  public toRecord(): PortfolioRecord {
    return {
      id: this.id,
      name: this.name,
      parent_id: this.parentId,
      position_source: this.positionSource,
      account_id: this.accountId,
      auto_add: this.autoAdd,
      auto_delete: this.autoDelete,
      created_at: this.createdAt,
      updated_at: this.updatedAt,
    };
  }
}
