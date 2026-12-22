---
name: yinglong-ui-design
description: 在设计、实现或评审应龙 Arena 桌面 UI 时查阅完整 Figma 设计体系，并将同一套规范复用到 Figma、React 与 Vue。适用于 HTML 原型改版、数据挖掘、数据池、数据集、质检、切片、结果集、历史任务、AIChat、组件库和页面模板。
---

# Yinglong Design System Skill

## 每次调用先确定本次版本

仅在本次任务的第一次加载时，在完整安装目录（从本文件所在目录向上三级，包含 tools）运行 `python tools/sync_skill.py`。用户要求离线时加 `--offline`，要用当前工作树或维护本仓库时加 `--local`。仅当用户明确选择长期跟随此公开仓库 main 并信任其今后代码时，才运行一次 `--enable`。不要替用户默认授权。
读取返回 JSON 中的 rules 文件，并将 root 作为本次唯一的完整 Skill 根目录，后续所有工具、图层、模板和相对路径均来自该目录。已解析版本后不要再次运行同步程序。若已读取的是同一份规则，直接继续。在同一任务内固定该版本。若 status 为 fallback，说明未完成更新及原因，并使用返回的可用版本。若程序不可用，保留原安装并说明无法核实最新版本。报告实际使用的 revision 前 12 位，未知时说明使用本地文件。

本 Skill 的目标是：让不同项目复用应龙设计体系时，保留原稿视觉语言、组件结构、布局行为与交互规则，只替换明确允许的业务内容。Figma、React、Vue 必须共用同一份 source mapping，不允许三个目标各自猜测设计。

## 一次性完成整份交互原型

默认交付一个可离线打开的完整 HTML，覆盖能从输入到达的页面、子页、弹窗和交互状态。不要把列表首屏、局部样板或中间预览交给用户充当整份成果，也不要等待用户逐页截图提醒。用户另有要求时听从用户指定的交付范围。

1. 先对原型做静态和运行时扫描。记录 HTML、CSS、断点、DOM、业务字段、图标、内嵌资源、路由、交互入口及可见性。对可信副本使用隔离的离线浏览器，依次走完主导航、下钻、返回、记录详情、嵌套页签、抽屉、全部菜单、向导每一步、空数据和有数据等分支。按状态转移记录控件、结果、前置条件和到达路径。同名任务的状态、权限和操作可不同，不能只测第一行。删除、导入、保存等只在断网一次性测试数据中验证，禁止影响真实服务或用户原文件。
2. 读 [知识库](../../../knowledge/README.md)。每个不同页面和模块分别提取原始 Title、字段与组件关键词，再检索当前资源。按需要执行 python tools/knowledge.py build、find、show --tree 和 where-used。先定位页面，再定位模块与组件。结合父级、业务字段、尺寸、布局、组件实例和覆盖值核对同名候选。查阅原始节点及子树，按照当前版本的父子顺序读取。禁止把本例 ID 当作其他原型的默认画板。
3. 对照 masterReferences、sourceLinks、variantValues、styleEvidence、交互和素材。跨文档依据设计库来源与发布 ID，对比版本、尺寸、标题。其他库副本、缺失、歧义、历史和待审资源明确标记。保留原始业务值，原稿里的演示号码、人数、统计数字或加载状态不能替换输入中的真实值。没有同页原稿时，通过真实组件、模块样本和有来源的 Token 落实该页，记录范围和缺口，禁止虚构一个同名画板或审批。
4. 先保存整份原型的状态清单和逐页映射，再渲染单文件。用与输入相同的操作复测每条可达路径，实际打开最终文件检查桌面和窄屏截图、路由回退、文本、表单值、表格、状态切换、资源和脚本错误。检查遗漏页面、只继承全局样式的内页、错配标题及未验证的交互。存在可修复问题时先补齐再交付。无法到达的入口及原因、未授权素材、未审批变体单独列出，不得用通过率掩盖缺口。

## HTML 原型转换

