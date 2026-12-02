# 主页重做与动效系统 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把主页收敛成只介绍实验的页面，抽出共用布局，加一层可降级的动效系统。

**Architecture:** 用 Jekyll 的 `_layouts/` 与 `_includes/` 收敛三个 HTML 的重复骨架；`tools.yml` 只保留通用字段；动效全部用 CSS 与 WAAPI，不引入依赖。

**Tech Stack:** HTML + CSS（oklch token、滚动驱动动画）+ 原生 JavaScript（ESM）+ Jekyll（legacy 构建，无插件）

**Spec:** `specs/2026-12-02-site-redesign-design.md`

## Global Constraints

- 不引入任何第三方运行时依赖；`package.json` 的 `dependencies` 保持为空。
- 不新增构建步骤；GitHub Pages 仍走 legacy Jekyll 构建。
- 每个 CSS 与 JS 文件的 L3 头注释必须同步更新（GEB 协议）。
- 文案规则：只断言当前存在的事实；不断言不存在的能力；不断言未来的状态；不描述实现方式。
- 颜色只从 `tokens.css` 取，不写十六进制或 oklch 字面量到组件样式。
- 所有动画必须有 `prefers-reduced-motion: reduce` 降级。
- 单文件不超过 800 行。

## Review Focus

1. **JS 禁用时的渲染。** 所有入场动画在无 JavaScript 时都不能让内容不可见——初始态必须是可见，由 JS/CSS 主动隐藏后再揭示，不能反过来。
2. **`prefers-reduced-motion` 下的计算器。** 步骤表必须直接完整出现，不能停在第一行。
3. **`tools.yml` 只有一条时的首页。** 计数显示 `01`，列表只有一行，不出现空行或错位。
4. **`tools.yml` 变成两条时的首页。** 数字自动变 `02`，卡片不重叠，交错入场按条目数伸缩。
5. **404 页与实验页共用布局后的路径。** `relative_url` 必须在 `/pages/` 子路径下仍解析正确。

---

### Task 1: 本地 Jekyll 预览环境

**Files:**
- Create: `Gemfile`
- Create: `.gitignore`（追加 `_site/`、`.jekyll-cache/`、`.bundle/`、`vendor/`）

**Interfaces:**
- Produces: `bundle exec jekyll build --source docs --destination docs/_site` 可用；后续所有任务的验证命令都依赖它。

- [ ] **Step 1: 确认 Ruby 可用**

本机 Ruby 3.4 已装在 `C:/Ruby34-x64`，未加入 PATH。每个终端先加：

```bash
export PATH="/c/Ruby34-x64/bin:$PATH"
```

Run: `ruby --version`
Expected: 输出 `ruby 3.4.x`。

若换机器且未安装：

```bash
winget install RubyInstallerTeam.RubyWithDevKit.3.4 --accept-package-agreements --accept-source-agreements --silent
```

该命令下载约 200MB，需要 5 分钟以上；用 `run_in_background: true` 执行，不要串在短命令里等。

- [ ] **Step 2: 写 Gemfile**

```ruby
source "https://rubygems.org"

gem "jekyll", "~> 4.3"
gem "webrick", "~> 1.8"

# Windows 上 _config.yml 的 timezone 字段需要这两个 gem
gem "tzinfo", "~> 2.0"
gem "tzinfo-data"
```

`tzinfo` 与 `tzinfo-data` 不可省略：Windows 缺少系统时区库，Jekyll 会在读到 `timezone: Asia/Shanghai` 时直接报 `MissingDependencyException`，构建中止。

- [ ] **Step 3: 安装并构建**

Run: `bundle install && bundle exec jekyll build --source docs --destination docs/_site`
Expected: 输出 `done in X seconds`，且 `docs/_site/index.html` 存在。

- [ ] **Step 4: 阻止计划文档进入发布产物**

`docs/_config.yml` 的 `exclude` 追加 `superpowers/`。

不加这条，`docs/superpowers/plans/` 会被原样复制到 `_site/` 并发布到线上——设计文档与实施计划都会变成公开网页。

