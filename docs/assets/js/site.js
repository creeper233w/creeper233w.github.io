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
 * 首屏入场：标题与实验计数同拍，引导句错后一拍。
 * 显式写拍号，避免增删元素时错次被隐式改变。
 */
(function () {
  var beats = [
    ['.hero h1', 0],
    ['.hero .lead', 1],
    ['.hero-count', 0]
  ];

  beats.forEach(function (beat) {
    var element = document.querySelector(beat[0]);

    if (!element) {
      return;
    }

    element.setAttribute('data-reveal', '');
    element.style.setProperty('--reveal-index', String(beat[1]));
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
