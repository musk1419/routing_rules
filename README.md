# FlClash Routing Rules (`routing_rules`)

Windows & Android (`FlClash v0.9.5`) 双端通用覆写脚本与分流配置指南，重点解决 Google Antigravity / Gemini 统一出口、Codex / Claude 独立 AI 专线与国内直连分流。

## 远程导入链接（推荐主力脚本）

在 FlClash（Windows / Android）的 **「工具 → 脚本」** 中选择通过 URL 导入：

- **GitHub Raw（更新即时生效）**：
  `https://raw.githubusercontent.com/musk1419/routing_rules/main/flclash-perfect-antigravity.js`
- **jsDelivr CDN（国内拉取更快）**：
  `https://cdn.jsdelivr.net/gh/musk1419/routing_rules@main/flclash-perfect-antigravity.js`

## 文件说明

| 文件 | 说明 |
| :--- | :--- |
| [flclash-perfect-antigravity.js](./flclash-perfect-antigravity.js) | **双端通用精简版（推荐）**：5 核心功能组（`一键代理` / `Google` / `AI专线` / `直连服务` / `国内直连`）+ 动态地区测速组；不写死 `tun`/`mode` 兼容非 Root Android；规则全内联零外链依赖。 |
| [flclash-antigravity-override.js](./flclash-antigravity-override.js) | **简洁基础版**：保留原订阅分组结构，仅前置注入 Antigravity 专属组、规则与防污染 DNS。 |
| [antigravity-flclash-routing-guide.md](./antigravity-flclash-routing-guide.md) | 完整的线路分析、TUN 原理解释、Windows/Android 双端启用步骤与排障清单。 |
