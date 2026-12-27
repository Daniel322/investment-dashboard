/** Данные события удаления элемента портфеля, в том числе каскадом. */
export type PortfolioItemDeletedData = {
  id: string;
  portfolio_id: string;
  asset_id: string;
  quantity: string;
};
