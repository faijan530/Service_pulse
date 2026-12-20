import { useMemo, useState } from 'react';
import { ArrowDown, ArrowDownRight, ArrowUpRight, Minus, ChevronsUpDown } from 'lucide-react';

const number = value => value === null ? '—' : value.toLocaleString('en-US');
const money = value => value === null ? '—' : value.toLocaleString('en-US', {
  style: 'currency', currency: 'USD', maximumFractionDigits: 2,
});
const percentage = value => value === null ? '—' : value.toFixed(2) + '%';

const headers = [
  ['name', 'Service'],
  ['requests', 'Requests'],
  ['errorRate', 'Error rate'],
  ['averageDailyP95', 'Avg. daily p95'],
  ['cost', 'Recorded cost'],
  ['change', '7-day change'],
];

function WeeklyChange({ value }) {
  if (!value) return <span className="muted">—</span>;
  const change = value.change;
  if (Math.abs(change) < 0.005) {
    return <span className="change neutral"><Minus size={13} /> 0.00 pp</span>;
  }
  return (
    <span className={`change ${change > 0 ? 'worse' : 'better'}`}>
      {change > 0 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
      {change > 0 ? '+' : '−'}{Math.abs(change).toFixed(2)} pp
    </span>
  );
}

export default function ServiceTable({ services, onSelectService }) {
  const [sort, setSort] = useState({ key: 'errorRate', direction: 'desc' });
  const sorted = useMemo(() => {
    const value = row => sort.key === 'change' ? row.weeklyChange?.change ?? null : row[sort.key];
    return [...services].sort((a, b) => {
      const left = value(a);
      const right = value(b);
      if (left === null) return right === null ? 0 : 1;
      if (right === null) return -1;
      const comparison = typeof left === 'string' ? left.localeCompare(right) : left - right;
      return sort.direction === 'asc' ? comparison : -comparison;
    });
  }, [services, sort]);

  function changeSort(key) {
    setSort(previous => ({
      key,
      direction: previous.key === key ? (previous.direction === 'asc' ? 'desc' : 'asc') : key === 'name' ? 'asc' : 'desc',
    }));
  }

  return (
    <section className="panel table-panel" aria-labelledby="services-title">
      <div className="panel-heading">
        <div>
          <h2 id="services-title">Service breakdown</h2>
          <p>Compare services and select one to investigate</p>
        </div>
        <span className="count-label">{services.length} {services.length === 1 ? 'service' : 'services'}</span>
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {headers.map(([key, title]) => (
                <th key={key} scope="col" aria-sort={sort.key === key ? sort.direction === 'asc' ? 'ascending' : 'descending' : 'none'}>
                  <button onClick={() => changeSort(key)}>
                    {title}
                    {sort.key === key ? <ArrowDown size={13} className={sort.direction === 'asc' ? 'rotate-180' : ''} /> : <ChevronsUpDown size={12} className="sort-icon" />}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map(row => (
              <tr key={row.name}>
                <td>
                  <button className="service-link" onClick={() => onSelectService(row.name)}>
                    <span className="service-dot" />
                    <span><strong>{row.name}</strong><small>{row.regions.join(', ')}</small></span>
                    {row.observedDays < row.expectedDays && <span className="incomplete-dot" title={`${row.observedDays} of ${row.expectedDays} days reported`} aria-label="Incomplete reporting" />}
                  </button>
                </td>
                <td>{number(row.requests)}</td>
                <td><span className={row.weeklyChange?.change >= 0.2 ? 'rate-high' : ''}>{percentage(row.errorRate)}</span></td>
                <td>{row.averageDailyP95 === null ? '—' : row.averageDailyP95.toLocaleString('en-US') + ' ms'}</td>
                <td>{money(row.cost)}{row.costRecords < row.records && <span className="missing-value" title="Some costs excluded"> *</span>}</td>
                <td><WeeklyChange value={row.weeklyChange} /></td>
              </tr>
            ))}
            {!sorted.length && <tr><td colSpan={6} className="empty-table">No services match the current filters.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="table-foot">
        <span>Change = latest 7 days vs. previous 7 days (percentage points).</span>
        <span>Avg. daily p95 excludes missing values. * Partial cost.</span>
      </div>
    </section>
  );
}
