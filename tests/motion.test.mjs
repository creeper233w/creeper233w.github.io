/*
 * [INPUT]: 导入 docs/assets/js/motion.js；用 window 与 IntersectionObserver 的全局桩替代浏览器环境
 * [OUTPUT]: 输出减少动效与缺少 IntersectionObserver 两种降级路径的用例
 * [POS]: 动效工具的回归测试；不触碰真实 DOM
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */

import assert from 'node:assert/strict';
import test from 'node:test';

globalThis.window = {
  matchMedia: function (query) {
    return { matches: query.indexOf('reduce') !== -1 };
  }
};
globalThis.IntersectionObserver = undefined;

var motion = await import('../docs/assets/js/motion.js');

test('减少动效时立即回调每个元素', function () {
  assert.equal(motion.prefersReducedMotion(), true);
  var seen = [];
  motion.observeReveal([{}, {}], function (el, index) {
    seen.push(index);
  });
  assert.deepEqual(seen, [0, 1]);
});

test('无 IntersectionObserver 时立即回调', function () {
  globalThis.window.matchMedia = function () {
    return { matches: false };
  };
  var seen = [];
  motion.observeReveal([{}], function (el, index) {
    seen.push(index);
  });
  assert.deepEqual(seen, [0]);
});

test('空列表不报错', function () {
  motion.observeReveal([], function () {});
  assert.ok(true);
});