Run: `jekyll build --source docs --destination docs/_site && ls docs/_site/`
Expected: 输出中没有 `superpowers/`。

- [ ] **Step 5: 补忽略规则**

`.gitignore` 追加：

```
docs/_site/
.jekyll-cache/
.bundle/
vendor/
```

Run: `git status --short`
Expected: 只出现 `Gemfile`、`Gemfile.lock`、`.gitignore`。

`Gemfile.lock` 提交进仓库，保证构建版本可复现。

- [ ] **Step 6: 提交**

```bash
git add Gemfile Gemfile.lock .gitignore docs/_config.yml
git commit -m "build: 加入本地 Jekyll 预览环境"
```

---

### Task 2: 抽出共用布局

**Files:**
- Create: `docs/_layouts/default.html`
- Create: `docs/_includes/head.html`
- Create: `docs/_includes/site-nav.html`
- Create: `docs/_includes/site-footer.html`
- Modify: `docs/index.html`（改为纯 front matter + 正文）
- Modify: `docs/404.html`
- Modify: `docs/pages/HandMakeGcdLcm.html`
- Modify: `docs/_config.yml`（新增 `updated:` 字段）

**Interfaces:**
- Consumes: `site.updated`（`_config.yml` 手写日期）
- Produces: 布局 `default`；页面通过 front matter 的 `styles`（字符串数组，值为 `assets/css/` 下文件名）与 `scripts`（字符串数组，值为 `assets/js/` 下文件名，以 `type="module"` 加载）追加资源。

- [ ] **Step 1: 写 `_includes/head.html`**

内容为现有三个页面 `<head>` 的并集。差异部分用 Liquid 展开：

```liquid
<link rel="stylesheet" href="{{ '/assets/css/tokens.css' | relative_url }}">
<link rel="stylesheet" href="{{ '/assets/css/base.css' | relative_url }}">
<link rel="stylesheet" href="{{ '/assets/css/site.css' | relative_url }}">
{% for style in page.styles %}
<link rel="stylesheet" href="{{ '/assets/css/' | append: style | relative_url }}">
{% endfor %}
```

主题初始化内联脚本原样搬入。`<title>`、`description`、`canonical`、OG 全部保留。

- [ ] **Step 2: 写 `_includes/site-nav.html` 与 `_includes/site-footer.html`**

`site-nav.html` 为现有 `<header class="site-nav">` 整块。
`site-footer.html` 为新的单行页脚：

```liquid
<footer class="site-footer">
  <div class="container footer-grid">
    <p class="footer-mark">creeper233w <span>/ lab</span></p>
    <p class="footer-copy"><a href="https://github.com/creeper233w/creeper233w.github.io">GitHub</a><span class="footer-dot">·</span><time datetime="{{ site.updated }}">{{ site.updated }}</time></p>
  </div>
</footer>
```

- [ ] **Step 3: 写 `_layouts/default.html`**

```liquid
<!DOCTYPE html>
<html lang="zh-CN" data-mode="dark">
<head>
{% include head.html %}
</head>
<body>
  <a class="skip" href="#main">跳到正文</a>
  {% include site-nav.html %}
  <main id="main">
{{ content }}
  </main>
  {% include site-footer.html %}
  <script src="{{ '/assets/js/site.js' | relative_url }}" defer></script>
  {% for script in page.scripts %}
  <script type="module" src="{{ '/assets/js/' | append: script | relative_url }}"></script>
  {% endfor %}
</body>
</html>
```

`<main>` 标签只由布局输出，页面正文不再自带 `<main>`。
需要额外 class 的页面（目前只有 404）通过 front matter 的 `main_class` 传入：

```liquid
<main id="main"{% if page.main_class %} class="{{ page.main_class }}"{% endif %}>
```

404 的 front matter 写 `main_class: "notfound"`。

- [ ] **Step 4: 改写三个页面**

`index.html` 的 front matter：

```yaml
---
layout: default
title: "Creeper233w 的实验架"
description: "一个持续增加小工具和实验的 GitHub Pages 仓库，每个实验都能直接打开。"
---
```

