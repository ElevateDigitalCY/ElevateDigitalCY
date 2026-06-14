import puppeteer from 'puppeteer';
import { existsSync, mkdirSync, readdirSync } from 'fs';
import { join, resolve } from 'path';
import { pathToFileURL } from 'url';

const DIR = './temporary screenshots';
if (!existsSync(DIR)) mkdirSync(DIR);

// Auto-increment: find the next unused number
const existing = readdirSync(DIR)
  .map(f => { const m = f.match(/^screenshot-(\d+)/); return m ? parseInt(m[1]) : 0; })
  .filter(Boolean);
const next = existing.length ? Math.max(...existing) + 1 : 1;

// Args: optional URL (defaults to index.html) and optional label
let urlArg = process.argv[2];
const label = process.argv[3] ? `-${process.argv[3]}` : '';

// Support file:// paths and http:// URLs
let targetUrl;
if (!urlArg) {
  targetUrl = pathToFileURL(resolve('./index.html')).href;
} else if (urlArg.startsWith('http')) {
  targetUrl = urlArg;
} else {
  targetUrl = pathToFileURL(resolve(urlArg)).href;
}

const filename = `screenshot-${next}${label}.png`;
const outPath = join(DIR, filename);

const browser = await puppeteer.launch({ headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });

// Remove the loader immediately so screenshots show the real page
await page.evaluateOnNewDocument(() => {
  window.__SKIP_LOADER = true;
});
await page.goto(targetUrl, { waitUntil: 'load', timeout: 30000 });

// Kill the loader, force all scroll-animated elements visible
await page.evaluate(() => {
  const loader = document.getElementById('loader');
  if (loader) loader.remove();
  document.body.style.overflow = '';
  // Force every scroll-animated element into its visible state
  document.querySelectorAll(
    '.stat, .service-card, .portfolio-item, .testimonial-card, .process-step'
  ).forEach(el => el.classList.add('visible'));
});

// If a section anchor is in the label arg, scroll to it
const anchor = process.argv[3];
if (anchor && !anchor.startsWith('http') && !anchor.startsWith('-')) {
  await page.evaluate((sel) => {
    const el = document.getElementById(sel) || document.querySelector('.' + sel);
    if (el) el.scrollIntoView({ behavior: 'instant' });
  }, anchor);
}

await new Promise(r => setTimeout(r, 3500));

const fullPage = process.argv.includes('--full');
await page.screenshot({ path: outPath, fullPage });
await browser.close();

console.log(`Saved: ${outPath}`);
