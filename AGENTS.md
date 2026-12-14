# Repository layout

This repository hosts two applications:

- **Backend** (repo root): a FastAPI + PostgreSQL + Redis management panel
  (`main.py`, `api/`, `modules/`, `services/`, `alembic/`).
- **Frontend** (`frontend/`): a dedicated **Next.js 16.5.1** console that
  talks to the backend through a same-origin proxy. Use `frontend/AGENTS.md` for frontend-specific constraints.
  When changing Next.js behavior, consult only the relevant version-matched
  sections of `frontend/node_modules/next/dist/docs/` (Next 16 has breaking
  changes); do not read the entire manual for unrelated edits.

# Python 运行时

- 后端最低要求 **Python 3.15**，开发与主质量基线使用 `.python-version` 固定的
  **CPython 3.15.3 正式版**（普通 GIL）。开发、CI 和生产 Docker 统一使用
  Python 3.15 系列最新稳定补丁版，并同步精确版本和真实多架构摘要；不得使用
  alpha、beta、RC 或 free-threaded 构建。2026-10-12 的容器 RC 例外已结束，
  仅在带日期的历史验收记录中保留。
- `pyproject.toml` 的 `requires-python`、Ruff / BasedPyright 目标、启动脚本、CI
  和部署文档须同步维护。Python 3.14 已退出支持范围；历史验收报告保留当时版本。
- Pydantic 使用 `>=2.14.4,<3.0.0` 的正式版，移除旧的 3.14 / 3.15 beta 条件分支；
  `pydantic-core` 由 Pydantic 的精确依赖决定，不得独立覆盖或打开全局预发布解析。
  修改依赖后更新 `uv.lock`，通过 `uv run python scripts/export_requirements.py`
  重新生成带哈希的 `requirements.txt`，不得手工修改生成文件。
- Python 升级必须执行下方完整质量基线，并保留后端测试对 `DeprecationWarning` 和
  `PendingDeprecationWarning` 的错误级检查。生产镜像须核对官方来源、固定真实多架构
  摘要并完成 amd64 / arm64 实际构建和运行验证；容器和主基线须精确断言同一正式版本
  及普通 GIL，不能只检查主次版本或允许预发布版本。
  缺少 cp315 musllinux wheel 的原生扩展在独立阶段按带哈希导出编译，运行镜像不保留
  编译器、uv、pip 或开发依赖；不能把依赖解析或 wheel 预检当作镜像运行认证。

# 依赖更新

- 经授权的全仓库更新覆盖 Python / npm 直接与传递依赖、构建工具、基础镜像、Actions
  和 pre-commit hooks，使用上游约束允许的最新稳定版。保留版本必须重新核实并记录原因，
  不使用强制 peer 安装、无依据的 override 或预发布依赖绕过兼容性。
- Python 下限、`uv.lock` 和生产导出同步；前端直接依赖保持精确版本并正常更新锁文件。
  镜像使用真实的多架构 digest，Actions 使用完整提交 SHA，Ruff hook 与开发依赖对齐。
- Dependabot 同时覆盖根目录及 `frontend/` 的 Dockerfile、Compose、uv、npm 和 Actions；
  稳定版本更新须通过现有质量门禁后合并，不以可变 `latest` 基础镜像标签替代版本和摘要。
- 已无修复版本的开发依赖审计问题应单独记录，不将生产审计通过表述为全部依赖无漏洞。

# Task Completion Checks

This section is the single source of truth for completion checks. Match the
checks to the risk and scope of the change:

- For an isolated code change, run the affected tests and static checks before
  reporting completion.
- For dependency, build/CI, runtime-configuration, shared-contract, or
  cross-domain changes, run the full repository quality baseline before
  reporting completion:

```bash
uv run python scripts/check_baseline.py
```

