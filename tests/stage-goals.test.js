'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadGame() {
  const app = { dataset: {}, innerHTML: '' };
  const context = vm.createContext({
    URLSearchParams, location: { search: '?debug=1' },
    document: { getElementById: () => app, addEventListener() {} },
    localStorage: { getItem: () => null },
    StageArt: { actor: () => '', mount() {} }, clearTimeout
  });
  for (const file of ['gameData.js', 'game.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context);
  }
  return context;
}
const { StageTest: api, StageData: data } = loadGame();

test('幼苗期以實際葉片數和根系門檻判定，零項也有一星', () => {
  const goals = data.stages[0].goals;
  for (const [root, leaves, hp, achieved, stars] of [
    [59, 3, 1, 0, 1], [60, 3, 1, 1, 1], [60, 4, 1, 2, 2], [60, 4, 0, 3, 3]
  ]) {
    const result = api.scoreGoals(goals, { root, leaves, boss: { remaining: hp } });
    assert.equal(result.achieved, achieved);
    assert.equal(result.stars, stars);
  }
});

test('授粉期分開判定著果與擊敗頭目', () => {
  const result = api.scoreGoals(data.stages[2].goals, { root: 60, fruit: false, boss: { remaining: 0 } });
  assert.deepEqual(Array.from(result.met), [true, false, true]);
});

test('回顧依實際變化各取前兩項，病蟲下降有利，零影響不入榜', () => {
  const log = [{ root: 4 }, { pests: -8 }, { vigor: 2 }, { disease: 9 }, { root: -3 }, { virus: 1 }, { coins: 50 }]
    .map((changes, id) => ({ id, changes, impact: 999 }));
  const { good, bad } = api.reviewChoices(log, 25);
  assert.deepEqual(Array.from(good, x => x.id), [1, 0]);
  assert.deepEqual(Array.from(bad, x => x.id), [3, 4]);
});

test('每種難度逐關收緊，秒數和綠區疊加各自的品種倍率', () => {
  const rules = data.rules;
  for (const boss of [false, true]) {
    for (let difficulty = 1; difficulty <= 5; difficulty++) {
      let previous = { seconds: Infinity, green: Infinity };
      rules.stageDifficulty.forEach((factor, stage) => {
        const spec = api.miniSettings(stage, 0, difficulty, boss);
        assert.equal(spec.seconds, (boss ? rules.bossSeconds : rules.seconds) * factor * rules.difficultyTime[difficulty - 1]);
        assert.equal(spec.green, rules.seasonsGreen[0] * factor * rules.greenByDifficulty[difficulty - 1]);
        assert.ok(spec.seconds < previous.seconds && spec.green < previous.green);
        previous = spec;
      });
    }
  }
});
