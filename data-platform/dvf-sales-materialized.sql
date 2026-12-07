-- Rebuild after every DVF import; preserve full-mutation line counts across communes.
DROP TABLE IF EXISTS dvf_sales_precomputed;
CREATE TABLE dvf_sales_precomputed AS
SELECT m.id AS mutation_id, m.date,
       CASE WHEN count(*) = 1 AND sum(r.commune_code = '38185' AND r.property_type = 'Appartement') = 1
                      AND m.amount_cents > 0 AND max(r.built_area) > 0
            THEN m.amount_cents / (100.0 * max(r.built_area)) END AS price,
       CASE WHEN count(*) = 1 AND sum(r.commune_code = '38185' AND r.property_type = 'Appartement') = 1
                      AND m.amount_cents > 0 AND max(r.built_area) > 0
            THEN max(r.built_area) END AS area,
       CASE WHEN sum(r.commune_code = '38185' AND r.property_type = 'Appartement') = 1
            THEN max(CASE WHEN r.commune_code = '38185' AND r.property_type = 'Appartement' THEN r.longitude END) END AS x,
       CASE WHEN sum(r.commune_code = '38185' AND r.property_type = 'Appartement') = 1
            THEN max(CASE WHEN r.commune_code = '38185' AND r.property_type = 'Appartement' THEN r.latitude END) END AS y
FROM mutation m JOIN dvf_row r ON r.mutation_id = m.id
WHERE m.nature = 'Vente'
GROUP BY m.id
HAVING sum(r.commune_code = '38185' AND r.property_type = 'Appartement') > 0;
CREATE UNIQUE INDEX dvf_sales_precomputed_mutation ON dvf_sales_precomputed(mutation_id);
CREATE INDEX dvf_sales_precomputed_date ON dvf_sales_precomputed(date);
