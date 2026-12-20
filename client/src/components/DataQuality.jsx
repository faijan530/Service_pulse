import { ChevronDown, Database } from 'lucide-react';

export default function DataQuality({ quality, coverage }) {
  const missing = coverage.expectedServiceDays - coverage.observedServiceDays;
  return (
    <details className="quality-panel">
      <summary>
        <div className="quality-icon"><Database size={19} /></div>
        <div className="quality-intro">
          <strong>Data coverage & quality</strong>
          <span>{coverage.observedServiceDays} of {coverage.expectedServiceDays} service-days available{missing > 0 && ` · ${missing} missing`}</span>
        </div>
        <span className="quality-view">View handling details</span>
        <ChevronDown className="quality-chevron" size={18} />
      </summary>
      <div className="quality-content">
        <p>Source snapshot: {quality.sourceRows} rows in the original dataset; {quality.retainedRows} retained for analysis.</p>
        <ul>
          <li>{quality.duplicateRows} exact duplicate removed to prevent double counting.</li>
          <li>{quality.normalisedNames} inconsistent service name normalised; {quality.conflictingRows} conflicting records excluded rather than assigned to a service by guesswork.</li>
          <li>{quality.missingLatency} missing or invalid latency measurements and {quality.invalidCost} negative or invalid costs excluded only from the affected metric.</li>
          {quality.invalidTraffic > 0 && <li>{quality.invalidTraffic} invalid request/error pairs excluded from traffic metrics.</li>}
          {quality.invalidRows > 0 && <li>{quality.invalidRows} invalid records excluded.</li>}
          {quality.conflictingKeys.map(key => <li key={`${key.date}-${key.service}-${key.region}`}>Conflicting identity: {key.service}, {key.region}, {key.date}.</li>)}
        </ul>
        <p>Missing data is never estimated or treated as zero. Usage and cost totals reflect available valid data.</p>
      </div>
    </details>
  );
}
