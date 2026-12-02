# docs/
> L2 | Parent: ../AGENTS.md

Member list

- `_config.yml`: Jekyll 根配置；声明站点标题、URL、语言和 `exclude`，阻止 AGENTS/README 进入发布产物。
- `_data/tools.yml`: 首页实验清单；每个条目对应 `pages/` 下的一个独立页面，示例值必须与页面算法一致。
- `index.html`: 首页；用 Liquid 遍历 `site.data.tools`，输出实验架、示例表和实验记录。
- `404.html`: 自定义 404；由 `permalink: /404.html` 固定输出路径，显式链接回首页。
- `pages/`: 实验页面目录；每个实验一个 HTML，自带所属样式和脚本。
- `assets/`: 共享前端资源；包含 CSS、JavaScript、字体和 favicon。

Laws: 完整成员 · 每文件一行 · 父级链接 · 技术术语优先

[PROTOCOL]: Update this header on change, then check AGENTS.md
