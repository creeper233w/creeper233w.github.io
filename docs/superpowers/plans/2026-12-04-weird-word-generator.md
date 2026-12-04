# Weird Words（雷霆词汇生成器）实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在站点新增 02 号实验页 `Weird Words / 雷霆词汇生成器`，实现高度可定制的词库、模板 DSL 与可打断的槽位落锁动效，并在首页双语卡片与多标签高亮中上线。

**Architecture:** 沿用 01 号实验的「纯计算核心 + DOM 适配器 + 独立 CSS」三层结构。`weird-word-core.js` 纯函数处理词库解析、模板 DSL 词法、有机穿插与批量排重；`weird-word.js` 管理 `localStorage` 配置持久化、槽位滚动落锁动画、悬停同槽位共振、锁定/单卡重抽与自定义工坊交互；`docs/index.html` 与 `site.css` 小幅扩展以支持可选 `subtitle` 与多标签 `highlight`。

**Tech Stack:** HTML + CSS（`tokens.css` oklch 变量）+ 原生 ESM JavaScript + Node `node:test` + Jekyll legacy 构建

**Spec:** `specs/2026-12-03-weird-word-generator-design.md`

## Global Constraints

- 不引入任何第三方运行时依赖或外部构建步骤；GitHub Pages 仍走 legacy Jekyll 构建。
- 所有 CSS/JS/HTML/YAML 与目录 `AGENTS.md` 必须附带或更新 GEB `[PROTOCOL]` L3/L2 头注释。
- 颜色只从 `docs/assets/css/tokens.css` 取 CSS 变量，不在组件样式中硬编码颜色字面量。
- 文案纪律（`tests/copy-rules.test.mjs`）：不得包含「免登录」「无后端」「纯静态」「不需要登录」「安全整数」，只断言当前存在的事实。
- 动效降级统一依赖 `docs/assets/js/motion.js` 的 `prefersReducedMotion()` 与 CSS `@media (prefers-reduced-motion: reduce)`；连续触发时旧帧通过 `renderGeneration` 代数自然退出。
- 单文件不超过 800 行。

## Review Focus

1. **Unicode/Emoji 与重复字符输入进单字池。** 用户粘贴带逗号、空格、Emoji 或重复字的字符串时，`parseCharsInput` 必须用 `Array.from` 按 Unicode 码点切分并去重，不能把代理对（surrogate pair）劈成乱码。
2. **模板里含纯字面量、未闭合大括号或未知 `{abc}`。** `tokenizeTemplate` 把 `{词}` 识别为词槽，把未闭合 `{` 或 `{abc}` 保留为普通 `literal`，同时 `validateTemplate` 拒绝空串、纯字面量（0 个槽位）和重复模板。
3. **有机穿插与同槽位重复约束冲突。** 例如 `ABCCD` 或 `AA`：相同字母绑定的槽位（如 `CC` 或 `AA`）绝不能被合并为常用组合，只有各出现 1 次且相邻的槽位对（如 `AB`）才可参与有机穿插；且单批开启「低频防扎堆」时 `n >= 2` 最多 `Math.floor(n / 2)` 个词触发有机穿插，`n === 1` 不受 `floor(1/2)=0` 封杀。
4. **单字池被清空或常用组合池为空时的生成兜底。** 池为空或组合词空间极小（如单字池只有 1 个字配 `ABCCD` 模板）时，`generateBatch` 不得死循环或抛异常；可用字不足以区分不同变量时降级为允许复用，单字池为空时对纯 `{词}` 模板仍可生成，依赖单字槽位时返回明确错误态。
5. **连续狂按空格或连点按钮打断动画。** `weird-word.js` 的 `renderGeneration` 每次生成与重置必须递增，飞行中的 `requestAnimationFrame` 检测到代数不匹配立即退出，不把旧结果写回卡片；同时在输入框、滑块、文本域内按空格不得误触全局重新生成。

---

### Task 1: 纯核心引擎 `weird-word-core.js` 与单元测试

**Files:**
- Create: `docs/assets/js/weird-word-core.js`
- Create: `tests/weird-word-core.test.mjs`

