import { randomUUID } from 'node:crypto';
import { AssetRecord } from './asset.record';
import { EAssetType } from './e-asset-type';

type CreateAssetData = Pick<
  AssetRecord,
  'name' | 'slug' | 'type' | 'rate' | 'price'
>;

export class Asset {
  public readonly id: string;
  public readonly name: string;
  public readonly slug: string;
  public readonly type: EAssetType;
  private _price: number;
  public readonly rate: number;
  public readonly createdAt: Date;
  private _updatedAt: Date;

  constructor({
    id = randomUUID(),
    name,
    slug,
    type,
    rate,
    price,
    created_at = new Date(),
    updated_at = new Date(),
  }: AssetRecord) {
    this.id = id;
    this.name = name;
    this.slug = slug;
    this.type = type;
    this._price = price;
    this.rate = rate;
    this.createdAt = created_at;
    this._updatedAt = updated_at;
  }

  public static create(record: CreateAssetData): Asset {
    return new Asset(record as AssetRecord);
  }

  public static fromRecord(record: AssetRecord): Asset {
    return new Asset(record);
  }

  public get price(): number {
    return this._price;
  }

  public get updatedAt(): Date {
    return this._updatedAt;
  }
  // TODO validate price if negative or NaN
  public updatePrice(price: number): void {
    this._price = price;
    this._updatedAt = new Date();
  }

  public toRecord(): AssetRecord {
    return {
      id: this.id,
      name: this.name,
      slug: this.slug,
      type: this.type,
      price: this.price,
      rate: this.rate,
      created_at: this.createdAt,
      updated_at: this.updatedAt,
    };
  }
}
