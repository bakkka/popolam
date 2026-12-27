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
await page.click('.pick-opt[data-style="thread"]');
console.log('active line after click:', await page.locator('.pick-opt[data-style].active').getAttribute('data-style'));
await page.click('.pick-opt[data-design="sumi"]');
console.log('active design after click:', await page.locator('.pick-opt[data-design].active').getAttribute('data-design'), '| html:', await page.evaluate(() => document.documentElement.dataset.design));
await page.click('.pick-opt[data-panel="mosaic"]');
console.log('active panel after click:', await page.locator('.pick-opt[data-panel].active').getAttribute('data-panel'));
console.log('settings after styles:', await page.evaluate(() => localStorage.getItem('popolam.settings.v1')));
await page.click('#btnSound');
console.log('sound button:', (await page.locator('#btnSound').innerText()).trim());
console.log('settings after sound:', await page.evaluate(() => localStorage.getItem('popolam.settings.v1')));

await page.reload({ waitUntil: 'networkidle' });
console.log('active line after reload:', await page.locator('.pick-opt[data-style].active').getAttribute('data-style'));
console.log('active design after reload:', await page.locator('.pick-opt[data-design].active').getAttribute('data-design'), '| html:', await page.evaluate(() => document.documentElement.dataset.design));
console.log('active panel after reload:', await page.locator('.pick-opt[data-panel].active').getAttribute('data-panel'));
console.log('sound label after reload:', (await page.locator('#btnSound').innerText()).trim());

await page.click('#btnPlay');
await page.waitForSelector('#cutLayer');
console.log('cut layer style:', await page.locator('#cutLayer').getAttribute('data-style'));
console.log('color panel class:', await page.locator('.color-panel').getAttribute('class'));
console.log('errors:', errors.length ? errors : 'none');
await browser.close();
