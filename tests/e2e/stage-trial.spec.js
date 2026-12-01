const { test, expect } = require('@playwright/test');

const stageNames = ['幼苗期', '抽藤期', '授粉期'];

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    let seed = 40;
    Math.random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 2 ** 32;
    };
  });
});

const browserTest = test.extend({
  browserErrors: [async ({ page }, use) => {
    const errors = [];
    page.on('console', message => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('pageerror', error => errors.push(error.message));
    await use();
    expect(errors, 'Browser console errors and uncaught exceptions').toEqual([]);
  }, { auto: true }],
});

const click = (page, action) => page.locator(`#app [data-act="${action}"]`).click();
const state = page => page.evaluate(() => StageTest.getState());

async function startGame(page) {
  await page.getByRole('button', { name: '開始種瓜' }).click();
  await click(page, 'season:1');
  await click(page, 'variety:0');
}

async function scoreMiniGame(page) {
  await click(page, 'play');
  const skip = page.getByRole('button', { name: '跳過', exact: true });
  if (await skip.isVisible()) await skip.click();
  await expect(page.locator('#farmCanvas')).toBeVisible();
  // Stop the timer before delivering a deterministic score to the normal result handler.
  await page.evaluate(() => {
    StageMini.stop();
    StageTest.settleScore(100);
  });
}

async function finishWork(page, action) {
  await click(page, action);
  await scoreMiniGame(page);
  await click(page, 'afterFeedback');
}

async function fertilize(page) {
  const bag = await page.evaluate(() => {
    const { fertId, options } = StageTest.getState();
    return options.findIndex(option => StageTest.classify(fertId, option) === 'correct');
  });
  expect(bag).toBeGreaterThanOrEqual(0);
  await finishWork(page, `bag:${bag}`);
}

async function playToBoss(page, boss) {
  const actions = {
    '1-4': 'option:yes',
    'C-1': 'option:enemy',
    'C-2': 'option:prune',
    'C-3': 'option:yes',
    'C-5': 'ignore',
  };

  let current = await state(page);
  while (current.view === 'task' && Object.hasOwn(actions, current.task)) {
    const action = actions[current.task];
    if (action === 'ignore') {
      await click(page, action);
      await click(page, 'afterFeedback');
    } else {
      await finishWork(page, action);
    }
    current = await state(page);
  }

  expect(current).toMatchObject({ view: 'bossIntro', task: boss });
  await click(page, 'bossStart');
  await scoreMiniGame(page);
  // The outcome screen also advances on its own. Either path reaches the same result.
  await expect(page.locator('#app')).toHaveAttribute('data-screen', 'bossResult');
  await expect(page.locator('#app .score')).toHaveText('100 分');
  await click(page, 'afterBoss');
}

async function captureStage(page, number, testInfo) {
  await expect(page.getByRole('heading', { name: stageNames[number - 1] + '・完成' })).toBeVisible();
  const path = testInfo.outputPath(`stage-${number}.png`);
  await page.screenshot({ path, animations: 'disabled' });
  await testInfo.attach(`第 ${number} 關結算`, { path, contentType: 'image/png' });
}

browserTest('手機從首頁玩完三關，第二關小遊戲中途重新整理後接續', async ({ page }, testInfo) => {
  await page.goto('/index.html?debug=1');
  await expect(page.getByRole('heading', { name: '今天來種瓜' })).toBeVisible();
  await startGame(page);

  await test.step('第一關：幼苗期', async () => {
    await click(page, 'next');
    await fertilize(page);
    await finishWork(page, 'option:single');
    await playToBoss(page, 'B-1');
    await captureStage(page, 1, testInfo);
    await click(page, 'advance');
  });

  await test.step('第二關：抽藤期，重載後接續', async () => {
    await click(page, 'next');
    await expect(page.getByRole('heading', { name: '固定瓜藤' })).toBeVisible();
    await click(page, 'option:yes');
    await click(page, 'play');
    const before = await state(page);
    expect(before).toMatchObject({ stage: 1, task: '3-1', view: 'playing' });

    await page.reload();
    await expect(page.getByRole('heading', { name: '今天來種瓜' })).toBeVisible();
    await page.getByRole('button', { name: '繼續上次試玩' }).click();
    expect(await state(page)).toMatchObject({
      stage: before.stage,
      task: before.task,
      view: 'ready',
      spec: before.spec,
      stageResults: before.stageResults,
      log: before.log,
    });
    await expect(page.locator('#app .steps .current')).toHaveText('2 抽藤期');
    await scoreMiniGame(page);
    await click(page, 'afterFeedback');
    await finishWork(page, 'option:clean');
    await fertilize(page);
    await playToBoss(page, 'B-3');
    await captureStage(page, 2, testInfo);
    await click(page, 'advance');
  });

  await test.step('第三關：授粉期與試玩結算', async () => {
    await click(page, 'next');
    await click(page, 'option:hand');
    await click(page, 'afterFeedback');
    await finishWork(page, 'option:yes');
    await fertilize(page);
    await playToBoss(page, 'B-5');
    await captureStage(page, 3, testInfo);
    await click(page, 'advance');
    await expect(page.getByRole('heading', { name: '瓜坐住了！' })).toBeVisible();
    expect(await state(page)).toMatchObject({ stage: 2, view: 'end', fruit: true, fail: null });
    expect((await state(page)).stageResults.map(result => result.name)).toEqual(stageNames);
  });
});

for (const kind of ['非 JSON', '舊版本']) {
  browserTest(`localStorage 存檔為${kind}時仍可從首頁開始新遊戲`, async ({ page }) => {
    await page.goto('/index.html?debug=1');
    await startGame(page);
    await page.evaluate(kind => {
      const { saveKey } = StageData;
      const save = JSON.parse(localStorage.getItem(saveKey));
      const invalid = kind === '非 JSON' ? '{broken' : JSON.stringify({ ...save, version: 'stage-trial-0' });
      localStorage.setItem(saveKey, invalid);
    }, kind);

    await page.reload();
    await expect(page.getByRole('heading', { name: '今天來種瓜' })).toBeVisible();
    await expect(page.getByRole('button', { name: '繼續上次試玩' })).toHaveCount(0);
    await startGame(page);
    await expect(page.getByRole('heading', { name: '幼苗期' })).toBeVisible();
    expect(await page.evaluate(() => {
      const { saveKey, version } = StageData;
      const save = JSON.parse(localStorage.getItem(saveKey));
      return save.version === version && save.stage === 0 && save.view === 'period';
    })).toBe(true);
  });
}

browserTest('首次掃過與依序點選先示範，跳過或播完才開始，重新整理記得模式與靜音', async ({ page }, testInfo) => {
  await page.goto('/index.html?debug=1');
  await page.getByRole('button', { name: '關閉音效' }).click();
  await startGame(page);
  await click(page, 'next');
  await click(page, 'bag:0');
  await click(page, 'play');
  const demo = page.getByRole('region', { name: '操作示範' });
  const canvas = page.locator('#farmCanvas');
  async function capture(name) {
    await expect(demo).toBeVisible();
    await expect(canvas).toHaveCount(0);
    await expect(page.locator('#arcClock')).toHaveCount(0);
    await demo.scrollIntoViewIfNeeded();
    const file = testInfo.outputPath(name + '.png');
    await page.screenshot({ path: file });
    await testInfo.attach(name, { path: file, contentType: 'image/png' });
  }
  await capture('paint');
  await expect(canvas).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: '開啟音效' })).toBeVisible();
  await click(page, 'resume');
  await click(page, 'play');
  await expect(demo).toHaveCount(0);
  await expect(canvas).toBeVisible();
  await page.evaluate(() => { StageMini.stop(); StageTest.settleScore(100); });
  await click(page, 'afterFeedback');
  await click(page, 'option:single');
  await click(page, 'play');
  await capture('order');
  await page.getByRole('button', { name: '跳過', exact: true }).click();
  await expect(demo).toHaveCount(0);
  await expect(canvas).toBeVisible();
});
