import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
for (const panel of ['set','halves','dice','strip','pair','scales','glasses','pie','mosaic']) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ru-RU' });
  const page = await ctx.newPage();
  await page.addInitScript(({panel}) => {
    localStorage.setItem('popolam.settings.v1', JSON.stringify({ lineStyle: 'ribbon', panelStyle: panel, sound: true }));
    localStorage.setItem('popolam.progress.v1', JSON.stringify({ completed: {}, demoUnlockAll: true }));
  }, {panel});
  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  const homeOverflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight }));
  await page.click('#btnLevels'); await page.waitForSelector('.levels-modal'); await page.click('.level-btn[data-level="10"]'); await page.waitForSelector('#boardWrap');
  const info = await page.evaluate(() => {
    const panelEl = document.querySelector('.color-panel');
    const r = panelEl?.getBoundingClientRect();
    const rows = [...document.querySelectorAll('.set-row, .half-chips, .dice-row, .strip-items')].map(e => ({ w: Math.round(e.scrollWidth), cw: Math.round(e.clientWidth), h: Math.round(e.getBoundingClientRect().height) }));
    return { sw: document.documentElement.scrollWidth, iw: innerWidth, sh: document.documentElement.scrollHeight, ih: innerHeight, panelW: Math.round(r?.width||0), panelH: Math.round(r?.height||0), panelOverflow: panelEl ? panelEl.scrollWidth > panelEl.clientWidth + 1 : null, rows };
  });
  console.log(panel, 'home', homeOverflow, 'game', info);
  if (panel === 'halves' || panel === 'strip') await page.screenshot({ path: `qa/panel-${panel}-360.png` });
  await ctx.close();
}
await browser.close();
