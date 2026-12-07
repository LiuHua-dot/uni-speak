# 部署到公网（照着点就行）

目标：拿到一个 `https://xxx.onrender.com` 的地址，别人点开就能用。

**你需要：一个 GitHub 账号（免费，2 分钟注册）。不用绑卡，不用买服务器。**

整个过程大概 10 分钟。分两步：先把代码放上 GitHub，再让 Render 自动部署。

---

## 第 1 步：把代码放到 GitHub

### 如果你已经装过 Git

在 `uni-speak` 文件夹里执行：

```bash
git init
git add .
git commit -m "uni-speak"
git branch -M main
git remote add origin https://github.com/你的用户名/uni-speak.git
git push -u origin main
```

（先在 github.com 上建一个叫 `uni-speak` 的空仓库，不要勾选任何初始化文件。）

### 如果不会用命令行

1. 打开 <https://github.com/new>
2. `Repository name` 填 `uni-speak`，选 **Public**，点 **Create repository**
3. 新页面里点 **uploading an existing file**
4. 把 `uni-speak` 文件夹里的**所有东西**拖进去
   - 包括：`server`、`src`、`public`、`index.html`、`package.json`、`package-lock.json`、`vite.config.ts`、`tsconfig.json`、`render.yaml`、`Dockerfile`
   - **不要**拖 `node_modules`（没有也没关系）、`data`
5. 点 **Commit changes**

> 拖文件夹时如果浏览器不让拖，就先打包成 zip 拖上去，GitHub 会自动解压。

---

## 第 2 步：让 Render 部署

1. 打开 <https://render.com>，点 **Get Started** → **GitHub** 登录（不用填信用卡）
2. 第一次会问要授权哪些仓库，选 **Only select repositories** → 勾上 `uni-speak` → Install
3. 右上角 **New +** → **Blueprint**
4. 选 `uni-speak` 仓库 → **Connect**
5. 它会读到仓库里的 `render.yaml`，直接点 **Apply**
6. 等 3～5 分钟，日志出现 `开口练 running at http://...` 就成功了

页面顶部会给你一个地址，长这样：

```
https://uni-speak-xxxx.onrender.com
```

这个地址就是最终成果，**发给任何人都能打开**。

---

## 第 3 步：验一下

1. 打开地址 → 注册一个账号 → 选个场景 → 练完一轮
2. 关掉浏览器，重新打开地址 → 登录 → 记录还在 ✅
3. 换个手机再登录同一个账号 → 记录还在 ✅

---

## 三个必须知道的事

### 1. 免费实例会「睡着」

15 分钟没人访问，Render 会把它暂停。下一个人打开要等 **30～50 秒**才醒。（免费版**不会过期**，只是休眠。）

**比赛演示前 2 分钟先自己打开一次**，把它叫醒，评委点开就是秒开。

### 2. 免费实例重启会清空数据库

免费版没有持久磁盘，**重新部署或实例重启会清掉 `data/` 里的 SQLite 文件**。也就是说：账号和记录会没。

比赛当天够用（只要不重新部署）。要长期保留，两个办法：

- **给实例加一块磁盘**（Render 付费实例才支持，最便宜约 $7/月）：
  Dashboard → 该服务 → Disks → Add Disk → Mount Path 填 `/opt/render/project/src/data`，然后重新部署。
  注意：`render.yaml` 里已经写了 `DATA_DIR=/opt/render/project/src/data`，加磁盘时路径必须一致。
- 或者换 Postgres（Render / Neon / Supabase 都有免费额度）。要的话告诉我，我改代码。

### 3. 国内访问速度

`onrender.com` 在国内时快时慢。演示前用手机流量和校园网各试一次；实在不行就录一段操作视频备用。

---

## 备选方案

### 你有服务器（VPS）

```bash
npm install && npm run build
PORT=8080 DATA_DIR=/var/lib/uni-speak npm start
```

前面套 Nginx 反代到 8080，配好 HTTPS 证书。**必须是 HTTPS**，否则浏览器不给麦克风。

### 用 Docker

```bash
docker build -t uni-speak .
docker run -d -p 8080:8080 -v $(pwd)/data:/data uni-speak
```

### 其他平台

Railway / Fly.io / Koyeb 都能跑，配置照抄：

- Build：`npm ci && npm run build`
- Start：`npm start`
- 环境变量：`NODE_VERSION=24`、`DATA_DIR=<你的持久目录>`
- 一定要挂持久卷，否则数据同样会丢

---

## 出问题怎么办

| 现象 | 原因 | 处理 |
|---|---|---|
| 打不开，显示 502 | 还在构建 / 已休眠 | 等 1 分钟，或刷新叫醒 |
| 页面白屏 | 前端没构建 | Render 日志里看 `vite build` 有没有失败 |
| 注册时报「连不上服务器」 | 后端没起来 | 看日志有没有 `node:sqlite` 报错 → Node 版本太低，确认 `NODE_VERSION=24` |
| 重启后要重新注册 | 免费磁盘被清 | 见上面「第 2 条」 |
