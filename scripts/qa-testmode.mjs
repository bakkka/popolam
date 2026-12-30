import { chromium } from 'playwright-core';

let failures = 0;
function check(name, ok, extra = '') {
  console.log(ok ? 'ok  ' : 'FAIL', name, extra);
  if (!ok) failures++;
}

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});

async function openHome(width = 390, height = 844) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'ru-RU',
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  await page.waitForSelector('#btnPlay');
  await page.waitForTimeout(120);
  return { context, page, errors };
}

async function homeCounts(page) {
  const text = (await page.locator('.collection-card').innerText()).replace(/\s+/g, ' ');
  return text;
}

// 1) Обычный профиль: кнопка тестового режима в списке уровней
{
  const { context, page, errors } = await openHome();
  check('normal home has no test-mode chip', (await page.locator('#btnTestOff').count()) === 0);
  check('normal home starts at 2/41 styles & 3/41 lines', (await homeCounts(page)).includes('2 из 41 стилей') && (await homeCounts(page)).includes('3 из 41 линий'));

  await page.click('#btnLevels');
  await page.waitForSelector('.levels-modal');
  await page.waitForTimeout(120);
  check('test-mode button exists in levels modal', (await page.locator('#btnTestMode').count()) === 1);
  check('test-mode button text explains unlock', (await page.locator('#btnTestMode').innerText()).includes('Открыть все уровни, стили и линии'));
  check('normal levels: 329 locked of 330', (await page.locator('.level-btn').count()) === 330 && (await page.locator('.level-btn.locked').count()) === 329);
  await page.screenshot({ path: 'qa/testmode-levels-off-390.png' });

  // Нажимаем кнопку — включается тестовый режим
  await page.click('#btnTestMode');
  await page.waitForSelector('.levels-modal');
  await page.waitForTimeout(150);
  check('after click: 0 locked levels of 330', (await page.locator('.level-btn').count()) === 330 && (await page.locator('.level-btn.locked').count()) === 0);
  check('test-mode button is active and offers exit', (await page.locator('#btnTestMode.active').count()) === 1 && (await page.locator('#btnTestMode').textContent()).includes('Выйти'));
  check('test mode persisted in progress', (await page.evaluate(() => JSON.parse(localStorage.getItem('popolam.progress.v1') || '{}').demoUnlockAll)) === true);
  await page.screenshot({ path: 'qa/testmode-levels-on-390.png' });

  // Любой уровень открывается (например, 190-й)
  await page.click('.level-btn[data-level="189"]');
  await page.waitForSelector('#boardWrap');
  await page.waitForTimeout(150);
  check('level 190 opens in test mode', (await page.locator('.level-name').innerText()).includes('190'));
  await page.click('#btnBack');
  await page.waitForSelector('#btnPlay');
  await page.waitForTimeout(150);

  // На главной есть индикатор тестового режима и счётчики 21/21
  check('home shows test-mode chip', (await page.locator('#btnTestOff').count()) === 1);
  const onText = await homeCounts(page);
  check('test mode home shows 41/41 styles & 41/41 lines', onText.includes('41 из 41 стилей') && onText.includes('41 из 41 линий'), onText);
  const chipBox = await page.locator('#btnTestOff').boundingBox();
  check('test-mode chip fits 390 viewport', Boolean(chipBox) && chipBox.x >= 0 && chipBox.x + chipBox.width <= 390, JSON.stringify(chipBox));
  await page.screenshot({ path: 'qa/testmode-home-on-390.png' });

  // Коллекция: всё открыто, можно выбрать любой заблокированный ранее стиль и линию
  await page.click('#btnCollection');
  await page.waitForSelector('.collection-modal');
  await page.waitForTimeout(120);
  check('collection in test mode: 41 styles, 0 locked', (await page.locator('.collect-item').count()) === 41 && (await page.locator('.collect-item.locked').count()) === 0);
  check('collection note mentions test mode', (await page.locator('.collection-note').innerText()).includes('Тестовый режим'));
  await page.click('.collect-item[data-id="graffiti"]');
  await page.click('.ctab[data-tab="lines"]');
  await page.waitForTimeout(80);
  check('collection lines in test mode: 41 lines, 0 locked', (await page.locator('.collect-item').count()) === 41 && (await page.locator('.collect-item.locked').count()) === 0);
  await page.click('.collect-item[data-id="circuit"]');
  await page.click('#btnCollectionClose');
  await page.waitForSelector('#btnPlay');
  await page.waitForTimeout(100);
  check('locked-usually style/line became selectable', (await page.evaluate(() => document.documentElement.dataset.design)) === 'graffiti');
  const savedOn = JSON.parse(await page.evaluate(() => localStorage.getItem('popolam.settings.v1')));
  check('test-mode selection persisted', savedOn.designStyle === 'graffiti' && savedOn.lineStyle === 'circuit', JSON.stringify(savedOn));

  // Перезагрузка: тестовый режим и выбор сохраняются
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('#btnPlay');
  await page.waitForTimeout(120);
  check('after reload: test mode chip still shown', (await page.locator('#btnTestOff').count()) === 1);
  check('after reload: graffiti style still applied', (await page.evaluate(() => document.documentElement.dataset.design)) === 'graffiti');
  check('after reload: home still 21/21', (await homeCounts(page)).includes('41 из 41 стилей'));

  // Выход из тестового режима с главной: замки возвращаются, недоступный выбор откатывается
  await page.click('#btnTestOff');
  await page.waitForSelector('#btnPlay');
  await page.waitForTimeout(150);
  check('after exit: no test-mode chip', (await page.locator('#btnTestOff').count()) === 0);
  const offText = await homeCounts(page);
  check('after exit: home back to 2/41 styles & 3/41 lines', offText.includes('2 из 41 стилей') && offText.includes('3 из 41 линий'), offText);
  const afterExit = await page.evaluate(() => ({
    design: document.documentElement.dataset.design,
    saved: JSON.parse(localStorage.getItem('popolam.settings.v1')),
    progress: JSON.parse(localStorage.getItem('popolam.progress.v1')),
  }));
  check('after exit: locked style/line rolled back to start', afterExit.design === 'classic' && afterExit.saved.designStyle === 'classic' && afterExit.saved.lineStyle === 'ribbon', JSON.stringify(afterExit));
  check('after exit: progress flag cleared', afterExit.progress.demoUnlockAll === false);
  await page.click('#btnLevels');
  await page.waitForSelector('.levels-modal');
  await page.waitForTimeout(120);
  check('after exit: levels locked again (329 of 330)', (await page.locator('.level-btn.locked').count()) === 329);
  await page.click('#btnCloseLevels');
  await page.waitForSelector('#btnPlay');
  check('no errors in 390 scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// 2) Узкий экран 360×800: кнопка и чип помещаются, нет горизонтального переполнения
{
  const { context, page, errors } = await openHome(360, 800);
  await page.click('#btnLevels');
  await page.waitForSelector('.levels-modal');
  await page.waitForTimeout(120);
  const btn = await page.locator('#btnTestMode').boundingBox();
  const sw1 = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));
  check('360: test-mode button fits modal', Boolean(btn) && btn.x >= 0 && btn.x + btn.width <= 360, JSON.stringify(btn));
  check('360: no horizontal overflow in levels modal', sw1.sw === sw1.iw, JSON.stringify(sw1));
  await page.screenshot({ path: 'qa/testmode-levels-360.png' });
  await page.click('#btnTestMode');
  await page.waitForTimeout(150);
  await page.screenshot({ path: 'qa/testmode-levels-on-360.png' });
  await page.click('#btnCloseLevels');
  await page.waitForSelector('#btnPlay');
  await page.waitForTimeout(150);
  const chip = await page.locator('#btnTestOff').boundingBox();
  const sw2 = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));
  check('360: test-mode chip fits viewport', Boolean(chip) && chip.x >= 0 && chip.x + chip.width <= 360, JSON.stringify(chip));
  check('360: no horizontal overflow on home in test mode', sw2.sw === sw2.iw, JSON.stringify(sw2));
  await page.screenshot({ path: 'qa/testmode-home-on-360.png' });
  check('no errors in 360 scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// 3) Тестовый режим в тёмной теме (neon): кнопка, активное состояние и коллекция без ошибок
{
  const { context, page, errors } = await openHome();
  await page.evaluate(() => {
    localStorage.setItem('popolam.settings.v1', JSON.stringify({ designStyle: 'neon', lineStyle: 'circuit', panelStyle: 'set', sound: true }));
    localStorage.setItem('popolam.progress.v1', JSON.stringify({ completed: {}, demoUnlockAll: true, meta: { levelOrder: 4 } }));
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('#btnPlay');
  await page.waitForTimeout(150);
  await page.screenshot({ path: 'qa/testmode-home-neon-390.png' });
  await page.click('#btnLevels');
  await page.waitForSelector('.levels-modal');
  await page.waitForTimeout(150);
  await page.screenshot({ path: 'qa/testmode-levels-neon-390.png' });
  check('neon test mode: 0 locked levels', (await page.locator('.level-btn.locked').count()) === 0);
  await page.click('#btnCloseLevels');
  await page.waitForSelector('#btnPlay');
  check('neon style stays without test-unlocked lock interference', (await page.evaluate(() => document.documentElement.dataset.design)) === 'neon');
  check('no errors in neon scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

console.log(failures ? `\nFAILURES: ${failures}` : '\nALL TEST-MODE CHECKS OK');
if (failures) process.exitCode = 1;
await browser.close();
