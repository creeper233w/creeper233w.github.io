# tests/
> L2 | Parent: ../AGENTS.md

Member list

- `gcd-core.test.mjs`: 计算核心的 Node 测试；覆盖零点、互质、重复质因数和安全整数溢出。
- `weird-word-core.test.mjs`: 造词核心的 Node 测试；覆盖默认池、Unicode 切分、DSL 校验、有机穿插、防扎堆与排重兜底。
- `weird-word-animator.test.mjs`: 槽位滚轮动画的中断防护测试；验证连抽或连按空格时旧帧立即退场不写回旧节点。
- `copy-rules.test.mjs`: 文案纪律测试；扫描 docs/ 源文件，断言不含「免登录」「无后端」「纯静态」等实现描述。
- `motion.test.mjs`: 动效降级测试；验证减少动效、无 IntersectionObserver、错次封顶三条路径。

Laws: 完整成员 · 每文件一行 · 父级链接 · 技术术语优先

[PROTOCOL]: Update this header on change, then check AGENTS.md
