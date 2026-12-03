const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const load = name => readFileSync(join(__dirname, '..', name), 'utf8');
const data = load('gameData.js');
const mini = load('mini.js');

function launch(key, parameters = {}) {
  let now = 1000;
  let nextFrame = 0;
  const frames = new Map();
  const events = new Map();
  const scores = [];
  const sounds = [];
  const labels = [];
  const context = {
    fillRect() {},
    fillText(text) { labels.push(text); },
  };
  const canvas = {
    clientWidth: 360, clientHeight: 320, clientLeft: 0, clientTop: 0,
    getContext: () => context,
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
    setPointerCapture() {},
    addEventListener: (type, callback) => events.set(type, callback),
  };
  const status = Object.fromEntries(['batchClock','batchScore','batchRound','batchMessage']
    .map(id => [id, { textContent: '' }]));
  const host = { innerHTML: '' };
  const sandbox = vm.createContext({
    document: { getElementById: id => id === 'farmCanvas' ? canvas : status[id] },
    Date: { now: () => now },
    requestAnimationFrame(callback) { frames.set(++nextFrame, callback); return nextFrame; },
    cancelAnimationFrame: id => frames.delete(id),
    clearInterval() {},
    StageSfx: {
      demos: { 'M-1': ['示範', [[50, 50]], 'drag'] },
      reset() {},
      countdown() {},
      feedback: (hit, miss) => sounds.push(hit ? 'hit' : miss ? 'miss' : ''),
      play: name => sounds.push(name),
    },
  });
  vm.runInContext(data, sandbox);
  vm.runInContext(mini, sandbox);
  sandbox.host = host;
  sandbox.scores = scores;
  const modes = { cut: 'fruitTip/cut', slice: 'prune/slice', scale: 'feed/scale' };
  sandbox.spec = { mode: modes[key] || 'job/job', job: modes[key] ? null : key,
    stage: 2, difficulty: 5, variant: 0, ...parameters };
  vm.runInContext('StageMini.start(host, spec, score => scores.push(score))', sandbox);

  function step(ms = 16) {
    now += ms;
    const pending = [...frames.values()];
    frames.clear();
    labels.length = 0;
    for (const callback of pending) callback();
  }
  function pointer(type, x, y, id = 1) {
    events.get(type)?.({ pointerId: id, button: 0, clientX: x, clientY: y });
  }
  return {
    labels, scores, sounds, status, step, pointer,
    swipe(x, y, endX, endY) {
      pointer('pointerdown', x, y);
      pointer('pointermove', endX, endY);
      pointer('pointerup', endX, endY);
    },
    tap(x, y) {
      pointer('pointerdown', x, y);
      pointer('pointerup', x, y);
    },
  };
}

const play = {
  cut(game, correct) {
    if (correct) game.swipe(154, 125, 154, 173);
    else game.swipe(30, 195, 64, 195);
    game.step();
    assert.match(game.status.batchMessage.textContent, correct ? /留下 2 片葉/ : /這株 0 分/);
    game.step(360);
    if (correct) game.swipe(118, 125, 118, 173);
    else game.swipe(295, 195, 334, 195);
    game.step(360);
  },
  'M-2'(game, correct) {
    for (let i = 0; i < 5; i++) {
      const market = i % 2 ? 245 : 100;
      const other = i % 2 ? 100 : 245;
      game.swipe(market, 122, correct ? 84 : 278, 250);
      if (i % 2 === 0 || !correct) game.swipe(other, 124, correct ? 278 : 84, 250);
      game.swipe(180, 195, 180, 100);
      if (i < 4) game.step();
    }
  },
  slice(game, correct) {
    for (let i = 0; i < 4; i++) {
      const y = 70 + i * 62;
      const x = i % 2 ? 163 : 197;
      if (correct) game.swipe(x, y - 20, x, y + 12);
      else game.swipe(165, y, 195, y);
      if (i < 3) game.step();
    }
    game.step(360);
  },
  scale(game, correct) {
    for (const scoops of [2, 3]) {
      if (correct) {
        game.tap(72, 189);
        for (let i = 0; i < scoops; i++) game.swipe(100, 265, 178, 113);
        game.tap(270, 265);
      }
      game.tap(288, 189);
      game.step(360);
    }
  },
  'M-6'(game, correct) {
    for (const matches of [true, false, true, false, false]) {
      game.swipe(180, 147, matches === correct ? 274 : 74, 158);
      game.step(360);
    }
  },
  'M-9'(game, correct) {
    for (const amounts of [[10], [100, 10, 1, 1, 1]]) {
      if (correct) {
        for (const amount of amounts) game.tap(39 + 57 * [1,5,10,20,50,100].indexOf(amount), 277);
      }
      game.swipe(180, 201, 180, 115);
      game.step(360);
    }
  },
};

for (const [key, operate] of Object.entries(play)) {
  for (const [scenario, correct] of [['全對', true], ['全錯', false], ['時間到', null]]) {
    test(key + ' ' + scenario, () => {
      const game = launch(key);
      if (correct === null) game.step(16000);
      else operate(game, correct);

      const expected = correct ? 100 : 0;
      assert.deepEqual(game.scores, [expected]);
      assert.equal(game.sounds.filter(name => name === 'finish').length, 1);
      if (correct !== null) assert.ok(game.sounds.includes(correct ? 'hit' : 'miss'));
      game.step(16000);
      game.swipe(175, 200, 175, 50);
      assert.deepEqual(game.scores, [expected]);
    });
  }
}

test('剪錯留葉數仍保留幼果與主蔓，局部得 20 分', () => {
  const game = launch('cut');
  game.swipe(110, 122, 110, 169);
  game.step();
  assert.match(game.status.batchMessage.textContent, /留下 1 片葉/);
  game.step(16000);
  assert.deepEqual(game.scores, [20]);
});

test('秤肥去皮得 15 分，淨重差一格扣 7 分', () => {
  const game = launch('scale');
  game.tap(72, 189);
  game.swipe(100, 265, 178, 113);
  game.swipe(100, 265, 178, 113);
  game.tap(288, 189);
  game.step(16000);
  assert.deepEqual(game.scores, [43]);
});

test('小黃瓜超時仍扣漏收老瓜，且未進下一段仍保留商品瓜分數', () => {
  const game = launch('M-2');
  for (let i = 0; i < 4; i++) {
    game.swipe(i % 2 ? 245 : 100, 122, 84, 250);
    if (i % 2 === 0) game.swipe(245, 124, 278, 250);
    game.swipe(180, 195, 180, 100);
  }
  game.swipe(100, 122, 84, 250);
  game.step(16000);
  assert.deepEqual(game.scores, [85]);
});

test('找零可退回面額，接受同額的不同組合，取消手勢不交付', () => {
  const game = launch('M-9');
  game.tap(153, 277);
  game.tap(153, 206);
  game.tap(96, 277);
  game.tap(96, 277);
  game.pointer('pointerdown', 180, 201);
  game.pointer('pointercancel', 180, 170);
  game.pointer('pointerup', 180, 115);
  game.step();
  assert.equal(game.status.batchRound.textContent, '1／2');
  game.swipe(180, 201, 180, 115);
  game.step(16000);
  assert.deepEqual(game.scores, [50]);
});
