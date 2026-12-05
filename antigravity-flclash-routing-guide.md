# Antigravity 线路分析与 FlClash 非全局分流配置指南

## 一、核心结论

要让 **Google Antigravity** 在 **不开启全局代理（Global）** 的前提下稳定工作，同时不影响国内网站直连速度，需要同时满足两个条件：

1. **流量接管（入口层）**：开启 FlClash 的 **TUN（虚拟网卡）**，把不读取 Windows 系统代理的底层进程流量抓进 FlClash 内核（若因 VPN/虚拟机冲突不能开 TUN，改用下文「方案 B」）。
2. **精准分流（决策层）**：FlClash 出站模式切换为 **规则（Rule）**，并通过 **JS 脚本覆写** 将 Antigravity 进程与核心 Google 域名统一路由至**支持地区（非香港）的独立策略组**，同时补齐防污染 DNS、清理脏规则并放行本地回环直连。

> 配套脚本文件：
> - **双端融合版（推荐，Windows + Android `FlClash v0.9.5`）**：[flclash-perfect-antigravity.js](./flclash-perfect-antigravity.js)（基于 `Perfect-Rules` 精简重构，仅 5 核心组 + 8 地区组：Google 全家桶统一线路、Codex/Claude 走 `AI专线`、日常首选 `新加坡`、全内联零外链依赖）
> - **简洁基础版（仅保留原订阅分组）**：[flclash-antigravity-override.js](./flclash-antigravity-override.js)

---

## 二、问题根因分析

### 1. Antigravity 的网络线路特性

| 维度 | 具体表现 | 引发的问题 |
| :--- | :--- | :--- |
| **底层进程不读系统代理** | 桌面外壳（Electron，`Antigravity.exe`）会读 Windows 系统代理，但负责模型与核心调度的 Go 后端进程（本机实测为 `language_server.exe`，部分版本为 `language_server_windows_x64.exe`）默认**忽略 Windows WinINet 系统代理**，只识别 `HTTP_PROXY`/`HTTPS_PROXY` 环境变量或底层虚拟网卡。 | 只开「系统代理 + 规则模式」时，前端界面正常，后端进程直连 Google 超时断连。 |
| **多域名与 gRPC 长连接** | 依赖 `daily-cloudcode-pa.googleapis.com`、`cloudcode-pa.googleapis.com`、`generativelanguage.googleapis.com`、`antigravity.google`、`accounts.google.com`、`*.gvt1.com`、`open-vsx.org`、`*.run.app`。 | 常规订阅规则往往遗漏部分后端或扩展域名，或把它们拆到不同策略组。 |
| **本地回环依赖** | 前端、CLI、`language_server.exe` 与本地 MCP Server 之间通过 `127.0.0.1` / `localhost` 通信。 | 若本地回环流量被代理劫持，会导致通信死循环或崩溃。 |
| **双重地区与出口一致性校验** | Google 同时校验 **Google 账号关联地区** 与 **实时出口 IP**；香港/大陆 IP 及高风控机房 IP 易触发 `403` / `UNSUPPORTED_LOCATION` / Error 1008。 | 若浏览器 OAuth 登录（`accounts.google.com`）与客户端请求（`*.googleapis.com`）走不同地区节点，或落入香港节点，会直接拒连。 |
| **DNS 污染风险** | 仅用国内 DNS 解析 `*.googleapis.com` 时易返回污染 IP 或异常解析结果。 | 规则模式下出现握手失败或莫名超时。 |

### 2. 本机实测排查到的具体配置问题

在排查原环境（`FlClash 0.8.93` → 已升级至 `v0.9.5`）时，定位到 4 个叠加根因：

1. **订阅 DNS 残缺且未开启覆写**：`overrideDns` 为关闭状态，实际运行的是订阅自带的 `redir-host` + 仅国内 DoH（`doh.pub` / `223.6.6.6`）+ `fallback: null`，无境外防污染解析。
2. **订阅自带损坏脏规则**：原订阅规则中混入了 `DOMAIN-SUFFIX,.com,Ghelper`、`DOMAIN-SUFFIX,S,Ghelper` 等异常规则，且位于 `GEOIP,CN,DIRECT` 之前，把几乎所有 `.com` 国内域名截走代理；同时缺少 `GEOSITE,cn,DIRECT`。
3. **未做专用出口隔离**：订阅自带不含香港的 `AI专用` 组（25 个美/日/新/欧节点，含 `美国ISP`），但 Antigravity 进程与域名未定向至独立组。
4. **旧全局自定义规则抢先截流**：全局自定义规则中存在 `DOMAIN-KEYWORD,googleapis,Ghelper`，排在脚本规则之前；一旦 `Ghelper` 切至香港节点，就会把 `*.googleapis.com` 误送到香港。

