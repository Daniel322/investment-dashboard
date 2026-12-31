/**
 * Точки истории: события цены актива за полузакрытый интервал, по порядку.
 * Цена — целые единицы 1e-8 USD из data события.
 */
export const HISTORY_POINTS_QUERY = `
SELECT created_at AS time, (data->>'price')::bigint AS price
FROM events
WHERE event = 'asset.price-updated' AND payload_id = $1
  AND created_at >= $2 AND created_at < $3
  AND jsonb_typeof(data->'price') = 'number'
ORDER BY created_at, id
`;

/**
 * Свечи истории: точки, сгруппированные базой по интервалу date_trunc($4).
 * Единицу интервала подставляет код из списка hour и day.
 */
export const HISTORY_CANDLES_QUERY = `
WITH points AS (
  SELECT date_trunc($4, created_at) AS bucket, (data->>'price')::bigint AS price, id
  FROM events
  WHERE event = 'asset.price-updated' AND payload_id = $1
    AND created_at >= $2 AND created_at < $3
    AND jsonb_typeof(data->'price') = 'number'
)
SELECT bucket,
       (array_agg(price ORDER BY id))[1]      AS open,
       max(price)                             AS high,
       min(price)                             AS low,
       (array_agg(price ORDER BY id DESC))[1] AS close,
       count(*)                               AS count
FROM points GROUP BY bucket ORDER BY bucket
`;
