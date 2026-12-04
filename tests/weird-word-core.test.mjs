/*
 * [INPUT]: 导入 docs/assets/js/weird-word-core.js
 * [OUTPUT]: 输出默认词库、输入解析、模板 DSL 词法与校验、有机穿插、批量防扎堆和兜底边界的 node:test 用例
 * [POS]: Weird Words 核心引擎的回归测试；不触碰 DOM 与 localStorage
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_CHARS,
  DEFAULT_CONFIG,
  DEFAULT_PHRASES,
  DEFAULT_TEMPLATES,
  extractCharsFromPhrases,
  generateBatch,
  generateWord,
  parseCharsInput,
  parsePhrasesInput,
  templateNeedsChars,
  tokenizeTemplate,
  validateTemplate
} from '../docs/assets/js/weird-word-core.js';

test('默认词库包含全部单字、常用组合拆出的单字和默认模板', function () {
  assert.equal(DEFAULT_CHARS.length, 32);
  assert.equal(new Set(DEFAULT_CHARS).size, 32);
  for (var extra of ['间', '老', '弟', '舒', '破']) {
    assert.ok(DEFAULT_CHARS.includes(extra), '缺少常用组合单字: ' + extra);
  }
  assert.equal(DEFAULT_CHARS.includes('解'), false);
  assert.equal(DEFAULT_PHRASES.length, 10);
  assert.ok(DEFAULT_PHRASES.includes('破绷'));
  assert.equal(DEFAULT_PHRASES.includes('破解'), false);
  assert.deepEqual(DEFAULT_TEMPLATES, ['AB', 'ABC', 'ABCCD', 'AB是个啥CD']);
  assert.equal(DEFAULT_CONFIG.count, 4);
  assert.equal(DEFAULT_CONFIG.phraseChance, 0.25);
  assert.equal(DEFAULT_CONFIG.preventCluster, true);
});

test('parseCharsInput 按 Unicode 码点切分并清理分隔符与重复项', function () {
  assert.deepEqual(
    parseCharsInput('雷, 霆、痞 绷\n雷😀；\t霆'),
    ['雷', '霆', '痞', '绷', '😀']
  );
});

test('parsePhrasesInput 按分隔符拆分整词并去重保序', function () {
  assert.deepEqual(
    parsePhrasesInput('猪咪, 阴间、猪咪\n老弟 闹麻；破解'),
    ['猪咪', '阴间', '老弟', '闹麻', '破解']
  );
});

test('extractCharsFromPhrases 提取全部不重复单字', function () {
  assert.deepEqual(extractCharsFromPhrases(['猪咪', '猪头']), ['猪', '咪', '头']);
});

test('tokenizeTemplate 正确识别单字槽位、{词} 槽位与字面量', function () {
  assert.deepEqual(tokenizeTemplate('AB是个啥CD'), [
    { type: 'char', slot: 'A' },
    { type: 'char', slot: 'B' },
    { type: 'literal', value: '是个啥' },
    { type: 'char', slot: 'C' },
    { type: 'char', slot: 'D' }
  ]);

  assert.deepEqual(tokenizeTemplate('{词}大王{abc}{'), [
    { type: 'phrase' },
    { type: 'literal', value: '大王{abc}{' }
  ]);

  assert.deepEqual(tokenizeTemplate('老*A*'), [
    { type: 'literal', value: '老' },
    { type: 'wildcard' },
    { type: 'char', slot: 'A' },
    { type: 'wildcard' }
  ]);
});

test('validateTemplate 校验空串、纯字面量、重复模板与合法模板', function () {
  assert.deepEqual(validateTemplate('   '), { ok: false, reason: 'empty' });
  assert.deepEqual(validateTemplate('哈哈哈'), { ok: false, reason: 'no-slot' });
  assert.deepEqual(validateTemplate('AB', ['AB']), { ok: false, reason: 'duplicate' });
  assert.deepEqual(validateTemplate(' AABB ', ['AB']), { ok: true, normalized: 'AABB' });
  assert.deepEqual(validateTemplate(' *** ', ['AB']), { ok: true, normalized: '***' });
  assert.equal(templateNeedsChars('{词}大王'), false);
  assert.equal(templateNeedsChars('{词}A'), true);
  assert.equal(templateNeedsChars('***'), true);
});

test('generateWord 保证同字母绑定相同且异字母优先不重复', function () {
  var result = generateWord({
    chars: DEFAULT_CHARS,
    phrases: DEFAULT_PHRASES,
    pattern: 'ABCCD',
    allowOrganicPhrase: false
  });

  assert.equal(result.ok, true);
  assert.equal(result.usedPhrase, false);
  assert.equal(result.parts.length, 5);
  assert.equal(result.parts[2].text, result.parts[3].text);
  assert.equal(result.parts[2].slot, 'C');
  assert.equal(result.parts[3].slot, 'C');
  var unique = new Set(result.parts.map(function (p) { return p.text; }));
  assert.equal(unique.size, 4);
});

test('单字池不足时允许复用单字而不报错', function () {
  var result = generateWord({
    chars: ['雷'],
    phrases: [],
    pattern: 'ABCCD',
    allowOrganicPhrase: false
  });

  assert.equal(result.ok, true);
  assert.equal(result.text, '雷雷雷雷雷');
});

test('重复绑定槽位 AA 不得被拆散替换为常用组合', function () {
  var result = generateWord({
    chars: ['雷', '霆'],
    phrases: ['猪咪'],
    pattern: 'AA',
    allowOrganicPhrase: true,
    phraseChance: 1,
    rng: function () { return 0; }
  });

  assert.equal(result.ok, true);
  assert.equal(result.usedPhrase, false);
  assert.equal(result.parts[0].text, result.parts[1].text);
});

test('相邻单次槽位 AB 命中概率时触发有机穿插', function () {
  var result = generateWord({
    chars: ['雷', '霆'],
    phrases: ['猪咪'],
    pattern: 'AB',
    allowOrganicPhrase: true,
    phraseChance: 1,
    rng: function () { return 0; }
  });

  assert.equal(result.ok, true);
  assert.equal(result.usedPhrase, true);
  assert.equal(result.text, '猪咪');
  assert.deepEqual(result.parts, [{ type: 'phrase', text: '猪咪' }]);
});

test('{词} 模板在常用组合为空时退化为两字拼接，单字池为空时纯 {词} 仍可生成', function () {
  var fallback = generateWord({
    chars: ['雷', '霆'],
    phrases: [],
    pattern: '{词}A',
    rng: function () { return 0; }
  });
  assert.equal(fallback.ok, true);
  assert.equal(fallback.parts[0].type, 'phrase');
  assert.equal(Array.from(fallback.parts[0].text).length, 2);

  var phraseOnly = generateWord({
    chars: [],
    phrases: ['猪咪'],
    pattern: '{词}'
  });
  assert.equal(phraseOnly.ok, true);
  assert.equal(phraseOnly.text, '猪咪');

  var emptyChars = generateWord({
    chars: [],
    phrases: ['猪咪'],
    pattern: 'AB'
  });
  assert.deepEqual(emptyChars, { ok: false, reason: 'no-chars' });
});

test('generateBatch 在防扎堆开启时限制半数以内有机穿插，n=1 时不封杀', function () {
  var batch4 = generateBatch({
    chars: DEFAULT_CHARS,
    phrases: DEFAULT_PHRASES,
    templates: ['AB'],
    count: 4,
    phraseChance: 1,
    preventCluster: true,
    rng: function () { return 0; }
  });
  assert.equal(batch4.ok, true);
  assert.equal(batch4.items.length, 4);
  var organicCount = batch4.items.filter(function (item) {
    return item.usedPhrase;
  }).length;
  assert.ok(organicCount <= 2, '4 个词中触发有机穿插不应超过 2 个，实际: ' + organicCount);

  var batch1 = generateBatch({
    chars: DEFAULT_CHARS,
    phrases: ['猪咪'],
    templates: ['AB'],
    count: 1,
    phraseChance: 1,
    preventCluster: true,
    rng: function () { return 0; }
  });
  assert.equal(batch1.ok, true);
  assert.equal(batch1.items[0].usedPhrase, true);
});

test('generateBatch 结合 lockedTexts 排重，并在空间不足时安全兜底', function () {
  var uniqueBatch = generateBatch({
    chars: ['雷', '霆'],
    phrases: ['猪咪', '阴间'],
    templates: ['{词}'],
    count: 1,
    phraseChance: 0,
    preventCluster: false,
    lockedTexts: ['猪咪']
  });
  assert.equal(uniqueBatch.ok, true);
  assert.equal(uniqueBatch.items[0].text, '阴间');

  var tightBatch = generateBatch({
    chars: ['雷'],
    phrases: [],
    templates: ['A'],
    count: 3,
    phraseChance: 0,
    preventCluster: true
  });
  assert.equal(tightBatch.ok, true);
  assert.equal(tightBatch.items.length, 3);
  assert.deepEqual(
    tightBatch.items.map(function (i) { return i.text; }),
    ['雷', '雷', '雷']
  );

  var doubleEmpty = generateBatch({
    chars: [],
    phrases: [],
    templates: ['{词}'],
    count: 2,
    phraseChance: 0,
    preventCluster: true
  });
  assert.deepEqual(doubleEmpty, { ok: false, reason: 'no-chars' });
});

test('通配符 * 各自独立随机选字，且相邻通配符或与单次槽位相邻时允许有机穿插', function () {
  var independent = generateWord({
    chars: ['雷', '霆'],
    phrases: [],
    pattern: '***',
    allowOrganicPhrase: false,
    rng: function () { return 0; }
  });
  assert.equal(independent.ok, true);
  assert.equal(independent.text, '雷雷雷');
  assert.equal(independent.parts.length, 3);
  assert.equal(independent.parts[0].slot, undefined);

  var organicWildcard = generateWord({
    chars: ['雷', '霆'],
    phrases: ['破绷'],
    pattern: '**',
    allowOrganicPhrase: true,
    phraseChance: 1,
    rng: function () { return 0; }
  });
  assert.equal(organicWildcard.ok, true);
  assert.equal(organicWildcard.usedPhrase, true);
  assert.equal(organicWildcard.text, '破绷');

  var mixedPair = generateWord({
    chars: ['雷', '霆'],
    phrases: ['破绷'],
    pattern: 'A*',
    allowOrganicPhrase: true,
    phraseChance: 1,
    rng: function () { return 0; }
  });
  assert.equal(mixedPair.ok, true);
  assert.equal(mixedPair.usedPhrase, true);
  assert.equal(mixedPair.text, '破绷');

  var emptyCharsWildcard = generateWord({
    chars: [],
    phrases: ['破绷'],
    pattern: '**'
  });
  assert.deepEqual(emptyCharsWildcard, { ok: false, reason: 'no-chars' });
});
