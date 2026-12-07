import assert from 'node:assert/strict';
import { dvfApi } from '../worker/dvf.mjs';
let reads = 0;
let coverageReads = 0;
const stored = new Map();
const previous = globalThis.caches;
globalThis.caches = {
  default: {
    async match(key) {
      return stored.get(key.url)?.clone();
    },
    async put(key, value) {
      stored.set(key.url, value.clone());
    },
  },
};
const db = {
  prepare(sql) {
    return sql.includes('min(start_date)')
      ? {
          async first() {
            coverageReads++;
            return { start: '2021-07-01', end: '2026-06-30', communes: 39 };
          },
        }
      : {
          bind() {
            return {
              async all() {
                reads++;
                return {
                  results: [
                    {
                      sector: 0,
                      month: '',
                      count: 1,
                      price_count: 1,
                      median: 3000,
                      area: 50,
                      below: 0,
                      p0: 0,
                      p1: 1,
                      p2: 0,
                      p3: 0,
                      p4: 0,
                      a0: 0,
                      a1: 0,
                      a2: 1,
                      a3: 0,
                      a4: 0,
                    },
                  ],
                };
              },
            };
          },
        };
  },
};
try {
  const req = new Request('https://example.test/api/dvf/grenoble?from=2025-07-01&to=2026-06-30');
  const env = { DATAVIZ_DB: db, DVF_CACHE_ENABLED: 'true' };
  const first = await dvfApi(req, env);
  const second = await dvfApi(req, env);
  assert.equal(first.status, 200);
  assert.deepEqual(await first.json(), await second.json());
  assert.equal(reads, 1);
  assert.equal(coverageReads, 1);
  assert.equal(stored.size, 1);
  const other = await dvfApi(
    new Request('https://example.test/api/dvf/grenoble?from=2025-08-01&to=2026-06-30'),
    env,
  );
  assert.equal(other.status, 200);
  assert.equal(reads, 2);
  assert.equal(coverageReads, 2);
  const invalid = await dvfApi(
    new Request('https://example.test/api/dvf/grenoble?from=not-a-date'),
    env,
  );
  assert.equal(invalid.status, 400);
  assert.equal(stored.size, 2);
  console.log(
    'PASS cache hit prevents repeat DVF query; different period isolated; invalid requests uncached',
  );
} finally {
  globalThis.caches = previous;
}