**Interfaces:**
- Produces（导出自 `docs/assets/js/weird-word-core.js`）：
  - `DEFAULT_CHARS: string[]`（共 33 字：原 27 字 + 常用组合拆出的 `间、老、弟、舒、破、解`）
  - `DEFAULT_PHRASES: string[]`（10 个：`猪咪、阴间、骚刚、雷霆、老弟、闹麻、舒嫩、炸绷、炸刚、破解`）
  - `DEFAULT_TEMPLATES: string[]`（`['AB', 'ABC', 'ABCCD', 'AB是个啥CD']`）
  - `DEFAULT_CONFIG: { chars: string[], phrases: string[], templates: Array<{ pattern: string, enabled: boolean }>, count: number, phraseChance: number, preventCluster: boolean }`
  - `parseCharsInput(raw: string): string[]`
  - `parsePhrasesInput(raw: string): string[]`
  - `extractCharsFromPhrases(phrases: string[]): string[]`
  - `tokenizeTemplate(pattern: string): Array<{ type: 'char', slot: string } | { type: 'phrase' } | { type: 'literal', value: string }>`
  - `validateTemplate(pattern: string, existingPatterns?: string[]): { ok: true, normalized: string } | { ok: false, reason: 'empty' | 'no-slot' | 'duplicate' }`
  - `templateNeedsChars(pattern: string): boolean`
  - `generateWord(config: { chars: string[], phrases: string[], pattern: string, allowOrganicPhrase?: boolean, rng?: () => number }): { ok: true, text: string, template: string, usedPhrase: boolean, parts: Array<{ type: 'char' | 'phrase' | 'literal', text: string, slot?: string }> } | { ok: false, reason: 'no-chars' | 'invalid-template' }`
  - `generateBatch(options: { chars: string[], phrases: string[], templates: string[], count: number, phraseChance: number, preventCluster: boolean, lockedTexts?: string[], rng?: () => number }): { ok: true, items: Array<ReturnType<typeof generateWord>> } | { ok: false, reason: 'no-templates' | 'no-chars' }`

- [ ] **Step 1: 编写覆盖默认词库、解析器、DSL 词法与校验、有机穿插、批量防扎堆与兜底的失败测试**

在 `tests/weird-word-core.test.mjs` 中编写以下测试套件：
- 默认数据测试：断言 `DEFAULT_CHARS` 长度为 33 且包含 `间`、`老`、`弟`、`舒`、`破`、`解`；`DEFAULT_PHRASES` 长度为 10；`DEFAULT_TEMPLATES` 等于 `['AB', 'ABC', 'ABCCD', 'AB是个啥CD']`。
- 解析器测试（含 Review Focus #1）：
  - `parseCharsInput('雷, 霆、痞 绷\n雷😀')` 返回 `['雷', '霆', '痞', '绷', '😀']`（Unicode 码点切分、去分隔符、去重保序）。
  - `parsePhrasesInput('猪咪, 阴间、猪咪\n老弟 闹麻')` 返回 `['猪咪', '阴间', '老弟', '闹麻']`。
  - `extractCharsFromPhrases(['猪咪', '猪头'])` 返回 `['猪', '咪', '头']`。
- DSL 词法与校验测试（含 Review Focus #2）：
  - `tokenizeTemplate('AB是个啥CD')` 返回 `[char:A, char:B, literal:'是个啥', char:C, char:D]`。
  - `tokenizeTemplate('{词}大王{abc}{')` 返回 `[phrase, literal:'大王{abc}{']`。
  - `validateTemplate('   ')` 返回 `{ ok: false, reason: 'empty' }`；`validateTemplate('哈哈哈')` 返回 `{ ok: false, reason: 'no-slot' }`；`validateTemplate('AB', ['AB'])` 返回 `{ ok: false, reason: 'duplicate' }`；`validateTemplate(' AABB ', ['AB'])` 返回 `{ ok: true, normalized: 'AABB' }`。
