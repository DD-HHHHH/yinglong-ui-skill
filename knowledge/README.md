# 应龙本地设计知识库

[两份文件的逐页分类目录](directory.md) · [机器目录](catalog.json) · [组件集](sets.json) · [页面样本](samples.json.gz) · [离线演示](index.html) · [覆盖率](coverage.json)

## 范围与版本

以 main 的 d8858cba 所存两份原稿为基线。查询使用文件标识和节点 ID 组成的联合主键。两个文件都有 0:1，不能合并。

| 文件和入口 | 在线画布 | 内部画布 | 原始记录 | 组件集 | 组件定义（含变体） | 实例 | 变体属性记录 | 含交互的节点 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 应龙组件_终极形态 · components · 750:23479 | 77 | 1 | 154,584 | 391 | 25,297 | 59,783 | 21,411 | 8,057 |
| 应龙 Drafts · drafts · 0:1 | 13 | 1 | 369,892 | 437 | 43,488 | 71,760 | 43,050 | 8,701 |

共 92 个画布和 2 个文档根，当前共 524,476 个节点。原稿有 524,475 个非空 Title。公开版本对 12 个涉及隐私的文字节点做了处理，其中 4 个标题已隐藏，可查询非空标题 524,471 个。组件文件保留已有九类和 64 个重点入口。组件定义数量含变体。

[版本清单](updates.json) 与 [图层增量](delta.json.gz) 基于两份完整文件解码核对。新增 1,088 个节点，变更 309 个，3,189 个历史节点仅按需查询。例子包括「番外设计-卡包」和原名「进度详情」的 108840:373693。使用 --history 检索历史，使用 show --snapshot --tree 读取基线。show --with-masters 读取当前子树和直接引用的母版，文档根按顺序返回画布分区入口。跨文件关系见 [发布 ID 和来源比对](relations.json.gz)。同 ID 不代表同一组件。

## 离线查询

在完整检出的仓库根目录运行，Python 工具只使用标准库。首次构建在 .private 下生成可丢弃的 SQLite 缓存。后续查询按需解压目标分区。原始 JSONL 每行是一条独立记录，子节点、实例覆盖和样式字段保留在原稿内。

    python tools/knowledge.py build
    python tools/knowledge.py find --ns components --title "Welcome 欢迎使用"
    python tools/knowledge.py find --category 06-form-input --kind CANVAS
    python tools/knowledge.py find --ns drafts --title 数据挖掘 --parent 108730:195846 --kind FRAME
    python tools/knowledge.py find --keyword 筛选器 --kind CANVAS
    python tools/knowledge.py find --node 22709:33461 --ns components
    python tools/knowledge.py find --page 108730:195846 --kind INSTANCE --limit -1
    python tools/knowledge.py find --ns drafts --used_by 102745:96189
    python tools/knowledge.py show drafts 108762:301718 --tree
    python tools/knowledge.py show components 22709:33461 --tree
    python tools/knowledge.py show components 16:58
    python tools/knowledge.py export .private/documents.zip

find 默认返回 40 条，--limit -1 返回全部。--title 支持精确原名、修剪首尾空格和校准名，--keyword 复用 [同义词](aliases.json)。show 返回父级、画布、文件、行哈希、尺寸、属性、变体、状态、交互、图像和实现状态。--tree 返回完整子树、实例与母版、相关样式、交互目标和反向引用。英文名从原稿提取，原稿未提供时保留空值。找不到截图、原始绑定或审批记录时保留缺口。

- [独立条目](entries.tar.gz) 含 70,623 篇 Markdown，按来源、画布和节点 ID 分开。export 可生成每个条目的独立 Markdown 和 JSON。完整导出体积较大，按需本地生成。
- [样本清单](samples.json.gz) 收录 918 个顶层业务 Frame 的尺寸、节点数、实例、母版、样式、交互和图像哈希。结合 page 找回画布，按 id 读取完整子树。普通图层、嵌套模块和其他顶层类型都可直接通过 find、show 检索。保留[已有画板清单](../yinglong/assets/artboard-classification.csv)的历史证据。
- [素材目录](assets.json.gz) 按 SHA-256 分组，首个路径是默认调用路径。原始基线含 1,424 张图片与 19 个 SVG，另有 6 张权利人授权公开的 DMT 卡套 PNG。1,449 个路径对应 1,000 份不同内容。当前源文件包含 505 和 927 张嵌入图，版本清单另列历史素材、缩略图和本地受限项。原始路径保留兼容性。四张按钮状态 PNG 为独立演示引用。业务截图、授权未确认的补充插画和字体文件未加入此次公开提交。

