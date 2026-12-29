import { chromium } from 'playwright-core';

let failures = 0;
function check(name, ok, extra = '') {
  console.log(ok ? 'ok  ' : 'FAIL', name, extra);
  if (!ok) failures++;
}

const BASE = process.env.BASE_URL || 'http://localhost:5173/';
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});

async function openPage({ width = 390, height = 844, progress = null, economy = null, settings = null, init = null, reducedMotion = null } = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'ru-RU',
    ...(reducedMotion ? { reducedMotion } : {}),
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  if (init) await page.addInitScript(init);
  if (progress || economy || settings) {
    await page.addInitScript(
      ({ progress, economy, settings }) => {
        if (progress && !localStorage.getItem('popolam.progress.v1')) {
          localStorage.setItem('popolam.progress.v1', JSON.stringify({ ...progress, meta: { levelOrder: 3, ...(progress.meta || {}) } }));
        }
        if (economy && !localStorage.getItem('popolam.economy.v1')) {
          localStorage.setItem('popolam.economy.v1', JSON.stringify(economy));
        }
        if (settings && !localStorage.getItem('popolam.settings.v1')) {
          localStorage.setItem('popolam.settings.v1', JSON.stringify(settings));
        }
      },
      { progress, economy, settings },
    );
  }
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('#btnPlay');
  await page.waitForTimeout(150);
  return { context, page, errors };
}

const read = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), key);

// 1) Главная и модалка «Сундуки»: монеты, 4 сундука, шансы, pity, реклама, наборы
{
  const { context, page, errors } = await openPage({ progress: { completed: {}, coins: 1000 } });
  const homeCoins = (await page.locator('#homeCoins').innerText()).replace(/\s+/g, ' ');
  const homeAria = await page.locator('#homeCoins').getAttribute('aria-label');
  const coinInHeader = await page.evaluate(() => Boolean(document.querySelector('.home-top #homeCoins #coinBalance')));
  check('coin chip sits in the top-right header and shows balance', homeCoins.includes('1000') && homeAria.toLowerCase().includes('сундуки') && coinInHeader, `${homeCoins} | ${homeAria}`);
  check('duplicate header Levels button removed, All levels button remains', (await page.locator('.home-top #btnLevels').count()) === 0 && (await page.locator('#btnLevels').innerText()).includes('Все уровни'));
  await page.click('#homeCoins');
  await page.waitForSelector('.chests-modal');
  await page.waitForTimeout(150);
  check('chests modal has 4 MVP chests', (await page.locator('.chest-card').count()) === 4);
  check('chests are drawn with closed lids and sparkles', (await page.locator('.chest-card .chest-art .chest-lid').count()) === 4 && (await page.locator('.chest-card .chest-sparkle').count()) >= 20);
  check('pity progress pips shown for every chest', (await page.locator('.chest-card .chest-pity-pips').count()) === 4 && (await page.locator('.chest-card .chest-pity-pips i.on').count()) === 0);
  check('chests modal has 3 donation bundles', (await page.locator('.bundle-card').count()) === 3);
  const modalText = (await page.locator('.chests-modal').innerText()).replace(/\s+/g, ' ');
  check('odds are disclosed for every chest', ['62%', '30%', '7%', '1%', '58%', '36%', '6%'].every((p) => modalText.includes(p)));
  check('pity guarantee is shown', modalText.includes('Гарантия нового предмета: через 10 сундуков'));
  check('ads card explains Android-only availability', modalText.includes('Реклама за монеты') && modalText.includes('+40 монет') && modalText.includes('в приложении для Android'));
  check('test-mode freeze note absent on normal profile', !modalText.includes('экономика отключена'));
  const chestButtons = await page.locator('.chest-open-btn').allInnerTexts();
  check('chest buttons show new higher prices', chestButtons.some((t) => t.includes('300')) && chestButtons.some((t) => t.includes('700')) && chestButtons.filter((t) => t.includes('480')).length === 2, JSON.stringify(chestButtons));
  check('no errors in chests modal', errors.length === 0, errors.join('; '));
  await context.close();
}

