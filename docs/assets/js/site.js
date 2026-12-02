/*
 * [INPUT]: 读取各页面内联主题初始化脚本写入的 data-mode，以及 data-theme-toggle 按钮
 * [OUTPUT]: 输出主题切换、localStorage 持久化和按钮动作文案
 * [POS]: 全站共享行为；每个页面都带 defer 加载它
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */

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