---

## 三、原理解释：TUN 的作用与「规则模式」的区别

很多时候误以为「开启 TUN = 开启全局代理」，实际两者属于完全独立的两层：

| 层级 | 配置项 | 负责的事情 |
| :--- | :--- | :--- |
| **第 1 层：流量入口**<br>（流量怎么进 FlClash） | **系统代理** | 在 Windows 注册表写入 HTTP 代理地址，仅对主动读取系统代理的程序（浏览器、Electron 前端）生效。 |
| | **TUN（虚拟网卡）** | 在系统网络层创建虚拟网卡，**强制接管整机所有进程流量**（含不读系统代理的 `language_server.exe`、终端 CLI），并使 `PROCESS-NAME` 进程分流规则真正生效。 |
| **第 2 层：分流决策**<br>（进 FlClash 后怎么走） | **全局（Global）** | 不走分流规则，所有流量无脑发往同一个境外节点，国内网站也绕路。 |
| | **规则（Rule）** | 逐条匹配分流规则：**本地回环、局域网与国内网站（`GEOSITE,cn` / `GEOIP,CN`）直接走 `DIRECT` 直连**，仅 Antigravity 与境外站点走对应代理组。 |

**总结**：
- **「全局模式」可以且必须关闭**（切为 **规则模式**），否则分流脚本不生效。
- **方案 A 下「TUN」不要关闭**；「规则模式 + 开启 TUN」既能接管 `language_server.exe`，又能让国内流量继续直连。

---

## 四、解决方案 A：规则模式 + TUN + 脚本覆写（推荐）

提供两套基于 QuickJS 的 `main(config)` 覆写脚本，按需任选其一（**推荐双端融合版**）：

### 方案 A1：Windows + Android `FlClash v0.9.5` 双端通用融合版（推荐）

脚本路径：[flclash-perfect-antigravity.js](./flclash-perfect-antigravity.js)（参考 `n0de-sudo/Perfect-Rules/Clash/FlClash.js` 架构并针对本机 39 节点与 Android `v0.9.5` APK 深度改造）。

#### 1. 相对原版 `Perfect-Rules` 的核心改造（双端避坑）

| 改造项 | 原版风险 | 双端融合版处理 |
| :--- | :--- | :--- |
| **移除 `config["tun"]` 与锁定字段** | 原版硬写 `tun`（`gvisor` + `auto-detect-interface: false`）及 `mode`/`allow-lan`，在 Android 上会破坏 `VpnService` 导致断网，在 Windows 上也易引发切网卡断流。 | 脚本不写 `tun`、`mode`、`mixed-port`、`allow-lan`，完全交由 Windows / Android 客户端 UI 原生接管。 |
| **Android 非特权 DNS 端口与网段** | 原版 `dns.listen: "0.0.0.0:53"` 在非 Root Android 触发权限报错；`172.19.0.1/16` 易撞公司内网。 | 改为 `dns.listen: "0.0.0.0:1053"` 与标准 `fake-ip-range: "198.18.0.1/16"`，并补全小米/华为/vivo/Android 联网检测与 QQ/微信 `fake-ip-filter`。 |
| **全内联规则，零外链 CDN 依赖** | 原版 12 个远程 `rule-providers` 中 10 个仅含 1 行 `GEOSITE`，手机弱网拉取 jsDelivr 易失败；且原版 `telegram.yaml` 漏了 `GEOIP,telegram`。 | 删除 `rule-providers`，49 条规则全部本地内联（复用 FlClash 内置 `GEOSITE.dat`/`GEOIP.dat`），补全 `GEOIP,telegram,Telegram,no-resolve` 与 `GEOSITE,github`。 |
| **修复订阅节点归类与去除冗余组** | 原版韩国正则漏匹配简繁混写的 **`🇰🇷韩國`**，且会冗余保留 `Ghelper`/`🌐 全球智能`/`🇭🇰 香港智能`。 | 补充 `/韩國/i` 正则，39 个节点精准归入 8 个 `lazy: true` 地区测速组（手机端省电）：`新加坡`(4)、`香港`(8)、`日本`(3)、`台湾`(1)、`美国`(16)、`韩国`(1)、`英国`(1)、`其他地区`(5)。 |
| **按业务重排默认首选地区（防 403）** | 原版所有业务组默认首位全是 `香港`，导入即导致 AI / Antigravity / TikTok 报错，且 12 个业务组偏碎。 | 精简为 **5 个核心功能组**（Google 全家桶统一走 `Google`、Codex/Claude 及海外 AI 独走 `AI专线`、Apple/Microsoft/Steam 合并为 `直连服务`）；Windows `.exe` 的 `PROCESS-NAME` 规则在 Android 上自动跳过、零报错。 |

