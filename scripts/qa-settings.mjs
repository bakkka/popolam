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
await page.click('.line-opt[data-style="thread"]');
console.log('active after click:', await page.locator('.line-opt.active').getAttribute('data-style'));
console.log('settings after style:', await page.evaluate(() => localStorage.getItem('popolam.settings.v1')));
await page.click('#btnSound');
console.log('sound button:', (await page.locator('#btnSound').innerText()).trim());
console.log('settings after sound:', await page.evaluate(() => localStorage.getItem('popolam.settings.v1')));

await page.reload({ waitUntil: 'networkidle' });
console.log('active after reload:', await page.locator('.line-opt.active').getAttribute('data-style'));
console.log('sound label after reload:', (await page.locator('#btnSound').innerText()).trim());

await page.click('#btnPlay');
await page.waitForSelector('#cutLayer');
console.log('cut layer style:', await page.locator('#cutLayer').getAttribute('data-style'));
console.log('errors:', errors.length ? errors : 'none');
await browser.close();
