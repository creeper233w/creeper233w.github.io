/*
 * [INPUT]: 读取词库单字数组、常用组合数组、模板字符串及生成参数
 * [OUTPUT]: 输出默认配置常量、输入解析函数、DSL 词法校验、单词生成与批量排重核心
 * [POS]: Weird Words 实验的纯核心模块；只做拼词计算，不访问 DOM 与 localStorage
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */

var BASE_CHARS = [
  '雷', '霆', '痞', '绷', '乐', '咪', '塞', '蛋', '猪',
  '炸', '阴', '爆', '刚', '球', '大', '骚', '裂', '爽',
  '狂', '蒸', '尿', '猖', '闹', '麻', '鬼', '飞', '嫩'
];

export var DEFAULT_PHRASES = [
  '猪咪', '阴间', '骚刚', '雷霆', '老弟',
  '闹麻', '舒嫩', '炸绷', '炸刚', '破绷'
];

export var DEFAULT_CHARS = dedupe(
  BASE_CHARS.concat(extractCharsFromPhrases(DEFAULT_PHRASES))
);

export var DEFAULT_TEMPLATES = ['AB', 'ABC', 'ABCCD', 'AB是个啥CD'];

export var DEFAULT_CONFIG = {
  chars: DEFAULT_CHARS.slice(),
  phrases: DEFAULT_PHRASES.slice(),
  templates: DEFAULT_TEMPLATES.map(function (pattern) {
    return { pattern: pattern, enabled: true };
  }),
  count: 4,
  phraseChance: 0.25,
  preventCluster: true
};

var PHRASE_TOKEN = '{词}';
var MAX_DEDUPE_ATTEMPTS = 40;

function dedupe(items) {
  var seen = new Set();
  var result = [];
  for (var i = 0; i < items.length; i += 1) {
    var item = items[i];
    if (!seen.has(item)) {
      seen.add(item);
      result.push(item);
    }
  }
  return result;
}

export function extractCharsFromPhrases(phrases) {
  if (!Array.isArray(phrases)) {
    return [];
  }
  var chars = [];
  for (var i = 0; i < phrases.length; i += 1) {
    var units = Array.from(String(phrases[i] == null ? '' : phrases[i]).trim());
    for (var j = 0; j < units.length; j += 1) {
      if (!/[\s,，、;；]/.test(units[j])) {
        chars.push(units[j]);
      }
    }
  }
  return dedupe(chars);
}

export function parseCharsInput(raw) {
  var text = String(raw == null ? '' : raw);
  var stripped = text.replace(/[\s,，、;；]+/g, '');
  return dedupe(Array.from(stripped));
}

export function parsePhrasesInput(raw) {
  var text = String(raw == null ? '' : raw);
  var chunks = text
    .split(/[\s,，、;；]+/)
    .map(function (item) {
      return item.trim();
    })
    .filter(Boolean);
  return dedupe(chunks);
}

export function tokenizeTemplate(pattern) {
  var source = String(pattern == null ? '' : pattern);
  var tokens = [];
  var literalBuffer = '';
  var index = 0;

  function flushLiteral() {
    if (literalBuffer !== '') {
      tokens.push({ type: 'literal', value: literalBuffer });
      literalBuffer = '';
    }
  }

  while (index < source.length) {
    if (source.startsWith(PHRASE_TOKEN, index)) {
      flushLiteral();
      tokens.push({ type: 'phrase' });
      index += PHRASE_TOKEN.length;
      continue;
    }

    var ch = source[index];
    if (ch === '*') {
      flushLiteral();
      tokens.push({ type: 'wildcard' });
      index += 1;
      continue;
    }

    if (ch >= 'A' && ch <= 'Z') {
      flushLiteral();
      tokens.push({ type: 'char', slot: ch });
      index += 1;
      continue;
    }

    literalBuffer += ch;
    index += 1;
  }

  flushLiteral();
  return tokens;
}