正文保留 `<main>` 内部内容，删掉 `<main>` 标签本身。
`404.html` 追加 `permalink: /404.html` 与 `main_class`。
`HandMakeGcdLcm.html` 追加：

```yaml
styles:
  - gcd-lcm.css
scripts:
  - gcd-lcm.js
```

- [ ] **Step 5: 加 `updated` 字段**

`docs/_config.yml` 追加：

```yaml
updated: "2026-12-02"
```

- [ ] **Step 6: 构建并逐页比对**

Run: `bundle exec jekyll build --source docs --destination docs/_site`
Expected: 构建成功。

Run: `grep -c "site-nav" docs/_site/index.html docs/_site/404.html docs/_site/pages/HandMakeGcdLcm.html`
Expected: 每个文件输出 `1`（导航只出现一次，未被复制两遍）。

- [ ] **Step 7: 在浏览器里逐页检查**

Run: `bundle exec jekyll serve --source docs --detach`
用 agent-browser 打开 `http://127.0.0.1:4000/`、`/404.html`、`/pages/HandMakeGcdLcm.html`，确认三个页面的导航、页脚、主题切换按钮都正常，控制台无 404。

- [ ] **Step 8: 提交**

```bash
git add docs/_layouts docs/_includes docs/index.html docs/404.html docs/pages/HandMakeGcdLcm.html docs/_config.yml
git commit -m "refactor: 抽出共用布局与页脚"
```

---

### Task 3: 数据层收敛

**Files:**
- Modify: `docs/_data/tools.yml`
- Modify: `docs/index.html`

**Interfaces:**
- Produces: `tools.yml` 每条只有 `number / title / url / summary / tags / status` 六个字段。

- [ ] **Step 1: 删除 `example` 整块**

`docs/_data/tools.yml` 里 `example:` 及其全部子字段删除。保留其余六个字段。

- [ ] **Step 2: 删除首页预览表**

`docs/index.html` 删除 `<aside class="tool-record">` 整块，以及 `.tool` 的两栏网格。

- [ ] **Step 3: 验证没有残留引用**

Run: `grep -n "tool-record\|example\." docs/index.html`
Expected: 无输出。

Run: `bundle exec jekyll build --source docs --destination docs/_site && grep -c "record-table" docs/_site/index.html`
Expected: `0`。

- [ ] **Step 4: 提交**

```bash
git add docs/_data/tools.yml docs/index.html
git commit -m "refactor: 实验清单只保留通用字段"
```

---

### Task 4: 排版 token 分层

**Files:**
- Modify: `docs/assets/css/tokens.css`
- Modify: `docs/assets/css/base.css`

**Interfaces:**
- Produces: `--tracking-display`、`--tracking-title`、`--tracking-body`、`--tracking-small` 四个字距 token。

- [ ] **Step 1: 定义四个 token**

`tokens.css` 的 `:root` 中，把原来的 `--tracking-display: -0.03em` 扩为：

```css
--tracking-display: -0.03em;
--tracking-title: -0.015em;
--tracking-body: 0;
--tracking-small: 0.01em;
```

- [ ] **Step 2: 按层级引用**

`base.css`：

```css
h1 { letter-spacing: var(--tracking-display); }
h2 { letter-spacing: var(--tracking-display); }
h3 { letter-spacing: var(--tracking-title); }
body { letter-spacing: var(--tracking-body); }
```

并把 h1/h2/h3 共用的 `letter-spacing: var(--tracking-display)` 从合并规则里移除。
`--text-sm` 及以下的组件在各自样式里加 `letter-spacing: var(--tracking-small)`（只改 `site.css` 与 `gcd-lcm.css` 中已有的小字规则：`.nav-link`、`.tag`、`.record-head`、`.hero-side dt`、`.tool-spec dt`、`.reading-label`）。

- [ ] **Step 3: 视觉核对**

Run: `bundle exec jekyll serve --source docs --detach`
用 agent-browser 打开首页与计算器页，截图对比改前改后。确认大标题未变松、小字未变挤。

- [ ] **Step 4: 提交**

```bash
git add docs/assets/css/tokens.css docs/assets/css/base.css docs/assets/css/site.css docs/assets/css/gcd-lcm.css
git commit -m "style: 字距按字号分层"
```