- `generateWord` 约束测试（含 Review Focus #3 & #4）：
  - `ABCCD` 在未触发穿插时，两个 `C` 对应的 `parts` 字符必定相同，且 `A !== B !== C !== D`（当字库 >= 4）。
  - 单字池只有 `['雷']` 时生成 `ABCCD` 不崩溃且返回 `雷雷雷雷雷`。
  - 模板 `AA` 即使 `allowOrganicPhrase: true` 与 `rng: () => 0` 也绝不触发有机穿插（重复绑定槽位不可拆散替换）。
  - 模板 `AB` 在 `allowOrganicPhrase: true` 且 `rng: () => 0` 时返回 `usedPhrase: true` 且 `parts` 仅含一个 `{ type: 'phrase' }`。
  - 模板 `{词}A` 在常用组合池为空时退化为随机两字（`parts` 含 `{ type: 'phrase', text: <2字> }`）而不是报错；纯 `{词}` 在单字池为空时仍可从常用组合池生成。
  - 单字池为空且模板为 `AB` 时返回 `{ ok: false, reason: 'no-chars' }`。
- `generateBatch` 批量与防扎堆测试（含 Review Focus #3 & #4）：
  - `count: 4, phraseChance: 1, preventCluster: true` 时，`usedPhrase` 为 `true` 的非显式 `{词}` 词条数量不超过 `2`（`Math.floor(4 / 2)`）。
  - `count: 1, phraseChance: 1, preventCluster: true` 时，`usedPhrase` 允许为 `true`（`n === 1` 不被 `floor(1/2)=0` 阻断）。
  - 传入 `lockedTexts: ['猪咪']` 且字库/词库有其他可选项时，批量新生成词尽量避开 `'猪咪'`；当组合空间仅有 1 种输出（如单字池 `['雷']`、模板 `['A']`、无组合、`count: 3`）时，仍返回 3 条且不死循环。

- [ ] **Step 2: 运行测试确认失败**

Run: `npm test`
Expected: FAIL，`weird-word-core.js` 尚未创建，导入报错。

- [ ] **Step 3: 实现 `docs/assets/js/weird-word-core.js`**

在文件顶部写入 GEB L3 头注释（INPUT/OUTPUT/POS/PROTOCOL），实现上述所有导出函数与常量：
- `DEFAULT_CHARS` 去重保留 33 个字符；`DEFAULT_CONFIG` 使用函数或深拷贝友好的结构（导出只读基线并用 `createDefaultConfig()` 或按需拷贝避免污染）。
- `tokenizeTemplate` 用正则或单次扫描识别 `{词}` 与 `[A-Z]`，合并相邻普通字符为一个 `literal` token。
- `generateWord`：
  1. 若模板非合法字符串或无槽位，返回 `{ ok: false, reason: 'invalid-template' }`。
  2. 统计每个大写字母槽位出现的次数；遍历 token 序列找出「无显式 `{词}` 时，相邻且各自全局仅出现 1 次的连续槽位对」索引集合 `eligiblePairs`。
  3. 当 `allowOrganicPhrase && phrases.length > 0 && eligiblePairs.length > 0 && rng() < phraseChance` 成立（或由调用方提前掷骰传 `forceOrganicPhrase`）：随机挑一对合并为一个 `phrase` 槽位。
  4. 为剩余出现的大写字母分配单字：优先从 `chars` 中洗牌/无放回抽取不同字符；若 `chars.length === 0` 且存在单字槽位，返回 `{ ok: false, reason: 'no-chars' }`；若可用不重复字符耗尽，从 `chars` 中随机兜底。
  5. 为 `{词}` 槽位从 `phrases` 抽取（若 `phrases` 为空，则从 `chars` 抽 2 个字拼接）。
- `generateBatch`：
  - 若可用模板列表为空，返回 `{ ok: false, reason: 'no-templates' }`；若所有模板都需要单字且 `chars.length === 0`，返回 `{ ok: false, reason: 'no-chars' }`。
  - 计算 `organicBudget = preventCluster ? (count <= 1 ? count : Math.floor(count / 2)) : count`。
  - 对每个槽位尝试最多 40 次避开 `seen`（初始化自 `lockedTexts`），优先保证输出满 `count` 条且不超过 `organicBudget`。
  - 严格控制文件行数远低于 800 行。

