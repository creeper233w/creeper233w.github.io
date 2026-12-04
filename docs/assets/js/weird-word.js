/*
 * [INPUT]: 导入 weird-word-core.js、weird-word-workshop.js 与 motion.js，读取 pages/WeirdWordGen.html 舞台元素
 * [OUTPUT]: 输出舞台卡片渲染、锁定与单卡重抽、剪贴板复制、空格快捷键与初始渲染；透传 createSlotAnimator
 * [POS]: Weird Words 实验页的入口控制器；串联纯引擎、工坊与槽位滚轮动效
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */

import { generateBatch, templateNeedsChars } from './weird-word-core.js';
import {
  bindWorkshopController,
  clampCount,
  createSlotAnimator,
  loadConfig,
  saveConfig
} from './weird-word-workshop.js';
import { prefersReducedMotion } from './motion.js';

export { createSlotAnimator } from './weird-word-workshop.js';

var stageGrid = document.getElementById('stage-grid');

if (stageGrid) {
  var rollBtn = document.getElementById('roll-btn');
  var copyAllBtn = document.getElementById('copy-all-btn');
  var pageToast = document.getElementById('page-toast');
  var stageWarn = document.getElementById('stage-empty-warn');
  var countGroup = document.getElementById('count-group');
  var countPills = countGroup.querySelectorAll('[data-count]');
  var countInput = document.getElementById('count-input');
  var openPromptBtn = document.getElementById('open-prompt-btn');
  var closePromptBtn = document.getElementById('close-prompt-btn');
  var copyPromptBtn = document.getElementById('copy-prompt-btn');
  var promptModal = document.getElementById('prompt-modal');
  var promptTextEl = document.getElementById('prompt-text');

  var reduceMotion = prefersReducedMotion();
  var config = loadConfig();
  var cards = [];
  var nextCardId = 1;
  var statusTimer = 0;

  var animator = createSlotAnimator({
    reduceMotion: reduceMotion,
    getChars: function () { return config.chars; },
    getPhrases: function () { return config.phrases; }
  });

  function getEnabledTemplates() {
    return config.templates
      .filter(function (item) { return item.enabled; })
      .map(function (item) { return item.pattern; });
  }

  function setStatus(message) {
    clearTimeout(statusTimer);
    if (!pageToast) {
      return;
    }
    if (!message) {
      pageToast.classList.remove('is-visible');
      return;
    }
    pageToast.textContent = message;
    pageToast.classList.add('is-visible');
    statusTimer = setTimeout(function () {
      pageToast.classList.remove('is-visible');
    }, 2400);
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

  function getDensityTier(count) {
    if (count <= 1) {
      return 'solo';
    }
    if (count <= 4) {
      return 'comfy';
    }
    if (count <= 8) {
      return 'compact';
    }
    if (count <= 16) {
      return 'dense';
    }
    return 'micro';
  }

  function renderStage(animateAll, onlyCardId) {
    stageGrid.dataset.count = String(cards.length);
    stageGrid.dataset.density = getDensityTier(cards.length);
    stageGrid.replaceChildren();

    cards.forEach(function (card, index) {
      var built = createCardElement(card, index);
      stageGrid.append(built.article);

      var shouldAnimate = (animateAll && !card.locked) || (onlyCardId && card.id === onlyCardId);
      if (shouldAnimate) {
        animator.animateCardSlots(built.glyphs, onlyCardId ? 0 : index);
      }
    });

    copyAllBtn.disabled = cards.length === 0;
  }

  function syncWarningAndButtons() {
    var enabled = getEnabledTemplates();
    var hasChars = config.chars.length > 0;
    var hasPhrases = config.phrases.length > 0;
    var hasUsable = enabled.some(function (pattern) {
      return hasChars || !templateNeedsChars(pattern, hasPhrases);
    });

    if (!hasUsable) {
      stageWarn.hidden = false;
      stageWarn.textContent = hasPhrases
        ? '单字池为空，请至少加入 1 个字、启用纯 {词} 格式或点“恢复默认单字”。'
        : '单字池和常用组合池都为空，请补充字词或点“恢复默认”。';
      rollBtn.disabled = true;
      return false;
    }

    stageWarn.hidden = true;
    stageWarn.textContent = '';
    rollBtn.disabled = false;
    return true;
  }

  function updateCountUI() {
    countInput.value = String(config.count);
    countPills.forEach(function (pill) {
      var matches = Number(pill.dataset.count) === config.count;
      pill.setAttribute('aria-pressed', matches ? 'true' : 'false');
    });
  }

  function rollAll() {
    if (!syncWarningAndButtons()) {
      return;
    }

    animator.bumpGeneration();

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
          locked: false
        });
      }
    }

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
    var targetIndex = cards.findIndex(function (c) { return c.id === cardId; });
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

    animator.bumpGeneration();
    var target = cards[targetIndex];
    target.locked = false;
    target.result = batch.items[0];

    renderStage(false, target.id);
    var rerollIconBtn = stageGrid.querySelector('[data-card-id="' + target.id + '"] [data-action="reroll"]');
    if (rerollIconBtn && !reduceMotion) {
      rerollIconBtn.classList.add('is-spinning');
      setTimeout(function () {
        rerollIconBtn.classList.remove('is-spinning');
      }, 420);
    }
  }

  function setCount(nextValue) {
    var clamped = clampCount(nextValue);
    if (clamped === config.count) {
      updateCountUI();
      return;
    }
    config.count = clamped;
    saveConfig(config);
    updateCountUI();
    rollAll();
  }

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
    cardEl.querySelectorAll('.word-glyph[data-slot="' + slot + '"]').forEach(function (el) {
      el.classList.toggle('is-resonant', active);
    });
  }

  stageGrid.addEventListener('pointerover', function (event) {
    var glyph = event.target.closest('.word-glyph[data-slot]');
    if (glyph) {
      setSlotHighlight(glyph.closest('.word-card'), glyph.dataset.slot, true);
    }
  });

  stageGrid.addEventListener('pointerout', function (event) {
    var glyph = event.target.closest('.word-glyph[data-slot]');
    if (glyph) {
      setSlotHighlight(glyph.closest('.word-card'), glyph.dataset.slot, false);
    }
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

  bindWorkshopController({
    getConfig: function () { return config; },
    replaceConfig: function (next) { config = next; },
    onConfigChange: function () {
      saveConfig(config);
      syncWarningAndButtons();
    },
    onResetAll: function () {
      saveConfig(config);
      updateCountUI();
      rollAll();
    },
    setStatus: setStatus,
    reduceMotion: reduceMotion
  });

  if (openPromptBtn && promptModal) {
    openPromptBtn.addEventListener('click', function () {
      if (typeof promptModal.showModal === 'function') {
        promptModal.showModal();
      } else {
        promptModal.setAttribute('open', '');
      }
    });
  }

  if (closePromptBtn && promptModal) {
    closePromptBtn.addEventListener('click', function () {
      if (typeof promptModal.close === 'function') {
        promptModal.close();
      } else {
        promptModal.removeAttribute('open');
      }
    });
  }

  if (promptModal) {
    promptModal.addEventListener('click', function (event) {
      if (event.target === promptModal && typeof promptModal.close === 'function') {
        promptModal.close();
      }
    });
  }

  if (copyPromptBtn && promptTextEl) {
    copyPromptBtn.addEventListener('click', function () {
      copyText(promptTextEl.textContent.trim(), function (ok) {
        setStatus(ok ? '已复制这段提示词。' : '复制失败，请手动选中。');
      });
    });
  }

  updateCountUI();
  rollAll();
}
