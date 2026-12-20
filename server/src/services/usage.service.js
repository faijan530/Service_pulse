import { cleanUsage, isDate } from './data-quality.service.js';

const DAY = 86_400_000;

function dateOffset(date, days) {
  return new Date(Date.parse(date + 'T00:00:00Z') + days * DAY).toISOString().slice(0, 10);
}

function dateRange(start, end) {
  if (!start || !end || start > end) return [];
  const days = [];
  for (let day = start; day <= end; day = dateOffset(day, 1)) days.push(day);
  return days;
}

function groupBy(records, property) {
  const groups = new Map();
  for (const row of records) {
    const key = row[property];
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return groups;
}

function round(value, digits = 2) {
  return Number(value.toFixed(digits));
}

export function summarise(records) {
  let requests = 0;
  let errors = 0;
  let costCents = 0;
  let trafficRecords = 0;
  let costRecords = 0;
  let latencyTotal = 0;
  let latencyRecords = 0;

  for (const row of records) {
    if (row.requests !== null && row.errors !== null) {
      requests += row.requests;
      errors += row.errors;
      trafficRecords++;
    }
    if (row.cost_usd !== null) {
      costCents += Math.round(row.cost_usd * 100);
      costRecords++;
    }
    if (row.p95_ms !== null) {
      latencyTotal += row.p95_ms;
      latencyRecords++;
    }
  }

  return {
    requests: trafficRecords ? requests : null,
    errors: trafficRecords ? errors : null,
    // A request-weighted rate, rather than an average of daily percentages.
    errorRate: requests > 0 ? round(errors / requests * 100, 4) : null,
    cost: costRecords ? costCents / 100 : null,
    // Daily p95s cannot be combined into a true overall p95.
    averageDailyP95: latencyRecords ? round(latencyTotal / latencyRecords, 1) : null,
    records: records.length,
    trafficRecords,
    costRecords,
    latencyRecords,
  };
}

function observedDays(records) {
  return new Set(records.map(row => row.date)).size;
}

// Compare two complete calendar windows rather than just the first and last
// observations. Require at least five days of valid traffic in each window.
function weeklyChange(records, start, end) {
  if (!start || !end || dateOffset(end, -13) < start) return null;
  const recentStart = dateOffset(end, -6);
  const previousStart = dateOffset(end, -13);
  const eligible = records.filter(row => row.requests !== null && row.requests > 0);
  const recent = eligible.filter(row => row.date >= recentStart && row.date <= end);
  const previous = eligible.filter(row => row.date >= previousStart && row.date < recentStart);
  if (observedDays(recent) < 5 || observedDays(previous) < 5) return null;

  const recentRate = summarise(recent).errorRate;
  const previousRate = summarise(previous).errorRate;
  if (recentRate === null || previousRate === null) return null;

  return {
    recentRate,
    previousRate,
    change: round(recentRate - previousRate, 4),
    recentDays: observedDays(recent),
    previousDays: observedDays(previous),
  };
}

function validateFilters(query, metadata) {
  const { service = '', start = metadata.start, end = metadata.end, search = '' } = query;
  if (typeof service !== 'string' || typeof search !== 'string' ||
      !isDate(start) || !isDate(end) || start > end) {
    throw Object.assign(new Error('Use a valid service, search and date range (YYYY-MM-DD).'), { status: 400 });
  }

  const selectedService = service.trim().toLowerCase();
  if (selectedService && !metadata.services.some(item => item.name === selectedService)) {
    throw Object.assign(new Error('Unknown service.'), { status: 400 });
  }

  return { service: selectedService, start, end, search: search.trim().toLowerCase() };
}

export function createUsageService(source) {
  // The dataset is a read-only snapshot. Prepare it once on startup.
  const { records, metadata } = cleanUsage(source);

  function getDashboard(query = {}) {
    const filters = validateFilters(query, metadata);
    const services = metadata.services.filter(item =>
      (!filters.service || item.name === filters.service) &&
      (!filters.search || [item.name, ...item.regions].some(value => value.includes(filters.search)))
    );
    const names = new Set(services.map(item => item.name));
    const filtered = records.filter(row =>
      names.has(row.service) && row.date >= filters.start && row.date <= filters.end
    );

    // Limit iteration to the dataset's actual date bounds, even when a caller
    // requests a wider range.
    const start = metadata.start && filters.start > metadata.start ? filters.start : metadata.start;
    const end = metadata.end && filters.end < metadata.end ? filters.end : metadata.end;
    const days = dateRange(start, end);
    const byDate = groupBy(filtered, 'date');
    const byService = groupBy(filtered, 'service');

    const daily = days.map(date => {
      const rows = byDate.get(date) ?? [];
      return {
        date,
        ...summarise(rows),
        observedServices: new Set(rows.map(row => row.service)).size,
        expectedServices: services.length,
      };
    });

    const serviceRows = services.map(service => {
      const rows = byService.get(service.name) ?? [];
      const change = weeklyChange(rows, start, end);
      return {
        ...service,
        ...summarise(rows),
        observedDays: observedDays(rows),
        expectedDays: days.length,
        weeklyChange: change,
      };
    }).sort((a, b) => (b.errorRate ?? -1) - (a.errorRate ?? -1));

    // A transparent review heuristic, not an SLA or an incident declaration.
    const eligible = serviceRows.filter(row => row.weeklyChange && row.weeklyChange.change >= 0.2)
      .sort((a, b) => b.weeklyChange.change - a.weeklyChange.change);
    const insight = eligible.length ? {
      service: eligible[0].name,
      ...eligible[0].weeklyChange,
      recentStart: dateOffset(end, -6),
      recentEnd: end,
      previousStart: dateOffset(end, -13),
      previousEnd: dateOffset(end, -7),
    } : null;

    return {
      metadata,
      filters,
      summary: summarise(filtered),
      daily,
      services: serviceRows,
      insight,
      coverage: {
        expectedServiceDays: days.length * services.length,
        observedServiceDays: serviceRows.reduce((total, row) => total + row.observedDays, 0),
      },
    };
  }

  return { getDashboard };
}