1. 本入口的上三级目录是工程根目录。在工程根目录运行工具。先核对 [安装](../../../INSTALL.md) 和 [全流程验收](../../../core/prototype.md)。若只有此子目录，改用完整仓库入口。首次使用从已安装的完整仓库运行 `python tools/setup_skill.py --prepare`。以后优先使用本地知识库，不重复解码。
2. 用户只发一个可信 HTML 时，默认在同一次任务中做完扫描、检索、映射、生成、交互回放、视觉检查及修复。执行 `python tools/one_shot.py "原型绝对路径" "新的私有输出目录"`。保留原型，未经确认不执行有外部副作用的操作。
3. 先检查 source-journeys 中的实际页面、状态、表单、触发条件、禁用及未操作项。对照 route-design-plan 和 sample-plan 中的原始标题、引用作用域、实例、母版、样式和变体证据。按节点树甄别同名候选。对每条遗漏的交互或路由，在本次任务补充案例并复测。真实数据、空数据、未配置、失败、禁用和权限受限必须分开验证。
4. 若页面结构改变、范围不支持、证据缺失或回放失败，阅读失败报告与源页面，继续扩展该输入的走查、映射和样式，在新目录重跑。避免把首屏匹配当作其他页面的依据。任何时候都不能把 preview.html 当作交付成品。对缺少同页原稿的区域，使用有来源的模块和组件并说明范围。不要虚构摄像头帧、轨迹、业务数据或原型中未实现的页面。
5. 查看 delivery.json、design-journeys.json、design-qa.json 和 viewports.json，打开实际 design.html，对照截图检查弹窗、层级、不同宽度和长文本。检查上传素材来源、输出文件哈希和业务逻辑。修复缺陷后重复验证，最终向用户交付一份完整 HTML。自动检查不代替人工视觉检查或设计审批。仅在持有有效审核包时使用底层审批参数。
6. 用户原型、报告、测试数据和未授权素材均留在本地。资源按摘要去重，保留标题、版本、父子关系和来源。默认维护 main。

## 0. 必读入口与权威顺序

1. [64 个 Figma 节点分类索引](../../../yinglong/组件终极形态/README.md)：按用户提供的原稿标题分类，找具体组件/页面。
2. [64 个链接节点机器清单](../../../standards/figma-link-input.json)：精确 target node ID、预期原稿标题与分类。完整父 Canvas、SHA-256、直属一级节点和 Figma URL 由 CI 从原稿生成，并放入 Artifact 的 manifest.json。
3. [64 个节点分类目录](../../../standards/figma-link-catalog.md)：人类可读的分类导航。
4. [全量设计标准](../../../standards/README.md)：颜色、字体、变量、布局、组件、交互与矢量的字段规范。
5. [应龙设计标准](../../../yinglong/设计标准.md) 和 [组件参考包](../../../yinglong/README.md)：解释原稿语义与既有设计体系。
6. 具体组件的 `yinglong/组件终极形态/<node-id>.md`：完整结构拆解和原稿实例。
7. 可选复核材料 GitHub Actions Artifact：`yinglong-64-figma-pages-and-standards`，包含64个 Canvas 完整子树的原始 JSONL、完整 Blob 表、图片资源、源元数据和 SQLite 标准库。

若文字说明、页面截图、同名组件或历史值发生冲突，优先级为：**精确源节点/实例覆盖与母版绑定 → 当前 Figma 页面 → 已审核设计标准 → 文档说明 → 统计频次/推断**。不得凭组件名称、颜色频率或旧截图擅自统一冲突值。

## 1. 用户指定的64个 Figma 节点（必须全部覆盖）

用户提供的链接去重后为64个不同 target node ID，分为9类：

| 分类 | 节点数 | 范围 |
|---|---:|---|
| 基础设计规范 | 1 | Styles 全局样式 |
| 页面模板 | 1 | Template 页面模版 |
| AI 体验 | 1 | AIChat |
| 基础组件 | 4 | Button、Divider、Icon、Link |
| 导航组件 | 9 | Menu、Anchor、BackTop、Breadcrumb、Dropdown、Pagination、Steps、StickyTool、Tabs |
| 表单与数据输入 | 16 | Input、Select、Cascader、ColorPicker、Checkbox、Form、DatePicker、InputAdornment、InputNumber、Radio、Search、Slider、Switch、Transfer、Upload、TimePicker |
| 数据展示 | 20 | List、Badge、Calendar、Card、Comment、Empty、Descriptions、ImageViewer、Collapse、Progress、QRCode、Rate、Skeleton、Statistic、Table、Avatar、Tag、Timeline、Tree、Tooltip |
| 反馈与消息 | 7 | Loading、Alert、Message、Dialog、Drawer、Notification、Popconfirm |
| 布局、排版与交互示例 | 5 | Layout-demo、Typography-demo、Swiper-demo、Watermark、Guide-demo |