- [ ] **Step 4: 运行测试确认通过**

Run: `npm test`
Expected: PASS，全部原有测试与 `tests/weird-word-core.test.mjs` 通过。

- [ ] **Step 5: 提交 Task 1**

```bash
git add docs/assets/js/weird-word-core.js tests/weird-word-core.test.mjs
git commit -m "feat: add weird word generator core and unit tests"
```

---

### Task 2: 样式层 `weird-word.css` 与实验页 `WeirdWordGen.html`

**Files:**
- Create: `docs/assets/css/weird-word.css`
- Create: `docs/pages/WeirdWordGen.html`

**Interfaces:**
- Consumes（`WeirdWordGen.html` 提供给 `weird-word.js` 的 DOM ID/Selector 契约）：
  - 舞台区：`#stage-grid`（卡片容器）、`#roll-btn`（「再抽一轮」）、`#copy-all-btn`（「复制全部」）、`#stage-status`（提示/复制反馈）、`#count-group`（快捷数量按钮 `data-count="1|4|8|12"` + `#count-input` `min="1" max="24"`）、`#stage-empty-warn`（空词库/无模板提示）。
  - 工坊折叠区：`#workshop-toggle`（`aria-expanded="false"` `aria-controls="workshop-panel"`）、`#workshop-panel`（内含 `.workshop-inner` 用于 `grid-template-rows: 0fr -> 1fr` 平滑展开）。
  - 模板工坊：`#template-list`、`#template-input`、`#template-preview`、`#template-add-form`、`#template-error`、`.template-presets [data-preset-pattern]`。
  - 单字池工坊：`#char-count`、`#chars-input`、`#chars-add-form`、`#chars-chips`、`#chars-clear-btn`、`#chars-reset-btn`。
  - 常用组合工坊：`#phrase-count`、`#phrases-input`、`#phrases-add-form`、`#phrases-chips`、`#phrases-sync-btn`、`#phrases-reset-btn`。
  - 穿插与重置：`#phrase-chance`（`type="range" min="0" max="100"`）、`#phrase-chance-value`、`#prevent-cluster`（checkbox）、`#reset-all-btn`。

- [ ] **Step 1: 创建 `docs/assets/css/weird-word.css`**

写入 GEB L3 头注释（依赖 `tokens.css`、`base.css`、`site.css`）。全部颜色使用 `tokens.css` 变量（`--color-paper-2`、`--color-paper-3`、`--color-ink`、`--color-ink-2`、`--color-muted`、`--color-rule`、`--color-rule-2`、`--color-accent`、`--color-accent-soft`、`--color-cool`、`--color-cool-soft`、`--color-ok`、`--color-bad`），包含：
- 页面头部与副标题样式（`.tool-subtitle` 显示中文标题「雷霆词汇生成器」，`h1` 保持 `view-transition-name: tool-title-02`）。
- 舞台动作栏（`flex` 换行适配移动端，所有按钮/控件 `min-height: 44px`，`kbd` 键帽提示样式）。
- 卡片网格（`.stage-grid` 桌面 2 列、窄屏 1 列，单卡模式 `data-count="1"` 居中且字号放大）与词面字块样式：
  - `.word-glyph`（单字槽位）、`.word-glyph--phrase`（常用组合槽位，琥珀微tint）、`.word-glyph--literal`（固定字面量，柔和灰阶）。
  - 滚轮滚动态 `.is-rolling`、落锁上弹态 `.is-locked-in`、同槽位共振 `.is-resonant`（使用 `--color-cool` 与 `--color-cool-soft` 亮起）。
  - 卡片悬停/聚焦显示底部元信息（命中模板 + 穿插标记），右上角单卡「重抽」与「钉选锁定」按钮（锁定态带 `--color-accent` 边框与角标），复制成功 `.is-copied` 状态过渡。
