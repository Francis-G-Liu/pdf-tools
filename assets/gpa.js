// 绩点 / 加权平均分计算 — 纯本地，无上传
// 绩点换算口径（各校不同，页面内已注明）:
//  - 标准 4.0 分段: 90-100=4.0, 85-89=3.7, 82-84=3.3, 78-81=3.0, 75-77=2.7,
//    72-74=2.3, 68-71=2.0, 64-67=1.5, 60-63=1.0, <60=0
//  - 5 分制: 分数>=60 时 绩点 = 分数/10 - 5, 否则 0

export function scoreToGpa4(score) {
  if (!Number.isFinite(score)) return 0;
  if (score >= 90) return 4.0;
  if (score >= 85) return 3.7;
  if (score >= 82) return 3.3;
  if (score >= 78) return 3.0;
  if (score >= 75) return 2.7;
  if (score >= 72) return 2.3;
  if (score >= 68) return 2.0;
  if (score >= 64) return 1.5;
  if (score >= 60) return 1.0;
  return 0;
}

export function scoreToGpa5(score) {
  if (!Number.isFinite(score) || score < 60) return 0;
  return Math.min(5, score / 10 - 5);
}

// courses: [{name, score, credit}] — 只统计 score 与 credit 都有效的行
export function computeResults(courses) {
  let credits = 0, weightedScore = 0, weighted4 = 0, weighted5 = 0, counted = 0;
  for (const c of courses) {
    const s = Number(c.score), cr = Number(c.credit);
    if (!Number.isFinite(s) || !Number.isFinite(cr) || cr <= 0 || s < 0 || s > 100) continue;
    credits += cr;
    weightedScore += s * cr;
    weighted4 += scoreToGpa4(s) * cr;
    weighted5 += scoreToGpa5(s) * cr;
    counted++;
  }
  if (credits === 0) return { counted: 0, credits: 0, avg: null, gpa4: null, gpa5: null };
  return {
    counted,
    credits,
    avg: weightedScore / credits,
    gpa4: weighted4 / credits,
    gpa5: weighted5 / credits,
  };
}

// 目标反推: 已修 doneCredits 学分、当前加权平均 currentAvg,
// 还剩 leftCredits 学分, 想达到 targetAvg, 剩余课程需平均 needed 分
export function neededAverage(doneCredits, currentAvg, leftCredits, targetAvg) {
  const d = Number(doneCredits), a = Number(currentAvg), l = Number(leftCredits), t = Number(targetAvg);
  if (![d, a, l, t].every(Number.isFinite) || d < 0 || l <= 0) return null;
  const needed = (t * (d + l) - a * d) / l;
  return needed;
}

export function verdictFor(needed) {
  if (needed === null) return '';
  if (needed > 100) return 'impossible';
  if (needed <= 60) return 'easy';
  if (needed <= 85) return 'doable';
  return 'hard';
}

const SAMPLE = [
  { name: '高等数学', score: 88, credit: 5 },
  { name: '大学英语', score: 92, credit: 3 },
  { name: '思想道德与法治', score: 85, credit: 3 },
  { name: '信息技术基础', score: 95, credit: 2 },
  { name: '体育', score: 90, credit: 1 },
];

// 天津海运职业学院软件26-1班本学期课程名（据第15周课表与任课记录）；学分各校口径不一，故留空待填
const CLASS_COURSES = [
  '高等数学1', '思想道德与法治', '职场通用英语1', '网页设计与制作',
  '船舶网络技术', '信息技术基础', '人工智能', '形势与政策1',
  '新时代大学生心理健康1', '大学生心理健康教育', '礼仪教育1', '军事理论', '体育1',
].map((name) => ({ name, score: '', credit: '' }));

const LS_KEY = 'gpa-courses-v1';

