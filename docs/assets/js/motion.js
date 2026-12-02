/*
 * [INPUT]: 读取 window.matchMedia 与 IntersectionObserver
 * [OUTPUT]: 导出 prefersReducedMotion 与 observeReveal
 * [POS]: 全站动效基础；所有入场动画的降级判断都走这里，页面脚本不各自检查
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */

export function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function observeReveal(elements, onReveal) {
  if (!elements.length) {
    return;
  }

  if (prefersReducedMotion() || !('IntersectionObserver' in window) || !window.IntersectionObserver) {
    elements.forEach(function (element, index) {
      onReveal(element, index);
    });
    return;
  }

  var observer = new window.IntersectionObserver(
    function (entries) {
      entries.forEach(function (entry, index) {
        if (!entry.isIntersecting) {
          return;
        }
        onReveal(entry.target, index);
        observer.unobserve(entry.target);
      });
    },
    { threshold: 0.15, rootMargin: '0px 0px -8% 0px' }
  );

  elements.forEach(function (element) {
    observer.observe(element);
  });
}