---

### Task 5: 主页内容重写

**Files:**
- Modify: `docs/index.html`
- Modify: `docs/assets/css/site.css`

**Interfaces:**
- Consumes: `site.data.tools | size`、`site.updated`
- Produces: `.hero-count` 组件（标签 + hairline + 大数字）

- [ ] **Step 1: 删掉英雄区右栏的规格表**

`index.html` 删除 `<aside class="hero-side">` 整块。

- [ ] **Step 2: 换成实验计数**

同一位置改为：

```liquid
{% assign experiment_count = site.data.tools | size %}
<aside class="hero-count" aria-label="实验总数">
  <p class="hero-count-label">EXPERIMENTS</p>
  <p class="hero-count-value">{{ experiment_count | prepend: "00" | slice: -2, 2 }}</p>
</aside>
```

`prepend: "00"` 再 `slice: -2, 2` 得到两位零填充：1 → `01`，12 → `12`，123 → `23`。
超过 99 个实验时去掉 `prepend` 与 `slice`，直接输出 `experiment_count`。

- [ ] **Step 3: 删除多余文案**

删除以下内容：

- 实验架标题旁的副标题 `<p>目前 N 个……</p>`
- 「实验记录」整节 `<section class="log">`
- 卡片里的「打开实验」链接（标题本身已是链接）
- Hero 的「纯静态，无后端。」`<span class="hero-note">`

- [ ] **Step 4: 加计数样式**

`site.css` 新增：

```css
.hero-count {
  border-left: var(--rule-hair) solid var(--color-rule);
  padding-left: var(--space-xl);
  align-self: stretch;
  display: grid;
  align-content: center;
}

.hero-count-label {
  padding-bottom: var(--space-sm);
  border-bottom: var(--rule-hair) solid var(--color-rule);
  margin-bottom: var(--space-lg);
  font-family: var(--font-outlier);
  font-size: var(--text-xs);
  letter-spacing: 0.14em;
  color: var(--color-muted);
}

.hero-count-value {
  font-family: var(--font-outlier);
  font-size: clamp(4rem, 7.5vw, 7.5rem);
  line-height: 0.95;
  letter-spacing: -0.05em;
  font-variant-numeric: tabular-nums;
  color: var(--color-ink);
}
```

- [ ] **Step 5: 验证计数随数据变化**

Run: `bundle exec jekyll build --source docs --destination docs/_site && grep -o 'hero-count-value">[0-9]*' docs/_site/index.html`
Expected: 输出 `hero-count-value">01`。

追加验证：复制一份 `tools.yml` 到临时位置，在原文件末尾追加一条（`number: "02"`、`title: "临时"`、`url: "/pages/HandMakeGcdLcm.html"`），重新构建，确认输出 `hero-count-value">02`。然后用备份还原 `tools.yml`，重新构建确认回到 `01`。

- [ ] **Step 6: 移动端核对**

用 agent-browser 设 390×844，确认计数块在标题下方、不溢出。

窄屏样式追加到 `site.css` 的 `@media (max-width: 60rem)` 块：

```css
.hero-count {
  border-left: 0;
  border-top: var(--rule-hair) solid var(--color-rule);
  padding-left: 0;
  padding-top: var(--space-lg);
  margin-top: var(--space-xl);
  display: flex;
  align-items: baseline;
  gap: var(--space-md);
}

.hero-count-label {
  margin-bottom: 0;
  padding-bottom: 0;
  border-bottom: 0;
}

.hero-count-value { font-size: clamp(3rem, 14vw, 4.5rem); }
```

窄屏改为横向排列（标签在左、数字在右），避免竖向占掉半屏。

- [ ] **Step 7: 提交**

```bash
git add docs/index.html docs/assets/css/site.css
git commit -m "feat: 主页只保留实验与实验数"
```

---

### Task 6: 文案规则与自动校验

**Files:**
- Modify: `AGENTS.md`
- Modify: `docs/AGENTS.md`
- Create: `tests/copy-rules.test.mjs`
- Modify: `package.json`

