export type PortfolioItemRecord = {
  id: string;
  portfolio_id: string;
  asset_id: string;
  /** Строковое значение numeric из базы; нормализует Quantity. */
  quantity: string;
  created_at: Date;
  updated_at: Date;
};
