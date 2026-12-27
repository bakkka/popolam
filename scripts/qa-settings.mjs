import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'ru-RU',
});
const page = await context.newPage();
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(String(e)));

await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
await page.click('#btnCollection');
await page.waitForSelector('.collection-modal');
console.log(
  'styles tab:',
  JSON.stringify({
    items: await page.locator('.collect-item').count(),
    locked: await page.locator('.collect-item.locked').count(),
    selected: await page.locator('.collect-item.selected').getAttribute('data-id'),
  }),
);
await page.click('.collect-item[data-id="aquarium"]');
await page.click('.ctab[data-tab="lines"]');
await page.waitForTimeout(80);
console.log(
  'lines tab:',
  JSON.stringify({
    items: await page.locator('.collect-item').count(),
    locked: await page.locator('.collect-item.locked').count(),
    selected: await page.locator('.collect-item.selected').getAttribute('data-id'),
  }),
);
await page.click('.collect-item[data-id="glow"]');
console.log(
  'after select:',
  JSON.stringify({
    design: await page.evaluate(() => document.documentElement.dataset.design),
    saved: await page.evaluate(() => localStorage.getItem('popolam.settings.v1')),
  }),
);
await page.click('#btnCollectionClose');
await page.waitForSelector('#btnPlay');
await page.click('#btnSound');
console.log('sound pressed:', await page.locator('#btnSound').getAttribute('aria-pressed'));
console.log('settings after sound:', await page.evaluate(() => localStorage.getItem('popolam.settings.v1')));

await page.reload({ waitUntil: 'networkidle' });
console.log('design after reload:', await page.evaluate(() => document.documentElement.dataset.design));
console.log('sound pressed after reload:', await page.locator('#btnSound').getAttribute('aria-pressed'));
await page.click('#btnPlay');
await page.waitForSelector('#cutLayer');
console.log('cut layer style:', await page.locator('#cutLayer').getAttribute('data-style'));
console.log('color panel class:', await page.locator('.color-panel').getAttribute('class'));
console.log('errors:', errors.length ? errors : 'none');
await browser.close();
