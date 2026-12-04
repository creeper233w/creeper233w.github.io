/*
 * [INPUT]: 导入 docs/assets/js/weird-word.js 的 createSlotAnimator，并用全局桩替代浏览器 DOM 与 rAF
 * [OUTPUT]: 输出槽位滚轮动画的中断防护回归测试，验证新一轮触发后旧帧不再写回旧节点
 * [POS]: 动效中断逻辑的回归测试；确保连点或连按空格不会造成旧字符闪烁
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */

import assert from 'node:assert/strict';
import test from 'node:test';

var queuedFrames = [];
var nowValue = 0;

globalThis.window = {
  matchMedia: function () {
    return { matches: false };
  }
};
globalThis.document = {
  getElementById: function () {
    return null;
  }
};
globalThis.requestAnimationFrame = function (cb) {
  queuedFrames.push(cb);
  return queuedFrames.length;
};
globalThis.performance = {
  now: function () {
    return nowValue;
  }
};

var weirdWordModule = await import('../docs/assets/js/weird-word.js');

function makeGlyph(text, slot) {
  var classes = new Set();
  return {
    textContent: text,
    classList: {
      add: function (name) { classes.add(name); },
      remove: function (name) { classes.delete(name); },
      contains: function (name) { return classes.has(name); }
    },
    _slot: slot
  };
}

test('新一轮触发后旧动画帧立即停止写回旧节点', function () {
  assert.equal(typeof weirdWordModule.createSlotAnimator, 'function');
  queuedFrames = [];
  nowValue = 0;

  var animator = weirdWordModule.createSlotAnimator({
    reduceMotion: false,
    getChars: function () { return ['雷', '霆', '猪']; },
    getPhrases: function () { return ['猪咪']; }
  });

  var staleGlyph = makeGlyph('旧', 'A');
  animator.bumpGeneration();
  animator.animateCardSlots(
    [{ el: staleGlyph, part: { type: 'char', slot: 'A', text: '旧' }, repeated: false }],
    0
  );

  assert.equal(queuedFrames.length, 1);
  var staleFrame = queuedFrames.shift();

  // 第二轮立即打断（模拟快速连点「再抽一轮」或连按空格）
  var freshGlyph = makeGlyph('新', 'A');
  animator.bumpGeneration();
  animator.animateCardSlots(
    [{ el: freshGlyph, part: { type: 'char', slot: 'A', text: '新' }, repeated: false }],
    0
  );

  // 推进时间并执行旧帧回调：旧节点不得再被改写为滚轮字符或重新落锁
  staleGlyph.textContent = '不应改动';
  nowValue = 999;
  staleFrame(nowValue);
  assert.equal(staleGlyph.textContent, '不应改动');
  assert.equal(staleGlyph.classList.contains('is-locked-in'), false);
});

test('sanitizeConfig 将旧版默认词表无感迁移为破绷 32 字版，但保留用户自定义词库', async function () {
  var workshop = await import('../docs/assets/js/weird-word-workshop.js');
  var core = await import('../docs/assets/js/weird-word-core.js');

  var legacyDefaultChars = core.DEFAULT_CHARS.concat(['解']);
  var legacyDefaultPhrases = core.DEFAULT_PHRASES.map(function (p) {
    return p === '破绷' ? '破解' : p;
  });

  var migrated = workshop.sanitizeConfig({
    chars: legacyDefaultChars,
    phrases: legacyDefaultPhrases,
    templates: core.DEFAULT_CONFIG.templates,
    count: 4,
    phraseChance: 0.25,
    preventCluster: true
  });

  assert.deepEqual(migrated.chars, core.DEFAULT_CHARS);
  assert.deepEqual(migrated.phrases, core.DEFAULT_PHRASES);

  var custom = workshop.sanitizeConfig({
    chars: ['雷', '解', '自定义'],
    phrases: ['破解', '自造词'],
    templates: core.DEFAULT_CONFIG.templates,
    count: 4,
    phraseChance: 0.25,
    preventCluster: true
  });

  assert.deepEqual(custom.chars, ['雷', '解', '自定义']);
  assert.deepEqual(custom.phrases, ['破解', '自造词']);
});
