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


## 跟随 main

本功能可选。启用后，每次调用由 Codex 按 Skill 入口先查 GitHub main，按提交固定版本。会运行来自该仓库的新版准备代码、安装依赖和验证离线浏览器。公开仓库的后续维护者可以改变这些代码。只在使用者明确同意信任该仓库及后续更新时启用。默认安装不联网查新。

1. 未安装时，先按上方说明安装完整仓库。已有新版入口和 tools/sync_skill.py 的用户直接进行第 3 步。
2. 旧版不会自行联网。让 Codex 定位实际使用的完整安装目录，先把上述 main 安装到另一个临时目录，执行准备和离线检查。保存当前安装到技能扫描目录之外的独立备份，核对本地改动后再把准备完成的新版放到原入口。遇到自定义版本不要覆盖，保留副本并单独确认如何迁移。仅用仓库工作树的用户可以在工作树干净时正常快进更新。不要强制重置。重开 Codex 对话以重新加载入口。
3. 在实际安装根目录运行 `python tools/sync_skill.py --enable`。读最后返回的 JSON。仅当 auto_update 为 true，状态为 updated、current 或 cached，且 revision 与 main 的提交一致时，才能说明已同步。再从 root 中运行 `python tools/setup_skill.py` 核验两个库。若为 fallback，按 warning 修复网络、权限或依赖问题后重试。第一次同步会准备单独的版本目录，需要额外约 1 GB 可用空间。保留原安装和已验证的历史版本，磁盘不足时在没有任务运行的情况下清理不用的旧缓存，勿删除 active 指向的版本。

使用时只需调用 `$yinglong-ui-design`。入口按指令执行 `python tools/sync_skill.py`，由 Codex 从返回的 root 读取该版本的项目规则和资源。直接运行旧目录里的业务脚本、已开始的会话及已生成的 HTML 不会自行更新。版本切换由使用者本机执行，没有后台任务。公开仓库查询不使用登录凭据，受 GitHub 网络与限流影响。只向 GitHub 请求仓库元数据和变化的仓库文件，不上传用户原型。

- 查看当前版本且不联网可运行 `python tools/sync_skill.py --offline`。
- 停止自动同步并固定最后可用的版本可运行 `python tools/sync_skill.py --disable`。再次使用 `--enable` 可恢复。
- 一次性使用最初安装或本地修改可运行 `python tools/sync_skill.py --local`。同步快照不含本地自定义修改。更新程序本身从初始安装加载，如需升级启动程序，按第 2 步迁移。
- 快照位于用户主目录的 .cache/yinglong-ui 中，按安装绝对路径分隔。网络不可用、文件校验失败或准备失败时保留上次可用版本。没有成功同步记录时回到原安装。不要把 fallback 或离线结果标为最新版。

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