**完整性事实：**64个 target 节点对应64个 Canvas 页面。59个链接直接指向 Canvas；另外5个链接指向 Canvas 内的 Frame。Frame 的父 Canvas 全页也被纳入，避免只导出局部示例。按当前源版本，64个 Canvas 页面合计92,584条节点记录、653个直属一级节点。标题中的勾号/emoji 仅保留原稿命名，不代表验收状态。

## 2. 选择源组件的强制流程

每次生成前：
1. 根据业务需求确定组件类别，再从分类索引找到原稿标题。
2. 使用 `target_node_id` 和 `page_node_id` 定位；不要只按名称搜索。两个组件可能同名但属于不同源分支。
3. 打开该组件 `.md` 拆解；按组件 Node ID 从本地 components 分区读取完整子树。
4. 检查实例是否引用母版、变体属性、状态组、样式 ID、变量集合/mode、实例覆盖和隐藏/删除状态。
5. 记录 `source`, `targetNodeId`, `pageNodeId`, `recordSha256`, 组件变体、状态、布局与业务插槽。未知值必须标为 blocker，不允许臆造。
6. 只允许在经过审核的业务插槽中替换文案、数据、图片或业务内容；不允许擅自改变组件几何、字体、颜色、层级、间距、交互或响应行为。

查询工具：
```sh
python3 tools/build_linked_page_manifest.py .private/standards/standards.sqlite .private/linked-page-manifest
python3 tools/verify_linked_pages.py .private/standards/standards.sqlite --manifest .private/linked-page-manifest/manifest.json
python3 tools/query_standard.py components <node-id> --group geometry
python3 tools/query_standard.py components <node-id> --group layout
python3 tools/query_standard.py components <node-id> --group paint
python3 tools/query_standard.py components <node-id> --group typography
```

本地重新导出全部用户指定页面：
```sh
python3 tools/decode_kiwi.py yinglong/源组件库/应龙组件.fig .private/full-decode/components
python3 tools/extract_standards.py .private/full-decode .private/standards components
python3 tools/verify_linked_pages.py .private/standards/standards.sqlite
python3 tools/build_linked_page_manifest.py .private/standards/standards.sqlite .private/linked-page-manifest
python3 tools/verify_linked_pages.py .private/standards/standards.sqlite --manifest .private/linked-page-manifest/manifest.json
python3 tools/export_linked_pages.py .private/full-decode/components .private/standards/standards.sqlite yinglong/源组件库/应龙组件.fig .private/linked-pages --manifest .private/linked-page-manifest/manifest.json
```

## 3. 设计标准九大属性域

- Identity：源命名空间、节点 ID、可见性、版本。
- Geometry：尺寸、位置、旋转、约束、变换。
- Layout：Auto Layout、Padding、Gap、网格、对齐、裁切。
- Paint：纯色、渐变、透明度、描边、圆角、阴影与效果。
- Typography：字体家族/字重、字号、行高及其单位、字距、文字对齐、分段样式。
- Bindings：样式 ID、变量集合、模式、别名、变量解析值。
- Component：母版、实例、变体、属性定义、实例覆盖。
- Interaction：原型触发器、动作、弹层、动画、时间参数。
- Vector：原始路径、几何 Blob 引用、蒙版、导出设置。

原稿中的定义值、页面实际使用值、历史/删除值必须区分。出现次数只用于检索，不用于批准 token。字体缺失、变量别名未解析、外部库不可用、Blob 未解析时，必须显式报告。

## 4. Figma / React / Vue 一致性协议

同一需求先生成一份 Design Plan，再分别编译：
- Figma：优先复用原始组件实例与变体；保留组件属性、约束、Auto Layout、变量绑定、图层层级。
- React：使用共享 token 与组件映射，业务差异仅通过批准的 props/slots 注入。
- Vue：使用与 React 相同的 token、组件映射、props/slots 与状态矩阵，不得单独实现另一套视觉规则。
- 匹配器 `core/match.mjs` 必须读取明确的 source approval 与 permitted business slots；未批准的匹配不能进入严格生成。
- 禁止 React 与 Vue 各自硬编码颜色/间距/字体。公共样式放在共享包，组件逻辑按框架适配。
- 无源组件、无状态定义或无批准映射时，严格复刻必须阻塞；可以提出“近似实现”，但必须标注差异，不能宣称完全一致。

按 [设计执行协议](../../../core/design-protocol.md) 和 [设计计划 Schema](../../../core/design-plan.schema.json) 输出计划，执行：
```sh
python3 tools/check_plan.py plan.json
node tools/compile.mjs request.json catalog.json approvals.json mappings.json output.json
npm test
npm run build
npm run test:browser
python3 validation/compare.py reference.png candidate.png --diff diff.png
```