**Interfaces:**
- Produces: `npm test` 同时运行计算核心测试与文案规则测试。

- [ ] **Step 1: 写失败测试**

`tests/copy-rules.test.mjs`：

```js
import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import test from 'node:test';

const BANNED = ['免登录', '无后端', '纯静态', '不需要登录'];

for (const file of globSync('docs/**/*.{html,yml}', { exclude: (p) => p.includes('_site') })) {
  test(`${file} 不包含对实现方式的断言`, () => {
    const text = readFileSync(file, 'utf8');
    for (const phrase of BANNED) {
      assert.ok(!text.includes(phrase), `${file} 含禁用短语「${phrase}」`);
    }
  });
}
```

`exclude` 必须排除 `_site`：构建产物由源文件生成，扫它会重复报错。

该文件自身的 L3 头注释：

```js
/*
 * [INPUT]: 读取 docs/ 下全部 HTML 与 YAML 源文件
 * [OUTPUT]: 输出文案规则用例：断言页面不含对实现方式的描述
 * [POS]: 仓库纪律测试；与计算核心测试并列，由 npm test 统一运行
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
```

- [ ] **Step 2: 运行确认失败**

Run: `node --test tests/copy-rules.test.mjs`
Expected: FAIL，指出 `docs/index.html` 含「纯静态」。

- [ ] **Step 3: 清理现有文案**

删除 `docs/index.html` 中命中的短语。原文案「每个实验独立、能直接打开。这里放小工具、计算实验和它们的做法。」改为「每个实验独立。这里放小工具、计算实验和它们的做法。」

- [ ] **Step 4: 运行确认通过**

Run: `node --test tests/copy-rules.test.mjs`
Expected: 全部 PASS。

- [ ] **Step 5: 把规则写进 AGENTS.md**

`AGENTS.md` 新增一节：

```markdown
<copy>
只断言当前存在的事实。
不断言不存在的能力。
不断言未来的状态。
不描述实现方式（静态、无后端、免登录、纯 HTML）。
Avoid unnecessary secondary labels and descriptions. Let the layout do the explaining.
判断方法：删掉这句话，读者是否仍然看得懂？看得懂就删。
</copy>
```

- [ ] **Step 6: 接入 npm test**

`package.json`：

```json
"scripts": {
  "test": "node --test tests/"
}
```

- [ ] **Step 7: 提交**

```bash
git add tests/copy-rules.test.mjs package.json AGENTS.md docs/AGENTS.md
git commit -m "test: 文案规则自动化，禁止对实现方式的断言"
```

---

### Task 7: 动效基础

**Files:**
- Modify: `docs/assets/css/tokens.css`
- Create: `docs/assets/js/motion.js`

**Interfaces:**
- Produces:
  - CSS token `--stagger: 90ms`、`--stagger-scroll: 80ms`、`--reveal-distance: 12px`
  - `motion.js` 导出 `prefersReducedMotion()` 与 `observeReveal(elements, onReveal)`

- [ ] **Step 1: 加 token**

`tokens.css` 追加：

```css
--stagger: 90ms;
--stagger-scroll: 80ms;
--reveal-distance: 12px;
```

- [ ] **Step 2: 写 `motion.js`**

```js
export function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function observeReveal(elements, onReveal) {
  if (!elements.length) return;
  if (prefersReducedMotion() || !('IntersectionObserver' in window)) {
    elements.forEach(function (el) { onReveal(el, 0); });
    return;
  }
  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry, index) {
      if (!entry.isIntersecting) return;
      onReveal(entry.target, index);
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.15, rootMargin: '0px 0px -8% 0px' });
  elements.forEach(function (el) { observer.observe(el); });
}
```

- [ ] **Step 3: 写测试**

`motion.js` 依赖 `window`，测试前用 Node 的全局桩模拟：