The baseline already runs the frontend unit tests, lint, typecheck, production
build, and bundle budget. A successful baseline satisfies those gates; do not
run them again solely because `frontend/AGENTS.md` lists them. Reuse results
only while the checked content, dependencies, and relevant environment remain
unchanged. After further edits, rerun only the affected checks unless the
change still falls into one of the full-baseline categories above.

For documentation or instruction-only changes (including `AGENTS.md` and
`SKILL.md`), run `git diff --check` and validate affected references, examples,
and instruction consistency; validate Skill frontmatter when applicable. Run
additional checks if executable examples or changed instructions alter an
actual build/runtime contract. Read-only reviews do not require a build or
test run. These exceptions do not waive checks for accompanying code changes.

Fix failures caused by this task and keep the work within the requested scope.
If a relevant check cannot run or remains failing, report the exact command,
observed failure, and remaining risk; distinguish implementation progress from
verified completion. Do not claim completion, weaken a gate, or make unrelated
repairs merely to turn the baseline green.

# Git 提交约定

- 每次完成文件修改并通过适用检查后，自动创建本地 commit；没有文件改动时不创建空提交。
- 本地 commit 的授权不包含推送、发布、合并 PR 或重启线上服务；用户明确要求“先审阅后修改”时，先遵守该阶段边界。
- 默认不执行 `git push`。只有用户明确要求本次任务推送时才推送。
- commit message 必须说明问题现象、根因、具体改动、验证结果和剩余限制；最终回复也要给出提交哈希及同等详细说明。
- 只暂存本次任务的文件或修改片段，暂存前检查差异。同一文件混有用户改动时按片段暂存；无法可靠分离时保留原状并说明阻塞。已有的用户改动（例如 `dump.rdb`）不得加入提交。
- 发现并发提交时创建新 commit，不 amend、不重写历史、不强制推送。

# Database Schema Changes

Alembic revisions are the only schema authority. Application startup always
upgrades to the single checked-in head through `migrate_db()` /
`upgrade_database()` before any database session or background service starts.

- After adding a revision, rely on startup auto-migrate. Restarting the panel
  applies it.
- Do not tell the user to run `alembic upgrade`, `alembic upgrade head`,
  `python -m modules.db_admin upgrade`, or any revision by hand, including new
  revisions such as `0006_discord_channel_managers`.
- `modules.db_admin status|check|upgrade` are diagnostics and optional
  controlled-deploy tools, not a required user step.
- Never restore `SQLModel.metadata.create_all()` as a production startup path.
- Ensure the next application startup upgrades to the checked-in head; do not
  introduce a path that silently leaves an old schema in use. Repository edits
  alone do not authorize restarting a live panel or accessing its database.
  Keep startup auto-migration and do not require a manual migration step.

# Delivery queue (plugins and long-running tasks)

Plugin installs, GitHub installs, archive extract, URL download to the host,
cleanup delete / system apply, plugin auto-update (run / test / cron), plugin
diagnostics execute / restore / resume, scheduled lifecycle and
`backup_plugins`, batch restart / stop / update / framework install, and other
long SSH jobs are **submitted to a per-server FIFO**, not run inline in the
HTTP request.

- The client **POSTs and leaves**. The API returns **202** with `operation_id`
  immediately. Do not hold the browser on the install form waiting for SSH.
- `services.server_operation_hub` is the queue. One worker runs at a time
  **per game server**. A second submit on the same host is **queued behind**
  the current job (it is not a 409 unless the pending cap is hit, or a lock
  is stuck with no active hub operation). Sequential execution avoids SSH
  lock conflicts and overlapping plugin extracts.
- Persist the **original command** (or a faithful command summary) on the
  operation record so the console can show what was submitted.
- Progress is the existing **replayable SSE** stream
  (`GET /api/v1/servers/{id}/operations/{operation_id}/events`). Do not add a
  second WebSocket just for panel jobs. `EventSource` cannot set
  `Authorization`; the Next console uses
  `/ops-stream/servers/{id}/operations/{operationId}`.
