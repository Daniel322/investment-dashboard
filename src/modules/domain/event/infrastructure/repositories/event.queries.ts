export const EVENT_INSERT_QUERY = `
            INSERT INTO events (
              event,
              type,
              payload_id,
              data,
              created_at
            )
            VALUES ($1, $2, $3, $4::jsonb, $5)
            RETURNING
              id,
              event,
              type,
              payload_id,
              data,
              created_at
          `;

export const EVENT_UPDATE_QUERY = `
            UPDATE events
            SET
              event = $2,
              type = $3,
              payload_id = $4,
              data = $5::jsonb
            WHERE id = $1
            RETURNING
              id,
              event,
              type,
              payload_id,
              data,
              created_at
          `;