## 设计规范与作用域

[原有设计标准](../yinglong/设计标准.md) · [已有 CSS 变量](../yinglong/assets/arena-tokens.css) · [来源定义](definitions.json.gz) · [按画布的观测值](observations.json.gz)

两个 gzip 文件解压后均为 JSON，columns 给出字段顺序。1,700 项原始样式与变量定义包含来源、ID、Title、类型、软删除标志和字段。7,503 个观测值按文件、画布、属性、值分组，example 指向实际节点。统计排除自身不可见或软删除的节点，较长的效果与栅格字段回到原始记录读取。观测值不能直接升级为统一规范。先查实例覆盖、母版和绑定，再查该版本的规范与样本。

| 领域 | 可复查的来源与使用条件 |
|---|---|
| 品牌与色板 | components 16:58，Brand 品牌/Brand7-Normal，#5755FF。通过 fillPaints、strokePaints 及样式引用核对透明度和局部覆盖。 |
| 字体、字号、字重与行高 | 21:108 的 Body/Medium 为 Source Han Sans SC Regular，14 px，行高 22 px。22089:32421 可见 PingFang SC Regular 12/20。保留字体名称和字形样式，不分发字体。 |
| 间距与布局 | 22090:32676 为水平布局，22090:32677 的 stackSpacing 为 10。检查内边距、尺寸约束与父容器，不要全局套用该间距。 |
| 栅格 | 22090:32672 示范 X 轴 12 列拉伸栅格。23285:54069 的列间距为 18，行间距为 15。 |
| 描边、圆角与效果 | 25:5 的描边宽 1，圆角 24。22090:32768 有内阴影。结合 effects 的可见性、偏移、模糊和颜色读取。 |
| 图标 | 查原稿 Icon 画布、实例覆盖和 [SVG 清单](../yinglong/原稿图标/manifest.json)。保留 viewBox 与原始矢量路径。 |

### 状态与交互

组件集 22709:32356 中，中号无图标主按钮 52 × 32。默认 22709:33461 的 ON_HOVER 动作指向 22709:33389。按下与禁用样本分别为 22709:33317 和 22709:33245。演示用真实导出图切换状态，仅供对照。静态样本不自动证明事件存在。

其他线索均来自 components。已选可查 18544:46530，加载查 22926:40704，错误查 29394:88268，成功查 23306:1616，焦点查 113364:8134，空状态查 134323:63004 的子树。检查具体属性值，特别是 disabled=false 和 focus=false。查看 prototypeInteractions、actions 与目标节点后才可确认跳转。

## 复用、增量与验收

只在原始文件、命名空间、ID 和摘要一致时复用同一条记录。换版时保留 Git 历史。不同 ID 同名时先比较父级、组件属性、状态、用途与完整子树。coverage.json 列出忽略身份、编辑信息及画板摆放后结构一致的 9 组画板。等价候选仍保留业务 ID，不能据此删除图层。

可复现更新流程如下。先完成原稿盘点与版本核对，确认公开范围后再更新目录。不要提交 .private、含个人信息的截图或用户原型。

    python tools/knowledge.py build --report .private/partitions.json
    python tools/publish_knowledge.py .private/partitions.json --assets --docs
    python tools/verify_knowledge.py --publish
    python tools/sample_geometry.py
    python tools/verify_knowledge.py
    python -m unittest discover -s tests
    node --test tests/*.test.mjs

归档校验包括 94 个分区、节点 GUID、父子关系、逐行摘要、组件入口、素材、样式样本及独立文档。两份原始文件保留原路径。Drafts 使用 9 个分卷，恢复方法见 [restore.py](../yinglong/Drafts/restore.py)。[源文件校验值](sources.json) 用于检查重组结果。

已知证据缺口包括组件文件中 755 个实例的母版、37 条样式引用和 34 条跳转引用，Drafts 中 2,735 条跳转引用。1,376 条含变体属性的记录直接位于画布或 Section 下，未伪造组件集。空目标、外部引用和历史节点均需按原稿核对。

## Skill 调用

[Skill 入口](../.agents/skills/yinglong-ui-design/SKILL.md) 在完整检出后直接读取仓库。安装项目依赖与 Chrome 后可用以下命令扫描可信原型。默认使用仓库内图层，无需访问 Figma 或下载 Actions 产物。

    python tools/setup_skill.py --prepare
    python tools/one_shot.py "原型.html" ".private/new-run"

详见[逐页映射与验收](../core/prototype.md)。本次验证覆盖 39 条业务流程、1,201 个状态检查点。业务原型和测试报告不随公开资源库分发。浏览器回放通过不能替代设计审批。