#### 2. 策略组结构与默认出口（共 13 组：5 核心组 + 8 地区组）

| 策略组 | 默认首位 | 策略说明 |
| :--- | :--- | :--- |
| **`一键代理`** | **`新加坡`** | 承接日常境外、GitHub、Telegram（含 `GEOIP,telegram`）、TikTok、流媒体、查 IP 与兜底流量。 |
| **`Google`** | **`美国ISP`** | **Google 全家桶统一线路**（Antigravity 进程与域名 + Gemini + AI Studio + Google + YouTube），**排除香港**，支持单选非香港节点，杜绝跨区 403。 |
| **`AI专线`** | **`美国ISP`** | **Codex / OpenAI / ChatGPT + Claude / Anthropic + 其余海外 AI**（含 `codex.exe` / `claude.exe` 与 `GEOSITE,category-ai-!cn`），**排除香港**，支持单选非香港节点。 |
| **`直连服务`** | **`国内直连`** | 合并 Apple / Microsoft / Steam，默认高速直连不耗代理流量，需要时可一键切至新加坡。 |
| **`国内直连`** | `DIRECT` | 承接 `GEOSITE,private`、`GEOIP,private`、`GEOSITE,cn`、`GEOIP,cn`。 |

#### 3. 双端（Windows + Android `FlClash v0.9.5`）启用步骤

1. **导入脚本**：在 Windows 与 Android 的 FlClash 中进入 **「工具」→「脚本」**，新建脚本（如 `flclash-perfect-antigravity`），粘贴 [flclash-perfect-antigravity.js](./flclash-perfect-antigravity.js) 保存。
2. **绑定到订阅**：进入 **「配置」** → 打开当前订阅的 **「覆写 / 扩展」**，将类型切换为 **「脚本」**，选择 `flclash-perfect-antigravity` 并保存。
3. **客户端 UI 设置**：
   - **Windows 端**：出站模式设为 **「规则（Rule）」**，保持 **TUN（虚拟网卡）** 开启；确认已删除旧全局规则 `DOMAIN-KEYWORD,googleapis,Ghelper`（已核实清理）。
   - **Android 端（`v0.9.5` APK）**：出站模式设为 **「规则（Rule）」**，直接打开首页主开关启动 VPN；建议保持设置里的「覆写 DNS」关闭，让脚本内防污染 DNS 直接生效。

---

### 方案 A2：简洁基础版（保留原订阅分组结构）

如果你只想最小改动原订阅（仅新增 `Antigravity` 组，保留原有的 `Ghelper` / `AI专用` 等分组），可继续使用 [flclash-antigravity-override.js](./flclash-antigravity-override.js)：
- 新建 `Antigravity` 组（首位 `AI专用`，次位 `美国ISP`），前置 Antigravity 进程与域名规则；
- 自动清洗订阅里的 `.com` 等损坏脏规则，并在 `GEOIP,CN,DIRECT` 前补充 `GEOSITE,cn,DIRECT`；
- 注入 `fake-ip` 防污染 DNS。

---

## 五、备选方案 B：不开 TUN 模式（适合与公司 VPN / 虚拟机冲突时）

如果后续因企业 VPN 或虚拟机网卡冲突**必须关闭 TUN**，可保持 FlClash 为 **「规则（Rule）+ 系统代理」**（保留上述覆写脚本的域名与 DNS 规则），再任选以下一种方式把 `language_server.exe` 流量导入 FlClash 的混合端口（当前本机端口为 `7890`）：

### 方式 1：Windows 环境变量（免装第三方软件）

在系统环境变量中新增并**完全重启 Antigravity**：

