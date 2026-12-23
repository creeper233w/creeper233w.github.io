# creeper233w.github.io

之前是用来尝试 GitHub Pages 的仓库，现在改成尝试 Vibe Coding 了。
不管是突然想到的、聊天提到的或者视频刷到的神秘点子，都通过 Vibe Coding 做成页面加进来。
首页由 Jekyll 从页面清单生成。

在线站点：<https://creeper233w.github.io/>

## 目录

- `docs/`：GitHub Pages 的发布源，Jekyll 从这里构建站点。
- `docs/_data/tools.yml`：页面清单。加页面时改这里，首页会自动多一行。
- `docs/pages/`：每个页面的独立 HTML。
- `docs/assets/`：共享 CSS、JavaScript 和自托管字体。
- `tests/`：计算核心的 Node 测试，不参与站点发布。

## 加一个页面

1. 在 `docs/pages/` 放一个新的 HTML 页面。
2. 在 `docs/_data/tools.yml` 增加一条记录，填写标题、地址、说明、标签和示例。
3. 推送 `main`。GitHub Pages 会自动重新构建，不需要 Actions 工作流。

## 本地检查

站点使用 GitHub Pages 的 legacy Jekyll 构建，源是 `main` 分支的 `/docs`。完整预览需要本机安装 Ruby 和 Jekyll：

```sh
jekyll serve --source docs
```

没有 Ruby 时，可以只检查静态文件；Liquid 循环不会在普通静态服务器里渲染。计算核心的测试不依赖浏览器：

```sh
npm test
```

## 说明

- 仓库内容采用 MITNC-1.0 许可；字体等第三方资源遵循各自许可。
- 不提交 `node_modules/`、`_site/` 或临时预览目录。
- 字体使用 Host Grotesk 与 Atkinson Hyperlegible Mono（中文及回退采用思源黑体 / Noto Sans SC），许可证在 `docs/assets/fonts/`。
- 站点不加载第三方 JavaScript，也不发送表单请求。
