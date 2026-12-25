# 依赖与运行时矩阵

Python 依赖约束由 `pyproject.toml` 声明，解析结果由 `uv.lock` 锁定；前端使用
`frontend/package-lock.json`。`requirements.txt` 是从 `uv.lock` 生成的带哈希生产导出，
不得独立升级其中的包；开发环境使用 `uv sync --dev`。

| 类别 | 当前基线 | 维护方式 |
| --- | --- | --- |
| Python | 最低 3.15；开发 / CI / Docker 统一 3.15.3 正式版、普通 GIL | `.python-version`、Docker 精确版本及摘要、`pyproject.toml` 与带哈希生产导出同步 |
| uv | Docker `0.14.0-alpine`（digest 钉死） | 只用于镜像构建，运行镜像不保留 uv |
| FastAPI / Starlette | `>=0.168.4` / `>=1.11.2` | 保持上游兼容约束 |
| SQLAlchemy / SQLModel | `>=2.1.10` / `>=0.0.51` | PostgreSQL 主路径，短事务 |
| PostgreSQL | Compose `18.7-alpine3.25` | 健康检查后启动，Alembic 自动升级 |
| Redis | Compose `8.12.2-alpine3.23` | 保持 Redis 7 协议兼容，pipeline/MGET |
| Caddy | Compose `2.11.9-alpine`（digest 钉死） | 仅 `--profile edge` / 1Panel 公网入口 |
| HTTP | 生产 `httpx>=0.29.0` | 应用级共享 transport |
| Starlette 测试客户端 | `httpx2>=2.18.2`（开发） | 仅用于测试兼容层 |
| SSH | `asyncssh>=2.25.0` | 显式 lease 和连接池 |
| Node.js | 26 LTS（Docker / CI `26.15.1`，`engines.node >=26.15.1`） | 前端镜像固定 Alpine 3.25 多架构摘要 |
| npm | `12.2.3` | `frontend/package.json#packageManager` 为 Docker / CI 共用版本来源 |
| 前端控制台 | Next.js 16.5.3、React 19.3.1、next-intl 4.17.5、lucide-react 1.96.0、PostCSS 8.5.35 | `frontend/package-lock.json`，TypeScript 6.0.3、ESLint 9.39.5 |

关键安全包当前下限为 `boto3>=1.45.8`、`cryptography>=51.0.1`、`webauthn>=3.1.0`。Dependabot 每周检查
uv、npm（`frontend/`）、两个 Dockerfile、Docker Compose 和 GitHub Actions；补丁/次版本合并分组，主版本单独 PR。TypeScript 7 超出 `typescript-eslint` 当前支持范围；ESLint 10 超出 React、import 和 JSX accessibility 插件声明的 peer 支持范围，因此两项主版本仍保持忽略；架构检查使用 `grimp>=3.21,<4.0.0` 与 `import-linter>=2.18,<3.0.0`。

SQLModel `0.0.45` 起默认把普通 `datetime` 映射为要求带时区的 `UTCDateTime`（`TIMESTAMP WITH TIME ZONE`）。现有 Alembic schema 把这些列存为 naive UTC 的 `TIMESTAMP WITHOUT TIME ZONE`，因此表模型里的普通 `datetime` 字段都显式声明 `sa_type=DateTime(timezone=False)`，需要带时区的列继续使用 `sa_column=Column(DateTime(timezone=True))` 并配套迁移；`tests/test_postgresql_migrations.py` 会拒绝任何隐式 `UTCDateTime` 列并锁定带时区列清单。SQLModel 0.0.48 已放宽到 `SQLAlchemy<2.2.0`，当前锁定 SQLAlchemy 2.1.10；保留现有时区映射与 Alembic schema。

## 全仓库稳定依赖更新与 Pillow 审计限制（2026-12-25）

