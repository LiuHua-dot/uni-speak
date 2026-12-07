# 部署到公网

两条路，按你手上有什么选：

| | 静态版（GitHub Pages） | 服务端版（Render） |
|---|---|---|
| 要信用卡 | ❌ 不用 | ✅ 要（只验 $1，不扣） |
| 账号记录 | 存在**浏览器**里 | 存在**服务器**，跨设备同步 |
| 永久在线 | ✅ 不会睡 | ⚠️ 15 分钟没人访问会休眠 |
| 适合 | 比赛演示、给别人看 | 真当产品用 |

**没有信用卡就走静态版**，仓库里已经有 `docs/` 的构建产物。

---

## 方案一：静态版（GitHub Pages，不用卡）

1. 打开 <https://github.com/LiuHua-dot/uni-speak/settings/pages>
2. **Source** 选 **Deploy from a branch**
3. **Branch** 选 `main`，右边目录选 **`/docs`** → 点 **Save**
4. 等 1～2 分钟，刷新页面，顶部会出现网址：

```
https://liuhua-dot.github.io/uni-speak/
```

永久在线、免费、不用任何服务器。

> 改了代码之后重新生成：`npm run build:static`，再把 `docs/` 提交上去。

**限制**：账号和练习记录存在浏览器里（IndexedDB）。换电脑、换浏览器、清缓存就没有了。要跨设备同步，用方案二。

---

## 方案二：服务端版（Render，要卡）

1. <https://render.com> → Get Started → 用 GitHub 登录
2. 授权时选 **Only select repositories** → 勾 `uni-speak` → Install
3. 右上 **New +** → **Blueprint**（不是 Web Service）
4. 选 `uni-speak` → Connect → **Apply**
5. 等 3～5 分钟，日志出现 `[uni-speak] listening on ...` 就成了

**三个注意**：

- 免费实例 15 分钟没人访问会休眠，下次打开要等 30～50 秒。**演示前 2 分钟先点一次**叫醒。
- 免费实例**没有持久磁盘**，重新部署会清空数据库。比赛当天不重新部署就没事。
- 要长期保留：Dashboard → 服务 → Disks → Add Disk，Mount Path 填 `/opt/render/project/src/data`。

---

## 出问题怎么办

| 现象 | 原因 | 处理 |
|---|---|---|
| Pages 打开 404 | 分支/目录没选对 | 确认是 `main` + `/docs` |
| Pages 打开白屏 | 构建产物没提交 | `npm run build:static` 后提交 `docs/` |
| Render 502 | 还在构建 / 已休眠 | 等 1 分钟或刷新叫醒 |
| 注册报「连不上服务器」 | 后端没起来 | 看日志有没有 `node:sqlite` 报错 |
| 重启后要重新注册 | 免费盘被清 | 见 Render 第三条 |
