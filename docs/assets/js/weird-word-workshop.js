/*
 * [INPUT]: 读取词库、模板与自定义配置对象，或页面传入的 DOM 辅助参数
 * [OUTPUT]: 导出 createSlotAnimator、loadConfig、saveConfig、bindWorkshopController，供 weird-word.js 调度
 * [POS]: Weird Words 的工坊与动画子模块；控制单文件体量并把槽位滚轮中断与工坊状态剥离出来
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */

import {
  DEFAULT_CHARS,
  DEFAULT_CONFIG,
  DEFAULT_PHRASES,
  extractCharsFromPhrases,
  parseCharsInput,
  parsePhrasesInput,
  tokenizeTemplate,
  validateTemplate
} from './weird-word-core.js';

export var STORAGE_KEY = 'weird-word-config-v1';
export var MAX_COUNT = 24;

var ROLL_FRAME_MS = 45;
var LOCK_BASE_MS = 220;
var LOCK_SLOT_STAGGER_MS = 65;
var LOCK_CARD_STAGGER_MS = 45;

export function cloneDefaultConfig() {
  return {
    chars: DEFAULT_CONFIG.chars.slice(),
    phrases: DEFAULT_CONFIG.phrases.slice(),
    templates: DEFAULT_CONFIG.templates.map(function (item) {
      return { pattern: item.pattern, enabled: item.enabled };
    }),
    count: DEFAULT_CONFIG.count,
    phraseChance: DEFAULT_CONFIG.phraseChance,
    preventCluster: DEFAULT_CONFIG.preventCluster
  };
}

export function clampCount(raw) {
  var value = Math.floor(Number(raw));
  if (!Number.isFinite(value) || value < 1) {
    return 1;
  }
  return Math.min(MAX_COUNT, value);
}

function dedupeStrings(items) {
  var seen = new Set();
  var result = [];
  for (var i = 0; i < items.length; i += 1) {
    var value = String(items[i] == null ? '' : items[i]).trim();
    if (value && !seen.has(value)) {
      seen.add(value);
      result.push(value);
    }
  }
  return result;
}

function arraysEqual(left, right) {
  if (!Array.isArray(left) || left.length !== right.length) {
    return false;
  }
  for (var i = 0; i < left.length; i += 1) {
    if (left[i] !== right[i]) {
      return false;
    }
  }
  return true;
}

var LEGACY_DEFAULT_CHARS = DEFAULT_CHARS.concat(['解']);
var LEGACY_DEFAULT_PHRASES = DEFAULT_PHRASES.map(function (phrase) {
  return phrase === '破绷' ? '破解' : phrase;
});

export function sanitizeConfig(raw) {
  var fallback = cloneDefaultConfig();
  if (!raw || typeof raw !== 'object') {
    return fallback;
  }

  var chars = Array.isArray(raw.chars) ? dedupeStrings(raw.chars) : fallback.chars;
  var phrases = Array.isArray(raw.phrases) ? dedupeStrings(raw.phrases) : fallback.phrases;

  if (arraysEqual(chars, LEGACY_DEFAULT_CHARS)) {
    chars = fallback.chars;
  }
  if (arraysEqual(phrases, LEGACY_DEFAULT_PHRASES)) {
    phrases = fallback.phrases;
  }

  var templates = [];
  if (Array.isArray(raw.templates)) {
    var seenPatterns = [];
    for (var i = 0; i < raw.templates.length; i += 1) {
      var entry = raw.templates[i];
      var pattern = entry && typeof entry.pattern === 'string' ? entry.pattern : '';
      var check = validateTemplate(pattern, seenPatterns);
      if (check.ok) {
        seenPatterns.push(check.normalized);
        templates.push({ pattern: check.normalized, enabled: Boolean(entry.enabled) });
      }
    }
  }

  if (templates.length === 0) {
    templates = fallback.templates;
  } else if (!templates.some(function (t) { return t.enabled; })) {
    templates[0].enabled = true;
  }

  var chance = typeof raw.phraseChance === 'number' && Number.isFinite(raw.phraseChance)
    ? Math.max(0, Math.min(1, raw.phraseChance))
    : fallback.phraseChance;

  return {
    chars: chars,
    phrases: phrases,
    templates: templates,
    count: clampCount(raw.count != null ? raw.count : fallback.count),
    phraseChance: chance,
    preventCluster: typeof raw.preventCluster === 'boolean' ? raw.preventCluster : fallback.preventCluster
  };
}

export function loadConfig() {
  try {
    var stored = localStorage.getItem(STORAGE_KEY);
    return stored ? sanitizeConfig(JSON.parse(stored)) : cloneDefaultConfig();
  } catch (error) {
    return cloneDefaultConfig();
  }
}