## 5. 验收门槛

执行 [64 项逐页验收清单](../../../validation/yinglong-64-page-acceptance.md)。每个原稿页面都要分别记录 Figma、React、Vue、视觉差异和交互结果；CI 成功不能代替人工视觉验收。


每个组件和页面至少检查：
- 结构：父子层级、组件实例/母版、变体、隐藏/裁切、Z 顺序。
- 几何：宽高、坐标、约束、Auto Layout、Gap、Padding、响应式行为。
- 视觉：字体实际加载、字号/行高/字距、颜色/透明度、边框、圆角、阴影、图标与图片。
- 状态：Default、Hover、Active、Focus、Disabled、Loading、Empty、Error 等，仅按原稿实际定义检查，不擅自补状态。
- 交互：点击/键盘/焦点、弹层、关闭、校验、异步反馈、滚动和动画。
- 多端一致性：Figma 参考图、React 截图、Vue 截图使用相同视口和字体环境；记录差异图与数值。
- 证据：每项验收绑定源 node ID、源记录 SHA-256、目标截图、运行环境和 reviewer。AI 不得代替真实审核人签字。

## 6. 禁止事项

- 不得遗漏本索引中的任何一个标题或节点 ID。
- 不得把相同名称当作同一个组件；不得跨来源混用节点。
- 不得把历史/隐藏/删除的设计值自动设为默认值。
- 不得把原始解析成功描述为视觉复刻完成。
- 不得把 React/Vue 合成截图一致描述为已完成 Figma 原稿视觉验收。
- 不得把未授权的内部资产或字体文件加入公开仓库。
- 不得在缺失源证据时补造 token、组件状态、交互或页面结构。

## 7. 工程实现状态与本地索引

- Native Figma plugin：`packages/figma/`。
- Figma 原稿只读导出器：`tools/figma-exporter/`；归档工具：`tools/import_fig.py`。
- React/Vue 适配器：`packages/react/`、`packages/vue/`；共享 token/样式：`packages/shared/`。
- 本地索引：`tools/build_registry.py`、`tools/catalog.py`、`tools/search_catalog.py`、`tools/build_reference_index.py`。
- 当前引擎与 demo 的边界见 `core/implementation-status.md`。

源数据收录完整不等于所有组件均已实现或通过视觉回归；发布前必须满足 `validation/release_gate.py` 的真实证据要求。
## Drafts 业务页面原稿

复刻数据挖掘、数据需求、数据池、质检等业务页面时，先按[Drafts 页面目录](../../../yinglong/Drafts/README.md)匹配原稿标题与节点。使用 tools/knowledge.py show drafts <节点ID> --tree 读取当前图层和实例覆盖，按素材索引取图，再与组件规范对照。Drafts 目录中的 query.py 仅适用于历史基线。


## 选择控件的生成与验收

需要可运行的样式和交互样例时，打开 [选择控件示例](../../../examples/selection-controls.html)。只复用已核对的控件结构和样式，保留输入原型的业务字段、选项、事件和提交语义。

- 按页面和字段区分筛选、新建、编辑。核对交互语义，再匹配 Select 单选、多选、Cascader、Dropdown 操作菜单和 DatePicker。展开和收起、空值和有值分别查母版，不得只靠文案或名称匹配。多选属性未知时检查展开后的选项，仍不确定就记录待核。
- 中号 T 形态示例位于 components / 30477:106261。空单选 30477:106258，展开 30829:112821，单选行 30818:108984。空多选 30661:107725，展开 30829:112857，多选行 30818:109366。按实际尺寸与状态查具体变体。中号框高 32，选项高 28，行间距 8。禁止把单选行标成 multiOption 或仅修改图标。日期范围面板核对月份数和页脚，操作菜单按实际项数、图标、子级匹配。
- 弹层作为整体核对。搜索、分类、逻辑、录入等业务能力若无整块设计依据，保留功能，单独标注组合设计和参考来源，说明与原稿的差异。不得使用局部节点或整页节点替代整块验收。禁止擅自改变业务提交、取消或清空语义。
- 逐个点击入口，检查展开、选择、回填、禁用、清空、取消、键盘和窄屏。保存打开前后截图并与 Figma 原稿逐项核对。对自定义流程，在每一关键状态运行 page.evaluate(inspectSelections)，函数从 core/selection.mjs 导入。errors 逐项修复复测，review 逐项说明依据。未覆盖的页面或控件明确列出。不得将自动几何检查当成视觉签核。
