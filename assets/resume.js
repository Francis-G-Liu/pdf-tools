// 简历 ATS 评分引擎 — 纯本地计算，不上传任何文本。
// scoreResume(resumeText, jdText) 返回 { total, dims, matchedKeywords, missingKeywords, fixes }
// 评分口径（满分 100）：关键词匹配 35 / 量化成果 20 / 结构完整 20 / 动词与具体性 15 / 篇幅可读性 10
// 无 JD 时关键词维度改为「技能词密度」20 分，其余维度按比例放大到 100。

const SKILL_DICT = [
  "数据分析", "数据处理", "数据可视化", "数据挖掘", "机器学习", "深度学习", "自然语言处理",
  "项目管理", "产品设计", "产品运营", "用户运营", "内容运营", "活动运营", "新媒体运营",
  "沟通协调", "团队协作", "跨部门", "需求分析", "竞品分析", "市场调研", "用户增长",
  "前端开发", "后端开发", "全栈", "移动开发", "小程序", "网站建设", "系统设计", "架构设计",
  "数据库", "接口开发", "性能优化", "自动化测试", "单元测试", "持续集成", "版本控制",
  "客户服务", "销售", "商务拓展", "渠道", "供应链", "采购", "仓储", "物流", "库存管理",
  "财务", "会计", "审计", "税务", "预算", "成本控制", "风险管理", "合规", "法务",
  "人力资源", "招聘", "培训", "绩效", "薪酬", "行政", "文案", "编辑", "翻译", "英语",
  "教学", "培训课程", "直播", "短视频", "剪辑", "摄影", "平面设计", "视觉设计", "排版",
  "办公软件", "文档处理", "报表", "汇报", "演讲", "谈判", "签约", "回款", "售后",
  "质量管理", "流程优化", "标准制定", "安全生产", "设备维护", "故障排查", "技术支持",
  "算法", "模型", "统计", "实验设计", "论文", "专利", "临床", "护理", "药学",
  "施工", "监理", "造价", "制图", "测量", "勘察", "环评", "检测", "化验",
  "电商", "店铺运营", "直播带货", "客服", "选品", "投放", "广告投放", "搜索引擎优化",
  "社群运营", "私域", "转化率", "留存", "复购", "客单价", "gmv", "roi", "kpi", "okr",
  "python", "java", "javascript", "typescript", "c++", "c#", "go", "rust", "php",
  "sql", "mysql", "postgresql", "redis", "mongodb", "linux", "docker", "kubernetes",
  "git", "excel", "ppt", "word", "photoshop", "illustrator", "figma", "sketch",
  "vue", "react", "angular", "node", "spring", "django", "flask", "tensorflow", "pytorch",
  "pandas", "numpy", "tableau", "powerbi", "spss", "matlab", "autocad", "solidworks",
  "html", "css", "api", "restful", "http", "tcp", "ui", "ux", "seo", "sem", "crm", "erp", "sap",
];

const ACTION_VERBS = [
  "主导", "负责", "搭建", "优化", "提升", "降低", "设计", "开发", "推动", "落地", "完成",
  "实现", "改进", "制定", "协调", "分析", "撰写", "运营", "增长", "节省", "自动化", "重构",
  "上线", "交付", "解决", "建立", "引入", "推广", "策划", "组织", "管理", "维护", "处理",
  "编写", "制作", "研究", "调研", "评估", "测试", "部署", "监控", "培训", "指导", "达成",
  "突破", "缩短", "减少", "增加", "扩大", "整合", "升级", "改造", "修复", "排查",
];

const VAGUE_WORDS = ["熟悉", "了解", "参与了", "协助", "负责日常", "日常工作", "相关工作", "各种", "等等", "努力", "认真负责", "吃苦耐劳", "学习能力强", "团队精神"];

const EN_STOP = new Set(["the", "and", "for", "with", "you", "your", "our", "will", "are", "have", "has", "this", "that", "from", "work", "team", "job", "role", "years", "year", "experience", "skills", "ability", "strong", "good", "etc", "including", "required", "requirements", "responsibilities", "qualifications", "preferred", "plus", "using", "use", "used", "new", "all", "any", "who", "can", "not", "but", "per", "day", "days"]);

