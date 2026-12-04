# creeper233w.github.io

GitHub Pages 上的小实验仓库。每个实验是一个能直接打开的静态页面，首页由 Jekyll 从实验清单生成。

在线站点：<https://creeper233w.github.io/>

## 目录

- `docs/`：GitHub Pages 的发布源，Jekyll 从这里构建站点。
- `docs/_data/tools.yml`：实验清单。加实验时改这里，首页会自动多一行。
- `docs/pages/`：每个实验的独立 HTML。
- `docs/assets/`：共享 CSS、JavaScript 和自托管字体。
- `tests/`：计算核心的 Node 测试，不参与站点发布。

## 加一个实验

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

- 不提交 `node_modules/`、`_site/` 或临时预览目录。
- 字体使用 Host Grotesk 与 Atkinson Hyperlegible Mono（中文及回退采用思源黑体 / Noto Sans SC），许可证在 `docs/assets/fonts/`。
- 站点不加载第三方 JavaScript，也不发送表单请求。
