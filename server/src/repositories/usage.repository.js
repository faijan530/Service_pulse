import { readFileSync } from 'node:fs';

const dataFile = new URL('../../data/service-usage.json', import.meta.url);

export function readUsage() {
  const data = JSON.parse(readFileSync(dataFile, 'utf8'));

  if (!Array.isArray(data)) {
    throw new Error('Usage dataset must be an array.');
  }

  return data;
}
