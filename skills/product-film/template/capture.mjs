// Capture real screens of the product on fictional demo data. Run: node capture.mjs
// One `shot` per screen you want in the film. `targets` are the elements you will highlight,
// click or focus the camera on; their boxes are measured, never guessed.
import fs from 'node:fs';
import { startCapture } from './lib/capture-kit.mjs';

let APP = process.env.APP_URL || 'http://localhost:3000';
const kit = await startCapture({
  // viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2,
  // bypassCSP: true,            // only if the product's CSP blocks the capture style
  // allow: ['@acme\\.dev$'],    // reviewed exceptions for the privacy guard
});

try {
  // A product you run from code: reset its demo data, then start it on a free port.
  // fs.cpSync('seed/data.json', 'source/data.json');
  // APP = await kit.server('npm start', { cwd: 'source', port: 4391 });

  // Signed-in product: run `node film.mjs login <url>` first, then pass the saved session:
  // const page = await kit.page(APP, { storageState: 'build/session.json' });
  const page = await kit.page(APP);
  await kit.shot(page, 'home', {
    targets: {
      // heading: 'h1',
      // primary: 'button:has-text("Get started")',
    },
  });

  // Example of a real flow: click, then film the result.
  // await page.click('text=Approve');
  // await kit.shot(page, 'approved', { targets: { toast: '.toast' } });
} finally {
  await kit.finish(); // writes shots.json and reports problems even if a step fails
}