- 手风琴折叠面板（`.workshop-panel` 使用 `display: grid; grid-template-rows: 0fr; transition: grid-template-rows var(--dur-long) var(--ease-out)`，展开态 `.is-open` 切到 `1fr`）。
- 工坊内模板胶囊、实时结构预览条（`.preview-token--char` / `--phrase` / `--literal`）、字符芯片流（带 `.is-entering` 弹入关键帧与 `.is-shaking` 错误微抖关键帧）、概率滑块与「怎么拼的」解释区。
- `@media (prefers-reduced-motion: reduce)` 块：停用滚轮/弹入/微抖动画，直接显示终态。

- [ ] **Step 2: 创建 `docs/pages/WeirdWordGen.html`**

写入 front matter：
```yaml
---
layout: default
main_class: "tool-page"
title: "Weird Words · 雷霆词汇生成器 | Creeper233w"
description: "按给定字库、常用组合与自定义构词格式，随机拼出雷霆诡异词语。"
styles:
  - weird-word.css
scripts:
  - weird-word.js
---
```
加上 GEB HTML 注释头，编写语义化 HTML 结构：
- 面包屑：`首页 / Weird Words`
- Header：`<h1>` 内 `Weird Words`（带 `style="view-transition-name: tool-title-02"`）+ `<p class="tool-subtitle">雷霆词汇生成器</p>` + `<p class="lead">...</p>`（注意不得出现 `copy-rules.test.mjs` 禁用词）。
- 造词舞台 `<section class="panel stage-panel">`：动作栏 + 数量控制器 + `#stage-empty-warn` + `#stage-grid` + `<noscript>` 提示（与 01 号保持风格一致，无禁用词）。
- 自定义工坊折叠区：触发按钮 `#workshop-toggle` + 折叠容器 `#workshop-panel`，内部依次为模板管理（含实时预览与灵感预设）、单字池管理、常用组合池管理（含「把组合单字同步进单字池」）、穿插概率与防扎堆开关、重置全部配置按钮。
- 「怎么拼的」解释区（`.explain`）：简明说明默认 33 字池、常用组合有机穿插机制与 `{词}` / `A-Z` 模板语法。

- [ ] **Step 3: 运行文案纪律测试与 Jekyll 构建检查**

Run: `npm test`
Expected: `copy-rules.test.mjs` 扫描到 `docs/pages/WeirdWordGen.html` 并 PASS。

- [ ] **Step 4: 提交 Task 2**

```bash
git add docs/assets/css/weird-word.css docs/pages/WeirdWordGen.html
git commit -m "feat: add WeirdWordGen page markup and stylesheet"
```

---

### Task 3: DOM 交互适配器与可打断动效 `weird-word.js`

**Files:**
- Create: `docs/assets/js/weird-word.js`

**Interfaces:**
- Consumes: `docs/assets/js/weird-word-core.js`（全部导出符号）、`docs/assets/js/motion.js`（`prefersReducedMotion`）、`docs/pages/WeirdWordGen.html` 中的 DOM ID。

- [ ] **Step 1: 实现 `docs/assets/js/weird-word.js` 状态与持久化层**

在顶部加入 GEB L3 头注释。实现：
- `STORAGE_KEY = 'weird-word-config-v1'`：加载时校验并清洗字段（`chars`、`phrases`、`templates`、`count` 限定 `1..24`、`phraseChance` 限定 `0..100`、`preventCluster` 布尔值）；任意异常回退 `DEFAULT_CONFIG` 的深拷贝。
- 状态管理：`cards` 数组保存当前舞台展示的卡片 `{ id, result, locked }`，保证批量重抽时保留 `locked === true` 的卡片并把它们的 `text` 传给 `generateBatch({ lockedTexts })` 排重；调整数量 `count` 时同步裁剪或补齐卡片。
- 初次进入页面立即执行一轮生成，首屏即有 4 个完整词可玩。

- [ ] **Step 2: 实现「槽位滚动落锁 + 同槽共振 + 可打断」动画引擎**

