// FlClash (Mihomo / QuickJS) 精简双端通用覆写脚本 — Windows + Android (FlClash v0.9.5)
// 基于 Perfect-Rules 架构精简重构，适配本机 39 节点订阅、Google/Antigravity 统一线路与 Codex/Claude AI专线
//
// 核心策略组（总计仅 5 个功能组 + 8 个按需地区测速组 = 13 组，手机/电脑一屏清晰）：
// 1. 一键代理  -> 默认 "新加坡"（承接日常境外、GitHub、Telegram、TikTok、流媒体、查IP）
// 2. Google    -> 默认 "美国ISP"，排除香港（统一 Antigravity + Gemini + Google + YouTube，杜绝跨区 403）
// 3. AI专线    -> 默认 "美国ISP"，排除香港（专注 Codex / OpenAI / ChatGPT + Claude / Anthropic + 其余海外 AI）
// 4. 直连服务  -> 默认 "国内直连"（合并 Apple + Microsoft + Steam，下载不耗流量，需要时可一键切代理）
// 5. 国内直连  -> DIRECT（私网、局域网与国内网站）
//
// 双端零冲突设计：不覆写 tun / mode / mixed-port / allow-lan；DNS 使用 0.0.0.0:1053 与 198.18.0.1/16；规则全内联零外链依赖
// 手机版为 Paseo 单独添加 Tailscale 路由，电脑继续使用原版脚本。

