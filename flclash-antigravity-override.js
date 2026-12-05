// FlClash (Mihomo / QuickJS) 覆写脚本 — 适配本机 Antigravity 方案 A（规则模式 + TUN）
// 作用：
// 1. 新增独立的 "Antigravity" 策略组（默认走订阅自带的 "AI专用"，可随时手动固定到 "美国ISP" 等非香港节点）
// 2. 按本机实测进程名与核心域名精准分流，确保 OAuth 登录与后端通信走同一支持地区出口
// 3. 放行本地回环与私网直连，防止前端与 language_server / MCP 通信异常
// 4. 自动清洗当前订阅中损坏的脏规则（如 DOMAIN-SUFFIX,.com,Ghelper），并补齐国内域名直连
// 5. 兜底启用防污染 DNS（fake-ip + 国外 DoT fallback），防止 googleapis.com 解析异常

function main(config) {
  const TARGET_GROUP = "Antigravity";
  const allGroups = config["proxy-groups"] || [];
  const allProxies = (config.proxies || []).map((p) => p.name);

  // 1. 构建独立的 Antigravity 策略组（排除香港，优先提供 AI专用 与 美国ISP）
  const aiGroup = allGroups.find((g) => g.name === "AI专用");
  const candidateNodes = [];
  const pushUnique = (name) => {
    if (name && !candidateNodes.includes(name)) candidateNodes.push(name);
  };

  if (aiGroup) {
    pushUnique("AI专用");
  }
  // 优先置顶 ISP 节点（抗 Google 风控能力更强）
  allProxies.filter((n) => /ISP/i.test(n)).forEach(pushUnique);

  if (aiGroup && Array.isArray(aiGroup.proxies)) {
    aiGroup.proxies.forEach(pushUnique);
  } else {
    // 兜底：若订阅分组改名，自动挑选不含香港/港的节点
    allProxies.filter((n) => !/香港|港|HK/i.test(n)).forEach(pushUnique);
  }

  if (candidateNodes.length === 0) {
    pushUnique("Ghelper");
  }

  // 避免重复添加同名分组
  config["proxy-groups"] = [
    {
      name: TARGET_GROUP,
      type: "select",
      proxies: candidateNodes,
    },
    ...allGroups.filter((g) => g.name !== TARGET_GROUP),
  ];

  // 2. 清洗当前订阅中损坏的规则片段（否则 .com 会抢先截流所有国内 .com 域名）
  const brokenPatterns = [
    /^DOMAIN-SUFFIX,\.com,/i,
    /^DOMAIN-SUFFIX,\.azure,/i,
    /^DOMAIN-SUFFIX,\.webpubsub,/i,
    /^DOMAIN-SUFFIX,chatgpt-async-webps-prod-,/i,
    /^DOMAIN-SUFFIX,(S|-|d),/i,
  ];
  const cleanedRules = (config.rules || []).filter(
    (rule) => !brokenPatterns.some((re) => re.test(rule.trim()))
  );

  // 确保在兜底 MATCH 之前具备 GEOSITE,cn,DIRECT（本机已存在 GEOSITE.dat）
  const hasGeositeCn = cleanedRules.some((r) =>
    /^GEOSITE,cn,DIRECT/i.test(r.trim())
  );
  if (!hasGeositeCn) {
    const geoipCnIdx = cleanedRules.findIndex((r) =>
      /^GEOIP,CN,DIRECT/i.test(r.trim())
    );
    const matchIdx = cleanedRules.findIndex((r) =>
      /^MATCH,/i.test(r.trim())
    );
    const insertAt =
      geoipCnIdx >= 0 ? geoipCnIdx : matchIdx >= 0 ? matchIdx : cleanedRules.length;
    cleanedRules.splice(insertAt, 0, "GEOSITE,cn,DIRECT");
  }

  // 3. 前置插入 Antigravity 精准分流与回环直连规则
  const prependRules = [
    // 本地回环与局域网直连（防止前端、language_server 与本地 MCP 死循环）
    "IP-CIDR,127.0.0.0/8,DIRECT,no-resolve",
    "DOMAIN,localhost,DIRECT",
    "GEOIP,PRIVATE,DIRECT,no-resolve",

    // 本机实测 Antigravity 进程（需保持 TUN 开启与 find-process-mode: always）
    `PROCESS-NAME,Antigravity.exe,${TARGET_GROUP}`,
    `PROCESS-NAME,language_server.exe,${TARGET_GROUP}`,
    `PROCESS-NAME,language_server_windows_x64.exe,${TARGET_GROUP}`,
    `PROCESS-NAME,agy.exe,${TARGET_GROUP}`,

    // Antigravity 核心后端、更新分发、插件市场与 Google OAuth 登录同出口
    `DOMAIN-SUFFIX,antigravity.google,${TARGET_GROUP}`,
    `DOMAIN-SUFFIX,cloudcode-pa.googleapis.com,${TARGET_GROUP}`,
    `DOMAIN-SUFFIX,daily-cloudcode-pa.googleapis.com,${TARGET_GROUP}`,
    `DOMAIN-SUFFIX,generativelanguage.googleapis.com,${TARGET_GROUP}`,
    `DOMAIN-SUFFIX,googleapis.com,${TARGET_GROUP}`,
    `DOMAIN-SUFFIX,accounts.google.com,${TARGET_GROUP}`,
    `DOMAIN-SUFFIX,gvt1.com,${TARGET_GROUP}`,
    `DOMAIN-SUFFIX,open-vsx.org,${TARGET_GROUP}`,
    `DOMAIN-SUFFIX,run.app,${TARGET_GROUP}`,
  ];

  config.rules = [...prependRules, ...cleanedRules];

  // 4. 补全防污染 DNS（修复原订阅仅国内 DNS 且无 fallback 的问题）
  config["find-process-mode"] = "always";
  config.dns = {
    enable: true,
    "prefer-h3": false,
    ipv6: false,
    "use-hosts": true,
    "use-system-hosts": true,
    "enhanced-mode": "fake-ip",
    "fake-ip-range": "198.18.0.1/16",
    "fake-ip-filter": [
      "*.lan",
      "*.local",
      "localhost",
      "localhost.ptlogin2.qq.com",
      "dns.msftnsci.com",
      "www.msftnsci.com",
      "www.msftconnecttest.com",
    ],
    "default-nameserver": ["223.5.5.5", "119.29.29.29"],
    nameserver: ["https://doh.pub/dns-query", "https://dns.alidns.com/dns-query"],
    "proxy-server-nameserver": ["https://doh.pub/dns-query"],
    "nameserver-policy": {
      "geosite:cn": ["https://doh.pub/dns-query", "https://dns.alidns.com/dns-query"],
      "+.googleapis.com": ["tls://8.8.4.4", "tls://1.1.1.1"],
      "+.google.com": ["tls://8.8.4.4", "tls://1.1.1.1"],
      "+.antigravity.google": ["tls://8.8.4.4", "tls://1.1.1.1"],
    },
    fallback: ["tls://8.8.4.4", "tls://1.1.1.1"],
    "fallback-filter": {
      geoip: true,
      "geoip-code": "CN",
      geosite: ["gfw"],
      ipcidr: ["240.0.0.0/4"],
      domain: [
        "+.google.com",
        "+.googleapis.com",
        "+.antigravity.google",
        "+.gvt1.com",
        "+.open-vsx.org",
      ],
    },
  };

  return config;
}
