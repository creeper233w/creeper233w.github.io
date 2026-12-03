/*
 * [INPUT]: 读取 window.matchMedia 与 IntersectionObserver
 * [OUTPUT]: 导出 prefersReducedMotion 与 observeReveal
 * [POS]: 全站动效基础；site.js 与各页面脚本的入场动画统一走这里，保证降级行为只有一份
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */

export function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function observeReveal(elements, onReveal, options) {
  if (!elements.length) {
    return;
  }

  var maxStagger = options && typeof options.maxStagger === 'number' ? options.maxStagger : Infinity;
  var Observer = window.IntersectionObserver;

  if (prefersReducedMotion() || typeof Observer !== 'function') {
    elements.forEach(function (element, index) {
      onReveal(element, Math.min(index, maxStagger));
    });
    return;
  }

  var revealed = 0;

  var observer = new Observer(
    function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) {
          return;
        }
        onReveal(entry.target, Math.min(revealed, maxStagger));
        revealed += 1;
        observer.unobserve(entry.target);
      });
    },
    { threshold: 0.15, rootMargin: '0px 0px -8% 0px' }
  );

  elements.forEach(function (element) {
    observer.observe(element);
  });
}
