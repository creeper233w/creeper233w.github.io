# docs/
> L2 | Parent: ../AGENTS.md

Member list

- `_config.yml`: Jekyll 根配置；声明站点标题、URL、语言、最近更新日期和 `exclude`，阻止 AGENTS/README/superpowers 进入发布产物。
- `_layouts/default.html`: 唯一布局；输出 HTML 骨架、`<main>`、导航与页脚，页面只提供正文与 front matter。
- `_includes/head.html`: `<head>` 内容；meta、OG、主题色、Noto Sans SC 异步样式、三张基础样式表、页面附加样式表、主题初始化脚本和 View Transition 开关。
- `_includes/site-nav.html`: sticky 导航；wordmark、GitHub 外链、主题按钮。改这里即全站生效。
- `_includes/site-footer.html`: 单行页脚；品牌标记、GitHub 链接、`site.updated` 日期。
- `_data/tools.yml`: 首页页面清单；每条含 number/title/url/summary/tags/highlight，可选 subtitle，highlight 支持单标签或数组。
- `index.html`: 首页；只输出首屏（标题、引导句、入口、页面计数）与页面列表（含可选双语副标题）。
- `404.html`: 自定义 404；由 `permalink: /404.html` 固定输出路径，`main_class` 指定 notfound 布局。
- `pages/`: 独立功能页面目录；每个点子一个 HTML，通过 front matter 的 `styles`/`scripts` 追加资源。
- `assets/`: 共享前端资源；包含 CSS、JavaScript、字体和 favicon。
- `superpowers/`: 实施计划；已被 `_config.yml` 的 exclude 排除，不进入发布产物。

Laws: 完整成员 · 每文件一行 · 父级链接 · 技术术语优先

[PROTOCOL]: Update this header on change, then check AGENTS.md
