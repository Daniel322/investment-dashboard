/**
 * Данные события добавления элемента портфеля.
 *
 * Цены фиксируются рядом с количеством: price — целые единицы 1e-8 USD, price_updated_at —
 * момент последнего обновления рыночной цены ассета.
 */
export type PortfolioItemCreatedData = {
  id: string;
  portfolio_id: string;
  asset_id: string;
  quantity_before: string;
  quantity_after: string;
  quantity_delta: string;
  price: number;
  price_source: 'user' | 'market';
  price_updated_at: Date;
  purchased_at?: Date;
};