- **Do not attach the activity tray to tmux.** `tmux` / `screen` is the game
  or SteamCMD pane (`/live-console/{id}`). Plugin market installs and most
  panel actions run over SSH through the hub and never enter that session.
  The tray may offer “open live terminal” only for actions that actually use
  the deploy/game pane (`deploy`, `update`, `validate`, `start`).
- The global inbox is `GET /api/v1/operations/inbox`: queued + running jobs
  for servers the caller can access, plus **failed** jobs retained for **7
  days** (`failed_items`). Each item includes `server_name`, `command`, and
  `latest_message`. Operators can clear one failure with
  `DELETE /api/v1/operations/inbox/failed/{operation_id}` or all visible
  failures with `DELETE /api/v1/operations/inbox/failed`. The clear-all also
  removes an administrator's **failed AI marketplace imports**
  (`services.plugins.ai_import_store.clear_failed_jobs`): they share the tray's
  failure badge, so clearing only server operations left it permanently lit.
  The console exposes it as one button in the tray header whenever any failure
  is visible, not only inside the failed tab.
- After a process restart, in-memory runners for **pending** (not yet
  started) jobs are gone; those records must fail cleanly instead of hanging
  as “queued” forever.
- Every CounterStrikeSharp install **and** upgrade — the framework action, a
  game-mode recipe, a marketplace/GitHub install of the framework itself, and
  auto-update — must leave `addons/counterstrikesharp/configs/core.json` with
  `FollowCS2ServerGuidelines: false`, seeding the file from the shipped
  `core.example.json` when the install has not created one yet
  (`services/plugins/counterstrikesharp_core.py`). The step runs after the
  install succeeds, never fails it, and must not fire for plugins that merely
  install *into* `addons/counterstrikesharp/plugins`.

# 插件中心（marketplace）

- 插件市场按 `MarketPlugin.framework` 分成三个一级分区：CounterStrikeSharp、
  SwiftlyS2 与「模式 / 其他 / 通用」（取值 `counterstrikesharp` / `swiftly` / `other`，
  前两个与面板其余地方的 framework key 一致）。新增插件默认落在
  CounterStrikeSharp；控制台 `/plugins` 默认打开该分区，列表通过
  `GET /api/v1/plugins/market?framework=` 过滤，可移植目录（导入/导出）也带上该
  字段。**分区是精确匹配**：`search_plugins(framework=...)` 只返回该取值，
  `other` 只出现在自己的分区，不会混进两个运行时分区（那会让「模式 / 其他 / 通用」的
  条目看起来被归到了 SwiftlyS2）。`other` 表示插件不属于任何一套运行时，仍不受
  下面的运行时校验限制。
- 列表还支持按时间浏览：`GET /api/v1/plugins/market?sort=recommended|newest|oldest`
  （默认 `recommended`，即推荐优先→安装量→创建时间）。时间序以 `created_at` 加
  主键兜底，AI 批量导入后管理员可以直接看最近收录的条目；卡片显示收录日期。
- **安装防呆（运行时校验）**：`build_plugin_install_plan` 会把插件的 framework 与
  远端实际检测到的运行时（`inspect_remote_plugin_inventory` 的
  `frameworks.counterstrikesharp` / `frameworks.swiftly`）比对，结果放在 plan 的
  `framework` 字段（`services/plugins/framework_compatibility.py`）。当插件所需运行时
  缺失、而另一套运行时已安装时 `mismatch=True`——例如 SwiftlyS2 服务器装
  CounterStrikeSharp 插件、或 CounterStrikeSharp 服务器装 SwiftlyS2 插件。此时
  `validate_plugin_plan_acknowledgements` 直接拒绝（409），除非调用方显式传
  `acknowledge_framework_mismatch`；该确认必须一路带到队列执行时的复核。控制台在
  预检结果里高亮该警告，并在安装前弹出二次确认。两套运行时都没装只是 `missing`，
  提示先去装框架，不阻止安装；Metamod 不算冲突运行时。
