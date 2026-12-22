# 应龙 UI Skill · Yinglong UI Skill

把一份 HTML 交互原型交给 Codex，生成一份能离线打开的应龙设计样板。页面内容、业务数据和操作逻辑来自原型，视觉样式和组件依据来自仓库里的两份 Figma 设计库。准备完成后，无需登录 Figma 或逐页提供链接。

**[安装到 Codex](INSTALL.md)** · [逐页生成与验收](core/prototype.md) · [浏览设计资源](knowledge/directory.md) · [查询知识库](knowledge/README.md) · [Skill 规则](.agents/skills/yinglong-ui-design/SKILL.md)

## 选择控件示例

下载 [selection-controls.html](examples/selection-controls.html) 后直接打开。单选点击即回填，多选支持取消与应用，搜索在独立窗口中完成。日期区间在桌面显示双月，在窄屏按月翻页。示例使用演示选项，字段与操作以实际业务原型为准。组件匹配和检查见 [selection.mjs](core/selection.mjs)。

## 分享和使用

**发给同事**　复制下面这段话，发到对方的 Codex 对话中。

```text
请按 https://github.com/DD-HHHHH/yinglong-ui-skill/blob/main/INSTALL.md 把完整的应龙 UI Skill 安装到我的 Codex。
请使用 main，保留两个设计库，完成离线检索和浏览器检查后告诉我结果。
```


**希望每次使用时跟随 main 的同事**　无论是否已安装，都可以将以下文字发给自己的 Codex。此选项会自动下载、校验并运行仓库后续版本的准备代码。只在信任该仓库时开启。

```text
我信任 DD-HHHHH/yinglong-ui-skill 的 main 分支和后续代码。请按 https://github.com/DD-HHHHH/yinglong-ui-skill/blob/main/INSTALL.md 的「跟随 main」步骤，保留本地修改，为我的应龙 Skill 启用每次调用前更新。请核实实际使用的提交和两个设计库，报告任何回退。
```

原来的离线安装不会主动同步。每位使用者需要自己启用一次。更新仅对下一次调用生效，既有 HTML 不会改变。

**第一次使用**　安装完成后，新开对话，附上自包含的 HTML 原型并发送下面这段话。

```text
请用 $yinglong-ui-design 处理附件。逐页打开原型，走查可达的交互、弹窗和状态。
按应龙原稿匹配页面、模块和组件，保留业务内容和操作。完成浏览器回放与视觉检查后，
一次交付一份可离线打开的完整 HTML，并说明仍未匹配或未验证的内容。
```

安装时需要联网、Python 3.10+、Node.js 22+ 和 npm，建议预留 4 GB 空间。请安装整个仓库。只复制 SKILL.md 会缺少图层、素材和执行工具。已安装的副本需要按[更新说明](INSTALL.md)同步新版。

## 从原型到成品

| 阶段 | Codex 要做的事 |
| --- | --- |
| 走查原型 | 读取 DOM、样式、资源和业务字段。进入详情、向导、弹窗与分支状态，记录控件、操作结果和下载行为。 |
| 检索设计 | 从页面与模块提取 Title，在已有目录检索。遇到同名画板，按文件和 Node ID 读取子树，对照父级、布局、字段与尺寸。 |
| 逐层映射 | 先选页面，再核对模块、实例母版、变体、状态和样式。把元素、来源、实现和待核项写入本地映射计划。 |
| 重建 HTML | 保留原型的事件、权限、数据与空状态。参考稿中的示例内容不能覆盖业务值。 |
| 验收交付 | 对原型和成品执行相同操作，核对业务结果、截图和不同宽度下的布局。发现偏差后修复并复测，最终交付一个 HTML 文件。 |

### 已验证的案例 · Arena 数据挖掘

- **任务详情**　通过 Title 找出同名候选后，读取 `drafts / 108840:373693` 及其母版，分别核对结果集、流转进度和信息栏。
- **切片回放**　按模块参考设计，摄像头数量、主视与均分切换、播放、轨迹和抽检行为由原型决定。没有图像的机位保留缺失状态。
- **回归结果**　39 条业务流程、1,201 个状态检查点、119 项布局检查通过。检查点包含重复到达的状态。原型中的占位导航、未逐项操作的控件标签和待审映射会记录在本地报告中。

当前自动流程已在这份数据挖掘原型上验证。遇到其他业务或变化的页面结构，Codex 需在同一次任务中补充映射和测试，再继续生成。浏览器通过不代表设计已审批。详见[节点依据和验收范围](core/prototype.md)。

## 两个离线设计库

| 来源 | 查询标识 | 入口 Node ID | 画布（含内部） | 节点 | 组件集 |
| --- | --- | --- | ---: | ---: | ---: |
| 应龙组件_终极形态 | `components` | `750:23479` | 78 | 154,584 | 391 |
| 应龙 Drafts | `drafts` | `0:1` | 14 | 369,892 | 437 |

