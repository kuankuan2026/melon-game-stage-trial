'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const gameDataCode = fs.readFileSync(path.join(ROOT, 'gameData.js'), 'utf8');
const currentVersion = vm.runInNewContext(gameDataCode + "\nStageData.version");
const gameCode = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');

function createStorage(initial = {}, { throwOnGet = false, throwOnSet = false } = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem(key) {
      if (throwOnGet) throw new Error('SecurityError: storage disabled');
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      if (throwOnSet) throw new Error('QuotaExceededError: storage full');
      store.set(key, String(value));
    },
    _dump() {
      return Object.fromEntries(store.entries());
    },
  };
}

function bootGame(storage) {
  const app = {
    innerHTML: '',
    dataset: {},
    querySelector() {
      return null;
    },
  };
  const debugEl = {
    innerHTML: '',
    querySelector() {
      return null;
    },
  };
  const timers = new Set();

  const sandbox = {
    console,
    Math,
    Date,
    JSON,
    Object,
    Array,
    Number,
    String,
    Boolean,
    Error,
    URLSearchParams,
    localStorage: storage,
    location: { search: '?debug=1' },
    document: {
      getElementById(id) {
        if (id === 'app') return app;
        if (id === 'debug') return debugEl;
        return null;
      },
      addEventListener() {},
    },
    StageArt: {
      actor: (name) => `<mock-actor:${name}>`,
      plant: () => '<mock-plant>',
      boss: (id) => `<mock-boss:${id}>`,
      mount() {},
    },
    StageMini: {
      stop() {},
      start() {},
      jobNames: {},
    },
    setTimeout(fn) {
      const id = Symbol('timer');
      timers.add(id);
      return id;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
  };
  sandbox.globalThis = sandbox;

  const ctx = vm.createContext(sandbox);
  vm.runInContext(gameDataCode, ctx, { filename: 'gameData.js' });
  vm.runInContext(gameCode, ctx, { filename: 'game.js' });

  return {
    D: ctx.StageData,
    api: ctx.StageTest,
    app,
    storage,
  };
}

test('localStorage 讀寫全面拋錯時，載入與開始新局都不會當掉', () => {
  const storage = createStorage({}, { throwOnGet: true, throwOnSet: true });
  const { api, app } = bootGame(storage);

  assert.equal(api.restore(), null);
  assert.match(app.innerHTML, /開始種瓜/);
  assert.doesNotMatch(app.innerHTML, /繼續上次試玩/);

  assert.doesNotThrow(() => api.begin());
  const state = api.getState();
  assert.equal(state.stage, 0);
  assert.equal(state.view, 'period');
});

test('localStorage 存了壞掉的 JSON 字串時，restore 回傳 null 且首頁正常顯示', () => {
  const brokenValues = ['{broken json', '', 'undefined', 'NaN', '}{'];
  for (const raw of brokenValues) {
    const storage = createStorage({
      'zhirisheng.stage-trial.v1': raw,
      'zhirisheng.stage-trial.v1.seen': raw,
    });
    const { api, app } = bootGame(storage);
    assert.equal(api.restore(), null, `壞 JSON (${raw}) 應回傳 null`);
    assert.match(app.innerHTML, /開始種瓜/);
    assert.doesNotMatch(app.innerHTML, /繼續上次試玩/);
  }
});

test('localStorage 存了非物件或空物件（null / 數字 / 字串 / 陣列 / {}）時不當掉', () => {
  for (const raw of ['null', '123', '"hello"', '[]', '{}', 'true']) {
    const storage = createStorage({ 'zhirisheng.stage-trial.v1': raw });
    const { api, app } = bootGame(storage);
    assert.equal(api.restore(), null, `格式錯誤存檔 (${raw}) 應回傳 null`);
    assert.doesNotMatch(app.innerHTML, /繼續上次試玩/);
  }
});

test('localStorage 存了舊版 version 存檔時，安全忽略並回傳 null', () => {
  const oldSave = JSON.stringify({
    version: 'stage-trial-0',
    stage: 1,
    leaves: 5,
    vigor: 30,
  });
  const storage = createStorage({ 'zhirisheng.stage-trial.v1': oldSave });
  const { api, app } = bootGame(storage);

  assert.equal(api.restore(), null);
  assert.doesNotMatch(app.innerHTML, /繼續上次試玩/);
});

test('同版本缺少 leafSize 的舊結構存檔可正常遷移並清除過時欄位', () => {
  const legacySave = {
    version: currentVersion,
    stage: 0,
    season: 1,
    cultivar: 0,
    training: 'single',
    leaves: 4,
    vigor: 24,
    cap: 35,
    root: 60,
    stagePlant: { leaves: 1 },
    stageStart: { leaves: 1 },
    taskBefore: { leaves: 2 },
    result: { changes: { leaves: 1 } },
    stageResults: [{ name: '幼苗期', changes: { leaves: 3 } }],
    log: [{ id: '1-2', changes: { leaves: 1 } }],
    extraLeaves: 2,
    rescueDeclined: true,
    view: 'period',
  };
  const storage = createStorage({
    'zhirisheng.stage-trial.v1': JSON.stringify(legacySave),
  });
  const { D, api, app } = bootGame(storage);

  const restored = api.restore();
  assert.ok(restored);
  assert.equal(restored.leafSize, D.rules.leafSizeInitial);
  assert.equal(restored.stagePlant.leafSize, D.rules.leafSizeInitial);
  assert.equal('extraLeaves' in restored, false);
  assert.equal('rescueDeclined' in restored, false);
  // 單蔓 leafLimit=25, fieldMax=100 => factor = 4，原 leaves=1 應轉為 4
  assert.equal(restored.stageStart.leaves, 4);
  assert.equal(restored.log[0].changes.leaves, 4);
  assert.match(app.innerHTML, /繼續上次試玩/);
});

test('正常開局存檔後可透過 resume 讀回，且 playing 狀態會退回 ready', () => {
  const storage = createStorage();
  const first = bootGame(storage);
  first.api.begin();

  const savedRaw = storage.getItem(first.D.saveKey);
  assert.ok(savedRaw, 'begin() 後應寫入 localStorage');

  // 模擬玩家在小遊戲進行中（view === "playing"）關掉分頁
  const savedObj = JSON.parse(savedRaw);
  savedObj.view = 'playing';
  savedObj.spec = { mode: 'seed/order', title: '定植', hint: '依編號把苗放進穴位。' };
  storage.setItem(first.D.saveKey, JSON.stringify(savedObj));

  const second = bootGame(storage);
  assert.match(second.app.innerHTML, /繼續上次試玩/);
  second.api.action('resume');
  assert.equal(second.api.getState().view, 'ready');
});

test('同版本但缺少或損壞 stageResults／log 的殘缺存檔會安全回傳 null，不拋出錯誤', () => {
  const brokenSaves = [
    { version: currentVersion },
    { version: currentVersion, stage: 0, season: 1, cultivar: 0, view: 'period' },
    { version: currentVersion, stage: 0, season: 1, cultivar: 0, view: 'period', stageResults: null, log: [] },
    { version: currentVersion, stage: 0, season: 1, cultivar: 0, view: 'period', stageResults: [], log: 'not-array' },
    { version: currentVersion, stage: 99, season: 1, cultivar: 0, view: 'period', stageResults: [], log: [] },
  ];
  for (const obj of brokenSaves) {
    const storage = createStorage({ 'zhirisheng.stage-trial.v1': JSON.stringify(obj) });
    const { api, app } = bootGame(storage);
    assert.equal(api.restore(), null, `殘缺存檔 ${JSON.stringify(obj)} 應回傳 null`);
    assert.doesNotMatch(app.innerHTML, /繼續上次試玩/);
  }
});

test('主存檔有效但 checkpoint 殘缺時，會清除壞掉的 checkpoint 而不當掉', () => {
  const saveWithBadCheckpoint = {
    version: currentVersion,
    stage: 0,
    season: 1,
    cultivar: 0,
    training: 'single',
    leaves: 4,
    vigor: 24,
    cap: 35,
    root: 60,
    stageResults: [],
    log: [],
    view: 'period',
    checkpoint: { version: currentVersion },
  };
  const storage = createStorage({ 'zhirisheng.stage-trial.v1': JSON.stringify(saveWithBadCheckpoint) });
  const { api } = bootGame(storage);
  const restored = api.restore();
  assert.ok(restored);
  assert.equal(restored.checkpoint, null);
});
