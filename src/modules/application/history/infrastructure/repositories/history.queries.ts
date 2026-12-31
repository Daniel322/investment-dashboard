/**
 * Точки истории: события цены актива за полузакрытый интервал, по порядку.
 * Цена — целые единицы 1e-8 USD из data события.
 *
 * created_at хранит московское настенное время без зоны, поэтому границы
 * интервала переводятся в него из UTC-моментов, а момент точки отдаётся
 * как timestamptz — иначе интервал молча съезжает на разницу зон.
 */
export const HISTORY_POINTS_QUERY = `
SELECT (created_at AT TIME ZONE 'Europe/Moscow') AS time,
       (data->>'price')::bigint AS price
FROM events
WHERE event = 'asset.price-updated' AND payload_id = $1
  AND created_at >= ($2::timestamptz AT TIME ZONE 'Europe/Moscow')
  AND created_at < ($3::timestamptz AT TIME ZONE 'Europe/Moscow')
  AND jsonb_typeof(data->'price') = 'number'
ORDER BY created_at, id
`;

/**
 * Свечи истории: точки, сгруппированные базой по интервалу date_trunc($4)
 * по московскому настенному времени. Единицу интервала подставляет код из
 * списка hour и day; bucket возвращается как timestamptz, то есть в UTC.
 */
export const HISTORY_CANDLES_QUERY = `
WITH points AS (
  SELECT date_trunc($4, created_at) AS bucket,
         (data->>'price')::bigint AS price,
         id
  FROM events
  WHERE event = 'asset.price-updated' AND payload_id = $1
    AND created_at >= ($2::timestamptz AT TIME ZONE 'Europe/Moscow')
    AND created_at < ($3::timestamptz AT TIME ZONE 'Europe/Moscow')
    AND jsonb_typeof(data->'price') = 'number'
)
SELECT (bucket AT TIME ZONE 'Europe/Moscow') AS bucket,
       (array_agg(price ORDER BY created_at, id))[1]      AS open,
       max(price)                                         AS high,
       min(price)                                         AS low,
       (array_agg(price ORDER BY created_at DESC, id DESC))[1] AS close,
       count(*)                                           AS count
FROM points GROUP BY bucket ORDER BY bucket
`;