- 管理员编辑走 `PATCH /api/v1/plugins/market/{id}`：只应用请求体里出现的字段，
  省略或 `null` 表示保持原值，空字符串表示清空可选文本字段。分类（`category`）与
  运行框架（`framework`）都可以在这里改，控制台的「编辑」对话框同样提供这两个下拉。
- 添加插件时的「从 GitHub 自动填充」会顺带猜测分类：
  `services/plugins/repo_classification.py` 依据仓库名、描述、topics 和 README 前
  `README_SCAN_CHARS` 个字符推断 `framework` 与 `category`，随
  `GET/POST .../market/repo-info` 一起返回。两套运行时都提到、或只是 Metamod 插件时
  归为 `other`；识别不出时返回 `null`，表单保持原选择。这只是预填，管理员可覆盖，
  且不会覆盖用户已手动改过的下拉。运行时标记必须是产品名、命名空间或安装路径
  （`swiftlys2`、`addons/swiftly`、`swiftly core` 等），不得用裸词 `swiftly`——它同时
  是英文副词，会把无关插件误判进 SwiftlyS2 分区。
- 批量描述同步是 `POST /api/v1/plugins/market/descriptions/sync`（管理员）：
  用仓库 README 覆盖 marketplace 描述。接口提交持久化的全局 FIFO 任务并立即
  返回 `202`，由 `services/plugins/description_sync_worker.py` 串行执行：一次只处理
  一个插件，README 请求之间至少间隔 2 秒。它只访问 GitHub、不做任何 SSH 操作，
  因此**不进入**每服务器 FIFO，也不与插件安装队列共用 worker。任务进度、取消、
  限流等待和断点恢复通过任务快照/SSE 与活动托盘暴露；GitHub `429` 或限流 `403`
  不推进游标，等 `retry_at` 到点后自动继续。每个条目的描述、游标和计数在同一短事务
  中提交，GitHub I/O 期间不得持有请求数据库 session。
- **下载缓存**：面板代理下载的不可变压缩包（市场插件发行包，以及 Metamod:Source、
  CounterStrikeSharp、SwiftlyS2、CS2Fixes 运行时）先查本地缓存
  （`services/plugin_download_cache.py` + `services/plugins/download_reuse.py`）。
  默认目录是程序目录下的 `data/cache_serverplugins`，文件名是
  `<可读标识>-<URL 摘要>-<原文件名>`：唯一性由摘要保证（两个都叫 `plugin.zip` 的插件不会
  互相覆盖），可读前缀（`plugin-<owner>-<repo>`、`framework-metamod`）只是方便管理员人工
  辨认和删除。缓存键用**规范上游 URL**，带 GitHub 代理前缀的调用要传 `cache_url=`，否则换代理
  等于整个缓存失效。命中会刷新 mtime，因此保留策略是 LRU：`plugin_download_cache_max_age_days`
  天未使用即删除，再按最久未用删到 `plugin_download_cache_max_megabytes` 以内，两项填 0 关闭；
  设置页可立即执行清理策略或清空。缓存是**咨询性**的——读写失败一律退回正常下载，不能让安装失败。
  SteamCMD 引导包故意不缓存：它的 URL 永远指向 latest。
- **AI 采集的依赖要求不阻止安装**。`PluginAIInfo.requirements` 只写入能精确识别
  的运行依赖（`services/plugins/ai_requirements.py` 的固定词表：Metamod:Source、
  CounterStrikeSharp、SwiftlyS2、CS2Fixes、MultiAddonManager），写成规范的
  `Requires <runtime>`；模型给出的其他句子和导入器自己的告警（没有发行包、依赖
  未解析、文档不可验证等）落到 `PluginAIInfo.notes`。`validate_installable` 只在
  元数据无法解析时报错，不再因为 `requirements` 非空或缺少安装规则而拒绝预检
  （那会让整批 AI 采集的条目永久不可安装：`AI installation settings have
  unresolved requirements`）。预检把两者放进 plan 的 `ai_notices`
  （`PluginInstallPlanView.ai_notices`），控制台在安装前作为提示展示；缺少安装
  规则时按普通条目的压缩包自动识别流程安装。未核对仍需要
  `acknowledge_ai_unreviewed`。
