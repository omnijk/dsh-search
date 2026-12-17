# dsh-search · 页面内查找

为 DeepSeek Harness Web UI 提供浏览器风格的页面内查找。按 **Ctrl+F**（macOS 为 **Cmd+F**）即可在当前页面右上角打开浮动查找条；**不添加左侧入口，也不新增独立面板**。

## 使用

| 操作 | 按键 |
| --- | --- |
| 打开查找 / 重新聚焦并全选当前关键字 | `Ctrl+F` |
| 跳到下一个匹配 | `Enter`、`↓`、`F3`、`Ctrl+G` |
| 跳到上一个匹配 | `Shift+Enter`、`↑`、`Shift+F3`、`Ctrl+Shift+G` |
| 关闭查找并清除高亮 | `Esc`（焦点在查找条内或页面其他地方时均可）或查找条右侧的关闭按钮 |

输入关键字后会立即在当前页面查找，并显示 `当前位置/匹配总数`。所有匹配项以高亮标出，当前项使用更醒目的主题色。匹配不区分大小写，连续空白会合并，能跨越加粗、链接、行内代码等行内元素的文本节点；到达首尾后会循环。

页面内容在查找条打开期间发生变化（例如流式回复继续输出、切换视图或展开内容）时会自动重新查找，并尽量保留当前位置。关闭后再次打开会记住上次的关键字并全选，方便直接替换。

## 查找范围

- 查找当前页面 DOM 中**已渲染的可见文本**，包括滚动容器中已挂载但位于屏幕外的内容，以及代码块、文件预览等区域中已经渲染的文本。
- 跳过 `display:none`、`visibility:hidden`、`aria-hidden`、被折叠或透明隐藏的节点，以及脚本、样式、表单控件、SVG、Canvas、iframe 和查找条自身。
- 跳转时会滚动匹配所在的内部滚动容器或页面，使其进入视野。
- **不覆盖**代码编辑器与终端自己的 `Ctrl+F`（`.cm-editor`、`.xterm`、`.xterm-helper-textarea`）；当焦点位于这些组件内部时，由它们自己处理查找。其余页面区域由本插件在捕获阶段接管，因此不会误打开已安装的「会话搜索」侧栏。
- 未挂载的虚拟化内容、iframe 文档、Shadow DOM 内部以及 Canvas 绘制的文字不在查找范围内；通过 DOM 渲染的文件预览文本可以被查找。
- 高亮基于 Chromium 的 CSS Custom Highlight API，不修改页面的 React DOM；关闭或卸载插件时会清除全部高亮。

## 安装与开发

插件清单声明了 `dsh.bundle.patch` 与 `dsh.client`，适用于 DSH `^0.3.0-rc.3`。在 DSH Desktop 中可通过 **插件 → 添加插件** 选择本目录；也可以由 DSH 直接安装本地包目录。

```powershell
# 在本目录执行（需要可用的 Node.js 20+）
npm run check
npm test
```

主要文件：

- `client.js`：查找条、快捷键、文本索引、高亮与滚动定位。
- `index.js` / `cordis.patch.yml`：Host 半部与插件安装清单。
- `locale/en.json`、`locale/zh.json`：插件市场的标题与说明。
- `icon.svg`：插件图标。
- `test/search-core.test.mjs`：查找索引与可见性收集的单元测试。
