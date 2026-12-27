import { EAssetType } from './e-asset-type';

export type AssetRecord = {
  id: string;
  name: string;
  slug: string;
  type: EAssetType;
  price: number; // Цена в USD, целые единицы 1e-8 USD
  rate: number;
  created_at: Date;
  updated_at: Date;
};
