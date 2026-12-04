# creeper233w.github.io - Vibe Coding 页面仓库
HTML + CSS + JavaScript + Jekyll (GitHub Pages legacy build)

<directory>
docs/ - 发布源与站点内容 (6 个子目录: _data, _includes, _layouts, assets, pages, superpowers)
tests/ - Node 测试 (5 个文件: gcd-core.test.mjs, weird-word-core.test.mjs, weird-word-animator.test.mjs, copy-rules.test.mjs, motion.test.mjs)
specs/ - 设计文档 (2 个设计文件)；实施计划位于 docs/superpowers/plans/，均不参与构建
</directory>

<config>
.gitignore - 忽略构建产物、依赖和临时目录
Gemfile - 本地 Jekyll 预览环境的依赖声明；站点构建仍由 GitHub Pages 负责
package.json - 声明 ESM 模块类型与测试命令，不发布到站点
docs/_config.yml - Jekyll 元数据、站点 URL、最近更新日期与不发布文件列表
docs/_data/tools.yml - 页面清单，首页的唯一数据源
</config>

<copy>
只断言当前存在的事实。
不断言不存在的能力。
不断言未来的状态。
不描述实现方式（静态、无后端、免登录、纯 HTML）。
Avoid unnecessary secondary labels and descriptions. Let the layout do the explaining.
判断方法：删掉这句话，读者是否仍然看得懂？看得懂就删。
</copy>

<process>
新增页面时，先写好 summary 与 tags，交作者确认再加进 tools.yml 并上线。
</process>

Laws: 最小 · 稳定 · 可导航 · 版本准确

[PROTOCOL]: Update this header on change, then check AGENTS.md
