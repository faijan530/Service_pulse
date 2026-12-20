# ServicePulse

ServicePulse is a small operations dashboard that turns a supplied thirty-day
service usage snapshot into a morning review. It shows request volume, weighted
error rate, recorded cost, daily trends, and a service breakdown.

## Run locally

Requirements: Node.js 22.12 or later and npm.

From the project root, run:

```bash
npm ci && npm start
```

Open [http://localhost:3001](http://localhost:3001). This installs the pinned
dependencies, builds the React application, and serves the UI and API from the
same Express server. No database, API key, or environment file is needed.

After installation, use `npm start` to run the build and server again.
For development with hot reload, use `npm run dev` and open
[http://localhost:5173](http://localhost:5173).

Run the automated tests:

```bash
npm test
```

## What is included

- Three KPIs: total recorded requests, weighted error rate and recorded USD cost.
- Filters for a specific service, date range (inclusive), and service/region
  search. All panels use the same filtered dataset.
- Daily trend chart, sortable service comparison, and a weekly deterioration
  insight.
- Coverage and data-quality details, null-safe calculations, and loading,
  empty and error states.

## Architecture

React and Express are intentionally kept in one deployable application. The
backend uses an MVC-style REST architecture with a separate service and
repository layer:

```text
React view → Express route → Controller → Usage service
                                           ↑
JSON file → Repository → Data-quality service (startup)
```

```text
client/
  index.html
  src/
    main.jsx
    App.jsx
    index.css
    components/
      TrendChart.jsx
      ServiceTable.jsx
      DataQuality.jsx
server/
  data/
    service-usage.json
  src/
    app.js
    index.js
    controllers/
      usage.controller.js
    repositories/
      usage.repository.js
    routes/
      usage.routes.js
    services/
      data-quality.service.js
      usage.service.js
  test/
    usage.test.js
package.json
package-lock.json
vite.config.js
```

The repository reads the source once at startup; the data-quality service
prepares records, and the usage service owns filtering, metric calculations and
the review heuristic. The controller only handles the HTTP request and response.
The React components render the API's results rather than recalculating KPIs.

A read-only JSON file is enough for 241 input rows. The separate repository
boundary makes a future database-backed implementation possible without
rewriting the HTTP or UI layers. The current implementation is designed for
this snapshot, not for an unlimited streaming dataset.

## API

`GET /api/usage` returns metadata, summary, daily trends, service summaries,
the review insight, and coverage.

Optional query parameters:

| Parameter | Example |
| --- | --- |
| service | `search` |
| start | `2026-10-24` |
| end | `2026-10-30` |
| search | `ap-southeast` |

Example:

```text
GET /api/usage?service=search&start=2026-10-24&end=2026-10-30
```

Dates default to the snapshot boundaries, not the computer's current date.
An invalid date range or unknown service returns HTTP 400. Empty results
contain null metrics rather than misleading zero values.

## Data-handling decisions

The original [service-usage.json](https://hiring.id8devhub.com/datasets/service-usage.json)
is kept unchanged in `server/data/`. The source has 241 rows covering 1–30
October 2026.

| Finding | Handling |
| --- | --- |
| One identical payments-api entry on 12 Oct | Remove the duplicate. |
| One differently cased service name on 19 Oct | Trim and lowercase service identifiers. |
| Two different records for payments-api on 19 Oct after normalisation | Quarantine both conflicting records; do not assume either belongs to web-gateway. |
| Missing payments-api and web-gateway coverage on 19 Oct after quarantine | Show incomplete service-day coverage; do not fill with zeros or estimates. |
| Two null p95 values | Exclude them from latency averages, while retaining valid traffic and costs. |
| One negative search cost on 9 Oct | Treat as unknown cost; retain other fields. The source does not specify whether this is a credit or a data error. |

There are 238 retained records and eight services. The snapshot has 238 of
240 expected service-days available for analysis.

Error rate is **sum(errors) / sum(requests) × 100**, not an average of daily
percentages. Cost is the sum of valid non-negative USD values, accumulated in
cents. The displayed latency is an arithmetic average of available daily
p95 measurements; it is not a true period-wide p95.

The insight compares the latest seven calendar days in the selected range to
the preceding seven. Each window must contain at least five days of valid,
positive-request traffic for a service. If its error rate increased by at least
0.20 percentage points, it is eligible for review, and the largest increase
is shown. This threshold is a pragmatic review heuristic, not a contractual SLA.
A range shorter than 14 days has no weekly comparison.

On the full snapshot, the search service has the largest increase, from
approximately 0.84% to 2.70%.

## Checks

The automated tests cover exact duplicates, conflicting identities, null/negative
metrics, weighted error rates, actual-snapshot totals and coverage, filtering,
validation, and HTTP API responses.

## With more time

I would add an ingestion validation and reconciliation workflow so ambiguous
observations can be reviewed against the source and restored safely rather
than quarantined indefinitely.