export function saveConfig(config) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch (error) {
    // 存储不可用时本次会话仍正常运作。
  }
}

export function createSlotAnimator(options) {
  var opts = options || {};
  var renderGeneration = 0;

  function pickRandom(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  return {
    bumpGeneration: function () {
      renderGeneration += 1;
      return renderGeneration;
    },
    getGeneration: function () {
      return renderGeneration;
    },
    animateCardSlots: function (glyphItems, cardOrderIndex) {
      if (opts.reduceMotion || !glyphItems || glyphItems.length === 0) {
        return;
      }

      var generation = renderGeneration;
      var slotDeadlines = Object.create(null);
      var nextSlotStep = 0;

      var tasks = glyphItems.map(function (item) {
        var deadline;
        if (item.part.slot && Object.prototype.hasOwnProperty.call(slotDeadlines, item.part.slot)) {
          deadline = slotDeadlines[item.part.slot];
        } else {
          deadline = LOCK_BASE_MS + cardOrderIndex * LOCK_CARD_STAGGER_MS + nextSlotStep * LOCK_SLOT_STAGGER_MS;
          nextSlotStep += 1;
          if (item.part.slot) {
            slotDeadlines[item.part.slot] = deadline;
          }
        }

        item.el.classList.add('is-rolling');
        return {
          el: item.el,
          part: item.part,
          repeated: item.repeated,
          deadline: deadline,
          locked: false,
          lastSwap: 0
        };
      });

      var start = performance.now();

      function frame(now) {
        if (renderGeneration !== generation) {
          return;
        }

        var elapsed = now - start;
        var pending = false;
        var chars = opts.getChars();
        var phrases = opts.getPhrases();

        for (var i = 0; i < tasks.length; i += 1) {
          var task = tasks[i];
          if (task.locked) {
            continue;
          }

          if (elapsed >= task.deadline) {
            task.locked = true;
            task.el.textContent = task.part.text;
            task.el.classList.remove('is-rolling');
            task.el.classList.add('is-locked-in');
            if (task.repeated) {
              task.el.classList.add('is-resonant');
              setTimeout(function (el) {
                return function () {
                  if (renderGeneration === generation) {
                    el.classList.remove('is-resonant');
                  }
                };
              }(task.el), 520);
            }
            continue;
          }

          pending = true;
          if (elapsed - task.lastSwap >= ROLL_FRAME_MS) {
            task.lastSwap = elapsed;
            if (task.part.type === 'phrase' && phrases.length > 0) {
              task.el.textContent = pickRandom(phrases);
            } else if (chars.length > 0) {
              task.el.textContent = pickRandom(chars);
            }
          }
        }

        if (pending) {
          requestAnimationFrame(frame);
        }
      }

      requestAnimationFrame(frame);
    }
  };
}

export function bindWorkshopController(deps) {
  var getConfig = deps.getConfig;
  var replaceConfig = deps.replaceConfig;
  var onConfigChange = deps.onConfigChange;
  var onResetAll = deps.onResetAll;
  var setStatus = deps.setStatus;
  var reduceMotion = deps.reduceMotion;

  var workshopToggle = document.getElementById('workshop-toggle');
  var workshopPanel = document.getElementById('workshop-panel');
  var templateForm = document.getElementById('template-add-form');
  var templateInput = document.getElementById('template-input');
  var templateError = document.getElementById('template-error');
  var templatePreview = document.getElementById('template-preview');
  var templateList = document.getElementById('template-list');
  var presetButtons = document.querySelectorAll('[data-preset-pattern]');
  var charCountEl = document.getElementById('char-count');
  var charsForm = document.getElementById('chars-add-form');
  var charsInput = document.getElementById('chars-input');
  var charsChips = document.getElementById('chars-chips');
  var charsResetBtn = document.getElementById('chars-reset-btn');
  var charsClearBtn = document.getElementById('chars-clear-btn');
  var phraseCountEl = document.getElementById('phrase-count');
  var phrasesForm = document.getElementById('phrases-add-form');
  var phrasesInput = document.getElementById('phrases-input');
  var phrasesChips = document.getElementById('phrases-chips');
  var phrasesSyncBtn = document.getElementById('phrases-sync-btn');
  var phrasesResetBtn = document.getElementById('phrases-reset-btn');
  var chanceSlider = document.getElementById('phrase-chance');
  var chanceValue = document.getElementById('phrase-chance-value');
  var preventClusterCheck = document.getElementById('prevent-cluster');
  var resetAllBtn = document.getElementById('reset-all-btn');

  function renderTemplatePreview(pattern) {
    var tokens = tokenizeTemplate(pattern);
    templatePreview.replaceChildren();

    var caption = document.createElement('span');
    caption.className = 'preview-caption';
    caption.textContent = '结构预览';
    templatePreview.append(caption);

    if (tokens.length === 0) {
      var empty = document.createElement('span');
      empty.className = 'workshop-note';
      empty.textContent = '输入格式后实时拆解槽位';
      templatePreview.append(empty);
      return;
    }

    tokens.forEach(function (token) {
      var badge = document.createElement('span');
      if (token.type === 'char') {
        badge.className = 'preview-token preview-token--char';
        badge.textContent = '字[' + token.slot + ']';
      } else if (token.type === 'wildcard') {
        badge.className = 'preview-token preview-token--wildcard';
        badge.textContent = '任意 *';
      } else if (token.type === 'phrase') {
        badge.className = 'preview-token preview-token--phrase';
        badge.textContent = '常用组合';
      } else {
        badge.className = 'preview-token preview-token--literal';
        badge.textContent = token.value;
      }
      templatePreview.append(badge);
    });
  }

  function showTemplateError(message) {
    templateError.textContent = message;
    if (!reduceMotion) {
      templateInput.classList.remove('is-shaking');
      void templateInput.offsetWidth;
      templateInput.classList.add('is-shaking');
    }
  }

  function renderTemplates() {
    var config = getConfig();
    templateList.replaceChildren();
    config.templates.forEach(function (item, index) {
      var pill = document.createElement('div');
      pill.className = 'template-pill' + (item.enabled ? ' is-enabled' : '');

      var toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'template-pill-toggle';
      toggleBtn.setAttribute('aria-pressed', item.enabled ? 'true' : 'false');
      toggleBtn.textContent = item.pattern;
      toggleBtn.addEventListener('click', function () {
        templateError.textContent = '';
        var enabledCount = config.templates.filter(function (t) { return t.enabled; }).length;
        if (item.enabled && enabledCount <= 1) {
          showTemplateError('至少保留 1 个启用的构词格式。');
          return;
        }
        item.enabled = !item.enabled;
        onConfigChange(false);
        renderTemplates();
      });

      var delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'template-pill-del';
      delBtn.setAttribute('aria-label', '删除格式 ' + item.pattern);
      delBtn.textContent = '×';
      delBtn.addEventListener('click', function () {
        templateError.textContent = '';
        if (config.templates.length <= 1) {
          showTemplateError('至少保留 1 个构词格式。');
          return;
        }
        var next = config.templates.filter(function (_, i) { return i !== index; });
        if (!next.some(function (t) { return t.enabled; })) {
          next[0].enabled = true;
        }
        config.templates = next;
        onConfigChange(false);
        renderTemplates();
      });

      pill.append(toggleBtn, delBtn);
      templateList.append(pill);
    });
  }

  function addTemplate(rawPattern) {
    var config = getConfig();
    templateError.textContent = '';
    var existing = config.templates.map(function (t) { return t.pattern; });
    var check = validateTemplate(rawPattern, existing);
    if (!check.ok) {
      var messages = {
        empty: '请先输入一个构词格式，例如 AABB、A*A 或 {词}大王。',
        'no-slot': '格式里至少要有一个大写字母槽位（A–Z）、通配符 * 或 {词}。',
        duplicate: '这个构词格式已经在列表里了。'
      };
      showTemplateError(messages[check.reason]);
      templateInput.focus();
      return false;
    }

    config.templates.push({ pattern: check.normalized, enabled: true });
    onConfigChange(false);
    renderTemplates();
    return true;
  }

  function renderChipPool(container, items, countEl, newlyAddedSet, onRemove) {
    countEl.textContent = String(items.length);
    container.replaceChildren();

    items.forEach(function (value, index) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip' + (newlyAddedSet && newlyAddedSet.has(value) ? ' is-entering' : '');
      btn.setAttribute('aria-label', '移除 ' + value);

      var textSpan = document.createElement('span');
      textSpan.textContent = value;
      var xSpan = document.createElement('span');
      xSpan.className = 'chip-x';
      xSpan.setAttribute('aria-hidden', 'true');
      xSpan.textContent = '×';

      btn.append(textSpan, xSpan);
      btn.addEventListener('click', function () {
        onRemove(index);
      });
      container.append(btn);
    });
  }

  function renderChars(newlyAddedSet) {
    var config = getConfig();
    renderChipPool(charsChips, config.chars, charCountEl, newlyAddedSet, function (index) {
      config.chars.splice(index, 1);
      onConfigChange(false);
      renderChars(null);
    });
  }

  function renderPhrases(newlyAddedSet) {
    var config = getConfig();
    renderChipPool(phrasesChips, config.phrases, phraseCountEl, newlyAddedSet, function (index) {
      config.phrases.splice(index, 1);
      onConfigChange(false);
      renderPhrases(null);
    });
  }

  function renderWorkshop() {
    var config = getConfig();
    renderTemplates();
    renderTemplatePreview(templateInput.value);
    renderChars(null);
    renderPhrases(null);

    var percent = Math.round(config.phraseChance * 100);
    chanceSlider.value = String(percent);
    chanceValue.textContent = percent + '%';
    preventClusterCheck.checked = config.preventCluster;
  }

  workshopToggle.addEventListener('click', function () {
    var next = workshopToggle.getAttribute('aria-expanded') !== 'true';
    workshopToggle.setAttribute('aria-expanded', next ? 'true' : 'false');
    workshopPanel.classList.toggle('is-open', next);
  });

  templateInput.addEventListener('input', function () {
    templateError.textContent = '';
    renderTemplatePreview(templateInput.value);
  });

  templateForm.addEventListener('submit', function (event) {
    event.preventDefault();
    if (addTemplate(templateInput.value)) {
      templateInput.value = '';
      renderTemplatePreview('');
    }
  });

  presetButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var pattern = btn.dataset.presetPattern;
      if (addTemplate(pattern)) {
        setStatus('已添加格式 ' + pattern + '。');
      }
    });
  });

  charsForm.addEventListener('submit', function (event) {
    event.preventDefault();
    var config = getConfig();
    var incoming = parseCharsInput(charsInput.value);
    if (incoming.length === 0) {
      return;
    }
    var existing = new Set(config.chars);
    var added = new Set();
    incoming.forEach(function (ch) {
      if (!existing.has(ch)) {
        existing.add(ch);
        config.chars.push(ch);
        added.add(ch);
      }
    });
    charsInput.value = '';
    onConfigChange(false);
    renderChars(added);
    if (added.size > 0) {
      setStatus('已加入 ' + added.size + ' 个新单字。');
    }
  });

  charsClearBtn.addEventListener('click', function () {
    getConfig().chars = [];
    onConfigChange(false);
    renderChars(null);
  });

  charsResetBtn.addEventListener('click', function () {
    getConfig().chars = DEFAULT_CHARS.slice();
    onConfigChange(false);
    renderChars(null);
    setStatus('已恢复默认 ' + DEFAULT_CHARS.length + ' 个单字。');
  });

  phrasesForm.addEventListener('submit', function (event) {
    event.preventDefault();
    var config = getConfig();
    var incoming = parsePhrasesInput(phrasesInput.value);
    if (incoming.length === 0) {
      return;
    }
    var existing = new Set(config.phrases);
    var added = new Set();
    incoming.forEach(function (phrase) {
      if (!existing.has(phrase)) {
        existing.add(phrase);
        config.phrases.push(phrase);
        added.add(phrase);
      }
    });
    phrasesInput.value = '';
    onConfigChange(false);
    renderPhrases(added);
    if (added.size > 0) {
      setStatus('已加入 ' + added.size + ' 条常用组合。');
    }
  });

  phrasesSyncBtn.addEventListener('click', function () {
    var config = getConfig();
    var extracted = extractCharsFromPhrases(config.phrases);
    var existing = new Set(config.chars);
    var added = new Set();
    extracted.forEach(function (ch) {
      if (!existing.has(ch)) {
        existing.add(ch);
        config.chars.push(ch);
        added.add(ch);
      }
    });
    onConfigChange(false);
    renderChars(added);
    setStatus(added.size > 0 ? '已把 ' + added.size + ' 个新字并入单字池。' : '常用组合中的字都已在单字池里。');
  });

  phrasesResetBtn.addEventListener('click', function () {
    getConfig().phrases = DEFAULT_PHRASES.slice();
    onConfigChange(false);
    renderPhrases(null);
    setStatus('已恢复默认常用组合。');
  });

  chanceSlider.addEventListener('input', function () {
    var percent = Number(chanceSlider.value);
    chanceValue.textContent = percent + '%';
    getConfig().phraseChance = percent / 100;
    onConfigChange(false);
  });

  preventClusterCheck.addEventListener('change', function () {
    getConfig().preventCluster = preventClusterCheck.checked;
    onConfigChange(false);
  });

  resetAllBtn.addEventListener('click', function () {
    replaceConfig(cloneDefaultConfig());
    renderWorkshop();
    onResetAll();
    setStatus('已恢复全部默认配置。');
  });

  renderWorkshop();
  return { renderWorkshop: renderWorkshop };
}
