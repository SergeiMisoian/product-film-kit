// Captures the fictional Acme Helpdesk app. Run: node capture.mjs
import path from 'node:path';
import url from 'node:url';
import { startCapture } from './lib/capture-kit.mjs';

const APP = url.pathToFileURL(path.resolve('../app/index.html')).href;
const kit = await startCapture();

try {
  const page = await kit.page(`${APP}#inbox`);
  await kit.shot(page, 'inbox', {
    targets: {
      table: '#inbox-table',
      flagged: '#row-0 .pill',
      late: '#row-4 .pill',
      open: '#row-0 .btn',
    },
  });

  await page.goto(`${APP}#ticket`);
  await kit.shot(page, 'ticket', {
    targets: {
      thread: '#thread',
      reason: '#reason',
      quote1: '#quote1',
      quote2: '#quote2',
      draft: '#draft',
      approve: '#approve',
    },
  });

  // Drive the real flow: approve the suggested reply, then film the result.
  await page.click('#approve');
  await kit.shot(page, 'sent', { targets: { toast: '#toast' } });

  await page.goto(`${APP}#insights`);
  await kit.shot(page, 'insights', {
    targets: { frt: '#kpi-frt', flags: '#kpi-flags', chart: '#chart' },
  });
} finally {
  await kit.finish(); // writes shots.json and reports problems even if a step fails
}
