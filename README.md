# aha-words

一个本地优先的高频英语词汇学习工具：把 NGSL、NGSL-Spoken、Oxford 3000、Frequency List 四套词表去重汇总，支持按来源筛选、词典信息、间隔重复复习和生活/职场口语训练。

## 本地运行

```bash
npm install
npm run seed
npm run dev
```

开发模式打开 http://localhost:5180 。前端是 React + TypeScript + Vite，后端是 Express，数据存储在 `data/aha-words.sqlite`。

## 数据来源

- NGSL / NGSL-Spoken：New General Service List Project
- Oxford 3000：Oxford Learner’s Dictionaries 词表（仓库中的公开文本快照仅用于开发导入；生产使用请遵守 Oxford 版权与许可）
- Frequency List：frequencylist.com 的 5,000 spoken American English list
- 音标、定义、发音：首次打开复习卡时从 Dictionary API 获取并缓存到 SQLite；中文含义通过 MyMemory 翻译接口补充

## 学习设计

- 复习调度采用简化的 SM-2 风格间隔重复：忘记、模糊、记得、轻松四档反馈。
- 目标是“每天可完成的节奏”，不因漏打卡而惩罚；下一次复习按卡片到期时间安排。
- 口语页提供生活、会议、澄清、礼貌异议和计划场景短句，适合先朗读、再遮住中文复述。

## GitHub

公开仓库：`ethan6188/aha-words`。代码及纯单词词库 `WORDS.md` 在 `main`，自动学习进度备份在独立的 `codex/learning-progress` 分支。仓库所有者已确认代码、词库和学习进度都可以公开。

## 本地常驻服务与域名

安装用户级 macOS 看门狗（开机启动、崩溃自动重启）：

```bash
cd ~/dev/aha-words
mkdir -p "$HOME/Library/Logs/aha-words"
cp ops/com.aha.ahawords.plist "$HOME/Library/LaunchAgents/"
launchctl bootstrap "gui/$(id -u)" "$HOME/Library/LaunchAgents/com.aha.ahawords.plist"
launchctl kickstart -k "gui/$(id -u)/com.aha.ahawords"
```

配置本机域名（会弹出 macOS 管理员授权窗口，密码只在系统窗口输入）：

```bash
~/dev/aha-words/ops/setup-local-domain.sh
```

配置后访问 `http://ahawords.com/`、`http://www.ahawords.com/`，备用地址为 `http://localhost:3001/`。域名仅在这台 Mac 生效，80 端口代理仅监听本机回环地址。`5173` 保留给其他本地项目。

### 无响应看门狗与每日学习进度备份

现有 `KeepAlive` 看门狗负责异常退出后自动启动；额外的健康检查每 60 秒检查数据接口，连续三次失败才重启，并确认恢复。健康时不重启现有服务。

安装健康检查和备份后台任务（无需管理员权限，不重启主服务）：

```bash
mkdir -p "$HOME/Library/Logs/aha-words"
for name in health backup; do
  cp "ops/com.aha.ahawords.$name.plist" "$HOME/Library/LaunchAgents/"
  launchctl bootstrap "gui/$(id -u)" "$HOME/Library/LaunchAgents/com.aha.ahawords.$name.plist"
done
```

备份每天北京时间 **23:00** 执行；登录时补查漏备份，失败后每小时重试。Mac 睡眠时日历任务会在唤醒后补执行；关机期间无法运行，登录后备份当时最新数据。系统时区应保持 `Asia/Shanghai`。

- 备份内容：单词复习状态、到期时间、熟练度、复习次数、口语完成记录、学习设置。按单词及口语内容标识，不依赖可能变化的数据库 ID。
- 用 SQLite 只读事务读取包含 WAL 的一致快照，不停止服务，也不上传数据库、词典缓存或密钥。
- 快照文件名为 `learning-progress.json`。数据未变化就不创建重复提交；Git 历史保留之前的版本。
- 只向独立备份分支推送，不切换当前分支、不暂存其他文件、不强推；远端拒绝或网络失败会报错并等待重试。
- 每次上传前确认目标仍为已获授权的 `ethan6188/aha-words`；允许向此公开仓库备份学习进度，其他仓库一律拒绝。后台任务使用现有 SSH 认证，不在脚本中保存 token 或私钥。
- 日志在 `~/Library/Logs/aha-words/`，最近成功状态为 `progress-backup-status.json`。

立即手动备份或执行自动化自检：

```bash
node ops/backup-progress.js
node ops/test-ops.js
```

导出远端备份（不会覆盖当前学习数据；恢复前请另存现有数据库）：

```bash
git fetch origin codex/learning-progress
git show FETCH_HEAD:learning-progress.json > /tmp/aha-words-learning-progress.json
```
