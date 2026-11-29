'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

require('../gameData.js');
const D = globalThis.StageData;
const R = D.rules;
const F = D.fertilizer;

test('StageData 頂層結構存在', () => {
  assert.ok(D && typeof D === 'object');
  for (const key of [
    'version', 'saveKey', 'rules', 'cultivars', 'brixByStar',
    'seasons', 'match', 'stages', 'work', 'skipped', 'fertilizer', 'bosses',
  ]) {
    assert.ok(key in D, `缺少 StageData.${key}`);
  }
});

test('stages 為三關且每關 Boss、固定工作與 cap 索引皆有效', () => {
  assert.equal(D.stages.length, 3, '三關試玩應剛好有 3 個階段');
  assert.deepEqual(
    D.stages.map((s) => s.name),
    ['幼苗期', '抽藤期', '授粉期']
  );

  for (const stage of D.stages) {
    assert.ok(stage.id && typeof stage.id === 'string');
    assert.ok(stage.boss in D.bosses, `關卡 ${stage.id} 的 Boss ${stage.boss} 不存在於 bosses`);
    assert.ok(Array.isArray(stage.fixed) && stage.fixed.length > 0, `關卡 ${stage.id} 應有固定工作`);
    for (const workId of stage.fixed) {
      assert.ok(workId in D.work, `關卡 ${stage.id} 的工作 ${workId} 不存在於 work`);
    }
    assert.ok(
      Number.isInteger(stage.cap) && stage.cap >= 0 && stage.cap < R.caps.length,
      `關卡 ${stage.id} 的 cap 索引 ${stage.cap} 超出 rules.caps 範圍`
    );
  }
});

test('rules 中的機率與比例數值（chance / rate / ratio）皆在 0～1 之間', () => {
  for (const [key, value] of Object.entries(R)) {
    if (/(Chance|Rate|Ratio)$/.test(key) && typeof value === 'number') {
      assert.ok(value >= 0 && value <= 1, `rules.${key}=${value} 應介於 0～1`);
    }
  }
  assert.ok(R.initialVigor > 0 && R.initialVigor <= 1, 'initialVigor 應介於 (0, 1]');
  assert.ok(R.setHalf > 0 && R.setHalf <= 1, 'setHalf 應介於 (0, 1]');

  assert.equal(R.tipBad.length, 3, 'tipBad 應有 3 項結果機率');
  for (const p of R.tipBad) {
    assert.ok(p >= 0 && p <= 1, `tipBad 元素 ${p} 應介於 0～1`);
  }
  const tipBadSum = R.tipBad.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(tipBadSum - 1) < 1e-9, `tipBad 總和應為 1，目前為 ${tipBadSum}`);
});

test('成對上下限與門檻大小關係正確', () => {
  assert.ok(R.bossMin < R.bossBase && R.bossBase < R.bossMax, '應滿足 bossMin < bossBase < bossMax');
  assert.ok(R.bossWin > 0 && R.bossWin < R.bossPerfect && R.bossPerfect <= 100, '應滿足 0 < bossWin < bossPerfect <= 100');

  assert.ok(R.leafSizeMin < R.leafSizeMax, '應滿足 leafSizeMin < leafSizeMax');
  assert.ok(
    R.leafSizeMin <= R.leafSizeInitial && R.leafSizeInitial <= R.leafSizeMax,
    'leafSizeInitial 應落在 [leafSizeMin, leafSizeMax]'
  );
  assert.ok(R.artSmallLeaf < R.artLargeLeaf, '應滿足 artSmallLeaf < artLargeLeaf');
  assert.ok(
    R.artSmallLeaf >= R.leafSizeMin && R.artLargeLeaf <= R.leafSizeMax,
    '大小葉顯示門檻應落在 [leafSizeMin, leafSizeMax]'
  );

  assert.ok(R.weakRatio < R.strongRatio, '應滿足 weakRatio < strongRatio');
  assert.ok(R.lowScore < R.goodScore && R.goodScore <= 100, '應滿足 lowScore < goodScore <= 100');
  assert.ok(R.low > 0 && R.low < R.rescueTo && R.rescueTo <= R.fieldMax, '應滿足 0 < low < rescueTo <= fieldMax');

  assert.equal(R.leafLimit.length, 2, 'leafLimit 應為 [單蔓上限, 雙蔓上限]');
  assert.ok(R.seedLeaves > 0 && R.seedLeaves < R.seedlingLeaves, '應滿足 0 < seedLeaves < seedlingLeaves');
  assert.ok(R.seedlingLeaves <= R.leafLimit[0] && R.leafLimit[0] < R.leafLimit[1], '單蔓上限應小於雙蔓上限且大於幼苗葉數');

  assert.ok(R.weedStart <= R.weedTrigger && R.weedTrigger <= R.weedMax, '應滿足 weedStart <= weedTrigger <= weedMax');
  assert.equal(R.artResultNodes.length, 2);
  assert.ok(R.artResultNodes[0] < R.artResultNodes[1], 'artResultNodes 下限應小於上限');

  assert.ok(F.nMin > 0 && F.nMin < F.nMax, 'fertilizer.nMin 應小於 nMax');
  assert.ok(F.classicRatio[0] < F.classicRatio[1], 'fertilizer.classicRatio 下限應小於上限');
  assert.ok(F.classicK[0] < F.classicK[1], 'fertilizer.classicK 下限應小於上限');
  assert.ok(F.randomP[0] < F.randomP[1], 'fertilizer.randomP 下限應小於上限');
  assert.ok(F.randomK[0] < F.randomK[1], 'fertilizer.randomK 下限應小於上限');
});