- **AI 采集的检索、筛选与去重**由 `services/plugins/ai_candidate_discovery.py` 和
  `services/plugins/ai_candidate_screening.py` 编排；排序、时效与依赖策略在
  `services/plugins/ai_discovery.py`：
  - 任务开始时批量加载规范化仓库地址索引；搜索结果立即排除已收录和本任务重复项，
    筛选前后按批刷新索引，依赖复用已有 ID，写入前保留数据库复核。不得为每个候选
    重复全表读取市场地址。统计按唯一根仓库计数，通过 `ImportEvent.discovery` 回放，
    旧事件没有该字段仍合法。
  - 每批最多 20 个新候选先用名称、描述、topics 判断身份；信息不足时补读固定 commit
    的 README 后再判断一次，仅合格项进入发行包检查和安装规则分析。收录 CS2 服务端
    插件、运行框架及专用配套库，排除教程、模板、插件列表、通用 SDK、面板和配置合集。
    两次完全无效的筛选响应记为任务失败；证据不足是可重试的本轮略过，不是永久黑名单。
    手填仓库及必需依赖保留显式入口，仍须通过最终身份和安装证据校验。
  - 每轮各框架执行一条查询的一页，处理本轮候选后再补充搜索；本轮候选池按
    `sort_priority` 排序。README 和仓库元数据在任务内复用，文档目录只访问根目录树
    中实际存在的路径。搜索耗时累计计入独立预算，不把中间筛选、导入时间算进去。
    默认最低星数为 0、更新窗口为 365 天；明确提交的门槛和旧任务参数不得自动放宽。
  - `expand_search=true`（默认）时，搜索前由 AI 一次规划全部选中框架的多组关键词，
    `services/plugins/ai_search_plan.py` 把结构化 `terms` / `topics` 编译成查询。
    组内多词同时匹配，组间分别搜索并合并；模型按用户意图组织同义词、翻译和具体功能词，
    不再把原始用户关键词强行追加到每条 AI 查询。后端添加精确的 CounterStrikeSharp /
    SwiftlyS2 / CS2 锚点以及 `in:name,description`，不接受模型的任意限定符。
    每框架最多规划 `MAX_PLANNED_GROUPS` 组，优先执行两组 AI 查询，再穿插两条
    `FRAMEWORK_TERMS` 精确兜底、另两组 AI 查询及 README 兜底；总数不超过
    `MAX_SEARCH_TERMS`，每条最多 `SEARCH_PAGES` 页，
    框架之间轮转。规划有独立的有限时间预算，不占用 GitHub 搜索阶段预算，整体仍受任务时限约束。
    模型不可用、JSON 无效或某框架没有有效分组时，该框架退回完整内置查询；关闭开关同样退回。
    内置查询的用户关键词仍经 `sanitize_term` 清理；受控限定符整个 token 丢弃，不能把
    `stars:>500` 清理成散落的 `500`。星数、fork、公开性和时效筛选始终由后端添加。
  - `sort_priority` 是有序的多级排序链，默认 `stars > updated > forks`；`sort` 只是它的第一项
    （GitHub 搜索 API 只接受单个键），并由 model validator 保持同步。只带 `sort` 的旧任务和旧
    前端仍然合法，会被提升成该键优先的链。
  - `updated_within_days` 在搜索查询之外**再核对一次** `pushed_at`：搜索命中的候选超期直接
    跳过（这正是过去三年没动的仓库还能进市场的原因，`pushed:>=` 只管搜索结果，管不到手填
    仓库和依赖）；管理员手动列出的仓库和依赖仍然导入，但把仓库年龄写进 `notes`。
  - `Requires <runtime>` 会解析到 `RUNTIME_REPOSITORIES` 里面板自己声明的规范仓库并递归导入，
    因此这些 URL 不受「必须出现在抓取到的文档里」这条限制——那条限制是防模型编造 URL 的。
    依赖导入失败会重试到 `DEPENDENCY_ATTEMPTS` 次（已判定跳过的不重试）。
    `require_dependencies=true`（默认）时，依赖仍解析不了就抛 `DependencyResolutionError`，
    该插件记为 failed 而不是带着「未解析依赖」备注入库；关掉它才回到只记备注的旧行为。

