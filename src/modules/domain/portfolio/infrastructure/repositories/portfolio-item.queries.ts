export const PORTFOLIO_ITEM_INSERT_QUERY = `
            INSERT INTO portfolio_items (
              id,
              portfolio_id,
              asset_id,
              quantity,
              created_at,
              updated_at
            )
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING
              id,
              portfolio_id,
              asset_id,
              quantity,
              created_at,
              updated_at
          `;

export const PORTFOLIO_ITEM_UPDATE_QUERY = `
            UPDATE portfolio_items
            SET
              portfolio_id = $2,
              asset_id = $3,
              quantity = $4,
              updated_at = $5
            WHERE id = $1
            RETURNING
              id,
              portfolio_id,
              asset_id,
              quantity,
              created_at,
              updated_at
          `;

export const PORTFOLIO_ITEM_DELETE_QUERY = `
            DELETE FROM portfolio_items
            WHERE id = $1
            RETURNING
              id,
              portfolio_id,
              asset_id,
              quantity,
              created_at,
              updated_at
          `;