- 每次批量或单卡生成递增 `renderGeneration`（单卡重抽只让该卡自己的 `cardGeneration` 递增，不影响其他卡片，避免锁定的卡或邻卡误闪）。
- 槽位滚动落锁流程（当 `!prefersReducedMotion()` 时）：
  - 遍历每张新生成的卡片中类型为 `char` 或 `phrase` 的段，`literal` 段稳住不动。
  - 每个动态段维护自己的落锁时刻（基础约 220ms + 槽位错拍 65ms + 卡片微错拍 45ms）；**同字母重复槽位**（如两个 `C`）共享同一落锁时刻。
  - 在落锁前通过 `requestAnimationFrame`（约每 45ms 换一次字）从 `chars` / `phrases` 中随机翻滚临时字符并带 `.is-rolling`；到达落锁时刻立刻写入真实字符，移除 `.is-rolling`，加上 `.is-locked-in`；若同一词内该 `slot` 出现超过 1 次，同步添加 `.is-resonant` 触发冷蓝共振光环。
  - 每次 `rAF` 回调首行校验 `generation !== renderGeneration`（或单卡 `cardGen !== card.generation`），不匹配立刻 `return`，确保狂按空格连抽时零残留。
- 悬停结构共振：利用事件委托监听 `#stage-grid` 内 `.word-glyph[data-slot]` 的 `pointerenter` / `pointerleave` / `focusin` / `focusout`，高亮同一卡片内相同 `data-slot` 的全部字块。

- [ ] **Step 3: 实现交互细节、快捷键与工坊绑定**

- 卡片交互：
  - 点击词面（排除角落按钮区域）触发剪贴板复制（`navigator.clipboard.writeText` + `execCommand` 兜底），短暂高亮 `.is-copied` 并更新 `#stage-status`。
  - 「单卡重抽」按钮旋转图标并只重摇该张未锁定卡片（若该卡已锁定，点击解锁或直接重抽并提示）。
  - 「钉选锁定」切换 `locked` 状态与 `aria-pressed`。
- 键盘快捷键：监听 `document` `keydown` 的 `Space`（仅当焦点不在 `input` / `textarea` / `select` / `button` / `a` 上，且未按修饰键时触发「再抽一轮」并给主按钮短暂 `.is-pressed` 视觉反馈）。
- 工坊交互：
  - 手风琴按钮切换 `aria-expanded` 与 `.workshop-panel.is-open`。
  - 模板输入实时调用 `tokenizeTemplate` 渲染 `#template-preview` 结构色块；提交时调用 `validateTemplate`，不通过时设置内联错误并给输入区短暂加 `.is-shaking`。
  - 模板胶囊支持开关启用/停用（至少保留 1 个启用；试图关闭最后一个时在 `#template-error` 提示并轻抖）与删除。
  - 预设模板按钮一键填入并立即添加（若已存在则提示并聚焦）。
  - 单字池芯片支持批量粘贴添加（新增芯片带 `.is-entering`）、点击芯片删除、清空、恢复默认。
  - 常用组合池支持添加、删除、「把组合单字同步进单字池」（调用 `extractCharsFromPhrases` 合并去重）、恢复默认。
  - 概率滑块实时更新 `#phrase-chance-value` 并写入配置；「重置全部配置」恢复 `DEFAULT_CONFIG` 并重新生成舞台。

- [ ] **Step 4: 用 Node 脚本或本地检查确认模块语法无误、测试通过**

Run: `npm test`
Expected: PASS。
同时检查 `node --check docs/assets/js/weird-word.js` 与 `node --check docs/assets/js/weird-word-core.js` 均返回 0。

- [ ] **Step 5: 提交 Task 3**

```bash
git add docs/assets/js/weird-word.js
git commit -m "feat: add weird word generator UI controller and slot-lock animations"
```

---

### Task 4: 首页双语副标题与多标签高亮上线 + GEB 文档同步

**Files:**
- Modify: `docs/index.html:32-47`
- Modify: `docs/assets/css/site.css:328-368`
- Modify: `docs/_data/tools.yml`
- Modify: `docs/_config.yml:21`
- Modify: `docs/pages/AGENTS.md`
- Modify: `docs/assets/AGENTS.md`
- Modify: `docs/AGENTS.md`
- Modify: `tests/AGENTS.md`