function init() {
  const tbody = document.getElementById('gpa-rows');
  const els = {
    avg: document.getElementById('r-avg'),
    gpa4: document.getElementById('r-gpa4'),
    gpa5: document.getElementById('r-gpa5'),
    credits: document.getElementById('r-credits'),
    status: document.getElementById('gpa-status'),
    tDone: document.getElementById('t-done'),
    tAvg: document.getElementById('t-avg'),
    tLeft: document.getElementById('t-left'),
    tTarget: document.getElementById('t-target'),
    tOut: document.getElementById('t-out'),
  };

  function rowEl(c = { name: '', score: '', credit: '' }) {
    const tr = document.createElement('tr');
    tr.innerHTML =
      '<td><input type="text" class="c-name" placeholder="课程名（可空）"></td>' +
      '<td><input type="number" class="c-score" min="0" max="100" step="0.5" placeholder="0-100"></td>' +
      '<td><input type="number" class="c-credit" min="0" step="0.5" placeholder="学分"></td>' +
      '<td class="c-gpa4">—</td>' +
      '<td><button type="button" class="del" title="删除这一行">✕</button></td>';
    tr.querySelector('.c-name').value = c.name ?? '';
    tr.querySelector('.c-score').value = c.score ?? '';
    tr.querySelector('.c-credit').value = c.credit ?? '';
    tr.querySelector('.del').addEventListener('click', () => { tr.remove(); recalc(); });
    tr.addEventListener('input', recalc);
    return tr;
  }

  function readCourses() {
    return [...tbody.querySelectorAll('tr')].map((tr) => ({
      name: tr.querySelector('.c-name').value.trim(),
      score: tr.querySelector('.c-score').value,
      credit: tr.querySelector('.c-credit').value,
      _tr: tr,
    }));
  }

  function recalc() {
    const courses = readCourses();
    for (const c of courses) {
      const s = Number(c.score);
      c._tr.querySelector('.c-gpa4').textContent =
        c.score !== '' && Number.isFinite(s) && s >= 0 && s <= 100 ? scoreToGpa4(s).toFixed(1) : '—';
    }
    const r = computeResults(courses);
    els.avg.textContent = r.avg === null ? '—' : r.avg.toFixed(2);
    els.gpa4.textContent = r.gpa4 === null ? '—' : r.gpa4.toFixed(3);
    els.gpa5.textContent = r.gpa5 === null ? '—' : r.gpa5.toFixed(3);
    els.credits.textContent = r.counted ? `${r.counted} 门 · 共 ${r.credits} 学分` : '填入分数和学分后自动计算';
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(courses.map(({ name, score, credit }) => ({ name, score, credit }))));
    } catch { /* 隐私模式下忽略 */ }
    if (r.avg !== null) {
      els.tDone.value = r.credits;
      els.tAvg.value = r.avg.toFixed(2);
    }
    targetCalc();
  }

  function targetCalc() {
    const needed = neededAverage(els.tDone.value, els.tAvg.value, els.tLeft.value, els.tTarget.value);
    if (needed === null) { els.tOut.textContent = '填入剩余学分和目标平均分后，这里会算出剩余课程需要的平均分。'; return; }
    const v = verdictFor(needed);
    const msg = {
      impossible: `需要平均 ${needed.toFixed(1)} 分 —— 超过 100，靠剩余学分追不回来了，把目标调低一点试试。`,
      easy: `需要平均 ${needed.toFixed(1)} 分 —— 稳住不挂科就能达到。`,
      doable: `需要平均 ${needed.toFixed(1)} 分 —— 认真复习完全够得着。`,
      hard: `需要平均 ${needed.toFixed(1)} 分 —— 得冲高分了，重点科目优先保。`,
    }[v];
    els.tOut.textContent = msg;
  }

  for (const id of ['t-done', 't-avg', 't-left', 't-target']) {
    document.getElementById(id).addEventListener('input', targetCalc);
  }

  document.getElementById('gpa-add').addEventListener('click', () => {
    tbody.appendChild(rowEl());
    tbody.lastChild.querySelector('.c-name').focus();
  });
  document.getElementById('gpa-sample').addEventListener('click', () => {
    tbody.innerHTML = '';
    SAMPLE.forEach((c) => tbody.appendChild(rowEl(c)));
    recalc();
  });
  document.getElementById('gpa-class').addEventListener('click', () => {
    tbody.innerHTML = '';
    CLASS_COURSES.forEach((c) => tbody.appendChild(rowEl(c)));
    recalc();
    els.status.textContent = '已预填软件26-1班本学期课程名，填上每科分数和学分即可（学分以教务系统为准，可增删行）。';
    els.status.className = 'status ok';
  });
  document.getElementById('gpa-clear').addEventListener('click', () => {
    tbody.innerHTML = '';
    for (let i = 0; i < 5; i++) tbody.appendChild(rowEl());
    try { localStorage.removeItem(LS_KEY); } catch { /* ignore */ }
    recalc();
  });
  document.getElementById('gpa-copy').addEventListener('click', async () => {
    const courses = readCourses().filter((c) => c.score !== '' && c.credit !== '');
    const r = computeResults(courses);
    if (r.avg === null) { els.status.textContent = '还没有可复制的结果，先填分数和学分。'; els.status.className = 'status err'; return; }
    const lines = courses.map((c) => `${c.name || '课程'}：${c.score} 分 × ${c.credit} 学分`);
    lines.push(`加权平均分：${r.avg.toFixed(2)}（共 ${r.credits} 学分）`);
    lines.push(`绩点（4.0 分段制）：${r.gpa4.toFixed(3)} · 绩点（5 分制）：${r.gpa5.toFixed(3)}`);
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      els.status.textContent = '结果已复制，可以粘贴到备忘录或发给同学。';
      els.status.className = 'status ok';
    } catch {
      els.status.textContent = '复制失败，请手动选中结果复制。';
      els.status.className = 'status err';
    }
  });

  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); } catch { saved = null; }
  if (Array.isArray(saved) && saved.length) saved.forEach((c) => tbody.appendChild(rowEl(c)));
  else for (let i = 0; i < 5; i++) tbody.appendChild(rowEl());
  recalc();
}

if (typeof document !== 'undefined') init();
