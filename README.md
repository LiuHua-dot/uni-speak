# 开口练 · 大学英语口语陪练

按场景对话练大学英语口语：对方说一句英文（自动朗读），你**回答**或**复述**，系统当场给出漏词、表达问题和一个改进建议，然后进入下一轮。练完保存记录、算星级、看统计。

带账号系统，**记录存在服务器上**，换设备登录同一个邮箱就能继续。

---

## 跑起来

```bash
npm install
npm run build          # 构建前端到 dist/
npm start              # 启动服务（API + 静态托管），默认 http://localhost:8080
```

开发时开两个终端：

```bash
npm run dev:api        # 后端，:8080
npm run dev            # 前端热更新，:5178（/api 已代理到 8080）
```

环境变量：

| 变量 | 默认 | 说明 |
|---|---|---|
| `PORT` | `8080` | 监听端口 |
| `HOST` | `0.0.0.0` | 监听地址 |
| `DATA_DIR` | `./data` | SQLite 文件目录 |

数据就是一个文件：`data/uni-speak.db`。备份它就是备份全部账号和记录。

## 部署到公网

见 **[DEPLOY.md](DEPLOY.md)** —— 面向不熟悉部署的人写的，三步拿到一个 `https://xxx.onrender.com` 地址。

简单说：把本目录传上 GitHub → 在 Render 点一次 Blueprint → 等 5 分钟。
## 部署到公网（其他方式）

**方式一：一台服务器 / VPS**

```bash
git clone … && cd uni-speak
npm install && npm run build
PORT=8080 DATA_DIR=/var/lib/uni-speak npm start
```

前面套 Nginx 或 Caddy 反代到 8080，配好 HTTPS。浏览器只在 **HTTPS（或 localhost）** 下给麦克风和语音识别。

**方式二：Docker**

```bash
docker build -t uni-speak .
docker run -d -p 8080:8080 -v $(pwd)/data:/data --name uni-speak uni-speak
```

**方式三：托管平台**（Railway / Render / Fly.io / 任意支持 Node 的平台）

- Build command：`npm install && npm run build`
- Start command：`npm start`
- 挂一个持久磁盘到 `/data`，设 `DATA_DIR=/data`

> 只有静态托管（GitHub Pages、Vercel 纯静态）不行——这个版本有后端，需要一个能跑 Node 的进程。

## 账号怎么工作

1. 邮箱 + 密码注册，密码用 **scrypt**（N=16384, r=8, p=1 + 16 字节随机盐）哈希后入库，明文不落盘。
2. 登录成功发一个 **httpOnly + SameSite=Lax** 的会话 cookie（30 天），浏览器里没有任何可被脚本读到的凭据。
3. 每个请求按 cookie 查会话，只返回该账号自己的记录——不信任前端传上来的 userId。
4. 登录/注册接口有按 IP 的限流（10 分钟 10 次注册 / 20 次登录）。

所以：**登录一次，之后每次练完自动存服务器**。换电脑、换手机、清缓存都不影响，重新登录就在。

「我的 → 导出备份」只是额外给你一份 JSON 留底，不是主要保存方式。

## 现在有什么

**8 个场景**，覆盖校园、课堂、求职、生活、社交，各 6 轮对话：

| 场景 | 等级 | 练什么 |
|---|---|---|
| 宿舍第一天 | A2 | 自我介绍、说刚发生的事 |
| 找老师问作业 | B1 | 礼貌请求、复述要求 |
| 小组作业分工 | B2 | 分工协商、表达不同意见 |
| 图书馆续借 | A2 | 说明情况、问规则 |
| 咖啡馆兼职面试 | B1 | 讲经历、回答追问 |
| 交换生面试 | C1 | 观点论证、临场应变 |
| 约同学看展 | B1 | 发出邀请、约定时间 |
| 校医院看病 | A2 | 描述症状、问注意事项 |

**每轮闭环**：

1. 角色说一句英文，自动朗读（可重听、可 0.6 倍慢速）
2. 中文默认隐藏，想确认再点开
3. 选「回答」用自己话说，或选「复述」跟读原句
4. 点麦克风说话，实时显示识别文字和音量波形
5. 当场出结果：
   - **复述**：逐词对齐，绿色对上的、红色漏掉的，给覆盖率
   - **回答**：关键词命中 + 12 条中式表达检查 + 句子长度 + 停顿词
   - 0–100 分、0–3 星、一句具体建议、参考表达
6. 「再说一次」重录，或「下一轮」继续

**记录页**：按时间列出每次练习，可搜索、看逐轮详情、删除（带确认）。
**我的**：练习次数 / 对话轮数 / 平均分 / 连续天数、朗读语速、自动播放、显示中文、导出备份、清空数据、退出登录。

## 技术栈

- 前端：Vite 8 + TypeScript + 原生 DOM；**Material Web 2.5**（按钮、输入框、芯片、开关、对话框、进度、卡片、涟漪）
- 后端：Node 内置 `node:http` + **`node:sqlite`**，**零运行时依赖**，不需要 npm install 就能跑
- 字体自托管（Roboto + 裁剪到 24KB 的 Material Symbols Rounded）
- 没有框架、没有 ORM、没有 session 库——都在 600 行以内的服务端代码里

## 目录

```
server/
  index.mjs              HTTP 路由、认证、会话、静态托管
  db.mjs                 SQLite schema 与查询
src/
  main.ts                入口、路由
  lib/
    api.ts               fetch 封装（401 自动回登录页）
    auth.ts              注册/登录/登出/取当前用户
    db.ts                记录与偏好的 API 客户端
    store.ts             当前用户与偏好
    router.ts            hash 路由
    speech.ts            朗读、语音识别、音量
    analyze.ts           逐词对齐、回答评分与纠错规则
    stats.ts  motion.ts  ui.ts
  components/shell.ts    侧边栏 + 底部导航
  views/                 auth / home / practice / records / me
  data/scenarios.ts      场景与对话内容（改内容只改这里）
  styles/                tokens.css  base.css  app.css
dist/                    构建产物（服务端直接托管）
Dockerfile
```

## 设计

严格按 M3 Expressive token 体系：颜色全部走 `--md-sys-color-*` 角色（没有一处写死色值），深浅色跟随系统；按钮胶囊、卡片 20dp、对话框 28dp；弹簧动效用 CSS `linear()` 采样 40 段实现；图标用 Material Symbols Rounded，选中态切 `FILL 1`。

## 加场景

只改 `src/data/scenarios.ts`，往 `SCENARIOS` 里加对象，字段见文件顶部类型。每轮要有 `npcEn / npcZh / task / keywords / modelEn / tipZh`。

## 已知限制

- 语音识别靠浏览器（Chrome / Edge 可用，Firefox 没有）——那会自动退成「把你说的话打出来」。
- 评分是**规则 + 逐词对齐**，不是语音评分模型：看的是说了什么词，不评音素语调；复述里的「漏词」有一部分是识别误差。
- 单进程 + SQLite，适合几百人规模；再大要换 Postgres 和多实例。
- 没有找回密码（需要邮箱服务），忘了只能重新注册。
