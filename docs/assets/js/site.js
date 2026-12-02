/*
 * [INPUT]: 读取各页面内联主题初始化脚本写入的 data-mode、data-theme-toggle 按钮，以及 .hero / [data-reveal-list] 元素；导入 motion.js
 * [OUTPUT]: 输出主题切换与持久化、首屏三拍入场、列表滚动入场
 * [POS]: 全站共享行为；以 type="module" 加载，动效降级统一走 motion.js
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */

import { observeReveal } from './motion.js';

(function () {
  var root = document.documentElement;
  var buttons = document.querySelectorAll('[data-theme-toggle]');

  if (!root.dataset.mode) {
    root.dataset.mode = 'dark';
  }

  function sync() {
    var dark = root.dataset.mode !== 'light';
    for (var index = 0; index < buttons.length; index += 1) {
      var button = buttons[index];
      var label = button.querySelector('[data-theme-label]');
      button.setAttribute('aria-label', dark ? '切换到浅色模式' : '切换到深色模式');
      if (label) {
        label.textContent = dark ? '浅色' : '深色';
      }
    }
  }

  function toggle() {
    var next = root.dataset.mode === 'light' ? 'dark' : 'light';
    root.dataset.mode = next;
    try {
      localStorage.setItem('theme', next);
    } catch (error) {
      // 存储不可用时，本次访问仍然保留当前模式。
    }
    sync();
  }

  for (var index = 0; index < buttons.length; index += 1) {
    buttons[index].addEventListener('click', toggle);
  }

  sync();
})();

/*
 * 首屏入场：四个元素三拍。
 * 计数与标题同拍（最后一项复用 0），保证最后一个元素在 400ms 内落定。
 */
(function () {
  var beats = ['.hero h1', '.hero .lead', '.hero-actions', '.hero-count'];

  beats.forEach(function (selector, index) {
    var element = document.querySelector(selector);

    if (!element) {
      return;
    }

    element.setAttribute('data-reveal', '');
    element.style.setProperty('--reveal-index', String(index === 3 ? 0 : index));
    requestAnimationFrame(function () {
      element.classList.add('is-in');
    });
  });
})();

/*
 * 列表滚动入场：只在首次进入视口时播放，重复滚动不重播。
 * 错次封顶 4，避免条目多时最后一项等太久；无 IntersectionObserver 时由 motion.js 直接揭示。
 */
observeReveal(
  document.querySelectorAll('[data-reveal-list]'),
  function (element, index) {
    element.style.setProperty('--reveal-index', String(index));
    element.classList.add('is-in');
  },
  { maxStagger: 4 }
);