test('陣列型設定長度與遞增／遞減順序合理', () => {
  // caps：5 個倍率，嚴格遞增且最後為 1
  assert.equal(R.caps.length, 5);
  for (let i = 0; i < R.caps.length; i++) {
    assert.ok(R.caps[i] > 0 && R.caps[i] <= 1);
    if (i > 0) assert.ok(R.caps[i] > R.caps[i - 1], 'rules.caps 應嚴格遞增');
  }
  assert.equal(R.caps.at(-1), 1);

  // vigorByStar / brixByStar：索引 0～5 共 6 格，1～5 星嚴格遞增
  assert.equal(R.vigorByStar.length, 6);
  assert.equal(R.vigorByStar[0], 0);
  for (let i = 1; i < R.vigorByStar.length; i++) {
    assert.ok(R.vigorByStar[i] > R.vigorByStar[i - 1], 'rules.vigorByStar 應嚴格遞增');
  }
  assert.ok(R.vigorByStar.at(-1) <= 100);

  assert.equal(D.brixByStar.length, 6);
  assert.equal(D.brixByStar[0], 0);
  for (let i = 1; i < D.brixByStar.length; i++) {
    assert.ok(D.brixByStar[i] > D.brixByStar[i - 1], 'brixByStar 應嚴格遞增');
  }

  // scoreBands：門檻嚴格遞減至 0，數值變化不遞增
  assert.ok(R.scoreBands.length >= 2);
  assert.equal(R.scoreBands.at(-1)[0], 0, 'scoreBands 最後一組門檻應為 0');
  for (let i = 1; i < R.scoreBands.length; i++) {
    assert.ok(R.scoreBands[i][0] < R.scoreBands[i - 1][0], 'scoreBands 分數門檻應嚴格遞減');
    assert.ok(R.scoreBands[i][1] <= R.scoreBands[i - 1][1], 'scoreBands 數值變化應遞減或相等');
  }

  // setBands：門檻嚴格遞減至 0，著果率嚴格遞減且在 0～100
  assert.ok(R.setBands.length >= 2);
  assert.equal(R.setBands.at(-1)[0], 0, 'setBands 最後一組門檻應為 0');
  for (let i = 0; i < R.setBands.length; i++) {
    assert.ok(R.setBands[i][1] >= 0 && R.setBands[i][1] <= 100);
    if (i > 0) {
      assert.ok(R.setBands[i][0] < R.setBands[i - 1][0], 'setBands 分數門檻應嚴格遞減');
      assert.ok(R.setBands[i][1] < R.setBands[i - 1][1], 'setBands 著果率應嚴格遞減');
    }
  }

  // fertilizer.multipliers：門檻與倍率皆嚴格遞減
  assert.equal(F.multipliers.at(-1)[0], 0);
  for (let i = 1; i < F.multipliers.length; i++) {
    assert.ok(F.multipliers[i][0] < F.multipliers[i - 1][0], 'fertilizer.multipliers 分數門檻應嚴格遞減');
    assert.ok(F.multipliers[i][1] < F.multipliers[i - 1][1], 'fertilizer.multipliers 倍率應嚴格遞減');
  }

  // breakLoss：嚴格遞增且在 (0, 1)
  assert.ok(R.breakLoss.length >= 1);
  for (let i = 0; i < R.breakLoss.length; i++) {
    assert.ok(R.breakLoss[i] > 0 && R.breakLoss[i] < 1);
    if (i > 0) assert.ok(R.breakLoss[i] > R.breakLoss[i - 1], 'breakLoss 應嚴格遞增');
  }

  // 難度 1～5 陣列：長度為 5 且遞減
  for (const key of ['greenByDifficulty', 'difficultyTime']) {
    const arr = R[key];
    assert.equal(arr.length, 5, `rules.${key} 應對應難度 1～5（長度 5）`);
    for (let i = 0; i < arr.length; i++) {
      assert.ok(arr[i] > 0);
      if (i > 0) assert.ok(arr[i] < arr[i - 1], `rules.${key} 應隨難度提高而遞減`);
    }
  }

  // seasonsGreen 與季節數一致
  assert.equal(R.seasonsGreen.length, D.seasons.length);
  for (const g of R.seasonsGreen) {
    assert.ok(g > 0 && g < 1);
  }

  // pestPrices 長度為 3 且皆為正數
  assert.equal(R.pestPrices.length, 3);
  for (const price of R.pestPrices) {
    assert.ok(typeof price === 'number' && price > 0);
  }

  // weedForms 長度對應 weedMax，且所有表單玩法皆存在於 rules.targets
  assert.equal(R.weedForms.length, R.weedMax);
  for (const formsKey of ['vineForms', 'pruneForms', 'tipForms', 'weedForms']) {
    for (const form of R[formsKey]) {
      assert.ok(form in R.targets, `rules.${formsKey} 中的玩法 ${form} 缺少 targets 設定`);
    }
  }
});

