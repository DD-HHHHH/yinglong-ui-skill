# Yinglong UI Skill

**[安装到你的 Codex · 复制这段指令即可开始](INSTALL.md)**

给 Codex 一份可信的 HTML 交互原型，即可调用 `$yinglong-ui-design`。Skill 先走查页面与交互，再通过原始 Title、父级和 Node ID 查询本地设计，逐项匹配组件，最后回放操作并交付一份 HTML。无需逐页提供 Figma 链接。

[全流程与验收](core/prototype.md) · [设计规范和知识库](knowledge/README.md) · [画布目录](knowledge/directory.md) · [项目 Skill](.agents/skills/yinglong-ui-design/SKILL.md)

已验证的自动适配对象是应龙 Arena 数据挖掘交互原型，覆盖任务、记录、个人视图、配置、详情、向导、回放及抽检。其他结构需要 Codex 在当次任务中补充映射和回归用例。保留人工视觉验收和正式审批的区别。

## 离线设计知识库

从 [资源目录和设计规范](knowledge/README.md) 开始。完整检出后可直接打开 [本地样本](knowledge/index.html)，或运行以下命令。原型转换需要仓库依赖和本机 Chrome。

    python tools/setup_skill.py --prepare
    python tools/knowledge.py find --title 数据挖掘 --kind FRAME
    python tools/knowledge.py show drafts 108762:301718 --tree
    python tools/one_shot.py "原型.html" ".private/run"

原稿已有完整图层时可直接使用仓库。以下流程供补录、增量校准和重新解码使用。

## Local workflow

1. Keep company design assets private and obtain permission before distributing them. Do not commit new exports or private registries to a public repository.
2. Archive original Figma files: `python3 tools/import_fig.py /path/to/source.fig`.
3. Export remaining pages using the local read-only plugin in `tools/figma-exporter/`; save to `.private/figma-pages/`.
4. Run `python3 tools/build_registry.py`, `python3 tools/catalog.py`, and `python3 tools/build_reference_index.py`. Query with `python3 tools/search_catalog.py Button`.
5. Review actual source variants and layout mappings against the original. Store local request, catalog, approvals and implementation mapping JSON in `.private/`. Run `node tools/compile.mjs request.json catalog.json approvals.json mappings.json output.json`. See `core/compile.mjs` and `tests/compile.test.mjs` for the contract and synthetic example.
6. Load approved Figma output into `packages/figma/` development plugin in the correct source document. Web output uses the shared renderer from `packages/react/` or `packages/vue/` and `packages/shared/style.css`.
7. `npm install`, `npm test`, `npm run dev`, `npm run build`. Compare actual original and candidate screenshots using `python3 validation/compare.py reference.png candidate.png` (Pillow required); geometry checker is `validation/geometry.mjs`.

`core/implementation-status.md` records scope and missing coverage. The demo is synthetic, not a source screenshot.

Reviewed layout mappings now require an explicit `webTree` and `figmaPlacements` keyed by request component ID. Native placement values use `targetId` (original instance node ID), not a layer name. See `tests/compile.test.mjs` for the current synthetic example. Earlier mapping files need migration.

## Bind review to actual source data

After building the local registry, run `python3 tools/evidence.py show <namespace> <node-id>` to obtain the exact record hash. Each local approval needs that `recordSha256`, `reviewedBy` and `reviewEvidence` (real review record, not AI-generated approval). Each mapping needs the same hash and evidence for each reviewed target. The compile CLI now verifies these against SQLite; an old approval without a hash must be reviewed again. Internal evidence paths/reports stay in .private. The program checks existence and identity, not the truth of a reviewer's statement.

Run `python3 validation/release_gate.py core/release-report.example.json` to see the outstanding release requirements. The example intentionally fails until actual evidence is available. Passing engine tests is not a V1.0 release.

## Full local binary source decode

See `core/full-decode-status.md` and `tools/decode_kiwi.py`. The two original files have been decoded locally with complete message consumption. Build the source-scoped SQLite index using `tools/build_full_index.py`; all new private source data remains local. Do not treat raw decoding as visual acceptance.

## Full design standards

See `standards/README.md`. Run `tools/extract_standards.py` on both complete local decodes and `tools/query_standard.py` for exact categorized values. The existing component source standards are generated as a GitHub Actions artifact. Full new Drafts standards remain private; no automatic approval of observed values.

## User-supplied Figma coverage

The 64 unique Figma targets are classified by their exact source titles in [the component index](yinglong/组件终极形态/README.md). All 64 targets resolve against the tracked source archive; 59 targets are Canvas nodes and 5 are Frames whose complete parent Canvas pages are included. The current source snapshot contains 92,584 nodes across these 64 Canvas subtrees and 653 first-level nodes.

- Target ID/title/category input: [standards/figma-link-input.json](standards/figma-link-input.json)
- Human catalogue: [standards/figma-link-catalog.md](standards/figma-link-catalog.md)
- Skill instructions: [.agents/skills/yinglong-ui-design/SKILL.md](.agents/skills/yinglong-ui-design/SKILL.md)
- GitHub Actions artifact: `yinglong-64-figma-pages-and-standards` (raw page JSONL, complete blob table, embedded images and standards SQLite; 30-day retention).

The CI job verifies all 64 detail documents, page ancestry, source-record hashes, and exported node counts. This artifact is derived only from the component-library `.fig` already tracked in this repository; do not add private Drafts or unapproved sources to this public repository.

## 64-page acceptance

Use [the 64-page Figma / React / Vue acceptance checklist](validation/yinglong-64-page-acceptance.md) for manual source, interaction and visual regression testing.
