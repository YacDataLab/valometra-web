-- One-time addition to an existing valometra-dataviz D1 database.
CREATE TABLE dpe_diagnosis (
  id TEXT PRIMARY KEY,
  commune_code TEXT NOT NULL REFERENCES commune(code),
  iris TEXT,
  diagnosis_date TEXT NOT NULL,
  energy_class TEXT CHECK (energy_class IN ('A','B','C','D','E','F','G')),
  ges_class TEXT CHECK (ges_class IN ('A','B','C','D','E','F','G')),
  building_type TEXT,
  replaced_dpe_id TEXT
) STRICT;
CREATE INDEX dpe_diagnosis_iris_date ON dpe_diagnosis (iris, diagnosis_date);
