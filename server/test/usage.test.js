import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { cleanUsage } from '../src/services/data-quality.service.js';
import { createUsageService, summarise } from '../src/services/usage.service.js';
import { readUsage } from '../src/repositories/usage.repository.js';
import { createApp } from '../src/app.js';

const sample = {
  date: '2026-10-01', service: 'auth-api', region: 'ap-south-1',
  requests: 100, errors: 10, p95_ms: 90, cost_usd: 2.5,
};

test('normalises names, removes exact duplicates, and keeps unknown metrics null', () => {
  const { records, metadata } = cleanUsage([
    sample,
    { ...sample, service: ' AUTH-API ' },
    { ...sample, date: '2026-10-02', p95_ms: null, cost_usd: -5 },
  ]);

  assert.equal(records.length, 2);
  assert.equal(metadata.quality.duplicateRows, 1);
  assert.equal(metadata.quality.normalisedNames, 1);
  assert.equal(metadata.quality.missingLatency, 1);
  assert.equal(metadata.quality.invalidCost, 1);
  assert.equal(records[1].p95_ms, null);
  assert.equal(records[1].cost_usd, null);
  assert.equal(summarise(records).cost, 2.5);
  assert.equal(summarise(records).averageDailyP95, 90);
});

test('excludes conflicting service-day-region records rather than guessing', () => {
  const { records, metadata } = cleanUsage([
    sample, { ...sample, service: 'AUTH-API', requests: 500 },
  ]);

  assert.equal(records.length, 0);
  assert.equal(metadata.quality.conflictingRows, 2);
  assert.equal(metadata.quality.conflictingKeys[0].service, 'auth-api');
});

test('weights error rates by request volume and handles zero traffic', () => {
  const { records } = cleanUsage([
    sample, { ...sample, date: '2026-10-02', requests: 1000, errors: 10 },
  ]);

  assert.equal(summarise(records).requests, 1100);
  assert.equal(summarise(records).errorRate, 1.8182);
  assert.equal(summarise([{ ...sample, requests: 0, errors: 0 }]).errorRate, null);
  assert.equal(summarise([]).requests, null);
});

test('provided data produces eight services, honest coverage, and a real deterioration alert', () => {
  const dashboard = createUsageService(readUsage()).getDashboard();

  assert.equal(dashboard.metadata.quality.sourceRows, 241);
  assert.equal(dashboard.summary.records, 238);
  assert.equal(dashboard.services.length, 8);
  assert.deepEqual(dashboard.coverage, { expectedServiceDays: 240, observedServiceDays: 238 });
  assert.equal(dashboard.summary.requests, 44133921);
  assert.equal(dashboard.summary.errorRate, 0.3786);
  assert.equal(dashboard.summary.cost, 16616.27);
  assert.equal(dashboard.insight.service, 'search');
  assert.equal(dashboard.insight.change, 1.8546);
  assert.equal(dashboard.daily.find(day => day.date === '2026-10-19').observedServices, 6);
});

test('filters apply consistently and a short date range cannot produce a weekly comparison', () => {
  const service = createUsageService(readUsage());
  const result = service.getDashboard({
    service: 'SEARCH', start: '2026-10-24', end: '2026-10-30',
    search: 'ap-southeast',
  });

  assert.equal(result.services.length, 1);
  assert.equal(result.services[0].name, 'search');
  assert.equal(result.summary.records, 7);
  assert.equal(result.daily.length, 7);
  assert.equal(result.insight, null);
  assert.equal(result.summary.errorRate, 2.6951);

  const empty = service.getDashboard({ search: 'not-a-service' });
  assert.equal(empty.summary.requests, null);
  assert.equal(empty.services.length, 0);

  const missing = service.getDashboard({ service: 'payments-api', start: '2026-10-19', end: '2026-10-19' });
  assert.deepEqual(missing.coverage, { expectedServiceDays: 1, observedServiceDays: 0 });
  assert.equal(missing.daily[0].requests, null);

  assert.throws(() => service.getDashboard({ start: '2026-02-30' }), { status: 400 });
  assert.throws(() => service.getDashboard({ start: '2026-10-30', end: '2026-10-01' }), { status: 400 });
  assert.throws(() => service.getDashboard({ service: 'unknown' }), { status: 400 });
});

test('HTTP API returns filtered data and useful errors', async t => {
  const server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;

  const response = await fetch(base + '/api/usage?service=ledger&start=2026-10-01&end=2026-10-03');
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.services[0].name, 'ledger');
  assert.equal(body.summary.records, 3);

  const invalid = await fetch(base + '/api/usage?start=invalid');
  assert.equal(invalid.status, 400);
  assert.match((await invalid.json()).message, /date range/);
  assert.equal((await fetch(base + '/api/missing')).status, 404);
});
