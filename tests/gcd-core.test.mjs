/*
 * [INPUT]: 导入 docs/assets/js/gcd-core.js
 * [OUTPUT]: 输出解析、GCD、LCM、零值处理和步骤轨迹的 node:test 用例
 * [POS]: 计算核心的回归测试；不导入 DOM 适配器
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { computeGcdLcm, gcd, parseInput } from '../docs/assets/js/gcd-core.js';

function referenceGcd(a, b) {
  let left = a;
  let right = b;
  while (right !== 0) {
    const remainder = left % right;
    left = right;
    right = remainder;
  }
  return left;
}

test('parses plain and full-width digits', () => {
  assert.deepEqual(parseInput('12'), { ok: true, value: 12 });
  assert.deepEqual(parseInput(' １２ '), { ok: true, value: 12 });
});

test('rejects empty, punctuated, negative and unsafe input', () => {
  assert.equal(parseInput('').reason, 'empty');
  assert.equal(parseInput('1,000').reason, 'digits');
  assert.equal(parseInput('-1').reason, 'digits');
  assert.equal(parseInput('9007199254740992').reason, 'range');
});

test('computes the worked example and its trace', () => {
  const result = computeGcdLcm(12, 18);
  assert.equal(result.ok, true);
  assert.equal(result.gcd, 6);
  assert.equal(result.lcm, 36);
  assert.equal(result.kind, 'normal');
  assert.deepEqual(result.steps.map((step) => step.factor), [2, 3]);
  assert.equal(result.restA, 2);
  assert.equal(result.restB, 3);
});

test('handles zero on both sides and one side', () => {
  assert.deepEqual(computeGcdLcm(0, 0), {
    ok: true,
    gcd: 0,
    lcm: 0,
    kind: 'both-zero',
    steps: [],
    restA: 0,
    restB: 0
  });

  const leftZero = computeGcdLcm(0, 5);
  assert.equal(leftZero.gcd, 5);
  assert.equal(leftZero.lcm, 0);
  assert.equal(leftZero.kind, 'zero');

  const rightZero = computeGcdLcm(5, 0);
  assert.equal(rightZero.gcd, 5);
  assert.equal(rightZero.lcm, 0);
});

test('marks coprime pairs and repeated factors', () => {
  const coprime = computeGcdLcm(17, 19);
  assert.equal(coprime.kind, 'coprime');
  assert.equal(coprime.gcd, 1);
  assert.equal(coprime.lcm, 323);
  assert.deepEqual(coprime.steps, []);

  const repeated = computeGcdLcm(4, 8);
  assert.equal(repeated.gcd, 4);
  assert.deepEqual(repeated.steps.map((step) => step.factor), [2, 2]);
  assert.equal(repeated.restA, 1);
  assert.equal(repeated.restB, 2);
});

test('reports an overflow when the LCM leaves the safe integer range', () => {
  const result = computeGcdLcm(Number.MAX_SAFE_INTEGER, 2);
  assert.deepEqual(result, { ok: false, reason: 'overflow' });
});

test('matches a reference GCD and LCM across small pairs', () => {
  for (let a = 0; a <= 60; a += 1) {
    for (let b = 0; b <= 60; b += 1) {
      const result = computeGcdLcm(a, b);
      assert.equal(result.ok, true);
      assert.equal(result.gcd, referenceGcd(a, b));
      assert.equal(result.lcm, a === 0 || b === 0 ? 0 : (a / referenceGcd(a, b)) * b);
    }
  }
});

test('the step trace divides the original pair down to the coprime rest', () => {
  for (let a = 1; a <= 60; a += 1) {
    for (let b = 1; b <= 60; b += 1) {
      const result = computeGcdLcm(a, b);
      const product = result.steps.reduce((value, step) => value * step.factor, 1);
      assert.equal(product, result.gcd);
      assert.equal(result.restA * result.gcd, a);
      assert.equal(result.restB * result.gcd, b);
      assert.equal(referenceGcd(result.restA, result.restB), 1);
    }
  }
});
