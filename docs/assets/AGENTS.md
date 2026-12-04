# assets/
> L2 | Parent: ../AGENTS.md

Member list

- `css/tokens.css`: 设计 token；自托管字体、思源黑体中文回退栈、深浅色变量、间距、字号、字距分层、圆角、动效与错次、层级。
- `css/base.css`: 基础层；重置、文档默认值、标题与正文字距分层、容器和工具类。
- `css/site.css`: 站点层；导航材质、按钮、首屏与实验计数、入场与滚动揭示、页脚和 404。
- `css/gcd-lcm.css`: 计算器页面层；输入状态、结果读数、可打断的步骤行过渡和解释区。
- `css/weird-word.css`: 造词器页面层；造词舞台、密度档位、槽位滚轮落锁、同槽位共振、手风琴工坊、结构预览、悬浮 Toast 与提示词弹窗样式。
- `js/site.js`: 全站行为；主题切换、首屏三拍入场、列表滚动入场。
- `js/motion.js`: 动效基础；导出 prefersReducedMotion 与 observeReveal，所有降级判断集中在此。
- `js/gcd-core.js`: 纯计算核心；解析输入、欧几里得 GCD、LCM 和质因数步骤，不访问 DOM。
- `js/gcd-lcm.js`: 计算器 DOM 适配器；校验、数字滚动、逐步呈现步骤表和复制结果。
- `js/weird-word-core.js`: 纯造词核心；32 字默认单字池与「破绷」常用组合、DSL 词法（含 `*` 通配符）校验、有机穿插与批量排重，不访问 DOM。
- `js/weird-word-workshop.js`: 造词工坊与槽位动画模块；配置持久化（含旧默认词表迁移）、模块级生成代数打断、模板预览和词库芯片控制。
- `js/weird-word.js`: 造词器入口适配器；渲染舞台卡片、锁定与单卡重抽、剪贴板复制、悬浮 Toast、提示词弹窗和空格快捷键。
- `fonts/*.woff2`: Host Grotesk 与 Atkinson Hyperlegible Mono 的本地字体文件。
- `fonts/OFL-*.txt`: 两份 SIL Open Font License 许可证。
- `favicon.svg`: 四格站点标记；深色底、琥珀与冷蓝两个信号色。

Laws: 完整成员 · 每文件一行 · 父级链接 · 技术术语优先

[PROTOCOL]: Update this header on change, then check AGENTS.md
