-- Données fictives pour SQLite et Wrangler --local, séparées des données réelles.
INSERT INTO coverage VALUES ('2021-07-01', '2026-06-30');
INSERT INTO commune VALUES ('38185', 'Grenoble'), ('38169', 'Échirolles');
WITH RECURSIVE sales(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM sales WHERE n < 10)
INSERT INTO mutation
SELECT 'sale' || n, '2026-01-12', 'Vente', 10000000 + 1000000 * n FROM sales;

INSERT INTO mutation VALUES
  ('ungrounded', '2026-03-12', 'Vente', 20000000),
  ('complex', '2026-01-12', 'Vente', 80000000),
  ('duplicate', '2026-01-12', 'Vente', 9000000),
  ('house', '2026-01-12', 'Vente', 9000000),
  ('missing_area', '2026-01-12', 'Vente', 9000000),
  ('missing_price', '2026-01-12', 'Vente', NULL),
  ('exchange', '2026-01-12', 'Échange', 9000000);

INSERT INTO dvf_row
  SELECT 2026, row_number() OVER (ORDER BY id), id, '38185', '1', 'A',
    CASE WHEN id = 'house' THEN 'Maison' ELSE 'Appartement' END,
    CASE id WHEN 'missing_area' THEN NULL WHEN 'ungrounded' THEN 80 ELSE 50 END,
    NULL, 2, CASE WHEN id <> 'ungrounded' THEN 5.72 END,
    CASE WHEN id <> 'ungrounded' THEN 45.18 END
  FROM mutation;
INSERT INTO dvf_row VALUES
  (2026, 100, 'complex', '38169', '2', 'B', NULL, NULL, NULL, NULL, NULL, NULL),
  (2026, 101, 'duplicate', '38185', '1', 'A', 'Appartement', 50, NULL, 2, 5.72, 45.18);
