# 安装应龙 UI Skill

把下面整段复制给自己的 Codex。只需安装一次，初次下载需要联网，原稿检索和样板验证可离线完成。

```text
请安装完整的应龙 UI Skill，供我的 Codex 跨项目使用。
仓库 https://github.com/DD-HHHHH/yinglong-ui-skill
使用系统 skill-installer 的 install-skill-from-github.py，参数为
--repo DD-HHHHH/yinglong-ui-skill --ref main --path . --name yinglong-ui-design --method download
请保留仓库根目录中的 SKILL.md、隐藏目录 .agents、knowledge、yinglong、core 和 tools。
安装后在已安装的 yinglong-ui-design 根目录运行 python tools/setup_skill.py --prepare。
请验证能离线查询「数据挖掘」、读到任务详情母版和按钮变体，然后告诉我是否安装成功。
若已有同名安装，请保留已有更改，不要直接覆盖。
```

## 开始使用

安装完成后，在下一轮对话中附上可信的、自包含的 HTML 文件，并发送下面这句话。如果技能列表没有刷新，请重新打开 Codex。

```text
请用 $yinglong-ui-design 处理附件。逐页打开并验证交互，按应龙原稿和组件做完整设计，保留原型业务数据，最后只交付一份可离线打开的 HTML。
```

## 安装说明

- 使用 Python 3.10 或更高版本、Node.js 22 或更高版本及 npm。准备脚本优先检查本机 Chrome，没有可用浏览器时安装 Playwright Chromium。请预留约 4 GB 空间用于下载、解压、索引和测试。
- 安装目标为 `$CODEX_HOME/skills/yinglong-ui-design`，未设置 CODEX_HOME 时使用用户目录下的 `.codex/skills/yinglong-ui-design`。安装完整根目录才能使用两个设计库。单独复制项目子目录会缺少资源。
- 下载受限时，可使用 [main 压缩包](https://github.com/DD-HHHHH/yinglong-ui-skill/archive/refs/heads/main.zip)。解压后把包含根级 SKILL.md 的整个仓库目录放到上述新目录，保留隐藏文件，再执行准备命令。项目级使用可直接打开完整仓库，项目入口为 [.agents/skills/yinglong-ui-design](.agents/skills/yinglong-ui-design/SKILL.md)。
- 只检查安装时，进入完整仓库目录执行 `python tools/setup_skill.py`。安装核验会检查浏览器、本地画板、图层分区、组件变体及索引版本。可进一步运行 `python tools/knowledge.py show drafts 108840:373693 --with-masters` 阅读任务详情的完整子树及直接母版。
- 更新使用同一条 main 链接。先将新版本装到单独的临时目录，对比本地修改并检查后再替换。准备脚本不会清理已有依赖。请勿执行强制覆盖。
- [生成流程和验收标准](core/prototype.md)适用于整个任务。自动流程已在应龙数据挖掘交互原型上验证。不同结构需要 Codex 在当次任务中补充对应页面的映射和测试。浏览器验证不能替代设计审批。
- 仅处理有权使用的设计和可信的原型。请勿将私有 HTML、业务数据或截图提交到公开仓库。仓库分享不包含额外的第三方素材授权。
