/**
 * Данные события изменения количества элемента портфеля.
 *
 * Цена всегда рыночная на момент внесения поправки.
 */
export type PortfolioItemUpdatedData = {
  id: string;
  portfolio_id: string;
  asset_id: string;
  quantity_before: string;
  quantity_after: string;
  quantity_delta: string;
  price: number;
  price_source: 'user' | 'market';
  price_updated_at: Date;
};
