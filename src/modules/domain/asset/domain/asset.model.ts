import { randomUUID } from 'node:crypto';
import { Price } from '@common/value-objects/price';
import { Slug } from '@common/value-objects/slug';
import { AssetRecord } from './asset.record';
import { EAssetType } from './e-asset-type';

type CreateAssetData = {
  name: AssetRecord['name'];
  slug: Slug;
  type: EAssetType;
  rate: AssetRecord['rate'];
  price: Price;
};

export class Asset {
  public readonly id: string;
  public readonly name: string;
  public readonly slug: Slug;
  public readonly type: EAssetType;
  private _price: Price;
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
    this.slug = Slug.fromRecord(slug);
    this.type = type;
    this._price = Price.fromMinor(price);
    this.rate = rate;
    this.createdAt = created_at;
    this._updatedAt = updated_at;
  }

  public static create(data: CreateAssetData): Asset {
    return new Asset({
      id: randomUUID(),
      name: data.name,
      slug: data.slug.toString(),
      type: data.type,
      rate: data.rate,
      price: data.price.minor,
      created_at: new Date(),
      updated_at: new Date(),
    });
  }

  public static fromRecord(record: AssetRecord): Asset {
    return new Asset(record);
  }

  public get price(): Price {
    return this._price;
  }

  public get updatedAt(): Date {
    return this._updatedAt;
  }

  public updatePrice(price: Price): void {
    this._price = price;
    this._updatedAt = new Date();
  }

  public toRecord(): AssetRecord {
    return {
      id: this.id,
      name: this.name,
      slug: this.slug.toString(),
      type: this.type,
      price: this.price.minor,
      rate: this.rate,
      created_at: this.createdAt,
      updated_at: this.updatedAt,
    };
  }
}