```text
HTTP_PROXY=http://127.0.0.1:7890
HTTPS_PROXY=http://127.0.0.1:7890
NO_PROXY=localhost,127.0.0.1,::1
```

### 方式 2：Proxifier 定向代理

1. 添加本地代理服务器 `127.0.0.1:7890`（SOCKS5 或 HTTP）。
2. **置顶规则 1（必须最前）**：Target hosts 填 `localhost; 127.0.0.1`，Action 选 `Direct`。
3. **规则 2**：Applications 填 `Antigravity.exe; language_server.exe; language_server_windows_x64.exe; agy.exe`，Action 选上述本地代理。

---

## 六、验收标准与排障清单

### 1. 生效验收

- **基础配置核验**：
  - `mode: rule`、`tun.enable: true`、`find-process-mode: always`
  - `dns.enhanced-mode: fake-ip`、`dns.fake-ip-range: 198.18.0.1/16`、`dns.fallback: [tls://8.8.4.4, tls://1.1.1.1]`
  - 规则列表中不存在旧全局规则 `DOMAIN-KEYWORD,googleapis,Ghelper` 和脏规则 `DOMAIN-SUFFIX,.com,...`
- **双端融合版（方案 A1）额外核验项**：
  - 策略组共 **13 组**（`一键代理`、`Google`、`AI专线`、`直连服务`、`国内直连` + 8 地区组），`韩国` 组包含 `🇰🇷韩國`；
  - 规则共 **59 条**（全内联，`rule-providers` 为空），前置 `AND,((NETWORK,UDP),(DST-PORT,443)),REJECT` 消除 HTTP 节点 QUIC `0B 超时`，`dns.respect-rules: true`，`sniffer.enable: true`（仅 HTTP/TLS），`ntp.server: ntp.aliyun.com`。
- **实时请求验证**：在 FlClash **「请求 / 连接」** 面板中确认：
  - `daily-cloudcode-pa.googleapis.com` / `gemini.google.com` / `youtube.com` 统一命中 **`Google`** 策略组并走 **`美国ISP`**（或其它非香港节点）；
  - `api.openai.com` / `chatgpt.com` / `api.anthropic.com` / `claude.ai` 统一命中 **`AI专线`** 策略组并走 **`美国ISP`**；
  - 访问国内站点（如百度、知乎）命中 `GEOSITE,cn` / `GEOIP,CN` 走 **`国内直连` / `DIRECT`**；
  - 访问 GitHub / Telegram / 其他境外站点默认走 **`一键代理`（`新加坡`）**。

### 2. 常见报错排障

- **遇到 `403` / `UNSUPPORTED_LOCATION` / Error 1008**：
  1. 在 FlClash 代理页把 `Antigravity` 组手动固定为干净的美/日/新/台节点（优先选 **`美国ISP`**，避开香港与被风控的机房 IP）。
  2. 确认浏览器 OAuth 登录时的 `accounts.google.com` 与客户端 `*.googleapis.com` 均命中 `Antigravity` 组。
  3. 检查 Google 账号关联地区（https://policies.google.com/terms）是否在支持地区范围内。
- **请求面板出现大量 Chrome `0B` 红色「超时」（如 `lh3.google.com` / `fonts.gstatic.com`）**：
  - 原因：订阅中大量节点为纯 `http` / 未开 UDP 的 `socks5`，而 Chrome 默认发起 UDP 443（QUIC / HTTP3）请求撞上不支持 UDP 的节点必然超时。
  - 已在脚本顶部通过 `AND,((NETWORK,UDP),(DST-PORT,443)),REJECT` 根治（让浏览器 0ms 降级走 TCP 443），并在 `Google` / `AI专线` 单节点列表中将支持 UDP 的 `hysteria2`/`tuic`/`vless` 节点自动排在普通 `http` 节点之前。
- **Android 手机切换脚本后无法联网排查**：
  1. 确认 FlClash 设置中「覆写 DNS」关闭（避免覆盖脚本里的 `1053` 端口配置）。
  2. 若个别国产 ROM 在 Wi-Fi 下提示“无互联网”，确认 `fake-ip-filter` 未被覆盖，并可尝试重开一次 VPN 开关刷新路由表。
- **升级版本回滚备份**：从旧版升级至 `FlClash v0.9.5` 前建议先备份 `%APPDATA%\com.follow\clash` 下的核心配置文件（如 `database.sqlite`、`shared_preferences.json`、`profiles\`），稳定运行后可按需清理。