```js
import assert from 'node:assert/strict';
import test from 'node:test';

globalThis.window = {
  matchMedia: (query) => ({ matches: query.includes('reduce') })
};
globalThis.IntersectionObserver = undefined;

const { observeReveal, prefersReducedMotion } = await import('../docs/assets/js/motion.js');

test('减少动效时立即回调', () => {
  assert.equal(prefersReducedMotion(), true);
  const seen = [];
  observeReveal([{}, {}], (el, index) => seen.push(index));
  assert.deepEqual(seen, [0, 1]);
});

test('无 IntersectionObserver 时立即回调', () => {
  globalThis.window.matchMedia = () => ({ matches: false });
  const seen = [];
  observeReveal([{}], (el, index) => seen.push(index));
  assert.deepEqual(seen, [0]);
});
```

- [ ] **Step 4: 运行**

Run: `node --test tests/motion.test.mjs`
Expected: 两条用例 PASS。

- [ ] **Step 5: 提交**

```bash
git add docs/assets/css/tokens.css docs/assets/js/motion.js tests/motion.test.mjs
git commit -m "feat: 动效基础工具与错次 token"
```

---

### Task 8: 首屏入场编排

**Files:**
- Modify: `docs/index.html`
- Modify: `docs/assets/css/site.css`
- Modify: `docs/assets/js/site.js`

**Interfaces:**
- Consumes: `observeReveal`、`prefersReducedMotion`（Task 7）

- [ ] **Step 1: 加初始态 class**

`index.html` 的 `<html>` 改为 `class="js"` 由内联脚本添加（已有）。给首屏元素加 `data-reveal`：主标题、引导句、入口按钮。

实验计数块 `hero-count` 与主标题同属一个节拍，共用 `--reveal-index: 0`，不单独占一个错次。
否则四个元素会把总时长推到 490ms，超过设计规定的 400ms。

- [ ] **Step 2: 写 CSS 初始态与终态**

```css
.js [data-reveal] { opacity: 0; transform: translateY(var(--reveal-distance)); }
.js [data-reveal].is-in {
  opacity: 1;
  transform: none;
  transition:
    opacity var(--dur-short) var(--ease-out),
    transform var(--dur-short) var(--ease-out);
  transition-delay: calc(var(--reveal-index, 0) * var(--stagger));
}
@media (prefers-reduced-motion: reduce) {
  .js [data-reveal] { opacity: 1; transform: none; transition: none; }
}
```

**关键：初始态只在 `.js` 下生效**，禁用 JS 时内容立即可见。

- [ ] **Step 3: 写编排脚本**

`site.js` 追加：

```js
var beats = ['.hero h1', '.hero .lead', '.hero-actions', '.hero-count'];
beats.forEach(function (selector, index) {
  var el = document.querySelector(selector);
  if (!el) return;
  el.setAttribute('data-reveal', '');
  // 计数与标题同拍，不占独立错次
  el.style.setProperty('--reveal-index', String(index === 3 ? 0 : index));
  requestAnimationFrame(function () { el.classList.add('is-in'); });
});
```

四个元素三拍：0 / 90 / 180ms，单元素 220ms，最后一个落定在 400ms。

- [ ] **Step 4: 验证三种状态**

Run: `bundle exec jekyll serve --source docs --detach`

用 agent-browser 分别验证：

1. 正常：打开首页，首屏元素依次浮现。
2. 减少动效：`--reduced-motion`，元素直接出现无位移。
3. 禁用 JS：`--disable-javascript`，元素立即可见。

- [ ] **Step 5: 提交**

```bash
git add docs/index.html docs/assets/css/site.css docs/assets/js/site.js
git commit -m "feat: 首屏入场编排"
```

---

### Task 9: 列表滚动入场与导航材质

**Files:**
- Modify: `docs/index.html`
- Modify: `docs/assets/css/site.css`
- Modify: `docs/assets/js/site.js`

**Interfaces:**
- Consumes: `observeReveal`（Task 7）

- [ ] **Step 1: 给列表项加标记**

`index.html` 的每个 `<li class="tool">` 加 `data-reveal-list`。

- [ ] **Step 2: 写样式**

```css
.js [data-reveal-list] { opacity: 0; transform: translateY(var(--reveal-distance)); }
.js [data-reveal-list].is-in {
  opacity: 1;
  transform: none;
  transition:
    opacity var(--dur-long) var(--ease-out),
    transform var(--dur-long) var(--ease-out);
  transition-delay: calc(var(--reveal-index, 0) * var(--stagger-scroll));
}
```

