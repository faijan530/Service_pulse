import { useState } from 'react';
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';

const metrics = {
  requests: { label: 'Requests', color: '#087f74', format: value => Number(value).toLocaleString('en-US', { notation: 'compact', maximumFractionDigits: 1 }), full: value => Number(value).toLocaleString('en-US') },
  errorRate: { label: 'Error rate', color: '#bf562d', format: value => Number(value).toFixed(1) + '%', full: value => Number(value).toFixed(2) + '%' },
  cost: { label: 'Recorded cost', color: '#4267b2', format: value => '$' + Number(value).toLocaleString('en-US', { notation: 'compact', maximumFractionDigits: 1 }), full: value => Number(value).toLocaleString('en-US', { style: 'currency', currency: 'USD' }) },
};

const shortDate = date => new Date(date + 'T00:00:00Z').toLocaleDateString('en-GB', {
  day: 'numeric', month: 'short', timeZone: 'UTC',
});

function ChartTooltip({ active, payload, metric }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  const value = row[metric];
  return (
    <div className="chart-tooltip">
      <strong>{shortDate(row.date)}</strong>
      <div className="mt-2 flex items-center justify-between gap-6 text-sm">
        <span>{metrics[metric].label}</span>
        <b>{value === null ? 'Unavailable' : metrics[metric].full(value)}</b>
      </div>
      <p>{row.observedServices} of {row.expectedServices} services with usable data</p>
      {metric === 'cost' && row.costRecords < row.records && <p>Some costs excluded</p>}
    </div>
  );
}

export default function TrendChart({ daily }) {
  const [metric, setMetric] = useState('requests');
  const config = metrics[metric];
  const available = daily.some(row => row[metric] !== null);
  const incomplete = daily.filter(row => row.observedServices < row.expectedServices);

  return (
    <section className="panel trend-panel" aria-labelledby="trend-title">
      <div className="panel-heading trend-heading">
        <div>
          <h2 id="trend-title">Usage over time</h2>
          <p>Daily performance across the selected services</p>
        </div>
        <div className="metric-switch" aria-label="Chart metric">
          {Object.entries(metrics).map(([key, item]) => (
            <button key={key} type="button" aria-pressed={metric === key}
              className={metric === key ? 'active' : ''} onClick={() => setMetric(key)}>
              {key === 'cost' ? 'Cost' : item.label}
            </button>
          ))}
        </div>
      </div>
      <div className="chart-area" role="img" aria-label={`Daily ${config.label.toLowerCase()} trend`}>
        {available ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={daily} margin={{ top: 12, right: 12, bottom: 8, left: 0 }}>
              <defs>
                <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={config.color} stopOpacity={0.22} />
                  <stop offset="100%" stopColor={config.color} stopOpacity={0.015} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="#e5e9ec" strokeDasharray="4 4" />
              <XAxis dataKey="date" tickFormatter={shortDate} tickLine={false} axisLine={false}
                minTickGap={28} tick={{ fill: '#667680', fontSize: 11 }} tickMargin={12} />
              <YAxis tickFormatter={config.format} tickLine={false} axisLine={false}
                tick={{ fill: '#667680', fontSize: 11 }} width={55} domain={[0, 'auto']} />
              <Tooltip content={<ChartTooltip metric={metric} />} cursor={{ stroke: '#91a8a7', strokeDasharray: '4 4' }} />
              <Area type="linear" dataKey={metric} stroke={config.color} strokeWidth={2}
                fill="url(#trendFill)" dot={daily.length === 1} activeDot={{ r: 4 }}
                connectNulls={false} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        ) : <div className="empty-chart">No {config.label.toLowerCase()} available for this selection.</div>}
      </div>
      <div className="chart-foot">
        <span><i style={{ background: config.color }} /> {config.label}</span>
        {incomplete.length > 0 && <span className="muted">Incomplete reporting: {incomplete.map(row => shortDate(row.date)).join(', ')}</span>}
      </div>
    </section>
  );
}