export function validateTemplate(pattern, existingPatterns) {
  var normalized = String(pattern == null ? '' : pattern).trim();
  if (normalized === '') {
    return { ok: false, reason: 'empty' };
  }

  var tokens = tokenizeTemplate(normalized);
  var hasSlot = tokens.some(function (token) {
    return token.type === 'char' || token.type === 'wildcard' || token.type === 'phrase';
  });
  if (!hasSlot) {
    return { ok: false, reason: 'no-slot' };
  }

  if (Array.isArray(existingPatterns) && existingPatterns.indexOf(normalized) !== -1) {
    return { ok: false, reason: 'duplicate' };
  }

  return { ok: true, normalized: normalized };
}

export function templateNeedsChars(pattern, hasPhrases) {
  var tokens = tokenizeTemplate(pattern);
  var phraseEmpty = hasPhrases === false;
  return tokens.some(function (token) {
    return token.type === 'char' || token.type === 'wildcard' || (phraseEmpty && token.type === 'phrase');
  });
}

function pickRandom(list, rng) {
  var index = Math.floor(rng() * list.length);
  if (index >= list.length) {
    index = list.length - 1;
  }
  return list[index];
}

function shuffleCopy(list, rng) {
  var copy = list.slice();
  for (var i = copy.length - 1; i > 0; i -= 1) {
    var j = Math.floor(rng() * (i + 1));
    var tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function pickFallbackPhrase(chars, rng) {
  if (chars.length === 0) {
    return '';
  }
  if (chars.length === 1) {
    return chars[0] + chars[0];
  }
  var firstIndex = Math.floor(rng() * chars.length);
  var secondIndex = Math.floor(rng() * (chars.length - 1));
  if (secondIndex >= firstIndex) {
    secondIndex += 1;
  }
  return chars[firstIndex] + chars[secondIndex];
}

function isIndependentCharSlot(token, counts) {
  if (token.type === 'wildcard') {
    return true;
  }
  return token.type === 'char' && counts[token.slot] === 1;
}

function findOrganicPairs(tokens) {
  var hasExplicitPhrase = false;
  var counts = Object.create(null);

  for (var i = 0; i < tokens.length; i += 1) {
    var token = tokens[i];
    if (token.type === 'phrase') {
      hasExplicitPhrase = true;
    } else if (token.type === 'char') {
      counts[token.slot] = (counts[token.slot] || 0) + 1;
    }
  }

  if (hasExplicitPhrase) {
    return [];
  }

  var pairs = [];
  for (var idx = 0; idx < tokens.length - 1; idx += 1) {
    if (isIndependentCharSlot(tokens[idx], counts) && isIndependentCharSlot(tokens[idx + 1], counts)) {
      pairs.push(idx);
    }
  }
  return pairs;
}

export function generateWord(config) {
  var opts = config || {};
  var chars = Array.isArray(opts.chars) ? opts.chars : [];
  var phrases = Array.isArray(opts.phrases) ? opts.phrases : [];
  var pattern = String(opts.pattern == null ? '' : opts.pattern).trim();
  var rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
  var allowOrganic = opts.allowOrganicPhrase !== false;
  var phraseChance = typeof opts.phraseChance === 'number' ? opts.phraseChance : 0.25;

  var check = validateTemplate(pattern);
  if (!check.ok) {
    return { ok: false, reason: 'invalid-template' };
  }

  var tokens = tokenizeTemplate(check.normalized);
  var rawNeedsChar = tokens.some(function (token) {
    return token.type === 'char' || token.type === 'wildcard' || (token.type === 'phrase' && phrases.length === 0);
  });

  if (rawNeedsChar && chars.length === 0) {
    return { ok: false, reason: 'no-chars' };
  }

  var organicPairs = findOrganicPairs(tokens);
  var mergeIndex = -1;

  if (allowOrganic && phrases.length > 0 && organicPairs.length > 0 && rng() < phraseChance) {
    mergeIndex = pickRandom(organicPairs, rng);
  }

  var workingTokens = [];
  for (var i = 0; i < tokens.length; i += 1) {
    if (i === mergeIndex) {
      workingTokens.push({ type: 'phrase', organic: true });
      i += 1;
    } else {
      workingTokens.push(tokens[i]);
    }
  }

  var slotMap = Object.create(null);
  var shuffled = shuffleCopy(chars, rng);
  var cursor = 0;

  for (var k = 0; k < workingTokens.length; k += 1) {
    var current = workingTokens[k];
    if (current.type === 'char' && !Object.prototype.hasOwnProperty.call(slotMap, current.slot)) {
      if (cursor < shuffled.length) {
        slotMap[current.slot] = shuffled[cursor];
        cursor += 1;
      } else {
        slotMap[current.slot] = pickRandom(chars, rng);
      }
    }
  }

  var usedPhrase = false;
  var parts = workingTokens.map(function (token) {
    if (token.type === 'char') {
      return { type: 'char', slot: token.slot, text: slotMap[token.slot] };
    }
    if (token.type === 'wildcard') {
      return { type: 'wildcard', text: pickRandom(chars, rng) };
    }
    if (token.type === 'phrase') {
      var phraseText = phrases.length > 0 ? pickRandom(phrases, rng) : pickFallbackPhrase(chars, rng);
      if (phrases.length > 0) {
        usedPhrase = true;
      }
      return { type: 'phrase', text: phraseText };
    }
    return { type: 'literal', text: token.value };
  });

  var text = parts.map(function (part) {
    return part.text;
  }).join('');

  return {
    ok: true,
    text: text,
    template: check.normalized,
    usedPhrase: usedPhrase,
    parts: parts
  };
}

export function generateBatch(options) {
  var opts = options || {};
  var chars = Array.isArray(opts.chars) ? opts.chars : [];
  var phrases = Array.isArray(opts.phrases) ? opts.phrases : [];
  var rawTemplates = Array.isArray(opts.templates) ? opts.templates : [];
  var count = Math.max(1, Math.floor(Number(opts.count) || 1));
  var phraseChance = typeof opts.phraseChance === 'number' ? opts.phraseChance : 0.25;
  var preventCluster = opts.preventCluster !== false;
  var rng = typeof opts.rng === 'function' ? opts.rng : Math.random;

  var templates = rawTemplates.filter(function (pattern) {
    return validateTemplate(pattern).ok;
  });

  if (templates.length === 0) {
    return { ok: false, reason: 'no-templates' };
  }

  var usableTemplates = templates.filter(function (pattern) {
    if (chars.length > 0) {
      return true;
    }
    return !templateNeedsChars(pattern, phrases.length > 0);
  });

  if (usableTemplates.length === 0) {
    return { ok: false, reason: 'no-chars' };
  }

  var organicBudget = preventCluster ? (count <= 1 ? count : Math.floor(count / 2)) : count;
  var organicUsed = 0;
  var seen = new Set(Array.isArray(opts.lockedTexts) ? opts.lockedTexts : []);
  var items = [];

  for (var index = 0; index < count; index += 1) {
    var chosen = null;

    for (var attempt = 0; attempt < MAX_DEDUPE_ATTEMPTS; attempt += 1) {
      var pattern = pickRandom(usableTemplates, rng);
      var tokens = tokenizeTemplate(pattern);
      var hasExplicitPhrase = tokens.some(function (token) {
        return token.type === 'phrase';
      });
      var canOrganic = !hasExplicitPhrase && organicUsed < organicBudget;

      var candidate = generateWord({
        chars: chars,
        phrases: phrases,
        pattern: pattern,
        allowOrganicPhrase: canOrganic,
        phraseChance: phraseChance,
        rng: rng
      });

      if (!candidate.ok) {
        continue;
      }

      if (!seen.has(candidate.text) || attempt === MAX_DEDUPE_ATTEMPTS - 1) {
        chosen = candidate;
        if (!hasExplicitPhrase && candidate.usedPhrase) {
          organicUsed += 1;
        }
        seen.add(candidate.text);
        break;
      }
    }

    if (chosen) {
      items.push(chosen);
    }
  }

  return { ok: true, items: items };
}
