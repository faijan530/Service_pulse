export function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function nonNegative(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

// Keep the source file unchanged. Clean individual fields where possible,
// but exclude records whose service/date identity cannot be trusted.
export function cleanUsage(source) {
  const groups = new Map();
  const knownServices = new Map();
  const dates = new Set();
  const issues = {
    duplicateRows: 0,
    conflictingRows: 0,
    conflictingKeys: [],
    invalidRows: 0,
    normalisedNames: 0,
    missingLatency: 0,
    invalidCost: 0,
    invalidTraffic: 0,
  };

  for (const row of source) {
    if (!row || !isDate(row.date) ||
        typeof row.service !== 'string' || !row.service.trim() ||
        typeof row.region !== 'string' || !row.region.trim()) {
      issues.invalidRows++;
      continue;
    }

    const service = row.service.trim().toLowerCase();
    const region = row.region.trim().toLowerCase();
    if (row.service !== service) issues.normalisedNames++;
    dates.add(row.date);
    if (!knownServices.has(service)) knownServices.set(service, new Set());
    knownServices.get(service).add(region);

    const key = JSON.stringify([row.date, service, region]);
    const observation = {
      date: row.date, service, region,
      requests: row.requests, errors: row.errors,
      p95_ms: row.p95_ms, cost_usd: row.cost_usd,
    };
    // Comparing the underlying measurements avoids treating two different
    // problematic values as identical after their values are cleaned.
    const fingerprint = JSON.stringify(observation);
    if (!groups.has(key)) groups.set(key, new Map());
    const group = groups.get(key);

    if (group.has(fingerprint)) {
      issues.duplicateRows++;
    } else {
      group.set(fingerprint, observation);
    }
  }

  const records = [];
  for (const [key, group] of groups) {
    if (group.size > 1) {
      issues.conflictingRows += group.size;
      const [date, service, region] = JSON.parse(key);
      issues.conflictingKeys.push({ date, service, region });
      continue;
    }

    const row = group.values().next().value;
    const validTraffic = Number.isSafeInteger(row.requests) && row.requests >= 0 &&
      Number.isSafeInteger(row.errors) && row.errors >= 0 && row.errors <= row.requests;

    if (!validTraffic) issues.invalidTraffic++;
    if (!nonNegative(row.p95_ms)) issues.missingLatency++;
    if (!nonNegative(row.cost_usd)) issues.invalidCost++;

    records.push({
      ...row,
      requests: validTraffic ? row.requests : null,
      errors: validTraffic ? row.errors : null,
      p95_ms: nonNegative(row.p95_ms) ? row.p95_ms : null,
      cost_usd: nonNegative(row.cost_usd) ? row.cost_usd : null,
    });
  }

  const sortedDates = [...dates].sort();
  const services = [...knownServices].sort(([a], [b]) => a.localeCompare(b))
    .map(([name, regions]) => ({ name, regions: [...regions].sort() }));

  return {
    records,
    metadata: {
      services,
      start: sortedDates[0] ?? null,
      end: sortedDates.at(-1) ?? null,
      quality: { sourceRows: source.length, retainedRows: records.length, ...issues },
    },
  };
}