// 2) Открытие сундука стилей из UI: списание монет, новый стиль, выбор и сохранение после перезагрузки
{
  const { context, page, errors } = await openPage({ progress: { completed: {}, coins: 1000 } });
  await page.click('#homeCoins');
  await page.waitForSelector('.chests-modal');
  await page.locator('.chest-open-btn[data-chest="styleChest"]').click();
  await page.waitForSelector('.chest-result-modal');
  await page.waitForTimeout(150);
  const resultText = (await page.locator('.chest-result-modal').innerText()).replace(/\s+/g, ' ');
  check('style chest result shows new style', resultText.toLowerCase().includes('новое!') && resultText.toLowerCase().includes('стиль оформления'), resultText.slice(0, 140));
  check('chest opens: stage with opening chest, lid, rays and confetti', (await page.locator('.chest-result-modal .chest-stage .chest-art-opening .chest-lid').count()) === 1 && (await page.locator('.chest-result-modal .chest-stage-rays').count()) === 1 && (await page.locator('.chest-result-modal .chest-confetti i').count()) > 0);
  const rarityPill = (await page.locator('.chest-result-modal .chest-result-rarity').innerText()).replace(/\s+/g, ' ');
  check('result shows rarity tier with pips', rarityPill.includes('◆') && rarityPill.length > 2, rarityPill);
  const p1 = await read(page, 'popolam.progress.v1');
  const e1 = await read(page, 'popolam.economy.v1');
  check('style chest deducted 480 coins and wrote ledger', p1.coins === 520 && p1.coinLedger.length === 1 && p1.coinLedger[0].reason === 'chest' && p1.coinLedger[0].delta === -480, JSON.stringify(p1.coinLedger));
  const collected = Object.keys(e1.collection || {});
  check('style chest added one style to economy collection', collected.length === 1 && collected[0].startsWith('style:') && e1.collection[collected[0]] === 'chest' && e1.chestsOpened.styleChest === 1, JSON.stringify(e1.collection));
  check('pity resets after new item', e1.pity.styleChest === 0);
  const newStyleId = collected[0].slice('style:'.length);

  // Забираем и открываем коллекцию: новый стиль уже доступен и помечен «Из сундука»
  await page.click('#btnChestTake');
  await page.waitForSelector('#btnPlay');
  await page.waitForTimeout(100);
  check('home balance updated after chest', (await page.locator('#coinBalance').innerText()) === '520');
  await page.click('#btnCollection');
  await page.waitForSelector('.collection-modal');
  await page.waitForTimeout(120);
  const item = page.locator(`.collect-item[data-kind="style"][data-id="${newStyleId}"]`);
  check('style from chest is not locked in collection', (await item.count()) === 1 && !(await item.getAttribute('class')).includes('locked'));
  check('style from chest labelled as from chest', (await item.innerText()).includes('Из сундука'));
  const rarityState = await page.evaluate(() => {
    const all = [...document.querySelectorAll('.collect-item')];
    const withRarity = all.filter((el) => el.dataset.rarity);
    return {
      total: all.length,
      withRarity: withRarity.length,
      badges: document.querySelectorAll('.collect-item .collect-rarity').length,
      starterHasRarity: Boolean(document.querySelector('.collect-item[data-id="classic"]')?.dataset.rarity),
      legendary: document.querySelectorAll('.collect-item.rarity-legendary').length,
      epic: document.querySelectorAll('.collect-item.rarity-epic').length,
    };
  });
  check('collection styles show rarity frames/badges (39 of 41 pool styles, starters without rarity)', rarityState.total === 41 && rarityState.withRarity === 39 && rarityState.badges === 39 && !rarityState.starterHasRarity && rarityState.legendary > 0 && rarityState.epic > 0, JSON.stringify(rarityState));
  const newRarity = await item.getAttribute('data-rarity');
  check('new style from chest has rarity class, data attr and label', Boolean(newRarity) && (await item.locator('.collect-rarity').count()) === 1 && (await item.locator('.collect-rarity').innerText()).length > 2 && (await item.getAttribute('class')).includes(`rarity-${newRarity}`), newRarity);
  await page.click('.ctab[data-tab="lines"]');
  await page.waitForTimeout(80);
  const lineRarity = await page.evaluate(() => ({
    total: document.querySelectorAll('.collect-item').length,
    withRarity: document.querySelectorAll('.collect-item[data-rarity]').length,
    badges: document.querySelectorAll('.collect-item .collect-rarity').length,
  }));
  check('collection lines show rarity (38 of 41 pool lines)', lineRarity.total === 41 && lineRarity.withRarity === 38 && lineRarity.badges === 38, JSON.stringify(lineRarity));
  await page.click('.ctab[data-tab="styles"]');
  await page.waitForTimeout(80);
  await item.click();
  await page.waitForTimeout(80);
  const settingsNow = await read(page, 'popolam.settings.v1');
  check('style from chest can be selected', settingsNow.designStyle === newStyleId && (await item.getAttribute('class')).includes('selected'));
  await page.click('#btnCollectionClose');
  await page.waitForSelector('#btnPlay');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('#btnPlay');
  await page.waitForTimeout(120);
  check('style from chest stays applied after reload', (await page.evaluate(() => document.documentElement.dataset.design)) === newStyleId);
  check('home collection count includes chest style', (await page.locator('#btnCollection').innerText()).match(/3 из \d+ стилей/) !== null, (await page.locator('#btnCollection').innerText()).replace(/\s+/g, ' '));
  check('no errors in chest open scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// 3) Нехватка монет и тестовый режим в модалке сундуков
{
  const { context, page, errors } = await openPage({ progress: { completed: {}, coins: 100 } });
  await page.click('#homeCoins');
  await page.waitForSelector('.chests-modal');
  await page.waitForTimeout(120);
  const btns = await page.locator('.chest-open-btn').allInnerTexts();
  check('insufficient funds labels show shortfall', btns.every((t) => t.includes('Не хватает')), JSON.stringify(btns));
  await page.locator('.chest-open-btn[data-chest="woodenChest"]').click();
  await page.waitForTimeout(120);
  const toast = (await page.locator('#toast-root').innerText()).replace(/\s+/g, ' ');
  check('clicking unaffordable chest shows shortfall toast', toast.includes('Не хватает 200 монет'), toast);
  const p = await read(page, 'popolam.progress.v1');
  const e = await read(page, 'popolam.economy.v1');
  check('unaffordable chest spends nothing', p.coins === 100 && (p.coinLedger || []).length === 0 && !e, JSON.stringify({ coins: p.coins, ledger: p.coinLedger, eco: e }));
  await page.click('#btnChestsClose');
  await page.waitForSelector('#btnPlay');
  await page.click('#btnLevels');
  await page.waitForSelector('.levels-modal');
  await page.click('#btnTestMode');
  await page.waitForTimeout(100);
  await page.click('#btnCloseLevels');
  await page.waitForSelector('#btnPlay');
  await page.click('#homeCoins');
  await page.waitForSelector('.chests-modal');
  await page.waitForTimeout(100);
  check('test mode shows frozen economy note', (await page.locator('.chests-note.test').count()) === 1 && (await page.locator('.chests-note').innerText()).includes('экономика отключена'));
  check('test mode disables chest buttons', (await page.locator('.chest-open-btn:disabled').count()) === 4);
  check('no errors in insufficient/test mode scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// 4) Мастерская: пыль из localStorage, «Открыть за N пыли», выбор предмета
{
  const { context, page, errors } = await openPage({
    progress: { completed: {}, coins: 0 },
    economy: { version: 1, dust: 40, collection: {}, pity: {}, chestsOpened: {}, ads: { dayKey: '', viewsToday: 0, lastRewardAt: 0, lastAttemptAt: 0 }, vouchers: { stylePicks: 0, linePicks: 0 }, badges: [], purchases: {}, crafted: {} },
  });
  await page.click('#btnCollection');
  await page.waitForSelector('.collection-modal');
  await page.waitForTimeout(120);
  check('collection shows dust balance', (await page.locator('.collection-dust').innerText()).includes('Пыль: 40'));
  const clay = page.locator('.collect-item[data-kind="style"][data-id="clay"]');
  check('locked common style offers craft for 40 dust', (await clay.innerText()).includes('Открыть за 40 пыли') && (await clay.getAttribute('class')).includes('can-unlock'));
  await clay.click();
  await page.waitForTimeout(140);
  const e = await read(page, 'popolam.economy.v1');
  check('craft spends 40 dust and unlocks clay', e.dust === 0 && e.collection['style:clay'] === 'craft' && e.crafted['style:clay'] === 1, JSON.stringify({ dust: e.dust, coll: e.collection }));
  const clayAfter = page.locator('.collect-item[data-kind="style"][data-id="clay"]');
  check('crafted item is no longer locked and labelled from workshop', !(await clayAfter.getAttribute('class')).includes('locked') && (await clayAfter.innerText()).includes('Из Мастерской'));
  check('collection dust label updated to 0', (await page.locator('.collection-dust').innerText()).includes('Пыль: 0'));
  // Нехватка пыли: редкий предмет за 100
  const sumi = page.locator('.collect-item[data-kind="style"][data-id="sumi"]');
  await sumi.click();
  await page.waitForTimeout(120);
  const toast = (await page.locator('#toast-root').innerText()).replace(/\s+/g, ' ');
  check('insufficient dust shows shortfall toast', toast.includes('Не хватает 100 пыли'), toast);
  const e2 = await read(page, 'popolam.economy.v1');
  check('insufficient dust changes nothing', e2.dust === 0 && !e2.collection['style:sumi']);
  await clayAfter.click();
  await page.waitForTimeout(80);
  const settingsNow = await read(page, 'popolam.settings.v1');
  check('crafted item can be selected', settingsNow.designStyle === 'clay');
  check('no errors in workshop scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// 5) Чистая логика экономики: pity, дубликаты→пыль, крафт, наборы, ваучеры, реклама, полный сбор
{
  const { context, page, errors } = await openPage();
  const api = await page.evaluate(async () => {
    const eco = await import('/src/game/economy.ts');
    const coins = await import('/src/game/coins.ts');
    const results = {};

    function freshProgress(completed = {}) {
      return {
        version: 2,
        completed,
        demoUnlockAll: false,
        meta: { everDemoUsed: false, statsStartedAt: 0, v1Imported: false },
        stats: {},
        tasksUi: { seenCompletions: [] },
        coins: 0,
        coinLedger: [],
        levelRewards: {},
        challengeRewards: {},
      };
    }

    // Pity: все обычные предметы уже открыты, rng=0 всегда выбирает обычный (62%) → 10 дубликатов, затем гарантия
    {
      const progress = freshProgress();
      coins.addCoins(progress, 10000, 'gift');
      const economy = eco.emptyEconomyState();
      const wooden = eco.MVP_CHESTS.find((c) => c.id === 'woodenChest');
      for (const item of eco.chestPoolItems(wooden)) {
        if (item.rarity === 'common') economy.collection[eco.itemKey(item.kind, item.id)] = 'chest';
      }
      const rng = () => 0;
      const outcomes = [];
      for (let i = 0; i < 10; i++) outcomes.push(eco.openChest(progress, economy, 'woodenChest', rng));
      const pityAfterTen = economy.pity.woodenChest;
      const eleventh = eco.openChest(progress, economy, 'woodenChest', rng);
      results.pity = {
        firstTenDup: outcomes.every((r) => r.ok && !r.isNew && r.dustGained === 10),
        dustAfterTen: economy.dust,
        pityAfterTen,
        eleventhNew: eleventh.ok && eleventh.isNew && eleventh.guaranteed,
        eleventhRarity: eleventh.ok ? eleventh.rarity : null,
        pityAfterEleventh: economy.pity.woodenChest,
        coinsSpent: 10000 - progress.coins,
      };
    }

    // Крафт: недостаток пыли и успех
    {
      const progress = freshProgress();
      const economy = eco.emptyEconomyState();
      economy.dust = 99;
      const fail = eco.craftItem(progress, economy, 'style', 'sumi');
      economy.dust = 100;
      const ok = eco.craftItem(progress, economy, 'style', 'sumi');
      const again = eco.craftItem(progress, economy, 'style', 'sumi');
      results.craft = {
        failError: fail.error,
        failShort: fail.shortfall,
        ok: ok.ok,
        dust: economy.dust,
        source: economy.collection['style:sumi'],
        againError: again.error,
      };
    }

    // Наборы: «Спасибо!» $0.99, «Друг „Пополам“» $2.49, «Меценат» $4.99; идемпотентность и блокировка «Мецената» до 10 уровня
    {
      const progress = freshProgress();
      const economy = eco.emptyEconomyState();
      const patronLocked = eco.applyBundlePurchase(progress, economy, 'popolam_patron');
      const thanks = eco.applyBundlePurchase(progress, economy, 'popolam_thanks');
      const thanksAgain = eco.applyBundlePurchase(progress, economy, 'popolam_thanks');
      const friend = eco.applyBundlePurchase(progress, economy, 'popolam_friend');
      const coinsAfterThanksAndFriend = progress.coins;
      for (let id = 1; id <= 10; id++) progress.completed[String(id)] = { timeMs: 1000, hints: 0, stars: 3 };
      const patron = eco.applyBundlePurchase(progress, economy, 'popolam_patron');
      results.bundles = {
        patronLocked: patronLocked.ok === false && patronLocked.error === 'locked',
        thanksOk: thanks.ok,
        thanksAgainError: thanksAgain.ok === false ? thanksAgain.error : null,
        friendOk: friend.ok,
        coinsAfterThanksAndFriend,
        coinsAfterPatron: progress.coins,
        vouchers: { ...economy.vouchers },
        badges: [...economy.badges],
        purchases: Object.keys(economy.purchases).sort(),
        patronOk: patron.ok,
      };
      // Ваучеры: потратить один выбор стиля
      const use = eco.useVoucher(progress, economy, 'style', 'neon');
      results.vouchers = {
        useOk: use.ok,
        left: economy.vouchers.stylePicks,
        source: economy.collection['style:neon'],
        nowAvailable: eco.isItemAvailable('style', 'neon', progress, economy),
      };
      // Набор «Друг» при уже открытых всех стилях/линиях → оба выбора заменяются на 300 монет (600)
      const progressFull = freshProgress();
      for (let id = 1; id <= 364; id++) progressFull.completed[String(id)] = { timeMs: 1000, hints: 0, stars: 3 };
      const econFull = eco.emptyEconomyState();
      const bundleFull = eco.applyBundlePurchase(progressFull, econFull, 'popolam_friend');
      results.bundleFallback = {
        ok: bundleFull.ok,
        coins: progressFull.coins,
        voucherBonus: bundleFull.ok ? bundleFull.voucherBonus : 0,
        vouchers: { ...econFull.vouchers },
      };
      results.collectionComplete = eco.isCollectionComplete(progressFull, econFull);
      const chestFull = eco.openChest(progressFull, econFull, 'woodenChest', () => 0.5);
      results.chestOnComplete = { ok: chestFull.ok, error: chestFull.error, coins: progressFull.coins, ledger: progressFull.coinLedger.length };
    }

    // Реклама: кулдаун, лимит 5/день, сброс на следующий день, защита от перевода часов назад
    {
      const progress = freshProgress();
      const economy = eco.emptyEconomyState();
      const t0 = Date.UTC(2026, 11, 29, 10, 0, 0);
      const r1 = eco.grantAdReward(progress, economy, t0);
      const rCool = eco.grantAdReward(progress, economy, t0 + 60000);
      results.ads = { r1, coolError: rCool.ok === false ? rCool.error : null };
      let t = t0 + 181000;
      const seq = [];
      for (let i = 0; i < 4; i++) {
        const r = eco.grantAdReward(progress, economy, t);
        seq.push(r.ok ? r.awarded : r.error);
        t += 181000;
      }
      results.ads.seq = seq;
      results.ads.coinsAfterFive = progress.coins;
      const cap = eco.grantAdReward(progress, economy, t);
      results.ads.capError = cap.ok === false ? cap.error : null;
      results.ads.statusAfterFive = eco.getAdStatus(progress, economy, t);
      // следующий день
      const nextDay = eco.grantAdReward(progress, economy, t + 24 * 3600 * 1000);
      results.ads.nextDay = nextDay.ok ? { awarded: nextDay.awarded, left: nextDay.left } : nextDay;
      // перевод часов назад: лимит не сбрасывается (после 5 за новый день? добьём до 5 и проверим назад)
      const tNext = t + 24 * 3600 * 1000;
      const nowState = economy.ads;
      economy.ads.viewsToday = 5;
      economy.ads.lastRewardAt = 0;
      economy.ads.dayKey = eco.localDayKey(tNext);
      const rollback = eco.grantAdReward(progress, economy, tNext - 24 * 3600 * 1000);
      results.ads.rollbackError = rollback.ok === false ? rollback.error : null;
      results.ads.viewsBefore = 5;
      results.ads.viewsAfter = economy.ads.viewsToday;
      void nowState;
    }

    // Тестовый режим замораживает экономику
    {
      const progress = freshProgress();
      progress.demoUnlockAll = true;
      progress.coins = 500;
      const economy = eco.emptyEconomyState();
      economy.dust = 50;
      const chest = eco.openChest(progress, economy, 'woodenChest', () => 0);
      const craft = eco.craftItem(progress, economy, 'style', 'clay');
      const ad = eco.grantAdReward(progress, economy, Date.now());
      const bundle = eco.applyBundlePurchase(progress, economy, 'popolam_thanks');
      results.testMode = {
        chestError: chest.ok === false ? chest.error : null,
        craftError: craft.ok === false ? craft.error : null,
        adError: ad.ok === false ? ad.error : null,
        bundleError: bundle.ok === false ? bundle.error : null,
        coins: progress.coins,
        dust: economy.dust,
        collection: Object.keys(economy.collection).length,
      };
    }

    // Стартовые 5 предметов не попадают в сундуки
    {
      results.pool = {
        total: eco.ITEMS.filter((i) => i.inChestPool).length,
        startersInPool: eco.ITEMS.filter((i) => i.inChestPool && i.starter).length,
        chestItems: eco.MVP_CHESTS.map((c) => ({ id: c.id, price: c.priceCoins, pool: eco.chestPoolItems(c).length, pity: c.pity.afterDuplicateChests })),
      };
    }

    return results;
  });

  check('pity: 10 duplicates with rng=0 then guaranteed new', api.pity.firstTenDup && api.pity.dustAfterTen === 100 && api.pity.pityAfterTen === 10 && api.pity.eleventhNew && api.pity.pityAfterEleventh === 0 && api.pity.coinsSpent === 11 * 300, JSON.stringify(api.pity));
  check('craft: insufficient dust rejected, then 100 dust unlocks rare', api.craft.failError === 'insufficient-dust' && api.craft.failShort === 1 && api.craft.ok && api.craft.dust === 0 && api.craft.source === 'craft' && api.craft.againError === 'already-owned', JSON.stringify(api.craft));
  check('bundles: thanks $0.99 +150, friend $2.49 +500 and picks, patron $4.99 locked until 10 levels', api.bundles.thanksOk && api.bundles.thanksAgainError === 'already-owned' && api.bundles.friendOk && api.bundles.coinsAfterThanksAndFriend === 650 && api.bundles.patronLocked && api.bundles.patronOk && api.bundles.coinsAfterPatron === 2050 && api.bundles.vouchers.stylePicks === 3 && api.bundles.vouchers.linePicks === 3 && api.bundles.badges.includes('thanks') && api.bundles.badges.includes('friend') && api.bundles.badges.includes('patron') && api.bundles.purchases.join(',') === 'popolam_friend,popolam_patron,popolam_thanks', JSON.stringify(api.bundles));
  check('voucher unlocks chosen style and decrements pick', api.vouchers.useOk && api.vouchers.left === 2 && api.vouchers.source === 'bundle' && api.vouchers.nowAvailable, JSON.stringify(api.vouchers));
  check('bundle picks convert to 300 coins each when collection already full by progress', api.bundleFallback.ok && api.bundleFallback.voucherBonus === 600 && api.bundleFallback.coins === 1100 && api.bundleFallback.vouchers.stylePicks === 0 && api.bundleFallback.vouchers.linePicks === 0, JSON.stringify(api.bundleFallback));
  check('collection complete: ads and chests disabled, no coins spent', api.collectionComplete && api.chestOnComplete.error === 'pool-complete' && api.chestOnComplete.coins === 1100 && api.chestOnComplete.ledger === 2, JSON.stringify(api.chestOnComplete));
  check('ads: first reward +40, cooldown works', api.ads.r1.ok && api.ads.r1.awarded === 40 && api.ads.r1.left === 4 && api.ads.coolError === 'cooldown', JSON.stringify(api.ads.r1));
  check('ads: 5 rewards per day then cap, next day resets', api.ads.seq.length === 4 && api.ads.seq.every((x) => x === 40) && api.ads.coinsAfterFive === 200 && api.ads.capError === 'daily-cap' && api.ads.nextDay.awarded === 40 && api.ads.nextDay.left === 4, JSON.stringify({ seq: api.ads.seq, coins: api.ads.coinsAfterFive, cap: api.ads.capError, next: api.ads.nextDay }));
  check('ads: clock rollback does not reset the daily cap', api.ads.rollbackError === 'daily-cap' && api.ads.viewsAfter === 5, JSON.stringify({ rollback: api.ads.rollbackError, views: api.ads.viewsAfter }));
  check('test mode freezes chest, craft, ads, bundles', api.testMode.chestError === 'test-mode' && api.testMode.craftError === 'test-mode' && api.testMode.adError === 'test-mode' && api.testMode.bundleError === 'test-mode' && api.testMode.coins === 500 && api.testMode.dust === 50 && api.testMode.collection === 0, JSON.stringify(api.testMode));
  check('chest pool: 77 items, no starters, MVP prices/pools/pity', api.pool.total === 77 && api.pool.startersInPool === 0 && api.pool.chestItems.map((c) => `${c.id}:${c.price}:${c.pool}:${c.pity}`).join('|') === 'woodenChest:300:77:10|lineChest:480:38:8|styleChest:480:39:8|silverChest:700:77:7', JSON.stringify(api.pool));
  check('no errors in economy logic scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

// 6) Адаптивность модалки сундуков: 360×800 и 844×390 без горизонтального переполнения
for (const [w, h] of [
  [360, 800],
  [844, 390],
]) {
  const { context, page, errors } = await openPage({ width: w, height: h, progress: { completed: {}, coins: 1000 } });
  await page.click('#homeCoins');
  await page.waitForSelector('.chests-modal');
  await page.waitForTimeout(140);
  const overflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));
  const modalBox = await page.locator('.chests-modal').boundingBox();
  check(`${w}x${h}: chests modal fits without horizontal overflow`, overflow.sw <= overflow.iw && Boolean(modalBox) && modalBox.x >= 0 && modalBox.x + modalBox.width <= w + 0.5, JSON.stringify({ overflow, modalBox }));
  await page.locator('.chest-open-btn[data-chest="woodenChest"]').click();
  await page.waitForSelector('.chest-result-modal');
  await page.waitForTimeout(140);
  const resOverflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));
  check(`${w}x${h}: chest result modal fits without horizontal overflow`, resOverflow.sw <= resOverflow.iw, JSON.stringify(resOverflow));
  await page.screenshot({ path: `qa/chest-result-${w}x${h}.png` });
  check(`no errors in chests ${w}x${h} scenario`, errors.length === 0, errors.join('; '));
  await context.close();
}

// 7) Анимация открытия сундука: крышка открывается, лучи, конфетти, карточка награды вылетает
{
  const { context, page, errors } = await openPage({ progress: { completed: {}, coins: 1000 }, reducedMotion: 'no-preference' });
  await page.click('#homeCoins');
  await page.waitForSelector('.chests-modal');
  await page.waitForTimeout(140);
  const cardAnim = await page.evaluate(() => getComputedStyle(document.querySelector('.chest-card .chest-art')).animationName);
  check('chest cards gently float (CSS animation)', cardAnim.includes('chestFloat'), cardAnim);
  await page.locator('.chest-open-btn[data-chest="woodenChest"]').click();
  await page.waitForSelector('.chest-result-modal');
  const anim = await page.evaluate(() => {
    const cs = (sel) => {
      const el = document.querySelector(sel);
      return el ? getComputedStyle(el).animationName : 'missing';
    };
    return {
      lid: cs('.chest-stage .chest-lid'),
      body: cs('.chest-stage .chest-body'),
      burst: cs('.chest-stage .chest-burst-rays'),
      innerGlow: cs('.chest-stage .chest-inner-glow'),
      stageRays: cs('.chest-stage-rays'),
      top: cs('.chest-result-top'),
      preview: cs('.chest-result-preview'),
      confetti: cs('.chest-confetti i'),
      actions: cs('.chest-result-actions'),
    };
  });
  const expectedAnims = ['chestLidOpen', 'chestBodyBump', 'chestBurstRays', 'chestInnerGlow', 'chestStageRays', 'chestRewardReveal', 'chestPreviewPop', 'chestConfetti', 'chestActionsIn'];
  check('opening sequence animates chest lid, body, rays, reward reveal, confetti and actions', expectedAnims.every((n) => Object.values(anim).some((v) => v.includes(n))), JSON.stringify(anim));
  await page.waitForTimeout(2300);
  const final = await page.evaluate(() => {
    const lid = document.querySelector('.chest-stage .chest-lid');
    const top = document.querySelector('.chest-result-top');
    const preview = document.querySelector('.chest-result-preview');
    const panel = document.querySelector('.chest-stage .chest-panel');
    return {
      lidTransform: lid ? getComputedStyle(lid).transform : 'none',
      lidLifted: Boolean(lid && panel && lid.getBoundingClientRect().top < panel.getBoundingClientRect().top - 4),
      topOpacity: top ? getComputedStyle(top).opacity : '0',
      previewOpacity: preview ? getComputedStyle(preview).opacity : '0',
    };
  });
  check('after animation chest lid is lifted and reward is fully visible', final.lidTransform !== 'none' && final.lidLifted && final.topOpacity === '1' && final.previewOpacity === '1', JSON.stringify(final));
  check('no errors in chest animation scenario', errors.length === 0, errors.join('; '));
  await context.close();
}
{
  const { context, page, errors } = await openPage({ progress: { completed: {}, coins: 1000 }, reducedMotion: 'reduce' });
  await page.click('#homeCoins');
  await page.waitForSelector('.chests-modal');
  await page.waitForTimeout(80);
  const cardAnim = await page.evaluate(() => getComputedStyle(document.querySelector('.chest-card .chest-art')).animationName);
  await page.locator('.chest-open-btn[data-chest="woodenChest"]').click();
  await page.waitForSelector('.chest-result-modal');
  const reduced = await page.evaluate(() => ({
    confetti: document.querySelectorAll('.chest-confetti i').length === 0 || getComputedStyle(document.querySelector('.chest-confetti')).display === 'none',
    topOpacity: getComputedStyle(document.querySelector('.chest-result-top')).opacity,
    lidTransform: getComputedStyle(document.querySelector('.chest-stage .chest-lid')).transform,
  }));
  check('prefers-reduced-motion: no float animation, no confetti, reward and open lid shown at once', cardAnim === 'none' && reduced.confetti && reduced.topOpacity === '1' && reduced.lidTransform !== 'none', JSON.stringify({ cardAnim, ...reduced }));
  check('no errors in reduced motion chest scenario', errors.length === 0, errors.join('; '));
  await context.close();
}

console.log(failures ? `\nFAILURES: ${failures}` : '\nALL ECONOMY CHECKS OK');
if (failures) process.exitCode = 1;
await browser.close();
