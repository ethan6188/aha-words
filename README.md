# aha-words

一个本地优先的高频英语词汇学习工具：把 NGSL、NGSL-Spoken、Oxford 3000、Frequency List 四套词表去重汇总，支持按来源筛选、词典信息、间隔重复复习和生活/职场口语训练。

## 本地运行

```bash
npm install
npm run seed
npm run dev
```

打开 http://localhost:5173 。前端是 React + TypeScript + Vite，后端是 Express，数据存储在 `data/aha-words.sqlite`。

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

当前工作区已整理好可提交的源码和词表导入数据。推送前请配置 GitHub 认证：

```bash
gh auth login -h github.com
gh repo create aha-words --private --source=. --remote=origin --push
```
