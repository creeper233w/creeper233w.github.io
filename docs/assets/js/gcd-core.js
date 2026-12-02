/*
 * [INPUT]: 读取两个非负整数字符串，或 JavaScript 安全整数
 * [OUTPUT]: 输出 parseInput、gcd、computeGcdLcm 和 formatNumber
 * [POS]: Gcd & Lcm 页面的纯计算核心；只做算术，不访问 DOM
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */

var MAX_FACTOR_TRACE = 1000000000000;
var numberFormatter = new Intl.NumberFormat('zh-CN');

export function parseInput(raw) {
  var normalized = String(raw == null ? '' : raw)
    .trim()
    .replace(/[０-９]/g, function (character) {
      return String.fromCharCode(character.charCodeAt(0) - 65248);
    });

  if (normalized === '') {
    return { ok: false, reason: 'empty' };
  }

  if (!/^\d+$/.test(normalized)) {
    return { ok: false, reason: 'digits' };
  }

  var value = Number(normalized);
  if (!Number.isSafeInteger(value)) {
    return { ok: false, reason: 'range' };
  }

  return { ok: true, value: value };
}

export function gcd(a, b) {
  var left = Math.abs(a);
  var right = Math.abs(b);

  while (right !== 0) {
    var remainder = left % right;
    left = right;
    right = remainder;
  }

  return left;
}

export function computeGcdLcm(a, b) {
  if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || a < 0 || b < 0) {
    return { ok: false, reason: 'range' };
  }

  if (a === 0 && b === 0) {
    return { ok: true, gcd: 0, lcm: 0, kind: 'both-zero', steps: [], restA: 0, restB: 0 };
  }

  if (a === 0 || b === 0) {
    return {
      ok: true,
      gcd: a === 0 ? b : a,
      lcm: 0,
      kind: 'zero',
      steps: [],
      restA: a,
      restB: b
    };
  }

  var divisor = gcd(a, b);
  var multiple = (a / divisor) * b;

  if (!Number.isSafeInteger(multiple)) {
    return { ok: false, reason: 'overflow' };
  }

  if (divisor > MAX_FACTOR_TRACE) {
    return {
      ok: true,
      gcd: divisor,
      lcm: multiple,
      kind: 'large',
      steps: [],
      restA: a,
      restB: b
    };
  }

  var trace = factorSteps(a, b, divisor);
  return {
    ok: true,
    gcd: divisor,
    lcm: multiple,
    kind: divisor === 1 ? 'coprime' : 'normal',
    steps: trace.steps,
    restA: trace.restA,
    restB: trace.restB
  };
}

export function formatNumber(value) {
  return numberFormatter.format(value);
}

function factorSteps(a, b, divisor) {
  var steps = [];
  var left = a;
  var right = b;
  var remaining = divisor;

  for (var factor = 2; factor * factor <= remaining; factor += 1) {
    while (remaining % factor === 0) {
      steps.push({ factor: factor, a: left, b: right });
      left /= factor;
      right /= factor;
      remaining /= factor;
    }
  }

  if (remaining > 1) {
    steps.push({ factor: remaining, a: left, b: right });
    left /= remaining;
    right /= remaining;
  }

  return { steps: steps, restA: left, restB: right };
}
