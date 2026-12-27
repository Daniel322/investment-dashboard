import { randomUUID } from 'node:crypto';
import { Quantity } from '@common/value-objects/quantity';
import { PortfolioItemRecord } from './portfolio-item.record';

type CreatePortfolioItemData = {
  portfolioId: PortfolioItemRecord['portfolio_id'];
  assetId: PortfolioItemRecord['asset_id'];
  quantity: Quantity;
};

export class PortfolioItem {
  public readonly id: string;
  public readonly portfolioId: PortfolioItemRecord['portfolio_id'];
  public readonly assetId: PortfolioItemRecord['asset_id'];
  public readonly createdAt: Date;
  private _quantity: Quantity;
  private _updatedAt: Date;

  constructor({
    id = randomUUID(),
    portfolio_id,
    asset_id,
    quantity,
    created_at = new Date(),
    updated_at = new Date(),
  }: PortfolioItemRecord) {
    const parsed = Quantity.fromDecimal(quantity);
    if (parsed.isExceptional()) {
      throw parsed.exception;
    }

    this.id = id;
    this.portfolioId = portfolio_id;
    this.assetId = asset_id;
    this._quantity = parsed.value;
    this.createdAt = created_at;
    this._updatedAt = updated_at;
  }

  public static create(data: CreatePortfolioItemData): PortfolioItem {
    return new PortfolioItem({
      id: randomUUID(),
      portfolio_id: data.portfolioId,
      asset_id: data.assetId,
      quantity: data.quantity.toString(),
      created_at: new Date(),
      updated_at: new Date(),
    });
  }

  public static fromRecord(record: PortfolioItemRecord): PortfolioItem {
    return new PortfolioItem(record);
  }

  public get quantity(): Quantity {
    return this._quantity;
  }

  public get updatedAt(): Date {
    return this._updatedAt;
  }

  /** Меняет количество и отмечает время изменения. */
  public changeQuantity(quantity: Quantity): void {
    this._quantity = quantity;
    this._updatedAt = new Date();
  }

  public toRecord(): PortfolioItemRecord {
    return {
      id: this.id,
      portfolio_id: this.portfolioId,
      asset_id: this.assetId,
      quantity: this._quantity.toString(),
      created_at: this.createdAt,
      updated_at: this._updatedAt,
    };
  }
}
