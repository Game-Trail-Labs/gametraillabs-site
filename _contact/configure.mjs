import {writeFileSync} from 'node:fs';

// Supply only during trusted deployment. Keep the private inbox out of the Pages repo.
export function config(destination) {
  if (!/^[a-z0-9.]+@gmail\.com$/i.test(destination || '')) throw Error('Set CONTACT_TO to the verified Gmail destination.');
  return {
    name: 'gtl-inquiries',
    main: 'worker.mjs',
    compatibility_date: '2026-01-01',
    workers_dev: true,
    preview_urls: false,
    observability: {enabled: false},
    send_email: [{name: 'CONTACT_EMAIL', destination_address: destination}],
    vars: {CONTACT_TO: destination},
    ratelimits: [{name: 'CONTACT_LIMIT', namespace_id: '743192',
      simple: {limit: 5, period: 60}}]
  };
}

if (import.meta.main) {
  writeFileSync(new URL('./wrangler.json', import.meta.url),
    JSON.stringify(config(process.env.CONTACT_TO), null, 2) + '\n', {mode: 0o600});
}
