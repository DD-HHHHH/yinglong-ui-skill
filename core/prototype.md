# 从交互原型生成一份应龙 HTML

在完整 Skill 根目录运行。使用 Python 3.10+、Node.js 22+ 及 Chrome 或 Playwright Chromium。只运行可信的本地文件，离线测试并非执行任意脚本的安全沙箱。成品会保留原型脚本权限。

```sh
python tools/setup_skill.py --prepare
python tools/one_shot.py "input.html" ".private/new-run"
```

首次准备会安装依赖和生成可复建的 SQLite 索引。每次运行选择新的私有输出目录。正式交付前，Codex 要打开其中的 design.html，检查所有页面类型与异常状态，并对照同一输入的操作记录和截图。向用户提供一份单文件，私有目录中的中间材料无需另行分发。

## 顺序与判断

1. 从原始 HTML 提取 DOM、标题、样式、断点、资源、表单值和可见控件。用初始结构和可达路由确认是否能使用相应的浏览器流程。浏览器隔离测试使用固定时间及随机数，拦截外部请求，下载与剪贴板操作仅供本地核验。成品不注入测试时钟、模拟数据或测试权限。
2. 先走查原型，再调用已有目录。source-journeys.json 按动作记录入口、路由、业务指纹、表单状态、弹窗、禁用项和未逐一点击的标签。相同类型的任务可以有不同权限。逐行打开并切换内外层标签，验证有无结果、领取与丢弃、导入、结束、删除、编辑、草稿、提交、重跑和数据集生成。分别验证配置中的标签、规则代码、版本与批量操作。回放须检查相机、主视与均分、播放进度、轨迹、抽检判定、快捷键、保存与退出。
3. 通过 Title 取回候选，核对父级、页面结构、字段、尺寸和完整子树。用 `python tools/knowledge.py show drafts 108840:373693 --with-masters` 查看示例。route-design-plan.json 保存页面、模块、组件集选择及变体候选。sample-plan.json 在样式生成前记录 CSS 选择器、真实 ID、矢量与样式来源。screen、module、component-only 分别表示页面、模块和组件级参考，组件集不等于已审批的前端实现。
4. 保留原型 React 的事件及状态。按实际入口应用局部样式。使用原稿的指标图形、空状态、导航和图标。未提供的相机或轨迹保留缺失状态。参考设计中的样例数值不得覆盖业务值。
5. 使用相同的浏览器操作回放成品。design-qa.json 核验首页、控件与多宽度布局，design-journeys.json 核验下钻和各业务状态，viewports.json 检查内页在不同宽度的溢出、重叠、资源标记与侧栏。delivery.json 校验输入输出摘要、路径、下载与业务指纹。检查 shots 所在的 design-journeys 和 viewports 目录以及未覆盖项。仅在复测和视觉审查后交付。
6. 出现新页面结构时，先利用扫描产物、原始标题和本地节点树补充该输入的用例与适配，再复测。当前内置流程针对带有对应状态和控件的 Arena 数据挖掘原型。工具遇到缺失路径时会失败，不能静默将预览或上一次文件用作成品。用户不需要逐页提供参考图。

## 本次验证过的原始节点

| 场景 | Drafts 节点 | 使用范围 |
|---|---|---|
| 挖掘任务列表与卡片 | 108762:301718、108732:251141 | 同名页面，分别匹配 |
| 挖掘任务记录 | 108821:256997 | 页面 |
| 我的任务与记录 | 108828:271513、108828:279887 | 页面及次级页签 |
| 任务详情、概览 | 108840:373693、108922:390940 | 页面与信息栏 |
| 采集范围、场景与确认 | 101118:113872、101118:114100、101118:114250 | 任务发起中的对应模块 |
| 回放和抽检 | 105975:253256、103184:263223 | 切片列表、主视图、均分、轨迹模块 |
| 规则、场景库和标签配置 | 按组件集及模块选择 | 未将其他页面认作对应整页 |

## 底层工具

`node tools/prototype.mjs input.html .private/scan` 可单独生成初始扫描和功能预览。优先使用仓库内的 knowledge 目录、当前增量与图层分区。历史原稿的解码流程仅供维护人员校准版本。

## 证据与边界

- source-ast.json、manifest.json、source-state-*.json 记录初始 DOM、坐标、计算样式、字段与交互后的结构。源 HTML 是业务逻辑的唯一输入。交互按可见控件去重，跳过删除、提交等操作。未观察到变化不算通过。
- retrieval.json 列出同名画板，instances.json 和 masters.json 追踪原始实例及 Drafts 内的母版。跨文件同 ID 不能证明绑定。mapping.json 保存模块、元素、组件 Title、候选变体、状态、尺寸、截图采样及审批结果。component-evidence.json 提供原始变体子树的字段与哈希。states.json 关联动态页面，动态候选不自动替换。
- design-plan.json 在渲染前生成。preview.html 保留原运行时，按共享 describe 描述增强兼容的原生按钮、输入框和选择器，标为 preview。首屏尺寸偏差超过 6 px 的未审核绑定会回退并重测。其余控件原样保留。这个预览不能作为已审批成品发布。
- qa.json、diff.png、区域裁图与操作前后截图用于对比原型和预览，差异阈值为任一通道超过 12。保留缺失节点、样式、token、错误、回放与附加宽度检查。原稿视觉验收仍由原有 release gate 管理。
- 真实审批包可作为第三参数，含 inputHash、pageHash、request、catalog、approvals、mappings、recordHashes（以组件 ID 为键）、instances（以 DOM 序号为键）。使用 YL_CATALOG 指定 V2 catalog.sqlite，先由 tools/evidence.py 验证。布局 namespace 为 drafts，组件 namespace 为 components，组件 id 使用 dom-加元素序号。仅兼容原生控件可绑定。对于独立已审批布局，tools/compile.mjs 的 request.outputs 可包含 html，读取 outputs.html。监听 yl-action、yl-change 接入业务逻辑。
- npm test 运行单测。设置 YL_MINING_HTML 为私有原型路径，YL_TEST_OUT 为独立证据目录后运行 npm test 可启用真实页面回归。原型不随仓库分发。