重新查询 PyPI、npm、Node.js、uv、GitHub Releases / tags、pre-commit 和官方容器索引。
CPython 3.15.3（普通 GIL）仍为最新稳定基线；Node.js 更新到 26.15.1 LTS，
`frontend/package.json#engines.node`、CI 三个 Node job 与前端 Dockerfile 同步。
npm 12.2.3 仍是最新稳定版；uv 更新到 0.14.0，Docker uv 镜像和 CI setup-uv 同步；
pre-commit Ruff hook 更新到 v0.17.8。PostgreSQL 19.0 已发布，但现有 PostgreSQL 18 数据卷
需要单独的[主版本数据迁移](https://www.postgresql.org/docs/current/upgrading.html)，
因此继续使用 18.7；Redis 8.12.2、Caddy 2.11.9、pre-commit-hooks v6.0.0 和当前
GitHub Actions 版本经复核保持不变。全部更新镜像均核对官方索引包含 Linux amd64 / arm64。

- Python 执行 `uv lock --upgrade`，更新 38 个既有解析包，新增 `pycryptodome 4.8.0`，
  移除 `pycryptodomex` 和 `six`。直接依赖更新 FastAPI 0.168.0 → 0.168.4、
  Starlette 1.10.0 → 1.11.2、Uvicorn 0.56.0 → 0.58.0、SQLModel 0.0.50 → 0.0.51、
  psycopg 3.3.10 → 3.3.11、redis-py 8.2.0 → 8.2.1、AsyncSSH 2.24.2 → 2.25.0、
  python-multipart 0.0.34 → 0.0.37、google-auth 2.63.5 → 2.63.7、
  google-auth-oauthlib 1.5.0 → 1.6.0、Boto3 / Botocore 1.44.23 → 1.45.8、
  py7zr 1.1.4 → 1.1.5、webauthn 3.0.1 → 3.1.0；开发依赖更新
  basedpyright 1.40.2 → 1.40.3、httpx2 2.18.1 → 2.18.2、import-linter 2.17 → 2.18、
  PyYAML 6.0.4 → 6.0.5、Ruff 0.17.7 → 0.17.8。Botocore 1.45.8 的约束已放宽到
  `python-dateutil<5`，解析到 python-dateutil 4.0.0。同步更新 `pyproject.toml`
  下限、`uv.lock` 和脚本生成的带哈希 `requirements.txt`；未启用预发布解析，
  未独立覆盖 `pydantic-core`。
- 前端直接依赖更新 Next.js / `@next/playwright` / `eslint-config-next`
  16.5.1 → 16.5.3、next-intl 4.17.2 → 4.17.5、lucide-react 1.91.0 → 1.96.0、
  CodeMirror `@uiw/*` 4.25.14 → 4.25.15、Playwright 1.66.0 → 1.66.1、
  `@types/react` 19.3.3 → 19.3.4；React 19.3.1、Tailwind CSS 4.3.5、PostCSS 8.5.35
  和 `@types/node` 26.6.12 未变。`frontend/package-lock.json` 刷新 84 个锁定条目。
  TypeScript 6.0.3 仍因 `typescript-eslint` 的 `<6.1.0` peer 上限保留，ESLint 9.39.5
  仍因 React / import / JSX accessibility 插件的 ESLint 9 peer 上限保留。
- npm 12.2.3 执行完整 `npm update` 时会因 `@tailwindcss/oxide-wasm32-wasi@4.3.5`
  内的 `inBundle` 条目触发 `EALLOWREMOTE` / `EALLOWGIT`；没有放开 npm 安全策略，
  而是按显式包清单执行定向 `npm update --package-lock-only <packages>` 并运行
  `npm ci`。剩余 `npm outdated --all` 条目仅为上述 Tailwind WASM tarball 内嵌、
  不可独立升级的 `@napi-rs/wasm-runtime`、`@tybys/wasm-util` 和嵌套 `tslib`
  （顶层 `tslib` 已是 2.9.1），以及受 peer 约束保留的 TypeScript / ESLint 和跨主版本项。
  npm 生产与完整依赖审计均为 0 漏洞。
- 镜像与 CI 同步：Python `3.15.3-alpine3.25` 摘要刷新为
  `sha256:13776e2caf0d34b5e76aedb7cec8682d4912b694e2cfda15ec7391124c1d211b`；
  uv 镜像切到 `0.14.0-alpine`（`sha256:790caf542e4feafeaf2e0bfcd0167d41ab8ce2931b6f9e5aa7c600387555752c`）；
  Node 切到 `26.15.1-alpine3.25`
  （`sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33`）；
  PostgreSQL 18.7 摘要刷新为
  `sha256:8b91ad9fee480dd9c050dd82285299bd6922db2a7cf19afb00fdb936ec561ce5`。
  `.github/workflows/quality.yml` 同步 setup-uv 0.14.0、三个 job 的 Node 26.15.1
  和 PostgreSQL 摘要；`.pre-commit-config.yaml` 同步 Ruff hook v0.17.8。
  `README.md`、`README.zh-CN.md`、`docs/FRONTEND.md`、`AGENTS.md` 和
  `frontend/AGENTS.md` 的 Next.js / Node 版本引用同步更新。

验证（Linux x86_64 `codex-test-vm` 隔离副本，CPython 3.15.3、Node.js 26.15.1、
npm 12.2.3、uv 0.14.0）：

- `uv run --python 3.15.3 --locked python scripts/check_baseline.py` 除 Python 依赖审计外
  全部通过：锁文件、带哈希导出、pre-commit、Ruff format / lint、BasedPyright
  零错误/警告、分层契约、无环依赖、复杂度预算、OpenAPI / HTTP / Pydantic 契约、
  文件规模、1Panel 包、前端源码契约 7 项、Next.js 单元测试 162 项、lint、typecheck、
  生产构建、41 页包体预算（最大首屏 246207 bytes，限制 259072 bytes）及 Next.js
  依赖审计（0 漏洞）均通过。后端 2618 项通过、1 项跳过、126 个 subtest 通过，
  分支覆盖率 87.37%（门槛 86.7%）；分域测试 189 项通过、覆盖率 91.25%。
  保留一个既有 Discord mock 的 `RuntimeWarning`。
- **Python 依赖审计未通过，基线退出码为 1**：`pip-audit` 对生产导出报告
  `pillow 13.0.0` 的
  [CVE-2026-137940 / GHSA-rr9w-vmjp-9cg9](https://github.com/advisories/GHSA-rr9w-vmjp-9cg9)
  （ImageMath 整数除法 / 取模触发硬件异常），当前 PyPI 最新稳定版 13.0.0 即为受影响版本，
  尚无修复发行版。Pillow 13.0.0 由最新 `captcha 0.7.1` 引入，本次锁定前后版本未变，
  是审计数据新增的未修复告警。面板当前仅通过 `ImageCaptcha` 生成字母图片，
  不把用户输入作为 ImageMath 表达式；该限制不等同于可利用漏洞，但生产镜像确实包含
  受影响依赖。未跳过、忽略或削弱审计门禁；待上游发布修复版后升级 Pillow 并重跑基线。

镜像与 Compose 运行验证（Linux x86_64 主机上的 Docker 29.10.2 / buildx 0.39.1）：

- 使用隔离 Compose 项目、临时 loopback 端口 31879 / 18089 和临时数据卷，对
  `linux/amd64` 与 `linux/arm64` 分别实际构建后端 / 前端镜像并启动完整
  app + frontend + PostgreSQL + Redis + Caddy 栈。两架构均确认镜像平台正确，
  运行时 Python 为 3.15.3 正式版普通 GIL 且无 pip / uv，Node.js 为 v26.15.1
  （arm64 同时核对 `process.arch == arm64`），PostgreSQL 18.7 readiness 通过，
  Redis 8.12.2 PING 返回 PONG；新数据卷自动迁移到
  `0039_plugin_release_sync_jobs`，`modules.db_admin check` 报告当前 head 一致；
  后端 `/health` 200 且返回 Python 3.15.3 / FastAPI 0.168.4；前端和 Caddy `edge`
  的 `/login`、`/health` 均 200；Caddy 响应带 CSP、HSTS、nosniff、DENY framing、
  Referrer-Policy、Permissions-Policy 且无 `Server` 头。验证后已删除全部临时容器、
  卷、网络和测试镜像，未触碰线上服务或数据库。
- arm64 在 x86_64 主机上通过 QEMU 用户态运行，Redis 8.12.2 的官方二进制会因
  QEMU 暴露的 host kernel 触发 `ARM64-COW-BUG` 自检并退出；因此 arm64 运行验证使用
  仅存在于临时验证环境的 Compose 覆盖文件追加 `--ignore-warnings ARM64-COW-BUG`，
  未修改仓库内的 Compose 配置。该 workaround 只针对模拟内核检查，真实 arm64 主机不需要。

## 稳定依赖更新与 Next.js 16.5 审计加固（2026-12-14）

重新查询 PyPI、npm、Node.js、uv、GitHub Actions / pre-commit 和官方容器索引。
CPython 3.15.3、Node.js 26.15.0 LTS、npm 12.2.3 已是当前最新稳定基线；
PostgreSQL 18.7、Redis 8.12.2、Caddy 2.11.9 和 Node 镜像的 tag / digest 未变。
[uv 升到 0.13.15](https://github.com/astral-sh/uv/releases/tag/0.13.15)，发布说明确认其
受管清单已包含 CPython 3.15.3，因此删除根目录 `uv.toml` 的清单覆盖；Docker UV
镜像固定新摘要 `sha256:14d8fbfc2f3c249911943790d7f287b1e13ca0dd7589fde92ff869898ce58b08`，
CI 的 setup-uv 版本同步到 0.13.15。

- Python 执行 `uv lock --upgrade`，FastAPI 0.167.0 → 0.168.0，grimp 3.20 → 3.21，
  并更新 filelock 4.5.3、python-discovery 1.9.12、virtualenv 21.17.5；直接下限、
  `uv.lock` 和脚本生成的 `requirements.txt` 同步，未启用预发布解析。
- CPython 3.15.3 官方 Alpine 3.25 标签已重建，运行镜像摘要刷新为
  `sha256:f45f653bdb4fe612ace86462b88f185fbcd54d2a000bff80be87fc09e1605732`；
  Node 26.15.0、PostgreSQL 18.7、Redis 8.12.2、Caddy 2.11.9 的当前官方索引摘要
  与仓库一致，无需变更。
- 前端正常更新直接与传递依赖：lucide-react 1.90.0 → 1.91.0，PostCSS 8.5.34 →
  8.5.35，`npm update` 刷新其余传递条目；npm 审计 0 漏洞。TypeScript 6.0.3 和
  ESLint 9.39.5 保留，原因仍是 typescript-eslint `<6.1.0` 与 import / JSX
  accessibility 插件的 ESLint 9 peer 上限。
- `frontend/package.json#engines.node` 从 `>=20.9.0` 收紧到 `>=26.15.0`，与
  Docker、CI、`packageManager` 和 `@types/node` 26.6.12 对齐。
- GitHub Actions 与 pre-commit hook 复核后均为最新稳定版（checkout v7.0.1、
  setup-uv v10.4.2、setup-node v7.2.0、Docker Actions、pre-commit-hooks v6.0.0、
  Ruff hook 0.17.7），无需变更。

Next.js 16.5 审计修复：

- `frontend/next.config.ts` 增加统一安全响应头：CSP、nosniff、DENY framing、
  Referrer-Policy、Permissions-Policy 和 HSTS；Caddy 三个入口同步 HSTS 与基础头
  并移除 `Server`。CSP 暂保留 `'unsafe-inline'`（Next 内联启动脚本和 React 行内
  style），nonce 方案要求所有 HTML 响应动态渲染，会破坏静态 `/_not-found` 外壳，
  留待 Cache Components 验收后单独处理。
- 新增 `frontend/src/instrumentation.ts` 的 `onRequestError`，以结构化 JSON 记录
  错误消息、digest、方法、路径和路由分类，不记录请求头、cookie 或查询串。
- 教程图片补上 `images.localPatterns` 的 `/tutorial/**` 规则，防止以后移除
  `unoptimized` 时触发 Next 16 的本地图片查询串 400。
- React Compiler 按 Next 16 稳定配置试启用并实测：14 条路由的 gzip 首屏超过
  253 KiB 硬预算（最大 265049 bytes），因此回退，不提高既有预算。
- 复核确认所有页面动态渲染的主因是根布局 `RuntimeFooter` 对 `/health` 的
  `no-store` 请求以及各页面的会话读取，而不是仅 `generateMetadata` 的
  `headers()`；因此未移除请求 Host 派生的 `metadataBase`（LAN 访问仍需它）。

验证：`uv run python scripts/check_baseline.py` 全部通过；后端 2618 项通过、
1 项跳过、126 个 subtest 通过，分支覆盖率 87.38%；分域测试 189 项通过、
覆盖率 91.25%；前端 lint、typecheck、生产构建和 41 页包体预算通过，最大首屏
246178 bytes（限制 259072）；Python 与 npm 审计均无已知漏洞。本地 Linux arm64
实际构建后端 / 前端镜像并通过 `docker compose up -d --wait` 健康检查：
Python 3.15.3 普通 GIL、PostgreSQL 18.7 readiness、Redis PING、后端 `/health`
和前端 `/login` 均为 200；Caddy 边缘响应包含 CSP / HSTS 且移除 `Server`；
Playwright Chromium 打开登录页无 CSP 或 console 错误。amd64 未在本机重建
（Colima 数据盘空间不足），已核对官方多架构索引包含 amd64 / arm64，且 Python
版本与上一轮 amd64 验证一致。

## 全仓库稳定依赖更新（2026-12-11）

重新查询 PyPI、npm、Node.js 官方发布清单、GitHub Releases / tags 和官方容器 registry。
Python 更新到 [CPython 3.15.3](https://www.python.org/downloads/release/python-3153/) 正式版、
普通 GIL，前端使用 [Node.js 26.15.0 LTS](https://nodejs.org/dist/index.json)；Docker 与 CI 的
[uv 更新到 0.13.14](https://github.com/astral-sh/uv/releases/tag/0.13.14)。uv 0.13.14 内置的
受管 Python 清单早于 CPython 3.15.3，仓库根目录的 `uv.toml` 因此把
`python-downloads-json-url` 固定到包含 3.15.3 的官方 uv 清单提交，让干净环境中的
`uv python install` / `uv run --python 3.15.3` 仍可下载；后续 uv 版本内置该清单后可删除。
（2026-12-14：uv 0.13.15 已内置 CPython 3.15.3，该 `uv.toml` 已删除。）
Python、Node 和 PostgreSQL 官方镜像同步到 Alpine 3.25，并重新固定包含 Linux amd64 / arm64
的多架构摘要。

- Python 正常执行 `uv lock --upgrade`，更新 34 个锁定包，包括 FastAPI 0.167.0、
  Uvicorn 0.56.0、SQLAlchemy 2.1.10、psycopg 3.3.10、Pydantic Settings 2.16.4、
  AsyncSSH 2.24.2、bcrypt 5.1.0、HTTPX 0.29.0、Google Auth 2.63.5、
  Google API Client 2.204.1、Boto3 / Botocore 1.44.23、cryptography 51.0.1、
  diff-cover 12.0.0、HTTPX2 / HTTPCore2 2.18.1 和 Ruff 0.17.7。直接依赖下限、
  `uv.lock` 和由脚本生成的带哈希生产导出同步；未启用预发布解析，未独立覆盖
  `pydantic-core`。Botocore 仍要求 `python-dateutil<3.0.0`，因此保留 2.9.0.post0。
- 前端正常更新直接与传递依赖：Next.js / `@next/playwright` / `eslint-config-next`
  到 16.5.1，next-intl 4.17.2，lucide-react 1.90.0，Playwright 1.66.0，
  CodeMirror 4.25.14，PostCSS 8.5.34，tailwind-merge 3.7.3，`@types/node` 26.6.12；
  `typescript-eslint` 解析到 8.75.0，`cross-spawn` 更新到 7.1.2。React 19.3.1 和
  Tailwind 4.3.5 仍是最新稳定版。完整 npm 审计从 2 个传递依赖告警（1 low / 1 critical）
  降到 0；npm 12.2.3 可以正常生成锁文件并执行 `npm ci`，`packageManager` 同步到 12.2.3。
- Next.js 16.5.1 的 Turbopack 运行时让每个控制台首屏路由增加约 1.8 KB gzip。为保持既有
  253 KiB 路由预算，`error.tsx` / `global-error.tsx` 的恢复界面改为复用已有的
  `useRecoveryLocale`，并用普通 `/overview` 锚点替代 next-intl `Link`，移除错误边界
  entry chunk 中重复的 next-intl 客户端导航 / provider 代码；41 个页面的生产构建仍通过，
  最大首屏为 246180 bytes（限制 259072 bytes）。
- TypeScript 6.0.3 保留，最新 `typescript-eslint` 8.75.0 仍要求
  `>=4.8.4 <6.1.0`，TypeScript 7 不可用。ESLint 9.39.5 保留，React 7.37.5、
  import 2.32.0 和 JSX accessibility 6.10.2 插件的 peer 上限仍为 ESLint 9；
  不强制安装 ESLint 10，不使用 override 扩大 peer 范围。
- Compose 的 PostgreSQL 更新到 `18.7-alpine3.25`，Redis 更新到
  `8.12.2-alpine3.23`；Caddy 2.11.9 仍为最新稳定版。PostgreSQL 19.0 已发布，但现有
  18 数据卷需要单独的[主版本数据迁移](https://www.postgresql.org/docs/current/upgrading.html)，
  本轮继续使用 18 系列最新补丁。所有更新镜像均核对官方索引包含 Linux amd64 / arm64。
- GitHub Actions 更新 setup-uv v10.4.2 和 setup-node v7.2.0，固定完整提交 SHA；
  checkout v7.0.1、Docker Actions 的版本经发布 / tag 复核后保持当前稳定版。
  Ruff hook 与 Ruff 0.17.7 对齐，pre-commit-hooks v6.0.0 和 pre-commit 4.7.0
  仍为最新稳定版。
- 旧插件所需的 Ubuntu 公共源 LibSSL 1.1 兼容包仍为 `1.1.1f-1ubuntu2.24`，
  SHA-256 与仓库文件一致。
- `uv run python scripts/check_baseline.py` 全部通过：后端 2618 项通过、1 项跳过、
  126 个 subtest 通过，分支覆盖率 87.38%；分域测试 189 项通过、覆盖率 91.25%。
  前端 7 项源码测试、162 项 Next 单元测试、lint、typecheck、生产构建和 41 页包体预算
  通过。Python 与 npm 生产 / 完整依赖审计均未报告已知漏洞。
- 在 Colima 的 arm64 与 x86_64 环境分别实际构建后端和前端镜像并运行
  `docker compose up -d --wait`：两个架构的 Python 均为 3.15.3 普通 GIL，
  PostgreSQL 18.7 readiness、Redis PING、后端 `/health` 200 和前端 `/login` 200
  均通过；验证后已删除临时容器、数据卷和测试镜像。

## 全仓库稳定依赖更新（2026-11-26）

- Python 仍使用 [CPython 3.15.2](https://www.python.org/downloads/release/python-3152/) 正式版、普通 GIL，前端使用 [Node.js 26.13.1 LTS](https://nodejs.org/dist/index.json)。这些版本与其官方镜像索引摘要均已重新核实。Docker 与 CI 的 [uv 升到 0.13.10](https://github.com/astral-sh/uv/releases/tag/0.13.10)。
- uv 更新 32 个锁定依赖，包括 FastAPI 0.165.0、SQLAlchemy 2.1.9、SQLModel 0.0.50、Pydantic 2.14.4 / core 2.50.5、redis-py 8.2.0、Boto3 / Botocore 1.44.12 和 Ruff 0.17.6。同步调整直接依赖下限，重新导出带哈希的生产依赖。Botocore 仍要求 `python-dateutil<3.0.0`，因此保留 2.9.0.post0。
- 前端更新 104 个锁定版本条目，新增 4 个传递条目。直接依赖包括 CodeMirror 4.25.13、next-intl 4.16.2、lucide-react 1.80.0、Playwright 1.65.1 和 PostCSS 8.5.33。Next.js 16.4.6、React 19.3.1 和 Tailwind 4.3.5 仍是最新稳定版。Next 精确依赖 PostCSS 8.5.23 和 SWC helpers 0.5.23，FormatJS 的 3.1.7 / 3.1.8 分别跟随两个上游精确约束，Tailwind WASM 内嵌依赖随其发行包更新。OpenAPI 生成器固定到 7.13.0。
- TypeScript 6.0.3 保留，typescript-eslint 8.74.0 要求 `>=4.8.4 <6.1.0`。ESLint 9.39.5 保留，现用 React、import 和 JSX accessibility 插件的 peer 范围仍以 9 为上限。[npm 12.2.3](https://github.com/npm/cli/releases/tag/v12.2.3) 在常规锁文件更新中仍对 Tailwind WASM tarball 报 `EALLOWREMOTE`，项目升级到兼容的 npm 11.21.3。
- Compose 的 PostgreSQL 升到 18.7、Redis 升到 8.12.0；Caddy 2.11.9 跟进官方重建摘要。全部更新镜像都使用包含 Linux amd64 / arm64 的官方索引摘要。Compose 的现有 PostgreSQL 18 数据卷使用同系列最新补丁，切换到 19.0 需要单独的[主版本数据迁移](https://www.postgresql.org/docs/current/upgrading.html)。
- GitHub Actions 更新 setup-uv v10.4.0、docker/login-action v4.8.0 并固定完整提交 SHA。其余 Actions 经 GitHub 发布与 tag 复核。Ruff hook 与 Ruff 0.17.6 对齐，pre-commit-hooks v6.0.0 保持当前稳定版。旧插件所需的 Ubuntu 公共源 LibSSL 1.1 兼容包仍为 `1.1.1f-1ubuntu2.24`，SHA-256 与仓库文件一致。
- 升级增加了服务器工作区的首屏共享包体。把 SSH 健康详情在服务器侧渲染，保留客户端重连和快捷操作，继续使用现有的包体预算。

`uv run python scripts/check_baseline.py` 使用 CPython 3.15.2、Node.js 26.13.1、uv 0.13.10 和 npm 11.21.3 全部通过。后端 2608 项通过、1 项跳过，另外运行的 PostgreSQL 18.7 集成测试 18 项通过。前端 160 项单元测试和 41 页首屏包体预算通过。插件发行同步、公开教程和服务器工作区的 8 项 Playwright 用例通过。Python 生产与本地开发依赖、npm 生产与完整依赖审计均未报告已知漏洞。

Linux amd64 和 arm64 均完成实际镜像构建和 Compose 健康检查。两个环境的 Python 均为 3.15.2 普通 GIL，Next.js 的登录和健康接口均返回 200，PostgreSQL 版本与 readiness、Redis PING 和 Caddy 代理均通过。验证使用隔离的 Compose 项目，测试容器和数据卷已清理。

## 全仓库稳定依赖更新（2026-11-12）

重新查询 PyPI、npm、Node.js 官方发布清单、GitHub Releases / tags 和官方容器 registry。Python 3.15.2 仍为最新稳定补丁版，`.python-version` 保持不变；uv 0.13.7 仍为最新稳定版。Python 运行镜像仍固定 `python:3.15.2-alpine3.24`，但官方索引已重建，摘要刷新为 `sha256:0f9552bb28711333da16915ec146f5e6bb44a7fdac9ced15dc17c2e0206346dd`。Node 更新到官方 26.13.1 LTS，Docker 使用已核实的 amd64 / arm64 索引摘要 `sha256:6bd9ab43c0ec0190ca7b2d193906cb8b7edf6e7f4afa43ddeccd6452710bffb5`。PostgreSQL 18.6 与 Redis 8.10.3 仍为当前稳定版，官方多架构摘要刷新为 `sha256:9ba53c7d41ea093baf5c1ba635ba5434c4f979880527d49bb7d9237d3193085b` 和 `sha256:7958cfbb9d152f87dadfbc89f1b0b15938f0b81ff8982feb327476f4911935c3`；Caddy 更新到 2.11.9，摘要为 `sha256:0bbb055bda6793c999bde78b1b5ce3e89f829fb031af2cf50056ea1246559fee`。所有索引均确认包含 Linux amd64 / arm64，Compose、CI、Dockerfile 与 1Panel 模板同步。

`uv lock --upgrade` 更新 26 个解析包，包括 SQLModel 0.0.49、Pydantic 2.14.3 / pydantic-core 2.50.4、psycopg 3.3.9、Boto3 / Botocore 1.44.1、google-auth 2.62.2、Google API client 2.202.0、Grimp 3.19、import-linter 2.16 和 Ruff 0.17.4。对应直接依赖下限、`uv.lock` 与 `scripts/export_requirements.py` 生成的带哈希生产导出同步；未启用预发布解析或独立覆盖 pydantic-core。pre-commit Ruff hook 同步到 0.17.4；pre-commit-hooks 6.0.0 和 pre-commit 4.7.0 重新核对后仍是最新稳定版。

前端正常更新直接与传递依赖，Next.js、`@next/playwright`、`eslint-config-next` 更新到 16.4.6，Tailwind / PostCSS 插件到 4.3.5，Playwright 到 1.65.0，lucide-react 到 1.72.0，next-intl 到 4.15.1；React 19.3.1、PostCSS 8.5.32 和 Node 类型 26.6.6 仍为最新稳定版。TypeScript 6.0.3 保留，因为最新 typescript-eslint 8.72.2 的 peer 范围是 `>=4.8.4 <6.1.0`。ESLint 9.39.5 保留，因为最新 React 7.37.5、import 2.32.0 和 JSX accessibility 6.10.2 插件仍将 peer 上限定在 ESLint 9；不强制安装 ESLint 10。npm 12.2.2 的正常 `install --package-lock-only` 被本地依赖下载策略以 `EALLOWREMOTE` 拒绝，错误发生在 `@tailwindcss/oxide-wasm32-wasi@4.3.5` tarball；使用项目原有 npm 11.21.1 正常更新锁文件，不绕过策略。

GitHub Actions 最新版本检查后只需把 checkout 更新到 v7.1.0 / `6d4fd22b20465ccc0f7354476588e8df7c9ca0e0`；setup-node、setup-uv、Docker Actions、Git hooks 其余已是最新稳定 tag 与完整 SHA。npm 完整审计当前仍报告 7 个 moderate 开发依赖告警；生产审计结果以完整基线为准，不把生产依赖通过描述为开发依赖全无告警。

## 全仓库稳定依赖更新（2026-11-04）

按 2026-11-04 官方发布信息重新核对 [Python](https://www.python.org/downloads/release/python-3152/)、[Node.js](https://nodejs.org/en/blog/release/v26.13.0)、[uv](https://github.com/astral-sh/uv/releases/tag/0.13.7)、PyPI、npm、GitHub Releases / tags 和官方镜像 registry。Python 仍为 CPython 3.15.2 正式版、普通 GIL；Node 仍为 26.13.0 LTS。更新 uv 到 0.13.7（索引摘要 `sha256:a788290ce829958f18bcea1dfd9fb5dcf4bfb22f6380b52c9322f9d91e86b117`）。Python 3.15.2 官方镜像摘要保持 `sha256:20a82dbc2783112ddb91d1534603f802d222a3e63e593cd002eb2ac534e70211`；PostgreSQL 18.6、Redis 8.10.3、Caddy 2.11.7 和 Node 26.13.0 的精确镜像仍为当前稳定版。上述官方镜像索引均核对包含 amd64 / arm64。

Python 执行 `uv lock --upgrade` 更新 15 个包，包括 AnyIO 4.16.0、SQLAlchemy 2.1.8、psycopg 3.3.7、google-auth 2.62.1、diff-cover 11.0.1、pytest-asyncio 1.4.1.post1，以及 cbor2、coverage、dnspython、filelock、pip、platformdirs、python-discovery、virtualenv。同步提升直接依赖下限、`uv.lock` 和 `scripts/export_requirements.py` 生成的哈希生产导出；未打开预发布解析或覆盖 pydantic-core。

前端使用 npm 11 正常生成锁文件，更新 49 个锁定包条目。直接依赖中 Next.js、`@next/playwright`、`eslint-config-next` 到 16.4.5，Tailwind / PostCSS 插件到 4.3.4，lucide-react 到 1.67.0；传递依赖在上游声明范围内更新。React 19.3.1、next-intl 4.14.9、PostCSS 8.5.32、Node 类型 26.6.6 仍为最新稳定版。Next 16.4.5 仍精确依赖 PostCSS 8.5.23，因此保留它的私有副本，与应用直接使用的 8.5.32 并存。

以下较新版本经过重新核对后保留：

| 依赖 | 保留版本 | 最新稳定版 | 依据 |
| --- | --- | --- | --- |
| TypeScript | 6.0.3 | 7.0.2 | typescript-eslint 8.72.1 的 peer 要求 `>=4.8.4 <6.1.0` |
| ESLint | 9.39.5 | 10.14.0 | ESLint 9 已停止上游支持；React、import、JSX accessibility 插件的 peer 上限仍为 ESLint 9，升级须等插件兼容 ESLint 10 |
| npm | 11.21.1 | 12.2.1 | 实际重试 `npm@12.2.1 install --package-lock-only`，仍因 Tailwind 4.3.4 的 `@tailwindcss/oxide-wasm32-wasi` tarball 报 `EALLOWREMOTE`；npm 11.21.1 可正常更新，不放宽远程依赖限制 |

GitHub Actions 最新 release / tag 与当前完整 SHA 一致；pre-commit-hooks 6.0.0、Ruff 0.17.3 和 pre-commit 4.7.0 也已重新核对，无需变更。完整 npm 审计仍有 16 个 moderate 开发依赖告警，均沿 ESLint 工具链传递到旧 major 的 minimatch；没有在不兼容的上游 peer 范围之外强行覆盖 minimatch。生产 Python 与前端依赖审计均无已知漏洞；不使用强制 peer 安装或无依据 override。

本轮最终依赖组合验证通过：`uv run python scripts/check_baseline.py` 全部通过，后端 2432 项通过、1 项跳过、126 个 subtest 通过，分支覆盖率 87.55%；分域测试 189 项通过、覆盖率 91.25%。前端 7 项源码测试、160 项 Next 单元测试、lint、typecheck、Next.js 生产构建和 41 页包体预算通过。BasedPyright 零错误 / 警告，Python 及前端生产依赖审计无已知漏洞。Docker Compose 使用官方多架构镜像在 Linux amd64 与 arm64 上分别完成实际构建和健康启动；Python 均为 3.15.2 普通 GIL，Next.js 登录页返回 200，PostgreSQL readiness 与 Redis PING 通过。验证后已删除临时容器和数据卷。后端测试保留一条既有 Discord mock 的未等待协程 `RuntimeWarning`，不属于弃用警告；两个弃用警告类别仍按错误处理。

## 全仓库稳定依赖更新（2026-11-01）

重新查询 PyPI、npm、GitHub Releases / tags、Node 官方发布清单和官方镜像 registry，
升级直接与传递依赖；Python 下限、锁文件和脚本生成的带哈希生产导出同步，
未启用预发布解析、强制 peer 安装或依赖 override。

Python 正常执行 `uv lock --upgrade`，更新 35 个包，包括 FastAPI 0.162.0、
Starlette 1.10.0、Pydantic 2.14.2 / core 2.50.2、Pydantic Settings 2.16.2、
Alembic 1.20.1、Boto3 / Botocore 1.43.123、pytest 9.2.0、pytest-asyncio 1.4.1、
Grimp 3.18、Ruff 0.17.3 和 diff-cover 11.0.0。
[diff-cover 11](https://github.com/Bachmann1234/diff_cover/releases/tag/v11.0.0) 的最低 Python 升至 3.11，
并修正路径排除匹配和带引号的选项解析；项目使用 Python 3.15，且未配置这些旧行为，
同步提升其主版本约束。Ruff hook 与开发依赖同步到 0.17.3；pre-commit-hooks 6.0.0
及其余未变直接依赖均重新查询稳定版。

[Python 3.15.2](https://www.python.org/downloads/release/python-3152/) 与
[Node.js 26.13.0](https://nodejs.org/en/blog/release/v26.13.0) 分别替代旧补丁，
Python 仍为正式版、普通 GIL；Node 26 已进入 LTS。uv 更新至 0.13.6，Redis 至
8.10.3；PostgreSQL 18.6 和 Caddy 2.11.7 仍为最新稳定版，刷新其官方重建镜像摘要。
Python、Node、uv、Redis、PostgreSQL 和 Caddy 的索引摘要均通过 registry 原始响应
SHA-256 校验，并核实包含 Linux amd64 / arm64。开发固定版本、启动脚本、CI、Docker
和现役文档同步，历史验收记录保留原版本。

npm 正常重新解析全部依赖，更新 87 个锁定版本条目，包括 Next.js / eslint-config-next / @next/playwright
16.4.3、lucide-react 1.66.0、PostCSS 8.5.32、Node 类型 26.6.6，以及 Babel、SWC、
Markdown、浏览器数据、typescript-eslint 8.72.1 等传递包。直接依赖继续精确固定。
以下版本经本轮重新核实后保留：

| 依赖 | 保留版本 | 最新稳定版 | 依据 |
| --- | --- | --- | --- |
| TypeScript | 6.0.3 | 7.0.2 | typescript-eslint 8.72.1 的 peer 要求 `<6.1.0` |
| ESLint | 9.39.5 | 10.14.0 | React 7.37.5、import 2.32.0、JSX accessibility 6.10.2 的 peer 上限仍为 ESLint 9 |
| npm | 11.21.1 | 12.2.1 | 实际运行 12.2.1 的正常 `npm update --package-lock-only`，对 Tailwind 4.3.3 的 registry bundled tarball 触发 `EALLOWREMOTE`；保留 npm 11 最新稳定版，未放开门禁 |

传递依赖遵循各上游声明的范围；例如 Next 16.4.3 自身精确依赖 PostCSS 8.5.23，
与项目直接使用的 PostCSS 8.5.32 并存，不覆盖 Next 的私有依赖。
Python 仅 python-dateutil 存在超出上游范围的新稳定主版本：保留 2.9.0.post0，
因为 Botocore 1.43.123 明确要求 `<3.0.0`，不能直接采用 3.0.0。
本轮完整 npm 审计报告 16 个 moderate 条目，均来自开发 lint 链的
[minimatch 漏洞](https://github.com/advisories/GHSA-g3hv-75wg-m249)及其上游传播。
修复版为 minimatch 11.0.1，而当前 ESLint / import / JSX accessibility / TypeScript
lint 工具链的声明范围尚未采用该主版本；审计建议退回 ESLint 4 / eslint-config-next
0.2.4，与项目不兼容。保留正常上游解析并记录限制，不使用强制安装或 override，
也不将生产审计通过表述为全部依赖无漏洞。旧报告中的 braces high 不再出现在本轮审计中。

GitHub Actions 更新 setup-uv v10.3.3 与 docker/login-action v4.7.0，所有 Actions
保持完整提交 SHA；其余 Action 的最新 tag / commit 均重新核实。
旧插件兼容库 `libssl1.1_1.1.1f-1ubuntu2.24_amd64.deb` 仍为 Ubuntu 公共源的
该 ABI 最新文件，远端文件与仓库文件的 SHA-256 均为现有值；保留旧插件链接契约。

[FastAPI 变更说明](https://fastapi.tiangolo.com/release-notes/#01620) 调整了省略布尔
表单字段时的默认值 / 缺失字段行为；本轮通过现有 HTTP 契约与严格弃用检查验证兼容性。
不改变 Alembic schema 或启动自动迁移行为。

## 全仓库稳定依赖更新（2026-10-22）

版本快照截至北京时间 2026-10-22 09:18。重新核对 PyPI、npm、GitHub Releases / tags、
Node 官方发布清单及 Docker 官方镜像清单。Python 正常执行 `uv lock --upgrade`，更新 9 个锁定包：FastAPI 0.159.1、
SQLAlchemy 2.1.6、Pydantic Settings 2.16.1、Boto3 / Botocore 1.43.117、
HTTPX2 / HTTPCore2 2.16.0、pip 26.2.2 和 virtualenv 21.14.12。直接依赖下限与
带哈希生产导出同步，未使用预发布解析或单独覆盖 pydantic-core。

npm 正常更新直接与传递依赖；lucide-react 更新到 1.61.0，并刷新浏览器支持数据和
原生模块安装辅助依赖。TypeScript 6.0.3 / ESLint 9.39.5 仍为兼容系列最新版：
最新 `@typescript-eslint/parser@8.72.0` 要求 TypeScript `<6.1.0`；React 7.37.5、
import 2.32.0 和 JSX accessibility 6.10.2 插件的 ESLint peer 上限仍为 9。
保留这两个兼容版本，不使用强制 peer 安装或 override。

Node 更新到官方 [26.12.1 安全补丁](https://nodejs.org/en/blog/release/v26.12.1)，
Docker / CI 同步；npm 构建工具明确固定到最新兼容稳定 11.21.1，Docker / CI 从
`frontend/package.json#packageManager` 读取同一版本。uv 更新到 0.13.4 并同步 CI。
Node 与 uv 均固定经 registry 核实包含 amd64 / arm64 的真实多架构摘要。
已实际尝试 npm 12.2.0，但正常 `npm update --package-lock-only` 在读取
`@tailwindcss/oxide-wasm32-wasi@4.3.3` 的 registry bundled tarball 时触发
`EALLOWREMOTE`；保留 npm 11 系列最新稳定版 11.21.1，不以放开远程依赖门禁规避。
Python 3.15.0、PostgreSQL 18.6、Redis 8.10.2、Caddy 2.11.7 仍是最新稳定版，
现有镜像摘要与 registry 一致。setup-uv Action 更新为 v10.3.1 /
`18d369b23da25a81e9458561248e1aafff6a70fa`，包含并发缓存保存修复和 uv 0.13.4 校验值；
其余 Actions 的最新 release tag 及完整 SHA、pre-commit-hooks 6.0.0 和 Ruff hook / 开发依赖 0.17.1 均重新核实，保持原值。

附带的旧插件兼容库 `libssl1.1_1.1.1f-1ubuntu2.24_amd64.deb` 仍是
[Ubuntu 公共源](https://archive.ubuntu.com/ubuntu/pool/main/o/openssl/) 可取得的
该 ABI 最新版本，本地文件与现有 SHA-256 一致；不能用 OpenSSL 3/4 替换
`libssl.so.1.1` / `libcrypto.so.1.1` 的旧插件链接契约。它只供游戏主机初始化使用。

检查 [FastAPI 发布说明](https://fastapi.tiangolo.com/release-notes/) 与
[0.159.1 可选表单联合模型更新](https://github.com/fastapi/fastapi/releases/tag/0.159.1)：本轮涉及
请求参数的 Pydantic 元数据 / alias 处理、组合参数模型、表单与文件处理；0.155.0
移除请求参数函数的未知 `**extra`，使用既有 HTTP 契约和严格弃用门禁验证兼容性。

本轮完整 npm 审计仍有 braces 3.0.3 开发依赖链的 5 个 high 条目（一个根因及
4 个受影响的上游依赖）。braces 最新稳定版仍无修复；审计建议降级到 Next 14 的
lint 配置，与当前 Next 16 工具链不兼容，因此保留并单独记录，不将生产审计通过
表述为全部依赖无漏洞。ESLint 9 已被上游标记停止支持，但当前 Next 配置的
React / import / JSX accessibility 插件仍未声明 ESLint 10 支持；后续应随这些
上游插件的兼容更新解除保留。

本轮已完成的验证（最终依赖组合）：

- `uv run python scripts/check_baseline.py` 退出码 0：后端 2411 项测试、126 个
  subtest 通过，1 项跳过，分支覆盖率 87.54%；分域 189 项 / 91.25%。
  BasedPyright 零错误 / 警告；格式、静态、架构、复杂度、文件规模、HTTP / OpenAPI
  契约与公开导出快照均通过，两个弃用警告类别继续按错误检查。
- 前端 160 项单元测试、lint、typecheck、正式生产构建及 41 页包体预算通过。
  独立生产候选构建关闭测试 API 后，最大初始 gzip 为 258,668 字节，预算 259,072
  字节；364 项中英文 / 两种视口生产导航通过。前端内容、锁文件与 Node 环境此后未变。
- 四组现有 Playwright 流程共 90 项通过：公开教程 1、概览 18、性能 / 导航 57、
  监控 / 设置 14。
- Linux arm64 生产构建阶段内的全量后端同样为 2411 项、126 个 subtest 通过，
  1 项跳过，分支覆盖率 87.51%；PostgreSQL 18.6 集成 18 项通过。
- amd64 / arm64 后端与前端候选镜像均实际构建并运行，通过 CPython 3.15.0
  正式版 / 普通 GIL、Node 26.12.1、HTTP / Redis 原生解析器、验证码图片、五种
  7z 编解码和 uvloop 检查；运行镜像不含 gcc / g++ / uv / pip / ensurepip。
  启动自动迁移到 `0036_cs2_version_state`，Redis、PostgreSQL、前后端及代理链路通过检查。
  arm64 为原生 VZ 环境的完整 edge 栈；amd64 应用 / 数据库 / Redis 在 VZ 内通过
  用户态 QEMU 模拟，HTTP 代理使用 arm64 Caddy。另在整机 QEMU 内独立运行
  amd64 Caddy 2.11.7，版本与 HTTP 检查通过；未声明原生 amd64 硬件或同一完整
  amd64 edge 栈认证。
- 整机 QEMU 的 Python 健康探针多次超过原有 5 秒超时，用户态 QEMU 的 amd64
  Caddy 则出现 Go 运行时崩溃；采用上面的分项验证，未放宽仓库健康检查门槛。
  仅在临时验证栈使用内存数据目录（应用目录显式设为 UID/GID 10001）；首轮
  缺少该权限导致写入失败，修正临时挂载后验证通过。临时容器、网络均已清理。
- Python 生产及开发依赖审计、npm 生产依赖审计通过；完整 npm 审计的 5 个开发
  依赖 high 按上文单独保留。沿用既有 Discord mock 的一个 `RuntimeWarning`，
  未放宽弃用警告、覆盖率或包体门槛。

## 全仓库稳定依赖更新（2026-10-20）

重新查询 PyPI、npm、GitHub Releases 及官方镜像清单，以最新兼容稳定版正常解析锁文件：
Python 更新 22 个包，包括 FastAPI 0.151.0、Starlette 1.9.0、SQLAlchemy 2.1.5、
Pydantic Settings 2.16.0、Boto3 / Botocore 1.43.115、HTTPX2 / HTTPCore2 2.15.1、
Pillow 13.0.0、hiredis 3.5.0 和 Ruff 0.17.1；带哈希生产导出由脚本重新生成。
npm 更新 42 个版本条目，包括 Next.js / eslint-config-next / @next/playwright 16.4.2、
React / React DOM 19.3.1、Playwright 1.64.1、lucide-react 1.60.0、PostCSS 8.5.31
和 typescript-eslint 8.72.0。根目录、前端 AGENTS 及现役部署文档同步版本。

Node.js 升级到官方 26.12.0，uv 升级到 0.13.3，Docker 与 CI 同步；Ruff hook 同步
0.17.1。Python 3.15 最新稳定补丁仍是 3.15.0，刷新官方 Alpine 3.24 基础镜像摘要为
`sha256:2699b90f4d562a22e2dd076c82f964032f64814204bff36d271a54ba4cc2c7e2`。
Node / uv 同样固定核实的多架构摘要；PostgreSQL 18.6、Redis 8.10.2、Caddy 2.11.7、
所有 Actions 和 pre-commit-hooks 仍为本次核对时的最新稳定版，保持原摘要 / 完整 SHA。

保留 TypeScript 6.0.3 / ESLint 9.39.5：最新 typescript-eslint 8.72.0 仍要求
TypeScript `<6.1.0`；React、import、JSX accessibility 插件的 peer 支持最高仍为 ESLint 9。
两者亦为各自兼容系列最新稳定版，不使用强制 peer 安装或 override。
完整 npm 审计仍有 braces 3.0.3 开发依赖链的 5 个 high；对当前 Next.js 工具链尚无
兼容修复，审计建议的 Next 14 降级不符合项目运行时约束。

检查 [FastAPI 发布说明](https://fastapi.tiangolo.com/release-notes/) 中本轮默认值、表单、
JSON null 处理及已移除参数的变化，使用现有 HTTP 契约与弃用警告门禁验证适配。
保留现有 API、Alembic schema 与启动自动迁移，不凭升级推测改动业务行为。

升级后的候选生产包体检查发现服务器帮助页为 259,085 字节 gzip，超过既有
259,072 字节预算 13 字节。将静态帮助说明改为 Server Component，仅抽出原样的
`CopyCommand` 客户端交互，帮助页降到 257,935 字节；所有路由最大为 258,664 字节。
复制实现与原提交逐字比对一致，未修改命令、提示、选择文本或复位行为，也未放宽预算。

本轮已完成的应用质量验证：

- 隔离工作区完整 `uv run python scripts/check_baseline.py` 退出码 0；后端 2411 项、
  126 个 subtest 通过，1 项跳过，覆盖率 87.53%，分域 91.25%；BasedPyright 零错误/警告。
- 前端 160 项单元、lint、typecheck、正式生产构建、41 页包体预算通过；Python 与 npm
  生产依赖审计通过。完整 npm 审计的 5 个开发依赖 high 继续单独保留。
- 生产导航全量 364 项通过；帮助页组件边界调整后，重跑中英文 / 两种视口的 8 项
  初始与链接导航用例通过，另以隔离 Playwright 检查复制成功、失败选中文本和复位，4 项通过。
- Linux arm64 正式运行时内的全量后端 2411 项、126 个 subtest 通过，1 项跳过，
  覆盖率 87.52%；PostgreSQL 18.6 集成 18 项通过，保持两类弃用警告为错误。
- 四组现有 Playwright 共 90 项通过：教程 1、概览 18、性能/导航 57、监控/设置 14。
- amd64 / arm64 后端和前端实际构建、运行通过；核对 Python 3.15.0 正式版、普通
  GIL 和 Node 26.12.0，验证 HTTP / Redis 原生解析器、五种 7z 编解码与 uvloop。
  运行镜像没有编译器、uv、pip、ensurepip；独立 Compose 栈的 PostgreSQL、Redis、
  后端、前端及 Caddy 代理通过健康检查，启动自动迁移到 `0036_cs2_version_state`。
  本机 amd64 为 QEMU 虚拟机，因磁盘初始化超时，仅在临时验证栈使用内存数据库目录，
  仓库 Compose 健康门槛保持原样；完整 Linux 后端套件在 arm64 验证。
- 保留既有 Discord mock 的 1 个 `RuntimeWarning`；两类弃用警告继续按错误检查。
- `git diff --check`、actionlint、文档链接及现役版本一致性检查通过。
- 本机未提供 `agent-browser`，未声明 next-dev-loop 的完整双视角诊断通过；
  帮助页交互已由隔离 Playwright 实际浏览器验证，详情见本轮运行日志。

## Python 3.15 正式镜像与稳定依赖更新（2026-10-13）

[官方镜像清单](https://raw.githubusercontent.com/docker-library/official-images/master/library/python)
及 Docker registry 已提供 `python:3.15.0-alpine3.24` 正式版，amd64 / arm64 多架构摘要为
`sha256:1afb480ba8d3b3b7a8439a84f2365ce5c75ac45a79cf07daa091b49235cbe27b`。
开发、主 CI 和容器统一为普通 GIL 的 CPython 3.15.0；结束现役 RC 例外，容器契约检查
要求正式版且与 `.python-version` 精确一致。保留独立原生扩展编译阶段及精简运行镜像。

重新核对所有直接依赖并全量执行 `uv lock --upgrade`，更新 7 个 Python 锁定包：
Google Auth 2.62.0、Boto3 / Botocore 1.43.112、py7zr 1.1.4、pre-commit 4.7.0、
texttable 1.7.1 和 truststore 0.10.5。`requirements.txt` 由现有导出脚本重新生成。
前端正常解析锁文件，更新 14 个版本条目，包括 PostCSS 8.5.30、typescript-eslint
系列 8.71.2、Zod 4.6.7 和 electron-to-chromium 1.5.453。

TypeScript 6.0.3 / ESLint 9.39.5 继续保留：重新查询 npm 元数据后，当前
`@typescript-eslint/parser@8.71.2` 仍要求 TypeScript `<6.1.0`，React、import 和
JSX accessibility 的最新插件仍只声明支持到 ESLint 9，不使用强制 peer 安装或 override。
完整 npm 审计仍有 braces 3.0.3 开发依赖链的 5 个 high 条目，其最新稳定版尚无修复。

uv 0.13.0、Node.js 26.11.1、PostgreSQL 18.6、Redis 8.10.2、Caddy 2.11.7、
所有 Actions 和 pre-commit hooks 仍为核对时的最新稳定版；现用镜像摘要与 registry
一致。Dependabot 补齐根目录及 `frontend/` 的 Dockerfile 更新检查，保持现有每周计划、
版本与摘要固定策略及合并前质量门禁。下方带日期的 RC 验收记录保留原事实。

本轮验证：

- 隔离工作区的完整 `uv run python scripts/check_baseline.py` 退出码 0；后端
  2411 项测试、126 个 subtest 通过，1 项跳过，分支覆盖率 87.52%，分域 91.25%。
  BasedPyright 零错误/警告；前端 160 项单元测试、lint、typecheck、生产构建和 41 页
  包体预算通过，Python / npm 生产依赖审计均无已知漏洞。
- 两个架构的后端与前端均实际构建并运行：精确断言 CPython 3.15.0 正式版、普通 GIL，
  确认运行镜像没有编译器、uv、pip、ensurepip；Redis / HTTP 原生解析、五种 7z
  编解码和 uvloop 通过。独立临时 Compose 栈的数据库、Redis、后端、前端及 Caddy
  代理通过健康检查，启动自动迁移到 `0036_cs2_version_state`。
- Linux arm64 正式版容器全量后端为 2411 项通过、126 个 subtest 通过、1 项跳过，
  覆盖率 87.51%；独立 PostgreSQL 18.6 集成 18 项通过，两类弃用警告继续按错误处理。
- 四组现有 Playwright 门禁均通过：教程 1、概览 18、性能/导航 57、监控/设置 14。
  `git diff --check`、actionlint 和现役版本/历史记录一致性检查通过。
- 独立候选生产构建及关闭测试 API 的生产包体预算通过。执行
  `CC_BUILD_ROOT=/tmp/upkk-python315-stable-20261013/cc-candidate npm run test:cache-components`
  首轮 360 项通过、4 项失败：描述任务国际化断言在整个托盘查找“已完成”，将同名
  标签页也计入，实际 3 处而预期 2 处。经授权，改为分别验证任务行与详情状态；使用
  相同候选构建，以 `--grep 'description tasks in the global tray retain localized copy on the overview'`
  重跑受影响的中英文 / 两种视口用例，4 项全部通过，合计 364 项验证通过。
  修正不改变业务代码，前端 `npm run typecheck` 再次通过。
- 保留既有 Discord mock 的 `RuntimeWarning`；完整 npm 审计仍为 5 个开发依赖 high。
  TypeScript / ESLint 继续遵守上游兼容限制，未通过强制解析扩大版本范围。

## Python 3.15 镜像与全仓库更新（2026-10-12）

重新查询官方 Docker registry：`python:3.15.0-alpine3.24` 仍返回 404。
按本次明确授权，容器临时使用[官方镜像清单](https://raw.githubusercontent.com/docker-library/official-images/master/library/python)
中的 `3.15.0rc3-alpine3.24`，固定实际存在的 amd64 / arm64 多架构摘要。
开发与主质量基线继续固定普通 GIL 的 Python 3.15.0 正式版；这项 RC 例外不扩展到依赖包。
正式镜像发布后应重新核实摘要并通过相同容器检查替换，不能把 RC 称为正式版。

全量重新解析 Python 依赖，更新 20 个包：主要包括 FastAPI 0.143.0、Pydantic 2.14.1
及其精确要求的 core 2.50.1、SQLAlchemy 2.1.4、Google Auth 2.61.0、Boto3 1.43.111
和 Ruff 0.17.0。aiohttp 3.14.5 将 multidict 的上限放宽到 `<8.0`，因此同步升级到 7.1.0，
不继续保留已经失效的旧限制。生产导出由现有脚本生成，包含锁定版本、平台 marker 和哈希。

前端直接依赖更新到 lucide-react 1.55.0、Playwright 1.64.0 和 @types/node 26.6.5；
正常 npm 解析共更新 34 个锁文件条目，包含平台二进制和传递依赖。
TypeScript 6.0.3 / ESLint 9.39.5 的上游兼容限制重新核对后仍成立，保留它们并不代表
绝对最新主版本已经可用。uv 升到 0.13.0、Node.js / CI 升到 26.11.1；
setup-uv v10.3.0 与 setup-node v7.1.0 固定官方完整提交 SHA，Ruff hook 同步到 0.17.0。
PostgreSQL 18.6、Redis 8.10.2、Caddy 2.11.7 和其他 Actions / hooks 仍为核对时的最新稳定版本。

Python 3.15 的纯二进制 musllinux 安装预检因 Brotli 缺少适用 wheel 失败，不能沿用
3.14 镜像中“所有扩展都有 wheel”的假设。后端改为独立的依赖构建阶段，使用带哈希导出
编译缺少 wheel 的扩展，并将生产虚拟环境复制到相同基础镜像；最终镜像保留必要 C++
运行库，不保留编译器、uv、pip 或开发依赖。pip / ensurepip 清理按解释器实际路径执行。

Compose 健康 CI 在 amd64 / arm64 原生 runner 上构建当前源码的两个镜像，核对容器
解释器版本和 GIL，并在同一基础运行时执行带原覆盖率门槛的全量后端及 PostgreSQL
集成检查。正式版完整质量基线继续维护所有原门禁，弃用警告仍按错误处理。

本轮重新执行的完整 npm 审计仍报告 braces 开发依赖链的 5 个 high 条目；最新稳定版
braces 3.0.3 尚无对应修复版本。生产审计与完整验证结果须分别记录，不把这项限制隐藏
为“全部依赖无漏洞”。下方带日期章节保留当时的版本和验收事实。

macOS 27 本机源码构建 grimp 时遇到 `mis-aligned LINKEDIT string pool`，
重新构建仍可复现；未剥离的构建可正常加载，与
[Rust 已报告的 Mach-O 剥离对齐问题](https://github.com/rust-lang/rust/issues/157750)一致。
本机验证环境使用以下限定到一次构建的参数恢复该开发工具，不修改锁定版本、
不绕过架构门禁，也不把 macOS 参数带入 Linux 运行镜像：

```bash
RUSTFLAGS='-C strip=none' CARGO_PROFILE_RELEASE_STRIP=none \
  uv sync --locked --reinstall-package grimp --no-binary-package grimp --no-cache
```

### 本轮验证结果

- 在只包含本次升级改动的隔离工作区执行完整
  `uv run python scripts/check_baseline.py`，退出码 0：Python 3.15.0 正式版后端
  2411 项测试、126 个 subtest 通过，1 项跳过；分支覆盖率 87.51%，分域覆盖率 91.25%。
  BasedPyright 零错误/警告，架构、契约、锁文件、带哈希导出和全部其他门禁通过。
- 前端 7 项源码契约、159 项单元测试及 lint / typecheck / build 通过，41 页包体预算
  通过。现有四组浏览器回归全部通过（教程 1、概览 18、性能/导航 57、监控/设置 14）；
  性能组首次发现既有登录跳转断言遗漏 `next` 查询参数，经单独授权修正为同时核对
  `/login` 路径和 `/plugins` 回跳目标，受影响场景重跑通过。额外生产导航 360 项通过，
  关闭测试 API 的隔离生产构建包体预算通过，最大路由为 258957 字节。
- Python 与 npm 生产依赖审计无已知漏洞；完整 npm 审计仍保留上文的 5 个开发依赖
  high 条目。保留一个既有 Discord mock 的未等待协程 `RuntimeWarning`，未关闭弃用检查。
- amd64 / arm64 后端与前端镜像均实际构建成功，最终运行镜像确认普通 GIL 的
  Python 3.15.0rc3，且没有 gcc / g++ / uv / pip / ensurepip。两个独立名称、随机
  loopback 端口和临时数据卷的 Compose 栈全部通过 `up -d --wait`；数据库、Redis、
  后端及前端健康、登录、教程和 Caddy 代理均通过，启动自动迁移到 `0036_cs2_version_state`。
- arm64 RC 容器严格弃用检查下的全量后端测试为 2411 项通过、126 个 subtest 通过、
  1 项跳过，分支覆盖率 87.51%；随后 PostgreSQL 集成 18 项通过。正式版连接独立临时
  PostgreSQL 的集成检查也为 18 项通过。amd64 运行镜像另验证了 Redis/HTTP 原生解析、
  五种 7z 编解码、uvloop `eager_start`、bcrypt、PostgreSQL 查询和 Alembic head。
- 临时 Docker 磁盘写满及 `/tmp` 默认 noexec 曾导致容器验证失败；清理本次临时产物并
  使用允许执行的内存挂载后，arm64 全量检查重跑通过。本机 amd64 VM 在并发构建压力下
  额外全量测试耗时过长，已停止该追加检查；不将它计为通过。amd64 本地验证范围为实际
  构建、健康启动与上述原生功能检查；新增原生双架构 CI 全量测试门禁仍须由 CI 执行。

以上验证没有推送、发布、访问线上数据库或重启线上服务；无关的已有前端导航改动未纳入。

## Python 3.15 正式版升级（2026-10-10）

[Python 3.15.0](https://www.python.org/downloads/release/python-3150/) 已于 2026-10-09
正式发布。项目最低版本升至 3.15，`.python-version` 固定普通 GIL 的 3.15.0；
启动脚本、CI、Ruff / BasedPyright 与现役启动文档同步更新。

[Pydantic 2.14.0](https://pypi.org/project/pydantic/2.14.0/) 已正式支持 Python 3.15，
依赖统一为 `>=2.14.0,<3.0.0`，锁定 2.14.0 及其要求的 core 2.50.0。
移除原来的 3.14 稳定版 / 3.15 beta 分支，定向更新锁文件并重新生成带哈希生产导出，
其他依赖继续使用原锁定版本。

原 `python-315-compatibility` rc3 job 合并入正式版完整基线：保留所有质量门禁，
全量 / 分域后端测试和 PostgreSQL 集成测试继续把两类弃用警告视为错误。
不再重复执行一套 3.14 与一套 rc3 测试。

当日 Docker 官方 registry 核对时仍只有 3.15.0rc3，`python:3.15.0-alpine3.24` 返回
`not found`。当时未授权容器使用 RC，生产镜像升级仍受阻；2026-10-12 的临时例外见上文。
以下带日期的 3.14 / rc3 章节是历史记录，不再规定当前开发与 CI 版本。

## 稳定版本核对（2026-10-07）

通过 [PyPI](https://pypi.org/)、[npm registry](https://registry.npmjs.org/next/latest)、
GitHub Releases 和官方容器 registry 实时核对直接依赖、Python 锁定包、前端传递依赖、
GitHub Actions、pre-commit hooks 和基础镜像。更新 20 个 Python 包；主要变化包括
SQLModel 0.0.48、SQLAlchemy 2.1.3、AsyncSSH 2.24.1、Google Auth 2.60.0、Boto3 1.43.108、
Ruff 0.16.10 和 BasedPyright 1.40.2。前端升级到 Next.js / eslint-config-next 16.4.0、
next-intl 4.14.9、lucide-react 1.52.0、PostCSS 8.5.29 和 @types/node 26.6.4，
42 个 npm 包条目升级（包括各平台二进制包）；传递依赖通过正常 npm 解析更新，
保持精确版本和锁文件。

生产镜像升级到 Python 3.14.8、uv 0.12.23 和 Caddy 2.11.7，并固定多架构摘要。
Node.js 26.10.0、PostgreSQL 18.6、Redis 8.10.2 和所有 GitHub Actions 已是核对时的最新稳定版。
SQLModel 0.0.48 的发布元数据允许 SQLAlchemy 2.1，本轮解除旧限制。

仍保留以下经过重新核对的上游约束：

| 包 | 当前锁定 | 最新稳定 | 原因 |
| --- | --- | --- | --- |
| TypeScript | 6.0.3 | 7.0.2 | `@typescript-eslint/parser@8.71.1` 要求 `typescript >=4.8.4 <6.1.0` |
| ESLint | 9.39.5 | 10.12.0 | `eslint-plugin-react@7.37.5`、`eslint-plugin-import@2.32.0`、`eslint-plugin-jsx-a11y@6.10.2` 的 peer 范围最高为 9；React Hooks 已支持 10 |
| multidict | 6.9.1 | 7.0.0 | `aiohttp@3.14.4` 要求 `multidict<7.0` |
| pydantic-core（Python 3.14） | 2.46.5 | 2.49.0 | 最新稳定 `pydantic@2.13.5` 精确要求 core 2.46.5 |

Python 3.14 生产依赖保持稳定版；Python 3.15 兼容验证仍沿用下文已选择的
`pydantic==2.14.0b2` 临时例外，因为支持 3.15 的稳定版尚未发布。不扩大预发布解析范围。
上述保留项不代表已升级到其绝对最新版本；升级不能绕过父包和 peer 约束。

## 稳定版本核对（2026-10-01）

本轮依据 PyPI、npm、GitHub Releases 和容器 registry 的实时元数据更新：
Python 锁文件升级 18 个包，前端锁文件升级 84 个条目（含各平台可选二进制包），
uv 构建镜像升级到 0.12.21 并重新固定多架构摘要。Python、Node.js、PostgreSQL、Redis、
Caddy 镜像，以及 GitHub Actions 和 pre-commit hooks 已是当时的最新稳定版本。
Next.js 16.3.8 包含安全修复，见[官方发布说明](https://github.com/vercel/next.js/releases/tag/v16.3.8)。

最新发布版本并不一定能放进当前依赖图；以下包保持上游支持的最新稳定版本，
不通过强制安装或覆盖依赖约束绕过兼容性要求：

| 包 | 当前锁定 | 最新稳定 | 保留原因 |
| --- | --- | --- | --- |
| TypeScript | 6.0.3 | 7.0.2 | `typescript-eslint@8.71.0` 声明 `typescript >=4.8.4 <6.1.0` |
| ESLint | 9.39.5 | 10.11.0 | React、import、JSX accessibility 插件的 peer 范围最高为 ESLint 9 |
| SQLAlchemy | 2.0.54 | 2.1.1 | `sqlmodel@0.0.47` 要求 `SQLAlchemy<2.1.0` |
| multidict | 6.9.1 | 7.0.0 | `aiohttp@3.14.4` 要求 `multidict<7.0` |
| pydantic-core（Python 3.14） | 2.46.5 | 2.49.0 | 稳定版 `pydantic@2.13.5` 精确要求 `pydantic-core==2.46.5` |

前端的其他传递依赖同样由父包的版本范围决定，使用 npm 正常解析所得的最新兼容版本。
npm 已将 ESLint 9.39.5 标记为停止维护；当前保留它是插件兼容性限制，
应在这些插件支持 ESLint 10 后解除该限制。
后续更新应重新核对这些约束，不能把本表视为永久冻结策略。

## Python 3.15 rc3 兼容准备（2026-10-06）

生产镜像、最低支持版本和静态检查目标继续使用 Python 3.14。兼容验证使用普通 GIL 的
Python 3.15.0rc3；不启用 free-threaded、lazy imports 或其他新运行模式。

Pydantic 根据 Python 版本分支解析：3.14 使用 `>=2.13.5,<2.14` 的稳定版及对应
core 2.46.5；3.15 及以上暂时精确使用 `2.14.0b2` 及其要求的 core 2.49.0。
这是已明确选择的预发布依赖例外，不开启全局预发布解析，也不绕过父包约束。
该 beta 的 [官方说明](https://pypi.org/project/pydantic/2.14.0b2/)声明完整支持 Python 3.15。
稳定版发布后再通过常规依赖更新移除这个临时分支。

定向升级 `aiohttp` 3.14.4、`uvloop` 0.23.0、`cbor2` 6.1.5 和 `MarkupSafe` 3.0.4，
它们提供 cp315 wheels；[uvloop 0.23.0](https://github.com/MagicStack/uvloop/releases/tag/v0.23.0)
还适配了 Python 3.15 的 `eager_start` 参数。锁文件与带哈希导出包含两条 Pydantic 分支，
Python 3.14 的生产安装不会引入 beta。

生产导出使用 `uv run python scripts/export_requirements.py`。uv 的普通导出将次版本
边界规范成 `python_full_version < / >= '3.15'`，而 pip 对 `3.15.0rc3` 的 PEP 440 判断
会让两条分支都不匹配。导出脚本仅将 `<` / `>=` 的两段版本边界还原成
`python_version`，保留补丁级约束、平台条件、包版本和全部哈希。回归测试用
3.14.7、3.15.0rc3 与 3.15.0 确认项目声明和生产导出都唯一选择匹配的 Pydantic/core。

`uv run python scripts/export_requirements.py --check` 只检查版本、marker 和哈希与
锁文件的完整导出是否一致，不修改文件；完整质量基线与 3.15 兼容 CI 都执行这项检查。
Dependabot 的 uv 配置通过 `exclude-paths` 排除生成的 `requirements.txt`，继续维护
`pyproject.toml` 和 `uv.lock`；依赖更新后须使用上面的导出命令同步生产文件。
否则单独升级 `pydantic-core` 会破坏 Pydantic 对 core 的精确版本约束。

[Python 3.15 默认使用 UTF-8](https://docs.python.org/3.15/whatsnew/3.15.html#other-language-changes)。
8 处质量/性能工具的子进程文本输出已明确编码：结构化输出使用 UTF-8，通用外部程序
版本信息显式使用 locale 编码。回归测试在 ASCII locale、关闭 UTF-8 模式、将
`EncodingWarning` 视为错误的独立进程内验证中文 JSON。生产代码审计未发现直接使用
3.15 已移除的 API；`re.match()` 仅软弃用，保留它以兼容最低支持版本。

独立 CI job `python-315-compatibility` 精确断言 rc3 版本，用同一锁文件执行 HTTP/Pydantic
契约检查、带哈希生产导出的依赖审计、带原有覆盖率门槛的全量后端测试，
以及隔离 PostgreSQL 18 集成测试；
`DeprecationWarning` 和 `PendingDeprecationWarning` 均作为错误处理。原有 3.14 完整基线
继续负责静态检查、前端构建、依赖审计与其他质量门禁。

本机已在隔离的 macOS arm64 rc3 环境安装全部 138 个开发/运行依赖，其中 `hiredis`、
`inflate64`、`pybcj`、`pyppmd` 和 `grimp` 从源码构建成功。原生 Redis/HTTP 解析器、
7z 的 LZMA2/PPMd/Deflate64/Brotli/BCJ 编解码和 uvloop 任务创建均通过功能验证。
rc3 全量后端测试在严格弃用检查下为 2359 项通过、1 项跳过、126 个 subtest 通过，
分支覆盖率 87.47%，高于原有 86.70% 门槛；保留一个既有 Discord mock 的未等待协程
`RuntimeWarning`。独立临时 PostgreSQL 18.4 集成检查 18 项通过，测试后已停止实例。
随后新增的 4 项导出 marker 回归检查也在 rc3 下通过；该环境的生产依赖审计无已知漏洞。
Python 3.14 最终完整质量基线通过：2363 项测试通过、1 项跳过，分支覆盖率 87.48%，分域覆盖率
91.25%；前端测试、lint/typecheck/build、40 页包体预算和依赖审计均通过。
新增 workflow 通过 actionlint 1.7.12 检查，3.14 Linux musl 的带哈希生产依赖通过
仅二进制安装 dry-run；该 dry-run 只证明依赖解析与 wheel 可用性。
这些结果不能替代 Linux glibc CI 或 Alpine 生产镜像认证；后者不在本次升级范围内。

本地验证必须使用独立的 `UV_PROJECT_ENVIRONMENT` 和精确 rc3 解释器，避免替换现有
`.venv`。如 uv 自带下载目录尚未列出 rc3，可通过 `--python-downloads-json-url`
指定 [uv 官方最新目录](https://raw.githubusercontent.com/astral-sh/uv/main/crates/uv-python/download-metadata.json)，
安装后核对 `sys.version_info == (3, 15, 0, "candidate", 3)`。没有 cp315 wheel 的扩展
允许正常源码构建；不得使用忽略 Python 版本限制、强制覆盖 core 或忽略测试失败的参数。

## 更新流程

1. 核对最新稳定版本及上游兼容约束，更新 `pyproject.toml` 下限后运行
   `uv lock --upgrade` 和 `uv run python scripts/export_requirements.py`；
2. 前端先更新 `frontend/package.json` 中的精确版本，再在 `frontend/` 内使用
   `packageManager` 指定的 npm 对非内嵌过期条目执行定向
   `npm update --package-lock-only <packages>`（避免 npm 12.2.3 对 Tailwind WASM
   `inBundle` 条目报 `EALLOWREMOTE` / `EALLOWGIT`）并运行 `npm ci`，同步更新兼容范围内
   的传递依赖并复核 `npm outdated --all` 剩余项；
3. 执行 `uv run python scripts/check_baseline.py`，确认锁文件、测试和审计一致；
4. 生产升级前先在 PostgreSQL 18、Redis 8 Compose 环境做健康启动和回滚演练。

## 历史审计限制（2026-10-07）

以下为 2026-10-07 记录；2026-12-25 新增的 Pillow 未修复生产告警见上方小节。

生产 Python 依赖与前端生产依赖的审计以完整质量基线为准。
额外的 `npm --prefix frontend audit`（含开发依赖）报告 5 个 high 条目，
它们来自同一条 `eslint-config-next → @next/eslint-plugin-next → fast-glob → micromatch → braces`
开发依赖链。braces 3.0.3 是核对时的最新稳定版，
[GHSA-vfj7-8cjw-p6xm](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm) 明确尚无修复版本；
升级前的锁文件已使用该版本。本轮未降级 Next.js、强制覆盖依赖或忽略审计告警。
该问题在解析攻击者控制的深度嵌套 glob 模式时可能导致进程栈溢出，
开发工具链仍有此已知限制；不得把生产审计通过表述为所有依赖均无漏洞。

SQLAlchemy 2.1 将 `Select` / `Row` 的泛型从一个 tuple 参数改为变长列参数。
本轮同步修正概览统计查询和 Discord 双实体查询的精确类型，保持原 SQL、授权过滤和响应契约；
不使用 `cast`、`type: ignore` 或扩大 `Any` 来绕过静态检查。

Next.js 16.4 在 `agentRules: false` 时会删除 AGENTS.md 中已有的托管段落。
前端项目说明保留为普通正文并移除托管标记，避免开发服务器删除手写规则；
不启用 `cacheComponents` 或 `partialPrefetching`。

## 本轮验证结果（2026-10-07）

- Python 3.14.8 隔离环境执行 `uv run python scripts/check_baseline.py` 全部通过：
  2400 项后端测试、126 个 subtest 通过，1 项跳过，分支覆盖率 87.35%；
  分域覆盖率 91.25%，BasedPyright 零错误/警告，前端测试、lint、typecheck、
  生产构建和 40 页包体预算通过。生产 Python 与前端生产依赖审计均无已知漏洞。
- Python 3.15.0rc3 严格弃用检查下的全量后端测试同样为 2400 项通过、
  126 个 subtest 通过、1 项跳过，覆盖率 87.35%。两种环境均保留一个既有
  Discord mock 未消费 `Client.start` 协程的 `RuntimeWarning`。
- 临时 PostgreSQL 18.4 实例上的迁移集成检查，在两种 Python 环境中各 18 项通过；
  不访问线上数据库，检查后停止并删除实例。
- 完成 CI 中现有四组 Playwright 检查：公共教程 1 项、概览 18 项、
  性能/导航 51 项、监控/设置 14 项，共 84 项通过；Next MCP 编译诊断无问题。
  首轮性能场景发现新建服务器页既有的 `serverConfig` 命名空间缺失告警，
  随后的 Next.js 16.4 实践调整已补齐该命名空间，并用两种语言分别复核。
- Linux arm64 Alpine 后端镜像（Python 3.14.8）与前端镜像（Node.js 26.10.0）
  构建成功。使用已有 Colima context 创建独立名称、随机 loopback 端口、临时数据卷的
  Compose 栈；app/frontend/PostgreSQL 18.6/Redis 8.10.2/Caddy 2.11.7 均健康。
  启动自动迁移到 `0036_cs2_version_state`；Redis PING、PostgreSQL readiness、
  数据库 head 诊断及前端/Caddy 的健康、登录、教程端点均通过，随后删除全部临时容器和卷。
  未修改默认 Docker context，未推送、发布或重启线上服务。

镜像检查覆盖 Linux arm64；x86_64 musl 带哈希的纯二进制安装 dry-run 通过，
但它不等于 amd64 镜像运行认证。更新后的依赖解析、构建和测试结果不能代替线上故障取证。

## Next.js 16.4 追加验证（2026-10-07）

构建、Proxy、请求边界、导航、错误恢复、图片加载和可选开关的核对见
[前端实践说明](FRONTEND.md)。

- 在隔离 Git worktree 中，以 `.env.example` 作为进程级验证配置执行完整
  `uv run python scripts/check_baseline.py`，最终退出码为 0：2400 项后端测试、
  126 个 subtest 通过，1 项跳过；分支覆盖率 87.51%，分域覆盖率 91.25%。
  BasedPyright 零错误/警告，7 项前端源码/构建契约检查、143 项前端单元测试、
  lint、typecheck、Turbopack 生产构建和 40 页包体预算均通过。
- 四组 CI Playwright 回归共 90 项通过（教程 1、概览 18、性能/导航 57、监控/设置 14）；
  新增的中英文 404、错误后重新请求、新建服务器翻译共 6 项在生产模式中再次通过。
  正常页面的 Next MCP 编译和执行诊断无问题；错误恢复测试主动注入的服务端异常为预期日志。
- 4 个 Docker 编译命令回归覆盖显式 ID、空 ID、`unknown` 回退 Git SHA、
  两者未知时不设置 ID，同时核对编译进程收到 BuildKit 密钥。
  实际 Linux arm64 Alpine 镜像分别用显式 deployment ID 和默认 `unknown` 构建并启动：
  Server Actions manifest 的密钥与传入 secret 一致，页面资源带正确的显式 ID 或 Git SHA。
  两次隔离 Compose 栈均健康，Redis/PostgreSQL/head/HTTP 检查通过，临时容器和卷已删除。
- 过程中曾遇到 npm 审计 TLS 中断和 pip-audit 临时 pip 环境升级失败；
  原命令重试通过，最终整轮基线的两项生产依赖审计也通过，未跳过或降低门禁。
  前述开发依赖 braces 告警、上游版本兼容限制和既有 Discord mock 警告仍保留。
- 原工作区的 SSH 巡检文件仍出现回写旧版本的现象，来源未定位；
  `1a2be09` 中的取消清理修复正确，隔离工作区保持该源码并通过全部检查。
  保留隔离工作区作为已验证副本；这不代表原工作区的回写原因已修复。
