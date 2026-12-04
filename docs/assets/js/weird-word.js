/*
 * [INPUT]: 导入 weird-word-core.js 与 motion.js，读取 pages/WeirdWordGen.html 中的舞台与工坊元素
 * [OUTPUT]: 输出配置持久化、槽位滚动落锁、同槽位共振、锁定/单卡重抽、剪贴板复制与工坊控制逻辑
 * [POS]: Weird Words 实验页的 DOM 适配器；构词与解析均委托 weird-word-core.js，降级判断走 motion.js
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */

import {
  DEFAULT_CHARS,
  DEFAULT_CONFIG,
  DEFAULT_PHRASES,
  extractCharsFromPhrases,
  generateBatch,
  parseCharsInput,
  parsePhrasesInput,
  tokenizeTemplate,
  validateTemplate
} from './weird-word-core.js';
import { prefersReducedMotion } from './motion.js';

var stageGrid = document.getElementById('stage-grid');

if (stageGrid) {
  var STORAGE_KEY = 'weird-word-config-v1';
  var MAX_COUNT = 24;
  var ROLL_FRAME_MS = 45;
  var LOCK_BASE_MS = 220;
  var LOCK_SLOT_STAGGER_MS = 65;
  var LOCK_CARD_STAGGER_MS = 45;

  var rollBtn = document.getElementById('roll-btn');
  var copyAllBtn = document.getElementById('copy-all-btn');
  var stageStatus = document.getElementById('stage-status');
  var stageWarn = document.getElementById('stage-empty-warn');
  var countGroup = document.getElementById('count-group');
  var countPills = countGroup.querySelectorAll('[data-count]');
  var countInput = document.getElementById('count-input');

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

  var reduceMotion = prefersReducedMotion();
  var config = loadConfig();
  var cards = [];
  var nextCardId = 1;
  var statusTimer = 0;

  function cloneDefaultConfig() {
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

  function clampCount(raw) {
    var value = Math.floor(Number(raw));
    if (!Number.isFinite(value) || value < 1) {
      return 1;
    }
    return Math.min(MAX_COUNT, value);
  }

  function sanitizeConfig(raw) {
    var fallback = cloneDefaultConfig();
    if (!raw || typeof raw !== 'object') {
      return fallback;
    }

    var chars = Array.isArray(raw.chars)
      ? parseCharsInput(raw.chars.join(''))
      : fallback.chars;

    var phrases = Array.isArray(raw.phrases)
      ? parsePhrasesInput(raw.phrases.join(' '))
      : fallback.phrases;

    var templates = [];
    if (Array.isArray(raw.templates)) {
      var seenPatterns = [];
      for (var i = 0; i < raw.templates.length; i += 1) {
        var entry = raw.templates[i];
        var pattern = entry && typeof entry.pattern === 'string' ? entry.pattern : '';
        var check = validateTemplate(pattern, seenPatterns);
        if (check.ok) {
          seenPatterns.push(check.normalized);
          templates.push({
            pattern: check.normalized,
            enabled: Boolean(entry.enabled)
          });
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

  function loadConfig() {
    try {
      var stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) {
        return cloneDefaultConfig();
      }
      return sanitizeConfig(JSON.parse(stored));
    } catch (error) {
      return cloneDefaultConfig();
    }
  }

  function saveConfig() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch (error) {
      // 存储不可用时本次会话仍正常运作。
    }
  }

  function getEnabledTemplates() {
    return config.templates
      .filter(function (item) {
        return item.enabled;
      })
      .map(function (item) {
        return item.pattern;
      });
  }

  function setStatus(message) {
    clearTimeout(statusTimer);
    stageStatus.textContent = message;
    if (message) {
      statusTimer = setTimeout(function () {
        stageStatus.textContent = '';
      }, 2200);
    }
  }

  function copyText(text, onDone) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        onDone(true);
      }).catch(function () {
        onDone(fallbackCopy(text));
      });
      return;
    }
    onDone(fallbackCopy(text));
  }

  function fallbackCopy(text) {
    var area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    var ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (error) {
      ok = false;
    }
    area.remove();
    return ok;
  }

  function pickRandom(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  function countSlotsInParts(parts) {
    var counts = Object.create(null);
    for (var i = 0; i < parts.length; i += 1) {
      var part = parts[i];
      if (part.type === 'char' && part.slot) {
        counts[part.slot] = (counts[part.slot] || 0) + 1;
      }
    }
    return counts;
  }

  function createCardElement(card, cardIndex) {
    var article = document.createElement('article');
    article.className = 'word-card' + (card.locked ? ' is-locked' : '');
    article.dataset.cardId = String(card.id);

    var head = document.createElement('div');
    head.className = 'word-card-head';

    var indexEl = document.createElement('span');
    indexEl.className = 'word-index';
    indexEl.textContent = (cardIndex + 1 < 10 ? '0' : '') + String(cardIndex + 1);

    var tools = document.createElement('div');
    tools.className = 'word-card-tools';

    var rerollBtn = document.createElement('button');
    rerollBtn.type = 'button';
    rerollBtn.className = 'icon-btn';
    rerollBtn.dataset.action = 'reroll';
    rerollBtn.setAttribute('aria-label', '单独重抽这一格');
    rerollBtn.title = '单独重抽这一格';
    rerollBtn.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"></path>' +
      '<path d="M3 3v5h5"></path>' +
      '<path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"></path>' +
      '<path d="M16 16h5v5"></path>' +
      '</svg><span>重抽</span>';

    var lockBtn = document.createElement('button');
    lockBtn.type = 'button';
    lockBtn.className = 'icon-btn';
    lockBtn.dataset.action = 'lock';
    lockBtn.setAttribute('aria-pressed', card.locked ? 'true' : 'false');
    lockBtn.setAttribute('aria-label', card.locked ? '取消钉选锁定' : '钉选锁定这一格');
    lockBtn.title = card.locked ? '取消锁定' : '钉选留住这一格';
    lockBtn.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M12 17v5"></path>' +
      '<path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"></path>' +
      '</svg><span>' + (card.locked ? '已锁' : '钉选') + '</span>';

    tools.append(rerollBtn, lockBtn);
    head.append(indexEl, tools);

    var face = document.createElement('button');
    face.type = 'button';
    face.className = 'word-face';
    face.dataset.action = 'copy';
    face.setAttribute('aria-label', '复制词语：' + card.result.text);

    var slotCounts = countSlotsInParts(card.result.parts);
    var glyphs = [];

    card.result.parts.forEach(function (part) {
      var glyph = document.createElement('span');
      glyph.className = 'word-glyph word-glyph--' + part.type;
      glyph.textContent = part.text;
      if (part.slot) {
        glyph.dataset.slot = part.slot;
        glyph.tabIndex = -1;
      }
      if (part.type !== 'literal') {
        glyphs.push({ el: glyph, part: part, repeated: Boolean(part.slot && slotCounts[part.slot] > 1) });
      }
      face.append(glyph);
    });

    var meta = document.createElement('div');
    meta.className = 'word-meta';

    var tplTag = document.createElement('span');
    tplTag.className = 'word-badge';
    tplTag.textContent = '格式 ' + card.result.template;
    meta.append(tplTag);

    if (card.result.usedPhrase) {
      var phraseTag = document.createElement('span');
      phraseTag.className = 'word-badge word-badge--phrase';
      phraseTag.textContent = '含常用组合';
      meta.append(phraseTag);
    }

    article.append(head, face, meta);
    return { article: article, glyphs: glyphs };
  }

  function animateCardSlots(glyphItems, card, cardOrderIndex) {
    if (reduceMotion || glyphItems.length === 0) {
      return;
    }

    var generation = card.generation;
    var slotDeadlines = Object.create(null);
    var nextSlotStep = 0;

    var tasks = glyphItems.map(function (item, idx) {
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
        lastSwap: 0,
        seedOffset: idx
      };
    });

    var start = performance.now();

    function frame(now) {
      if (card.generation !== generation) {
        return;
      }

      var elapsed = now - start;
      var pending = false;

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
            setTimeout(removeResonance(task.el, card, generation), 520);
          }
          continue;
        }

        pending = true;
        if (elapsed - task.lastSwap >= ROLL_FRAME_MS) {
          task.lastSwap = elapsed;
          if (task.part.type === 'phrase' && config.phrases.length > 0) {
            task.el.textContent = pickRandom(config.phrases);
          } else if (config.chars.length > 0) {
            task.el.textContent = pickRandom(config.chars);
          }
        }
      }

      if (pending) {
        requestAnimationFrame(frame);
      }
    }

    requestAnimationFrame(frame);
  }

  function removeResonance(el, card, generation) {
    return function () {
      if (card.generation === generation) {
        el.classList.remove('is-resonant');
      }
    };
  }

  function renderStage(animateAll, onlyCardId) {
    stageGrid.dataset.count = String(cards.length);
    stageGrid.replaceChildren();

    cards.forEach(function (card, index) {
      var built = createCardElement(card, index);
      stageGrid.append(built.article);

      var shouldAnimate = (animateAll && !card.locked) || (onlyCardId && card.id === onlyCardId);
      if (shouldAnimate) {
        animateCardSlots(built.glyphs, card, onlyCardId ? 0 : index);
      }
    });

    copyAllBtn.disabled = cards.length === 0;
  }

  function syncWarningAndButtons() {
    var enabled = getEnabledTemplates();
    var hasChars = config.chars.length > 0;
    var needsCharsOnly = enabled.every(function (pattern) {
      return tokenizeTemplate(pattern).some(function (t) { return t.type === 'char'; });
    });

    if (!hasChars && needsCharsOnly) {
      stageWarn.hidden = false;
      stageWarn.textContent = '单字池为空，请至少加入 1 个字或点“恢复默认单字”。';
      rollBtn.disabled = true;
      return false;
    }

    stageWarn.hidden = true;
    stageWarn.textContent = '';
    rollBtn.disabled = false;
    return true;
  }

  function rollAll() {
    if (!syncWarningAndButtons()) {
      return;
    }

    var lockedCards = cards.filter(function (c) {
      return c.locked;
    }).slice(0, config.count);

    var needCount = Math.max(0, config.count - lockedCards.length);
    var generatedItems = [];

    if (needCount > 0) {
      var batch = generateBatch({
        chars: config.chars,
        phrases: config.phrases,
        templates: getEnabledTemplates(),
        count: needCount,
        phraseChance: config.phraseChance,
        preventCluster: config.preventCluster,
        lockedTexts: lockedCards.map(function (c) { return c.result.text; })
      });

      if (!batch.ok) {
        stageWarn.hidden = false;
        stageWarn.textContent = '当前词库与格式暂时拼不出词语，请检查单字池或启用的格式。';
        return;
      }
      generatedItems = batch.items;
    }

    var nextCards = [];
    var genIdx = 0;

    for (var i = 0; i < config.count; i += 1) {
      var existing = cards[i];
      if (existing && existing.locked && lockedCards.indexOf(existing) !== -1) {
        nextCards.push(existing);
      } else if (genIdx < generatedItems.length) {
        nextCards.push({
          id: nextCardId++,
          result: generatedItems[genIdx++],
          locked: false,
          generation: 1
        });
      }
    }

    // 若锁定的卡片原本排在 config.count 之后，补齐进可见列表
    for (var j = 0; j < lockedCards.length && nextCards.length < config.count; j += 1) {
      if (nextCards.indexOf(lockedCards[j]) === -1) {
        nextCards.push(lockedCards[j]);
      }
    }

    cards = nextCards;
    renderStage(true, null);
  }

  function rerollSingleCard(cardId) {
    if (!syncWarningAndButtons()) {
      return;
    }
    var targetIndex = cards.findIndex(function (c) {
      return c.id === cardId;
    });
    if (targetIndex === -1) {
      return;
    }

    var otherTexts = cards
      .filter(function (c) { return c.id !== cardId; })
      .map(function (c) { return c.result.text; });

    var batch = generateBatch({
      chars: config.chars,
      phrases: config.phrases,
      templates: getEnabledTemplates(),
      count: 1,
      phraseChance: config.phraseChance,
      preventCluster: config.preventCluster,
      lockedTexts: otherTexts
    });

    if (!batch.ok || batch.items.length === 0) {
      return;
    }

    var target = cards[targetIndex];
    target.locked = false;
    target.result = batch.items[0];
    target.generation += 1;

    renderStage(false, target.id);
    var rerollIconBtn = stageGrid.querySelector('[data-card-id="' + target.id + '"] [data-action="reroll"]');
    if (rerollIconBtn && !reduceMotion) {
      rerollIconBtn.classList.add('is-spinning');
      setTimeout(function () {
        rerollIconBtn.classList.remove('is-spinning');
      }, 420);
    }
  }

  function updateCountUI() {
    countInput.value = String(config.count);
    countPills.forEach(function (pill) {
      var matches = Number(pill.dataset.count) === config.count;
      pill.setAttribute('aria-pressed', matches ? 'true' : 'false');
    });
  }

  function setCount(nextValue) {
    var clamped = clampCount(nextValue);
    if (clamped === config.count) {
      updateCountUI();
      return;
    }
    config.count = clamped;
    saveConfig();
    updateCountUI();
    rollAll();
  }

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
        saveConfig();
        renderTemplates();
        syncWarningAndButtons();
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
        saveConfig();
        renderTemplates();
        syncWarningAndButtons();
      });

      pill.append(toggleBtn, delBtn);
      templateList.append(pill);
    });
  }

  function addTemplate(rawPattern) {
    templateError.textContent = '';
    var existing = config.templates.map(function (t) { return t.pattern; });
    var check = validateTemplate(rawPattern, existing);
    if (!check.ok) {
      var messages = {
        empty: '请先输入一个构词格式，例如 AABB 或 {词}大王。',
        'no-slot': '格式里至少要有一个大写字母槽位（A–Z）或 {词}。',
        duplicate: '这个构词格式已经在列表里了。'
      };
      showTemplateError(messages[check.reason]);
      templateInput.focus();
      return false;
    }

    config.templates.push({ pattern: check.normalized, enabled: true });
    saveConfig();
    renderTemplates();
    syncWarningAndButtons();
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
    renderChipPool(charsChips, config.chars, charCountEl, newlyAddedSet, function (index) {
      config.chars.splice(index, 1);
      saveConfig();
      renderChars(null);
      syncWarningAndButtons();
    });
  }

  function renderPhrases(newlyAddedSet) {
    renderChipPool(phrasesChips, config.phrases, phraseCountEl, newlyAddedSet, function (index) {
      config.phrases.splice(index, 1);
      saveConfig();
      renderPhrases(null);
    });
  }

  function renderWorkshop() {
    updateCountUI();
    renderTemplates();
    renderTemplatePreview(templateInput.value);
    renderChars(null);
    renderPhrases(null);

    var percent = Math.round(config.phraseChance * 100);
    chanceSlider.value = String(percent);
    chanceValue.textContent = percent + '%';
    preventClusterCheck.checked = config.preventCluster;
  }

  // 事件绑定：舞台与卡片委托
  rollBtn.addEventListener('click', rollAll);

  copyAllBtn.addEventListener('click', function () {
    if (cards.length === 0) {
      return;
    }
    var joined = cards.map(function (c) { return c.result.text; }).join('\n');
    copyText(joined, function (ok) {
      setStatus(ok ? '已复制全部 ' + cards.length + ' 个词。' : '复制失败，请手动选中。');
    });
  });

  countPills.forEach(function (pill) {
    pill.addEventListener('click', function () {
      setCount(pill.dataset.count);
    });
  });

  countInput.addEventListener('change', function () {
    setCount(countInput.value);
  });

  stageGrid.addEventListener('click', function (event) {
    var actionTarget = event.target.closest('[data-action]');
    var cardEl = event.target.closest('[data-card-id]');
    if (!actionTarget || !cardEl) {
      return;
    }
    var cardId = Number(cardEl.dataset.cardId);
    var action = actionTarget.dataset.action;

    if (action === 'reroll') {
      rerollSingleCard(cardId);
      return;
    }

    if (action === 'lock') {
      var target = cards.find(function (c) { return c.id === cardId; });
      if (target) {
        target.locked = !target.locked;
        renderStage(false, null);
      }
      return;
    }

    if (action === 'copy') {
      var copiedCard = cards.find(function (c) { return c.id === cardId; });
      if (!copiedCard) {
        return;
      }
      copyText(copiedCard.result.text, function (ok) {
        if (ok) {
          cardEl.classList.add('is-copied');
          setTimeout(function () {
            cardEl.classList.remove('is-copied');
          }, 600);
          setStatus('已复制「' + copiedCard.result.text + '」。');
        } else {
          setStatus('复制失败，请手动选中。');
        }
      });
    }
  });

  function setSlotHighlight(cardEl, slot, active) {
    if (!cardEl || !slot) {
      return;
    }
    var siblings = cardEl.querySelectorAll('.word-glyph[data-slot="' + slot + '"]');
    siblings.forEach(function (el) {
      if (active) {
        el.classList.add('is-resonant');
      } else {
        el.classList.remove('is-resonant');
      }
    });
  }

  stageGrid.addEventListener('pointerover', function (event) {
    var glyph = event.target.closest('.word-glyph[data-slot]');
    if (!glyph) {
      return;
    }
    setSlotHighlight(glyph.closest('.word-card'), glyph.dataset.slot, true);
  });

  stageGrid.addEventListener('pointerout', function (event) {
    var glyph = event.target.closest('.word-glyph[data-slot]');
    if (!glyph) {
      return;
    }
    setSlotHighlight(glyph.closest('.word-card'), glyph.dataset.slot, false);
  });

  document.addEventListener('keydown', function (event) {
    if (event.code !== 'Space' || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) {
      return;
    }
    var tag = document.activeElement ? document.activeElement.tagName : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || tag === 'A') {
      return;
    }
    event.preventDefault();
    if (!rollBtn.disabled) {
      rollBtn.classList.add('is-pressed');
      setTimeout(function () {
        rollBtn.classList.remove('is-pressed');
      }, 130);
      rollAll();
    }
  });

  // 事件绑定：自定义工坊
  workshopToggle.addEventListener('click', function () {
    var expanded = workshopToggle.getAttribute('aria-expanded') === 'true';
    var next = !expanded;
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
    saveConfig();
    renderChars(added);
    syncWarningAndButtons();
    if (added.size > 0) {
      setStatus('已加入 ' + added.size + ' 个新单字。');
    }
  });

  charsClearBtn.addEventListener('click', function () {
    config.chars = [];
    saveConfig();
    renderChars(null);
    syncWarningAndButtons();
  });

  charsResetBtn.addEventListener('click', function () {
    config.chars = DEFAULT_CHARS.slice();
    saveConfig();
    renderChars(null);
    syncWarningAndButtons();
    setStatus('已恢复默认 33 个单字。');
  });

  phrasesForm.addEventListener('submit', function (event) {
    event.preventDefault();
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
    saveConfig();
    renderPhrases(added);
    if (added.size > 0) {
      setStatus('已加入 ' + added.size + ' 条常用组合。');
    }
  });

  phrasesSyncBtn.addEventListener('click', function () {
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
    saveConfig();
    renderChars(added);
    syncWarningAndButtons();
    setStatus(added.size > 0 ? '已把 ' + added.size + ' 个新字并入单字池。' : '常用组合中的字都已在单字池里。');
  });

  phrasesResetBtn.addEventListener('click', function () {
    config.phrases = DEFAULT_PHRASES.slice();
    saveConfig();
    renderPhrases(null);
    setStatus('已恢复默认常用组合。');
  });

  chanceSlider.addEventListener('input', function () {
    var percent = Number(chanceSlider.value);
    chanceValue.textContent = percent + '%';
    config.phraseChance = percent / 100;
    saveConfig();
  });

  preventClusterCheck.addEventListener('change', function () {
    config.preventCluster = preventClusterCheck.checked;
    saveConfig();
  });

  resetAllBtn.addEventListener('click', function () {
    config = cloneDefaultConfig();
    saveConfig();
    renderWorkshop();
    rollAll();
    setStatus('已恢复全部默认配置。');
  });

  // 初始渲染
  renderWorkshop();
  rollAll();
}
