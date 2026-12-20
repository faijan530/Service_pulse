import { lazy, Suspense, useEffect, useState } from 'react';
import {
  Activity, AlertCircle, ArrowDownUp, ArrowRight, CalendarDays, CircleDollarSign,
  Gauge, RefreshCw, Search, TriangleAlert, Waves,
} from 'lucide-react';
import ServiceTable from './components/ServiceTable.jsx';
import DataQuality from './components/DataQuality.jsx';

const TrendChart = lazy(() => import('./components/TrendChart.jsx'));

const emptyFilters = { service: '', search: '', start: '', end: '' };
const compact = value => value === null ? '—' : value.toLocaleString('en-US', {
  notation: 'compact', maximumFractionDigits: 2,
});
const fullNumber = value => value === null ? 'Unavailable' : value.toLocaleString('en-US');
const currency = value => value === null ? '—' : value.toLocaleString('en-US', {
  style: 'currency', currency: 'USD', maximumFractionDigits: 2,
});
const shortDate = date => new Date(date + 'T00:00:00Z').toLocaleDateString('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});
const rangeLabel = (start, end) => start && end ? `${shortDate(start)} – ${shortDate(end)}` : 'No period';

function MetricCard({ icon: Icon, tone, label, value, detail }) {
  return (
    <article className="metric-card">
      <div className="metric-top">
        <span>{label}</span>
        <div className={`metric-icon ${tone}`}><Icon size={20} strokeWidth={1.8} /></div>
      </div>
      <strong className="metric-value">{value}</strong>
      <p>{detail}</p>
    </article>
  );
}

function Attention({ insight, hasComparableData, onSelectService }) {
  return (
    <section className="panel attention-panel" aria-labelledby="attention-title">
      <div className="panel-heading">
        <div><h2 id="attention-title">Needs attention</h2><p>Latest week vs. preceding week</p></div>
        <TriangleAlert size={20} className="attention-icon" />
      </div>
      {insight ? (
        <div className="attention-body">
          <div className="attention-label"><span /> Rising error rate</div>
          <h3>{insight.service}</h3>
          <div className="attention-rate">{insight.recentRate.toFixed(2)}% <span>+{insight.change.toFixed(2)} pp</span></div>
          <p>Error rate increased from <strong>{insight.previousRate.toFixed(2)}%</strong>. Review recent failures and deployments for this service first.</p>
          <div className="compare-bars">
            <div><span>Previous 7 days</span><b>{insight.previousRate.toFixed(2)}%</b></div>
            <div className="bar-track"><i style={{ width: `${insight.previousRate / Math.max(insight.previousRate, insight.recentRate) * 100}%` }} /></div>
            <div><span>Latest 7 days</span><b>{insight.recentRate.toFixed(2)}%</b></div>
            <div className="bar-track recent"><i style={{ width: `${insight.recentRate / Math.max(insight.previousRate, insight.recentRate) * 100}%` }} /></div>
          </div>
          <button className="review-button" onClick={() => onSelectService(insight.service)}>Investigate service <ArrowRight size={16} /></button>
        </div>
      ) : (
        <div className="attention-empty">
          <div className="neutral-icon"><Activity size={24} /></div>
          <h3>{hasComparableData ? 'No sharp increase detected' : 'Not enough comparison data'}</h3>
          <p>{hasComparableData ? 'No selected service increased by at least 0.20 percentage points in the latest week.' : 'Select a range of at least 14 days with sufficient reporting to compare error rates.'}</p>
        </div>
      )}
      <div className="attention-foot">Review threshold: +0.20 percentage points. This is a comparison, not an incident or SLA determination.</div>
    </section>
  );
}

export default function App() {
  const [filters, setFilters] = useState(emptyFilters);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => { if (value) params.set(key, value); });

    setLoading(true);
    setError('');
    // One request for the entire filtered dashboard keeps every panel consistent.
    fetch('/api/usage?' + params, { signal: controller.signal })
      .then(async response => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.message || 'Could not load usage data.');
        return body;
      })
      .then(body => {
        if (!controller.signal.aborted) setData(body);
      })
      .catch(err => {
        if (err.name !== 'AbortError' && !controller.signal.aborted) setError(err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [filters, retry]);

  function updateFilter(key, value) {
    setFilters(previous => ({ ...previous, [key]: value }));
  }

  function selectService(service) {
    setFilters(previous => ({ ...previous, service, search: '' }));
  }

  const summary = data?.summary;
  const metadata = data?.metadata;
  const hasRows = Boolean(summary?.records);
  const filterActive = Object.values(filters).some(Boolean);
  const from = filters.start || metadata?.start || '';
  const to = filters.end || metadata?.end || '';

  return (
    <>
      <header className="app-header">
        <div className="header-inner">
          <a href="/" className="brand" aria-label="ServicePulse home">
            <div className="brand-icon"><Waves size={23} strokeWidth={2.4} /></div>
            <span>Service<span className="brand-accent">Pulse</span></span>
          </a>
          <div className="header-context">
            <span className="snapshot-dot" /> <span>Usage snapshot</span>
            {metadata && <><span className="header-divider" /><CalendarDays size={16} /><span>{rangeLabel(metadata.start, metadata.end)}</span></>}
          </div>
        </div>
      </header>

      <main className="dashboard">
        <div className="page-heading">
          <div>
            <h1>Operations overview</h1>
            <p>Monitor traffic, reliability and spend in one place.</p>
          </div>
          <button aria-label="Refresh dashboard" className="button secondary" disabled={loading} onClick={() => setRetry(value => value + 1)}>
            <RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh
          </button>
        </div>

        <section className="filters-panel" aria-label="Dashboard filters">
          <label className="field service-field">
            <span>Service</span>
            <select value={filters.service} onChange={event => updateFilter('service', event.target.value)} disabled={!metadata}>
              <option value="">All services</option>
              {metadata?.services.map(service => <option key={service.name} value={service.name}>{service.name}</option>)}
            </select>
          </label>
          <label className="field search-field">
            <span>Search services</span>
            <div className="search-input"><Search size={16} /><input value={filters.search} onChange={event => updateFilter('search', event.target.value)} placeholder="Name or region" /></div>
          </label>
          <label className="field date-field">
            <span>From</span>
            <input type="date" value={from} min={metadata?.start} max={metadata?.end} onChange={event => updateFilter('start', event.target.value)} disabled={!metadata} />
          </label>
          <label className="field date-field">
            <span>To</span>
            <input type="date" value={to} min={metadata?.start} max={metadata?.end} onChange={event => updateFilter('end', event.target.value)} disabled={!metadata} />
          </label>
          <button type="button" className="button reset-button" disabled={!filterActive} onClick={() => setFilters(emptyFilters)}>Reset filters</button>
        </section>

        {!data && loading && <div className="message-state"><RefreshCw size={28} className="spin" /><h2>Loading usage data…</h2></div>}
        {error && <div className="error-banner" role="alert"><AlertCircle size={21} /><div><strong>Unable to update dashboard</strong><p>{error}</p></div><button className="button secondary" onClick={() => setRetry(value => value + 1)}>Try again</button></div>}

        {data && !error && (
          <div className="dashboard-content" aria-busy={loading}>
            <div className="result-context">
              <span>{data.services.length} {data.services.length === 1 ? 'service' : 'services'} · {rangeLabel(data.filters.start, data.filters.end)}</span>
              <span role="status" className="update-label">{loading ? 'Updating…' : `${data.coverage.observedServiceDays} of ${data.coverage.expectedServiceDays} service-days available`}</span>
            </div>
            {!hasRows && <div className="no-results"><Search size={22} /><div><strong>No usage records found</strong><p>Try another service, search or date range.</p></div><button className="button secondary" onClick={() => setFilters(emptyFilters)}>Clear filters</button></div>}
            <div className="metrics-grid">
              <MetricCard icon={ArrowDownUp} tone="teal" label="Total requests" value={compact(summary.requests)}
                detail={summary.requests === null ? 'No valid traffic records' : `${fullNumber(summary.requests)} requests recorded`} />
              <MetricCard icon={Gauge} tone="orange" label="Error rate" value={summary.errorRate === null ? '—' : summary.errorRate.toFixed(2) + '%'}
                detail={summary.errors === null ? 'No valid error records' : `${fullNumber(summary.errors)} failed requests · weighted rate`} />
              <MetricCard icon={CircleDollarSign} tone="blue" label="Recorded cost" value={currency(summary.cost)}
                detail={summary.costRecords < summary.records ? `${summary.records - summary.costRecords} invalid cost ${summary.records - summary.costRecords === 1 ? "record" : "records"} excluded` : summary.cost === null ? 'No valid cost records' : 'USD · valid records only'} />
            </div>
            <div className="analysis-grid">
              <Suspense fallback={<section className="panel empty-chart">Loading chart…</section>}>
                <TrendChart daily={data.daily} />
              </Suspense>
              <Attention insight={data.insight} hasComparableData={data.services.some(row => row.weeklyChange)} onSelectService={selectService} />
            </div>
            <ServiceTable services={data.services} onSelectService={selectService} />
            <DataQuality quality={metadata.quality} coverage={data.coverage} />
          </div>
        )}

        <footer className="footer">
          <span>Source: supplied service-usage.json</span>
        </footer>
      </main>
    </>
  );
}