- [ ] **Step 3: 接入观察器**

`site.js` 追加：

```js
observeReveal(document.querySelectorAll('[data-reveal-list]'), function (el, index) {
  el.style.setProperty('--reveal-index', String(Math.min(index, 4)));
  el.classList.add('is-in');
});
```

上限 4，避免条目多时最后一项等太久。

- [ ] **Step 4: 导航材质**

`site.css` 的 `.site-nav` 改为：

```css
.site-nav {
  position: sticky;
  top: 0;
  z-index: var(--z-sticky-nav);
  background: color-mix(in oklab, var(--color-paper) 82%, transparent);
  backdrop-filter: blur(18px) saturate(160%);
  border-bottom: 0;
}

@supports not (backdrop-filter: blur(1px)) {
  .site-nav { background: var(--color-paper); border-bottom: var(--rule-hair) solid var(--color-rule); }
}
```

- [ ] **Step 5: 验证**

用 agent-browser 滚动首页，确认导航半透明、内容从其下滚过，且文字仍可读。切到浅色模式再看一次。

- [ ] **Step 6: 提交**

```bash
git add docs/index.html docs/assets/css/site.css docs/assets/js/site.js
git commit -m "feat: 列表滚动入场与导航材质"
```

---

### Task 10: 页面切换过渡

**Files:**
- Modify: `docs/_includes/head.html`
- Modify: `docs/assets/css/site.css`
- Modify: `docs/index.html`

**Interfaces:**
- Produces: `@view-transition { navigation: auto; }` 生效；首页卡片标题与实验页 h1 共享 `view-transition-name`。

- [ ] **Step 1: 开启跨文档过渡**

`head.html` 的样式表之前插入：

```html
<style>@view-transition { navigation: auto; }</style>
```

- [ ] **Step 2: 定义共享元素名**

`index.html` 卡片标题的 `<a>` 加 `style="view-transition-name: tool-title"`。
`HandMakeGcdLcm.html` 的 `<h1>` 加同样的 `view-transition-name: tool-title`。

只在计算器页用，因为只有一个实验；第二个实验加入时改为按 `tool.number` 生成名字（写进 `AGENTS.md` 待办）。

- [ ] **Step 3: 降级**

不加 `@supports` 判断：不支持的浏览器忽略该规则，导航照常。

必须验证一个边界：从**实验页返回首页**。共享元素名必须全局唯一，若两张页面的 h1 同时带同名标记且同时存在于渲染树，浏览器会放弃整个过渡且不报错。提交前在浏览器控制台确认无 `Invalid view-transition-name` 警告。

- [ ] **Step 4: 验证**

用 agent-browser 从首页点卡片标题到计算器页，确认标题有共享元素过渡；在 Firefox 中确认直接跳转、无报错。

- [ ] **Step 5: 提交**

```bash
git add docs/_includes/head.html docs/assets/css/site.css docs/index.html docs/pages/HandMakeGcdLcm.html
git commit -m "feat: 页面切换共享元素过渡"
```

---

### Task 11: 计算器动画可打断

**Files:**
- Modify: `docs/assets/css/gcd-lcm.css`
- Modify: `docs/assets/js/gcd-lcm.js`

**Interfaces:**
- Consumes: `prefersReducedMotion`（Task 7）

- [ ] **Step 1: 把 `@keyframes` 换成可取消的类**

`gcd-lcm.css` 删除 `@keyframes step-write` 与 `@keyframes factor-write`，改为：

```css
.steps-table tbody tr { opacity: 0; transform: translateY(10px); }
.steps-table tbody tr.is-in {
  opacity: 1;
  transform: none;
  transition:
    opacity var(--dur-long) var(--ease-out),
    transform var(--dur-long) var(--ease-out);
  transition-delay: calc(var(--step-delay, 0ms));
}
@media (prefers-reduced-motion: reduce) {
  .steps-table tbody tr { opacity: 1; transform: none; transition: none; }
}
```

- [ ] **Step 2: 逐行揭示改为可取消**

