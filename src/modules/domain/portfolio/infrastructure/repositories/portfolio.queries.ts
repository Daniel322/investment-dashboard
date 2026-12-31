export const PORTFOLIO_INSERT_QUERY = `
            INSERT INTO portfolios (
              id,
              name,
              parent_id,
              position_source,
              account_id,
              auto_add,
              auto_delete,
              created_at,
              updated_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            RETURNING
              id,
              name,
              parent_id,
              position_source,
              account_id,
              auto_add,
              auto_delete,
              created_at,
              updated_at
          `;

export const PORTFOLIO_UPDATE_QUERY = `
            UPDATE portfolios
            SET
              name = $2,
              parent_id = $3,
              position_source = $4,
              account_id = $5,
              auto_add = $6,
              auto_delete = $7,
              updated_at = $8
            WHERE id = $1
            RETURNING
              id,
              name,
              parent_id,
              position_source,
              account_id,
              auto_add,
              auto_delete,
              created_at,
              updated_at
          `;

export const PORTFOLIO_DELETE_QUERY = `
            DELETE FROM portfolios
            WHERE id = $1
            RETURNING
              id,
              name,
              parent_id,
              position_source,
              account_id,
              auto_add,
              auto_delete,
              created_at,
              updated_at
          `;

/** id всех потомков баланса без самого баланса. */
export const PORTFOLIO_DESCENDANTS_QUERY = `
            WITH RECURSIVE descendants AS (
              SELECT id
              FROM portfolios
              WHERE parent_id = $1
              UNION ALL
              SELECT portfolios.id
              FROM portfolios
              JOIN descendants ON portfolios.parent_id = descendants.id
            )
            SELECT id FROM descendants
          `;

/** Рекомендательная блокировка изменений дерева; держится до конца транзакции. */
export const PORTFOLIO_TREE_LOCK_QUERY = `
            SELECT pg_advisory_xact_lock($1)
          `;

/** Ключ рекомендательной блокировки дерева портфелей. */
export const PORTFOLIO_TREE_LOCK_KEY = 753190528641;