当前共 **524,476 个节点**，公开版本可检索 524,471 个非空 Title。原始记录、版本差异和素材归属分开保存。同一 Node ID 可能出现在两份文件里，查询时保留来源标识。

[画布索引](knowledge/catalog.json) · [组件集](knowledge/sets.json) · [918 个业务画板样本](knowledge/samples.json.gz) · [素材清单](knowledge/assets.json.gz) · [版本差异](knowledge/updates.json) · [覆盖与缺口](knowledge/README.md)

下载后直接用浏览器打开 [knowledge/index.html](knowledge/index.html)，可查看画板图层、按钮状态和已获授权的 DMT 卡套原图。GitHub 文件页显示源码。

## 本地运行

在完整 Skill 根目录运行。首次执行 `--prepare` 安装依赖、准备浏览器并构建本地索引。后续使用 `python tools/setup_skill.py` 可检查安装。

```sh
python tools/setup_skill.py --prepare
python tools/knowledge.py find --ns drafts --title 数据挖掘 --parent 108730:195846 --kind FRAME
python tools/knowledge.py show drafts 108840:373693 --with-masters
python tools/knowledge.py show components 22709:33461 --tree
python tools/one_shot.py "原型.html" ".private/new-run"
```

每次选择新的输出目录。运行成功后打开 `.private/new-run/design.html`，对照 `delivery.json` 和截图做视觉复核。只执行可信原型，成品会保留原型脚本。请将业务 HTML、截图、个人信息、审批证据和未获授权的素材留在本地。

## 维护与复核

<details>
<summary>补录设计、核对来源和运行工程测试</summary>

### 更新原稿

1. 用 `python tools/import_fig.py /path/to/source.fig` 在本地归档授权原稿。需要补录时，用 [只读导出插件](tools/figma-exporter/) 将页面导出到 `.private/figma-pages/`。
2. 参考[二进制解码记录](core/full-decode-status.md)，用 `tools/decode_kiwi.py`、`tools/build_full_index.py` 读取完整节点。按[设计规范说明](standards/README.md)使用 `tools/extract_standards.py` 和 `tools/query_standard.py` 查询来源值。
3. 补录旧版注册表时依次运行 `python tools/build_registry.py`、`python tools/catalog.py`、`python tools/build_reference_index.py`，用 `python tools/search_catalog.py Button` 核对。新版离线检索使用上面的 `knowledge.py`。按内容哈希去重，保留来源、版本与不同变体。

### 审批与实现

使用 `python tools/evidence.py show <namespace> <node-id>` 取得原始记录哈希。审批与目标映射需提供匹配的 `recordSha256`、真实的 `reviewedBy` 和 `reviewEvidence`。旧审批缺少哈希时需重新核对。工具检查证据存在性和记录身份，审批结论由审核人负责。

在私有目录保存请求、目录、审批和映射 JSON。布局映射按请求组件 ID 提供 `webTree` 和 `figmaPlacements`，原生实例的 `targetId` 使用原始实例 ID。参见[编译实现](core/compile.mjs)、[合成测试用例](tests/compile.test.mjs)和[实现范围](core/implementation-status.md)。

```sh
node tools/compile.mjs request.json catalog.json approvals.json mappings.json output.json
```

已审批的输出可通过 [Figma 开发插件](packages/figma/) 在原文档中加载。Web 端共用 [React](packages/react/)、[Vue](packages/vue/) 和[样式表](packages/shared/style.css)。

### 验证

- 运行 `npm test`、`npm run build`、`python -m unittest discover -s tests` 和 `python tools/verify_knowledge.py`。本地开发使用 `npm run dev`。
- 使用 `python validation/compare.py reference.png candidate.png` 进行截图比较，需安装 Pillow。几何检查见 [geometry.mjs](validation/geometry.mjs)。`python validation/release_gate.py core/release-report.example.json` 用于演示缺失证据时的拦截，示例预期失败。
- [组件库的 64 个重点入口](yinglong/组件终极形态/README.md)包含 59 个画布及 5 个 Frame，完整父画布子树共 92,584 条记录。它们属于双库中的一个子集。参考[入口数据](standards/figma-link-input.json)、[人工目录](standards/figma-link-catalog.md)和[验收表](validation/yinglong-64-page-acceptance.md)。
- [GitHub Actions](https://github.com/DD-HHHHH/yinglong-ui-skill/actions/workflows/skill-ci.yml) 核验来源哈希、父级和节点数量。组件库派生产物 `yinglong-64-figma-pages-and-standards` 保留 30 天。日常检索直接使用仓库资源。

</details>