`gcd-lcm.js` 的 `renderSteps` 改为：插入行时设置 `--step-delay`，然后用 `requestAnimationFrame` 按同一延迟添加 `is-in`。改输入时 `stepsBody.replaceChildren()` 会直接移除行，过渡随之中断。

延迟计算保持现有公式，但上限改为 `STEP_DELAY_MAX = 120`。

- [ ] **Step 3: 数字滚动**

`render` 中把 GCD/LCM 的输出改为从 0 滚到结果，用 `--dur-short`：

```js
function rollNumber(output, target) {
  if (prefersReducedMotion()) { output.textContent = formatNumber(target); return; }
  var start = performance.now();
  function frame(now) {
    var t = Math.min(1, (now - start) / 220);
    var eased = 1 - Math.pow(1 - t, 3);
    output.textContent = formatNumber(Math.round(target * eased));
    if (t < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
```

- [ ] **Step 4: 验证中断**

用 agent-browser 输入 12/18，点计算，在步骤表动画进行到一半时修改第一个输入框。确认步骤表立即清空、无残留半透明行。

- [ ] **Step 5: 验证减少动效**

`--reduced-motion` 下重跑，确认步骤表一次性完整出现，数字直接是终值。

- [ ] **Step 6: 运行计算核心测试**

Run: `node --test tests/gcd-core.test.mjs`
Expected: 全部 PASS（算法未改）。

- [ ] **Step 7: 提交**

```bash
git add docs/assets/css/gcd-lcm.css docs/assets/js/gcd-lcm.js
git commit -m "feat: 计算器动画可打断"
```

---

### Task 12: 文档同步

**Files:**
- Modify: `AGENTS.md`
- Modify: `docs/AGENTS.md`
- Modify: `docs/pages/AGENTS.md`
- Modify: `docs/assets/AGENTS.md`
- Modify: 各新增文件的 L3 头注释

- [ ] **Step 1: 更新 L1**

`AGENTS.md` 的 `<directory>` 加上 `docs/_layouts/` 与 `docs/_includes/`；`<config>` 加上 `Gemfile`；追加 `<copy>` 规则节。

- [ ] **Step 2: 更新 L2**

`docs/AGENTS.md` 成员列表加上 `_layouts/`、`_includes/`，并改写 `index.html` 与 `404.html` 的描述（现在是「只写正文，骨架来自 default 布局」）。

- [ ] **Step 3: 全量检查 L3**

每个新建文件顶部必须有 `[INPUT] / [OUTPUT] / [POS] / [PROTOCOL]` 四行。用 grep 检查：

Run: `grep -L "\[PROTOCOL\]" docs/_layouts/*.html docs/_includes/*.html docs/assets/js/motion.js`
Expected: 无输出。

- [ ] **Step 4: 提交**

```bash
git add AGENTS.md docs/AGENTS.md docs/pages/AGENTS.md docs/assets/AGENTS.md docs/_layouts docs/_includes docs/assets/js/motion.js
git commit -m "docs: 同步 GEB 文档"
```

---

### Task 13: 整体验收

**Files:**
- 无新增

- [ ] **Step 1: 全量测试**

Run: `npm test`
Expected: 全部 PASS。

- [ ] **Step 2: 构建**

Run: `bundle exec jekyll build --source docs --destination docs/_site`
Expected: 成功，无 Liquid 警告。

- [ ] **Step 3: 逐条核对验收标准**

用 agent-browser 在 1440×900 与 390×844 下逐条验证设计文档的 8 条验收：

1. 首屏只有标题、引导句、入口按钮、实验数
2. 500px 宽能看到列表第一行
3. `prefers-reduced-motion` 下无位移动画
4. 禁用 JS 时主页与计算器可读
5. 三个页面共用 nav 与页脚
6. `node --test tests/` 通过
7. 搜不到禁用短语
8. 追加一条 `tools.yml` 后数字变 `02`

- [ ] **Step 4: 清理临时文件**

删除 `.tmp-mockup/`。

- [ ] **Step 5: 提交**

```bash
git add -A
git commit -m "chore: 清理临时预览文件"
```