test('cultivars、seasons 與 match 配對表欄位完整一致', () => {
  assert.ok(D.cultivars.length > 0);
  const cultivarNames = new Set();
  for (const [idx, c] of D.cultivars.entries()) {
    assert.equal(c.length, 5, `cultivars[${idx}] 應包含 5 個欄位（名稱＋4 項星數／難度）`);
    assert.equal(typeof c[0], 'string');
    assert.ok(c[0].trim().length > 0, `cultivars[${idx}] 名稱不可為空`);
    assert.ok(!cultivarNames.has(c[0]), `cultivars 出現重複品種名：${c[0]}`);
    cultivarNames.add(c[0]);
    for (let col = 1; col <= 4; col++) {
      assert.ok(
        Number.isInteger(c[col]) && c[col] >= 1 && c[col] <= 5,
        `cultivars[${idx}][${col}] (${c[0]}) 應為 1～5 整數，目前為 ${c[col]}`
      );
    }
  }

  assert.ok(D.seasons.length > 0);
  assert.ok(
    Number.isInteger(R.startSeason) && R.startSeason >= 0 && R.startSeason < D.seasons.length,
    'rules.startSeason 超出 seasons 範圍'
  );
  for (const [idx, season] of D.seasons.entries()) {
    assert.equal(season.length, 6, `seasons[${idx}] 應包含 6 個欄位`);
    assert.equal(typeof season[0], 'string');
    assert.ok(season[0].trim().length > 0);
    for (let col = 1; col <= 5; col++) {
      assert.ok(Number.isInteger(season[col]) && season[col] > 0, `seasons[${idx}][${col}] 應為正整數`);
    }
  }

  assert.equal(D.match.length, D.cultivars.length, 'match 列數應等於品種數');
  for (const [rowIdx, row] of D.match.entries()) {
    assert.equal(row.length, D.seasons.length, `match[${rowIdx}] 欄數應等於季節數`);
    for (const label of row) {
      assert.ok(label in R.fieldByMatch, `match 出現未定義於 fieldByMatch 的配對標籤：${label}`);
    }
  }
});

test('fertilizer 配方與 work / skipped 參照完整', () => {
  for (const workId of ['1-1', '3-3', '5-3']) {
    const fertId = D.work[workId]?.[1];
    assert.ok(fertId && fertId in F, `施肥工作 ${workId} 對應的 ${fertId} 不存在於 fertilizer`);
    const spec = F[fertId];
    assert.equal(spec.ratio.length, 2);
    assert.equal(spec.bounds.length, 2);
    for (let i = 0; i < 2; i++) {
      assert.ok(spec.bounds[i][0] < spec.ratio[i] && spec.ratio[i] < spec.bounds[i][1], `${fertId}.ratio[${i}] 應落在 bounds 範圍內`);
    }
    assert.ok(spec.mode && spec.title && spec.hint && spec.lesson);
  }

  for (const skipId of Object.keys(D.skipped)) {
    assert.ok(skipId in D.work, `skipped.${skipId} 不存在於 work`);
    assert.equal(D.skipped[skipId].length, 2);
  }
});
