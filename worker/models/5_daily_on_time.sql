SELECT promise_date AS day, count(*)::int AS parcels,
       (count(*) FILTER (WHERE on_time))::int     AS on_time,
       (count(*) FILTER (WHERE NOT on_time))::int AS late,
       round(100.0 * count(*) FILTER (WHERE on_time) / count(*), 1) AS on_time_pct
FROM pipeline.delivery_results
GROUP BY promise_date