# 维护与质量基线

## FastAPI、Pydantic 与配置

- `/api/v1` 是维护中的 HTTP 契约。请求模型必须使用 Pydantic v2，并继承
  `api.contracts.base.ApiRequest`（`extra="forbid"`）；旧版 `/api/*` 请求保持兼容。
- 响应模型必须继承 `ApiResponse`，路由装饰器必须显式声明 `response_model`。HTML、重定向、
  文件、SSE 和 WebSocket 必须显式声明非 JSON 响应或 `response_model=None`。
- 路由不得返回 SQLModel/ORM 实例；使用 presenter 将 service result 转成独立 response DTO。
  密码、token、密钥和 webhook 只能通过写入接口、存在标志/前缀或精确的一次性 allowlist 暴露。
- 依赖统一使用 `Annotated[T, Depends(...)]`。禁止新增 `value: T = Depends(...)`。
- 配置统一使用 `modules.config.get_settings()`（`@lru_cache(maxsize=1)`），在应用启动时验证一次。
  `modules.config.settings` 仅是兼容导出；业务代码通过依赖注入或构造器传入配置。
- 默认运行模式必须是生产：`DEBUG=False` 且 `RUN_MODE=production`。Dockerfile、默认
  Compose/1Panel Compose 和 `.env.example` 均遵循该默认；开发模式只能通过显式调试 Compose
  覆盖（`docker-compose.debug.yml`）或环境变量开启。
- 前端安全响应头由 `frontend/next.config.ts` 统一设置，Caddy 只补 HSTS 与基础头，
  不得重复 CSP（浏览器会取策略交集）。`frontend/package.json#engines.node`、Docker
  和 CI 统一使用 Node.js `26.15.0`；React Compiler 在包体预算内未启用。
- Docker 构建通过 `GIT_SHA` 与 `BUILD_TIME` 注入 `APP_GIT_SHA`、`APP_BUILD_TIME`；健康接口仅返回
  经过校验的 7 位短哈希和构建时间。控制台页脚展示前后端应用版本、短哈希和 UTC 构建时间，未知值
  必须显示为占位符，不能暴露任意环境变量内容。
- AI 上下文窗口默认 256K tokens；管理员可按模型能力选择经过校验的 8K、16K、32K、64K、128K、
  256K、384K 或 1M 预设。这是本地历史预算，供应商 HTTP body 仍受独立的安全上限约束。请求过大时
  保留 system 前缀和完整的 assistant tool-call/tool-result 组，丢弃最旧历史并对单条工具输出做有界截断。
  上游返回 413 时只允许一次自适应重试（紧凑工具 schema、短历史、512 输出预留），禁止原样指数重试，
  最终错误必须包含请求字节数、消息/工具字节数和估算 token 数。