function main(config) {
  // ================================================================
  // 1. 通用跨平台核心参数（不锁死 mode / tun / mixed-port / allow-lan）
  // ================================================================
  config["unified-delay"] = true;
  config["tcp-concurrent"] = true;
  config["ipv6"] = false;
  config["find-process-mode"] = "always";
  config["keep-alive-interval"] = 30;
  config["keep-alive-idle"] = 60;
  config["disable-keep-alive"] = false;

  config["profile"] = {
    "store-selected": true,
    "store-fake-ip": true,
  };

  // ================================================================
  // 2. 防污染 DNS（兼顾 Windows 与非 Root Android v0.9.5）
  // ================================================================
  config["dns"] = {
    enable: true,
    listen: "0.0.0.0:1053",
    "prefer-h3": false,
    ipv6: false,
    "use-hosts": true,
    "use-system-hosts": true,
    "respect-rules": true,
    "enhanced-mode": "fake-ip",
    "fake-ip-range": "198.18.0.1/16",
    "fake-ip-filter": [
      // 本地与局域网
      "+.lan",
      "+.local",
      "+.localhost",
      "+.home.arpa",
      "localhost",
      // NTP 时间同步
      "ntp.aliyun.com",
      "+.ntp.org.cn",
      "time.*.com",
      "time.*.gov",
      "time.*.edu.cn",
      "time.*.apple.com",
      "pool.ntp.org",
      // WebRTC / 音视频通话 STUN 穿透
      "+.stun.*.*",
      "+.stun.*.*.*",
      "+.stun.*.*.*.*",
      // Windows / Apple / Android / 国产 ROM 联网检测（防手机 Wi-Fi 感叹号）
      "+.push.apple.com",
      "mesu.apple.com",
      "swscan.apple.com",
      "captive.apple.com",
      "connectivitycheck.gstatic.com",
      "connectivitycheck.android.com",
      "connect.rom.miui.com",
      "wifi.vivo.com.cn",
      "connectivitycheck.platform.hicloud.com",
      "www.msftconnecttest.com",
      "www.msftncsi.com",
      "dns.msftncsi.com",
      // 国内客户端登录兼容
      "localhost.ptlogin2.qq.com",
      "localhost.sec.qq.com",
      "+.weixin.qq.com",
    ],
    "default-nameserver": ["223.5.5.5", "119.29.29.29"],
    nameserver: [
      "https://dns.alidns.com/dns-query",
      "https://doh.pub/dns-query",
    ],
    "proxy-server-nameserver": [
      "https://dns.alidns.com/dns-query",
      "https://doh.pub/dns-query",
    ],
    "direct-nameserver": [
      "https://dns.alidns.com/dns-query",
      "https://doh.pub/dns-query",
    ],
    "nameserver-policy": {
      "geosite:cn": [
        "https://dns.alidns.com/dns-query",
        "https://doh.pub/dns-query",
      ],
      "geosite:private": [
        "https://dns.alidns.com/dns-query",
        "https://doh.pub/dns-query",
      ],
      // Google / Antigravity / Codex / Claude 核心域名强制走境外 DoT 防污染
      "+.antigravity.google": ["tls://8.8.4.4", "tls://1.1.1.1"],
      "+.googleapis.com": ["tls://8.8.4.4", "tls://1.1.1.1"],
      "+.google.com": ["tls://8.8.4.4", "tls://1.1.1.1"],
      "+.openai.com": ["tls://8.8.4.4", "tls://1.1.1.1"],
      "+.chatgpt.com": ["tls://8.8.4.4", "tls://1.1.1.1"],
      "+.anthropic.com": ["tls://8.8.4.4", "tls://1.1.1.1"],
      "+.claude.ai": ["tls://8.8.4.4", "tls://1.1.1.1"],
      "+.claude.com": ["tls://8.8.4.4", "tls://1.1.1.1"],
      "geolocation-!cn": ["tls://8.8.4.4", "tls://1.1.1.1"],
    },
    fallback: ["tls://8.8.4.4", "tls://1.1.1.1"],
    "fallback-filter": {
      geoip: true,
      "geoip-code": "CN",
      geosite: ["gfw"],
      ipcidr: ["240.0.0.0/4"],
      domain: [
        "+.antigravity.google",
        "+.googleapis.com",
        "+.google.com",
        "+.googlevideo.com",
        "+.gvt1.com",
        "+.open-vsx.org",
        "+.youtube.com",
        "+.github.com",
        "+.openai.com",
        "+.chatgpt.com",
        "+.anthropic.com",
        "+.claude.ai",
        "+.claude.com",
      ],
    },
  };

  // ================================================================
  // 3. 协议嗅探与 NTP（不覆盖 config["tun"]）
  // ================================================================
  config["sniffer"] = {
    enable: true,
    "parse-pure-ip": true,
    "force-dns-mapping": true,
    "override-destination": true,
    sniff: {
      HTTP: { ports: [80, "8080-8880"] },
      TLS: { ports: [443, 8443] },
    },
    "skip-domain": [
      "+.push.apple.com",
      "+.mijia.cloud",
      "dlg.io.mi.com",
      "+.oray.com",
      "+.orayimg.com",
    ],
  };

  config["ntp"] = {
    enable: true,
    "write-to-system": false,
    server: "ntp.aliyun.com",
    port: 123,
    interval: 30,
  };

  // 移除远程 rule-providers（规则全部本地内联，双端秒开零外链风险）
  delete config["rule-providers"];

  // ================================================================
  // 4. 提取订阅节点与动态地区分组（修复 "🇰🇷韩國" 简繁混写）
  // ================================================================
  const paseoTailscaleName = "Paseo-Tailscale";
  const originalProxies = Array.isArray(config["proxies"])
    ? config["proxies"].filter((proxy) => proxy?.name !== paseoTailscaleName)
    : [];
  const allProxyNames = originalProxies
    .filter((p) => p && p.name)
    .map((p) => String(p.name));

  const iconBaseURL =
    "https://cdn.jsdelivr.net/gh/n0de-sudo/Perfect-Rules@main/Clash/icons/";
  const groupIcons = {
    一键代理: "Proxy.png",
    Google: "Google.png",
    AI专线: "AI.png",
    直连服务: "Microsoft.png",
    国内直连: "China.png",
    新加坡: "Singapore.png",
    香港: "Hong_Kong.png",
    日本: "Japan.png",
    台湾: "Taiwan.png",
    韩国: "Korea.png",
    美国: "United_States.png",
    加拿大: "Other.png",
    英国: "Other.png",
    其他地区: "Other.png",
  };
  const getIcon = (name) =>
    groupIcons[name] ? iconBaseURL + groupIcons[name] : undefined;

  const regionPatterns = {
    香港: [/香港/i, /\bHK\b/i, /HKG/i, /Hong\s*Kong/i],
    台湾: [/台湾/i, /台灣/i, /\bTW\b/i, /TPE/i, /Taiwan/i, /Taipei/i],
    日本: [/日本/i, /\bJP\b/i, /NRT/i, /HND/i, /KIX/i, /Japan/i, /Tokyo/i, /Osaka/i],
    新加坡: [/新加坡/i, /狮城/i, /\bSG\b/i, /SIN/i, /Singapore/i],
    韩国: [/韩国/i, /韓國/i, /韩國/i, /韓囯/i, /\bKR\b/i, /ICN/i, /Korea/i, /Seoul/i],
    美国: [
      /美国/i,
      /美國/i,
      /\bUS\b/i,
      /\bUSA\b/i,
      /LAX/i,
      /SFO/i,
      /JFK/i,
      /SJC/i,
      /United\s*States/i,
      /America/i,
      /Los\s*Angeles/i,
      /San\s*Jose/i,
      /西雅图/i,
      /洛杉矶/i,
      /硅谷/i,
      /圣何塞/i,
    ],
    加拿大: [/加拿大/i, /Canada/i, /Toronto/i, /Vancouver/i],
    英国: [/英国/i, /英國/i, /\bUK\b/i, /United\s*Kingdom/i, /England/i, /London/i],
  };

  function detectRegion(name) {
    for (const region in regionPatterns) {
      if (!Object.prototype.hasOwnProperty.call(regionPatterns, region)) {
        continue;
      }
      const list = regionPatterns[region];
      for (let i = 0; i < list.length; i++) {
        if (list[i].test(name)) return region;
      }
    }
    return "其他地区";
  }

  // 地区顺序：以新加坡为日常首选
  const regionOrder = [
    "新加坡",
    "香港",
    "日本",
    "台湾",
    "美国",
    "韩国",
    "加拿大",
    "英国",
    "其他地区",
  ];

  const regionNodes = {};
  regionOrder.forEach((r) => {
    regionNodes[r] = [];
  });
  allProxyNames.forEach((name) => {
    const region = detectRegion(name);
    regionNodes[region].push(name);
  });

  // 生成地区 url-test 组（lazy: true 减少手机端后台耗电）
  const regionGroups = [];
  regionOrder.forEach((region) => {
    const nodes = regionNodes[region];
    if (!nodes || nodes.length === 0) return;
    const g = {
      name: region,
      type: "url-test",
      proxies: nodes,
      url: "https://www.gstatic.com/generate_204",
      interval: 600,
      timeout: 5000,
      tolerance: 50,
      lazy: true,
      "max-failed-times": 3,
      "expected-status": 204,
    };
    const icon = getIcon(region);
    if (icon) g.icon = icon;
    regionGroups.push(g);
  });

  const availableRegions = regionGroups.map((g) => g.name);
  const ispNodes = allProxyNames.filter((n) => /ISP/i.test(n));
  const nonHkRegions = availableRegions.filter((r) => r !== "香港");

  // 识别原生支持 UDP 的现代协议节点（hysteria2 / vless / tuic 或显式 udp: true），便于在单节点列表中靠前选择
  const isUdpCapable = (p) => {
    if (!p) return false;
    const t = String(p.type || "").toLowerCase();
    return (
      p.udp === true ||
      t === "hysteria2" ||
      t === "hysteria" ||
      t === "tuic" ||
      t === "vless" ||
      t === "wireguard"
    );
  };
  const nonHkUdpNodes = originalProxies
    .filter((p) => p && p.name && detectRegion(String(p.name)) !== "香港" && isUdpCapable(p))
    .map((p) => String(p.name));
  const nonHkOtherNodes = allProxyNames.filter(
    (n) => detectRegion(n) !== "香港" && !nonHkUdpNodes.includes(n)
  );
  const nonHkNodes = [...nonHkUdpNodes, ...nonHkOtherNodes];

  const validTargets = new Set([
    ...availableRegions,
    ...allProxyNames,
    "国内直连",
    "DIRECT",
  ]);
  function pickList(preferred, fallbackList) {
    const out = [];
    const add = (x) => {
      if (x && validTargets.has(x) && !out.includes(x)) out.push(x);
    };
    (preferred || []).forEach(add);
    (fallbackList || []).forEach(add);
    return out.length > 0 ? out : ["DIRECT"];
  }

  function makeSelectGroup(name, proxies) {
    const g = { name, type: "select", proxies };
    const icon = getIcon(name);
    if (icon) g.icon = icon;
    return g;
  }

  // ================================================================
  // 5. 构建精简 5 大核心策略组（总计 13 组，清爽无冗余）
  // ================================================================
  const dailyRegionOrder = pickList(
    ["新加坡", "香港", "日本", "台湾", "美国", "韩国", "英国", "其他地区"],
    availableRegions
  );
  // Google 与 AI专线：优先美国ISP与非香港支持地区，且支持手动锁定单个非香港节点防风控
  const cleanRegionAndNodes = pickList(
    [...ispNodes, "美国", "新加坡", "日本", "台湾", "英国", "韩国", "其他地区"],
    nonHkNodes
  );

  const mainSelector = makeSelectGroup(
    "一键代理",
    pickList(dailyRegionOrder, ["国内直连"])
  );
  const googleGroup = makeSelectGroup("Google", cleanRegionAndNodes);
  const aiGroup = makeSelectGroup("AI专线", cleanRegionAndNodes);
  const directServiceGroup = makeSelectGroup(
    "直连服务",
    pickList(["国内直连"], dailyRegionOrder)
  );
  const domesticDirectGroup = makeSelectGroup("国内直连", ["DIRECT"]);

  config["proxy-groups"] = [
    mainSelector,
    googleGroup,
    aiGroup,
    directServiceGroup,
    ...regionGroups,
    domesticDirectGroup,
  ];

  // ================================================================
  // 6. 全内联分流规则（Google 系在 AI专线 之前，确保 Google/Antigravity/Gemini 统一出口）
  // ================================================================
  config["proxies"] = [
    ...originalProxies,
    {
      name: paseoTailscaleName,
      type: "tailscale",
      hostname: "flclash-android",
      "state-dir": "tailscale-paseo",
      "accept-routes": false,
    },
  ];

  config["rules"] = [
    // Paseo 的端口优先匹配，避免被后面的 100.64.0.0/10 直连规则接管。
    `AND,((NETWORK,TCP),(DST-PORT,6767),(IP-CIDR,100.79.105.44/32,no-resolve)),${paseoTailscaleName}`,
    "DOMAIN,relay.paseo.sh,DIRECT",

    // 1) 本地回环、局域网与国内 NTP 强制直连（防止前端、language_server 与本地 MCP 死循环）
    "DOMAIN,localhost,DIRECT",
    "DOMAIN,ntp.aliyun.com,DIRECT",
    "DOMAIN-SUFFIX,lan,DIRECT",
    "DOMAIN-SUFFIX,local,DIRECT",
    "DOMAIN-SUFFIX,localhost,DIRECT",
    "IP-CIDR,127.0.0.0/8,DIRECT,no-resolve",
    "IP-CIDR,10.0.0.0/8,DIRECT,no-resolve",
    "IP-CIDR,100.64.0.0/10,DIRECT,no-resolve",
    "IP-CIDR,169.254.0.0/16,DIRECT,no-resolve",
    "IP-CIDR,172.16.0.0/12,DIRECT,no-resolve",
    "IP-CIDR,192.168.0.0/16,DIRECT,no-resolve",

    // 1.5) 立即拒绝 UDP 443（QUIC / HTTP3），让浏览器 0ms 无缝降级走 TCP 443（HTTP/2）
    // 彻底解决 HTTP 代理节点不支持 UDP 导致的 0B 超时刷屏与首屏等待
    "AND,((NETWORK,UDP),(DST-PORT,443)),REJECT",

    // 2) Google 全家桶统一线路（Antigravity + Gemini + Google + YouTube，绝不跨区分裂）
    "PROCESS-NAME,Antigravity.exe,Google",
    "PROCESS-NAME,language_server.exe,Google",
    "PROCESS-NAME,language_server_windows_x64.exe,Google",
    "PROCESS-NAME,agy.exe,Google",
    "DOMAIN-SUFFIX,antigravity.google,Google",
    "DOMAIN-SUFFIX,gemini.google.com,Google",
    "DOMAIN-SUFFIX,aistudio.google.com,Google",
    "DOMAIN-SUFFIX,cloudcode-pa.googleapis.com,Google",
    "DOMAIN-SUFFIX,daily-cloudcode-pa.googleapis.com,Google",
    "DOMAIN-SUFFIX,generativelanguage.googleapis.com,Google",
    "DOMAIN-SUFFIX,googleapis.com,Google",
    "DOMAIN-SUFFIX,accounts.google.com,Google",
    "DOMAIN-SUFFIX,gstatic.com,Google",
    "DOMAIN-SUFFIX,googleusercontent.com,Google",
    "DOMAIN-SUFFIX,gvt1.com,Google",
    "DOMAIN-SUFFIX,open-vsx.org,Google",
    "DOMAIN-SUFFIX,run.app,Google",
    "GEOSITE,youtube,Google",
    "GEOSITE,google,Google",

    // 3) AI专线（Codex / OpenAI / ChatGPT + Claude / Anthropic + 其余海外 AI）
    "PROCESS-NAME,codex.exe,AI专线",
    "PROCESS-NAME,claude.exe,AI专线",
    "DOMAIN-SUFFIX,openai.com,AI专线",
    "DOMAIN-SUFFIX,chatgpt.com,AI专线",
    "DOMAIN-SUFFIX,oaistatic.com,AI专线",
    "DOMAIN-SUFFIX,oaiusercontent.com,AI专线",
    "DOMAIN-SUFFIX,ai.com,AI专线",
    "DOMAIN-SUFFIX,sora.com,AI专线",
    "DOMAIN-SUFFIX,anthropic.com,AI专线",
    "DOMAIN-SUFFIX,claude.ai,AI专线",
    "DOMAIN-SUFFIX,claude.com,AI专线",
    "DOMAIN-SUFFIX,claudeusercontent.com,AI专线",
    "DOMAIN-SUFFIX,clau.de,AI专线",
    "GEOSITE,category-ai-!cn,AI专线",

    // 4) Telegram 直连 IP 补充（解决手机端 Telegram 一直“正在连接”问题，走一键代理首选新加坡）
    "GEOSITE,telegram,一键代理",
    "GEOIP,telegram,一键代理,no-resolve",

    // 5) GitHub 与常用境外开发服务（走一键代理首选新加坡）
    "GEOSITE,github,一键代理",
    "DOMAIN-SUFFIX,github.com,一键代理",
    "DOMAIN-SUFFIX,githubusercontent.com,一键代理",
    "DOMAIN-SUFFIX,githubassets.com,一键代理",

    // 6) Apple / Microsoft / Steam（默认国内直连，下载高速不耗代理流量）
    "GEOSITE,apple,直连服务",
    "GEOSITE,microsoft,直连服务",
    "GEOSITE,steam,直连服务",

    // 7) 私网与国内直连
    "GEOSITE,private,国内直连",
    "GEOIP,private,国内直连,no-resolve",
    "GEOSITE,cn,国内直连",
    "GEOIP,cn,国内直连,no-resolve",

    // 8) 兜底规则（含 TikTok / Netflix / Spotify / 查 IP 等，默认走新加坡）
    "MATCH,一键代理",
  ];

  return config;
}