**Interfaces:**
- Consumes: `docs/_data/tools.yml` 新增的 `subtitle`（可选字符串）与 `highlight`（兼容字符串或数组）。

- [ ] **Step 1: 更新 `docs/index.html` 与 `docs/assets/css/site.css` 支持双语副标题与多标签高亮**

- 在 `docs/index.html` 的卡片循环体中：
  - `<h3>` 下方当 `tool.subtitle` 存在时渲染 `<p class="tool-subtitle">{{ tool.subtitle | escape }}</p>`（注意放在 `summary` 上方，紧跟英文主标题）。
  - 标签高亮判断兼容数组与字符串：先通过 Liquid `{% if tool.highlight contains tag %}`（Liquid 中字符串与数组都支持 `contains`，但为防止短词子串误匹配，先判断 `tool.highlight.first` 是否存在来区分数组与单字符串：数组走 `contains`，单字符串走 `==`）。
- 在 `docs/assets/css/site.css` 中添加 `.tool-subtitle` 样式（字号 `--text-md` 或 `--text-sm`、次级文字颜色 `--color-muted`、紧凑上边距 `--space-2xs`，保持首屏与实验列表对齐清晰）。

- [ ] **Step 2: 写入已确认的 `docs/_data/tools.yml` 02 号实验条目与更新 `docs/_config.yml`**

- 在 `docs/_data/tools.yml` 追加：
```yaml
- number: "02"
  title: "Weird Words"
  subtitle: "雷霆词汇生成器"
  url: "/pages/WeirdWordGen.html"
  summary: "灵感来自最近刷到短视频的雷霆词汇提示词，懒得考证这些词的出处了（好像跟火影有关？），反正骚爽是啥阴雷词"
  tags:
    - "雷霆"
    - "造词"
    - "骚刚"
    - "诡异"
    - "随机"
    - "舒嫩"
    - "阴间"
    - "炸绷"
    - "炸刚"
    - "闹麻"
  highlight:
    - "雷霆"
    - "骚刚"
    - "舒嫩"
    - "炸绷"
    - "炸刚"
    - "闹麻"
```
- 将 `docs/_config.yml` 中的 `updated` 更新为 `"2026-12-04"`。

- [ ] **Step 3: 同步 GEB `AGENTS.md` 文档树**

- 更新 `docs/pages/AGENTS.md`：添加 `WeirdWordGen.html` 成员行。
- 更新 `docs/assets/AGENTS.md`：添加 `css/weird-word.css`、`js/weird-word-core.js`、`js/weird-word.js` 成员行。
- 更新 `docs/AGENTS.md`：更新 `_data/tools.yml`（注明支持可选 `subtitle` 与 `highlight` 字符串/数组）与 `index.html` 的说明行（若有接口变动）。
- 更新 `tests/AGENTS.md`：添加 `weird-word-core.test.mjs` 成员行。

- [ ] **Step 4: 全量测试与 Jekyll 构建验证**

Run: `npm test`
Expected: PASS（含 `weird-word-core.test.mjs`、`copy-rules.test.mjs`、`gcd-core.test.mjs`、`motion.test.mjs`）。

检查本地 Jekyll 是否可用；若 Ruby/Bundler 已安装则运行：
Run: `bundle exec jekyll build --source docs --destination docs/_site`
Expected: 构建成功，生成 `docs/_site/index.html` 与 `docs/_site/pages/WeirdWordGen.html`；核对 `docs/_site/index.html` 中实验计数显示 `02`，`Weird Words` 下显示 `雷霆词汇生成器`，除 `造词 / 诡异 / 随机 / 阴间` 外其余 6 个标签带 `.tag--rainbow` 类（然后清理临时生成的 `docs/_site` 或确保 `.gitignore` 忽略）。

- [ ] **Step 5: 提交 Task 4**

```bash
git add docs/index.html docs/assets/css/site.css docs/_data/tools.yml docs/_config.yml docs/pages/AGENTS.md docs/assets/AGENTS.md docs/AGENTS.md tests/AGENTS.md
git commit -m "feat: publish Weird Words experiment on homepage and sync docs"
```