- **上下文自动压缩**（`services/ai_context.py`）在到达上面这道字节级兜底之前先把装不下的旧历史
  交给同一个供应商做摘要，写回 `ai_conversations.summary` / `summary_message_id` /
  `summary_tokens`，下一轮以一条 system 摘要消息替代它覆盖的那些消息。触发线是输入预算的
  `COMPACTION_TRIGGER_RATIO`，一次压到 `COMPACTION_TARGET_RATIO`：**两条线之间要留足距离**，
  因为上游提示词缓存按最长公共前缀命中，每轮重切前缀等于每轮缓存全失效。切点只能落在
  assistant tool-call/tool-result 组的边界；历史按最新的 `HISTORY_ROW_LIMIT` 行读取，
  本轮要回答的消息永远不会被切掉；摘要调用失败时不写库、不丢历史，交回字节级兜底。
- 助手 SSE 的 `token_usage` 事件可展示输入/输出/合计 token 的实时估算或最终计量，以及供应商上报的
  `cached_input_tokens`（`prompt_tokens_details.cached_tokens` 等，属于 input 的一部分，仅供展示
  上游提示词缓存命中情况）。token 计量集中在 `services/ai_usage.py`。前端只显示当前处理阶段和安全
  进度，不展示模型私有 chain-of-thought 或未脱敏工具参数。

## 模块与 I/O 边界

- `api/contracts/v1/<domain>.py` 及其 `requests.py`/`responses.py` 索引只放 HTTP DTO；
  `services/<domain>/types.py` 放 transport-independent command/result；ORM 只放在
  `modules/models/`。
- 路由只做鉴权、输入校验、用例调用和响应映射；数据库查询、事务、SSH/HTTP 远程 I/O 属于
  service/repository。长 I/O 期间不得持有请求数据库 session。
- 服务器长任务继续使用 `services.server_operation_hub` 的 202 + 每服务器 FIFO + 可回放 SSE；
  不使用 FastAPI `BackgroundTasks` 替代持久队列。生命周期后台循环由 `task_registry` 统一管理。
- 同一授权批次的缓存读取优先使用 `redis_manager.get_many()`（一次 MGET），保持输入顺序、
  key 前缀和缺失值语义；磁盘/A2S 概览默认只读缓存，缺失不得隐式触发远程探测。
- 遥测只读 SSH 共用 `services.telemetry_runtime.ssh_probe_limiter`：进程内总并发 4，
  同一规范化 host + SSH port 并发 1。A2S 前台刷新和后台扫描共用单例服务的 8/服务器 1
  限流器；不得为每个请求新建限流器。保留单项超时、后台跳过策略和主机信息 Redis 去重锁。
- 探测前用短事务读取授权快照并结束事务，禁止将请求数据库 session 传给并发子任务。
  使用 `collect_ordered()` 收集有序批次，取消或异常必须取消并等待子任务清理，并释放 SSH
  租约、Redis 锁和并发槽位。批次 DEBUG 日志只记录数量、命中、失败和耗时等聚合信息。
- 新生产 Python/TypeScript 文件不超过 800 行，测试文件不超过 1200 行；应按领域和职责拆分，
  而不是通过 `Any`、`cast()` 或无理由 `type: ignore` 绕过类型检查。

## 必须通过的检查

执行范围、去重和受阻时的报告规则统一见上方 **Task Completion Checks**；不要维护第二套完成条件。

基线包含 uv lock、pre-commit、Ruff、basedpyright（零错误/警告）、import-linter、循环依赖、
复杂度 ≤15、文件规模、API response_model/敏感字段、OpenAPI/路由/公开导出快照、全量 pytest、
覆盖率、依赖审计，以及 Next.js lint/typecheck/build/bundle budget。数据库集成、Compose 健康检查和
稳定的 Next.js Playwright 公共页面 smoke 按 CI job 执行。新增或重构的领域按实际回归风险覆盖适用的
单元、集成、契约、安全和性能检查；先复用已有测试，仅为尚未覆盖且与本次改动相关的行为补充测试。
某类测试不适用时说明依据，不为每次局部修改机械新增五套测试；已有质量门禁和覆盖率要求保持不变。