function norm(s) { return (s || "").toLowerCase(); }

export function extractKeywords(jdText) {
  const jd = norm(jdText);
  const found = new Map();
  for (const term of SKILL_DICT) {
    const t = term.toLowerCase();
    let idx = 0, cnt = 0;
    while ((idx = jd.indexOf(t, idx)) >= 0) { cnt++; idx += t.length; }
    if (cnt > 0) found.set(term, cnt);
  }
  const enTokens = jd.match(/[a-z][a-z0-9+#.]{2,}/g) || [];
  for (const tok of enTokens) {
    const t = tok.replace(/\.+$/, "");
    if (EN_STOP.has(t) || t.length < 3) continue;
    if (!found.has(t)) found.set(t, (found.get(t) || 0) + 1);
    else if (!SKILL_DICT.includes(t)) found.set(t, found.get(t) + 1);
  }
  return [...found.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 40)
    .map(([k]) => k);
}

function countQuantified(text) {
  const re = /\d+(?:\.\d+)?\s*(?:%|％|倍|万|千|元|人|次|天|小时|分钟|秒|个|项|条|页|份|台|套|GB|MB|KB|ms|kg|吨|米|公里)/gi;
  const hits = text.match(re) || [];
  const bareNumbers = text.match(/\d{2,}/g) || [];
  return { hits: hits.length, bare: bareNumbers.length };
}

function structureScore(text) {
  const checks = [
    { label: "联系方式（手机/邮箱）", ok: /1[3-9]\d{9}|[\w.+-]+@[\w-]+\.[\w.]+/.test(text), pts: 4 },
    { label: "教育背景", ok: /教育|毕业|大学|学院|专业|学历|本科|硕士|博士|大专/.test(text), pts: 3 },
    { label: "技能栏", ok: /技能|专长|工具|语言|证书|资格/.test(text), pts: 4 },
    { label: "工作/实习经历", ok: /工作经历|实习|任职|公司|岗位|职位/.test(text), pts: 4 },
    { label: "项目经历", ok: /项目/.test(text), pts: 3 },
    { label: "求职意向/自我评价", ok: /求职|意向|自我评价|个人优势|个人总结/.test(text), pts: 2 },
  ];
  const score = checks.reduce((s, c) => s + (c.ok ? c.pts : 0), 0);
  const missing = checks.filter((c) => !c.ok).map((c) => c.label);
  return { score, max: 20, missing };
}

export function scoreResume(resumeText, jdText) {
  const resume = resumeText || "";
  const resumeNorm = norm(resume);
  const dims = [];
  const fixes = [];
  let matchedKeywords = [], missingKeywords = [];

  // 1. 关键词
  if (jdText && jdText.trim().length >= 30) {
    const kws = extractKeywords(jdText);
    matchedKeywords = kws.filter((k) => resumeNorm.includes(k.toLowerCase()));
    missingKeywords = kws.filter((k) => !resumeNorm.includes(k.toLowerCase()));
    const coverage = kws.length ? matchedKeywords.length / kws.length : 0;
    const score = Math.round(35 * Math.pow(coverage, 0.85));
    dims.push({ key: "keyword", label: "JD 关键词匹配", score, max: 35, note: `JD 提取 ${kws.length} 个关键词，简历命中 ${matchedKeywords.length} 个（覆盖率 ${Math.round(coverage * 100)}%）` });
    if (missingKeywords.length) {
      fixes.push(`把缺失关键词自然写进技能栏或经历描述（不要堆砌）：${missingKeywords.slice(0, 12).join("、")}`);
    }
    if (coverage < 0.4) fixes.push("关键词覆盖率偏低：逐条对照 JD 的「岗位职责/任职要求」，把你做过的事用 JD 的原词表述。");
  } else {
    const hits = SKILL_DICT.filter((t) => resumeNorm.includes(t.toLowerCase()));
    const score = Math.min(20, Math.round(hits.length * 1.6));
    dims.push({ key: "keyword", label: "技能词密度（未提供 JD）", score, max: 20, note: `简历含 ${hits.length} 个可识别技能词；贴上目标岗位 JD 可获得精确的关键词匹配分` });
    matchedKeywords = hits.slice(0, 20);
    if (hits.length < 8) fixes.push("技能词偏少：在技能栏逐项列出工具/技能（如 Excel、Python、数据分析），ATS 靠这些词检索。");
  }

  // 2. 量化成果
  const q = countQuantified(resume);
  const qScore = Math.min(20, Math.round(q.hits * 2.2 + Math.min(6, q.bare * 0.3)));
  dims.push({ key: "quantified", label: "量化成果", score: qScore, max: 20, note: `含 ${q.hits} 处量化表达（数字+单位）` });
  if (qScore < 12) fixes.push("给经历加数字：把「负责数据处理」改成「处理日均 2 万条数据，耗时从 3 小时降到 20 分钟」这类「动作+数字+结果」。");

  // 3. 结构
  const st = structureScore(resume);
  dims.push({ key: "structure", label: "结构完整度", score: st.score, max: 20, note: st.missing.length ? `缺少：${st.missing.join("、")}` : "六大板块齐全" });
  if (st.missing.length) fixes.push(`补齐板块：${st.missing.join("、")}。ATS 按板块解析，缺板块等于丢信息。`);

  // 4. 动词与具体性
  const verbsFound = ACTION_VERBS.filter((v) => resume.includes(v));
  const vagueFound = VAGUE_WORDS.filter((v) => resume.includes(v));
  let vScore = Math.min(15, Math.round(verbsFound.length * 1.1));
  vScore = Math.max(0, vScore - Math.min(5, vagueFound.length));
  dims.push({ key: "verbs", label: "动词与具体性", score: vScore, max: 15, note: `行动动词 ${verbsFound.length} 个${vagueFound.length ? `；空话词 ${vagueFound.length} 个（${vagueFound.slice(0, 5).join("、")}）` : ""}` });
  if (verbsFound.length < 6) fixes.push("每条经历用行动动词开头：主导/搭建/优化/推动/落地，少用「参与了、协助」开头。");
  if (vagueFound.length >= 3) fixes.push(`删掉空话词（${vagueFound.slice(0, 5).join("、")}），换成具体事实：做了什么、规模多大、结果如何。`);

  // 5. 篇幅可读性
  const chars = resume.replace(/\s/g, "").length;
  const bullets = (resume.match(/^\s*[•·\-*]/gm) || []).length;
  let rScore = 0;
  if (chars >= 800 && chars <= 3500) rScore += 6;
  else if (chars >= 450 && chars < 800) rScore += 4;
  else if (chars > 3500 && chars <= 5500) rScore += 4;
  else if (chars > 0) rScore += 2;
  if (bullets >= 5) rScore += 4; else if (bullets >= 2) rScore += 2;
  dims.push({ key: "readability", label: "篇幅与可读性", score: rScore, max: 10, note: `正文约 ${chars} 字，要点条目 ${bullets} 条` });
  if (chars < 450) fixes.push("简历太短：把每段经历写到 3–5 条要点，交代背景、动作、结果。");
  if (chars > 5500) fixes.push("简历偏长：删掉与目标岗位无关的经历，保留最近 3–5 年的重点。");
  if (bullets < 2) fixes.push("用条目（• 开头）拆分经历，一条一件事，方便 ATS 与 HR 扫读。");

  const rawMax = dims.reduce((s, d) => s + d.max, 0);
  const raw = dims.reduce((s, d) => s + d.score, 0);
  const total = Math.round((raw / rawMax) * 100);
  return { total, dims, matchedKeywords, missingKeywords, fixes };
}

// ---- 页面接线（仅浏览器） ----
if (typeof document !== "undefined") {
  const $ = (id) => document.getElementById(id);
  const SAMPLE_RESUME = `张小明
求职意向：数据分析专员
手机：13800000000 邮箱：xiaoming@example.com

教育背景
XX 大学 统计学 本科（2022–2026）

技能
Excel、SQL、Python（pandas）、数据可视化、报表制作

实习经历
某电商公司 数据实习生（2025.06–2025.12）
• 负责日常数据处理，整理销售报表
• 参与了用户行为分析，协助运营同事
• 学习能力强，认真负责

项目经历
校园二手交易数据分析
• 收集 3000 条交易记录，做数据清洗
• 完成分析报告一份`;

  const SAMPLE_JD = `岗位职责：
1. 负责业务数据分析与数据处理，搭建数据可视化报表；
2. 通过数据挖掘发现用户增长机会，推动产品优化；
3. 与产品、运营跨部门协作，输出竞品分析与市场调研报告。
任职要求：
1. 熟练使用 SQL、Python、Excel，熟悉数据可视化工具；
2. 具备数据分析与需求分析能力，沟通协调能力强；
3. 有电商或用户运营经验者优先。`;

  function render(result) {
    const box = $("rs-result");
    box.classList.remove("hidden");
    const grade = result.total >= 80 ? "优秀，可直接投递" : result.total >= 60 ? "合格，补齐短板更稳" : result.total >= 40 ? "偏弱，建议按下方清单改一轮" : "需要大改，先补结构与关键词";
    let html = `<div class="score-head"><div class="score-num">${result.total}<small>/100</small></div><div><b>${grade}</b><div class="score-sub">评分口径：关键词 35 · 量化 20 · 结构 20 · 动词 15 · 篇幅 10</div></div></div>`;
    for (const d of result.dims) {
      const pct = Math.round((d.score / d.max) * 100);
      html += `<div class="dim"><div class="dim-top"><span>${d.label}</span><b>${d.score}/${d.max}</b></div><div class="progress"><i style="width:${pct}%"></i></div><div class="dim-note">${d.note}</div></div>`;
    }
    if (result.matchedKeywords.length) html += `<h3>已命中的关键词</h3><div class="chips">${result.matchedKeywords.map((k) => `<span class="chip ok">${k}</span>`).join("")}</div>`;
    if (result.missingKeywords.length) html += `<h3>JD 里有、简历里缺的关键词</h3><div class="chips">${result.missingKeywords.slice(0, 20).map((k) => `<span class="chip miss">${k}</span>`).join("")}</div>`;
    if (result.fixes.length) html += `<h3>修改清单（按顺序做）</h3><ol class="fixes">${result.fixes.map((f) => `<li>${f}</li>`).join("")}</ol>`;
    html += `<button class="btn ghost" id="rs-copy">复制评分报告</button>`;
    box.innerHTML = html;
    $("rs-copy").addEventListener("click", () => {
      const lines = [`简历 ATS 评分：${result.total}/100`, ...result.dims.map((d) => `- ${d.label}：${d.score}/${d.max}（${d.note}）`)];
      if (result.missingKeywords.length) lines.push(`缺失关键词：${result.missingKeywords.slice(0, 20).join("、")}`);
      if (result.fixes.length) lines.push("修改清单：", ...result.fixes.map((f, i) => `${i + 1}. ${f}`));
      navigator.clipboard.writeText(lines.join("\n")).then(() => { $("rs-copy").textContent = "已复制 ✓"; });
    });
    box.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  document.addEventListener("DOMContentLoaded", () => {
    $("rs-sample").addEventListener("click", () => { $("rs-resume").value = SAMPLE_RESUME; $("rs-jd").value = SAMPLE_JD; });
    $("rs-file").addEventListener("change", (e) => {
      const f = e.target.files[0];
      if (!f) return;
      f.text().then((t) => { $("rs-resume").value = t; });
    });
    $("rs-run").addEventListener("click", () => {
      const r = $("rs-resume").value.trim();
      if (r.length < 50) { $("rs-status").textContent = "先粘贴简历文本（或点「填入示例」看效果）。"; return; }
      $("rs-status").textContent = "";
      render(scoreResume(r, $("rs-jd").value));
    });
  });
}
