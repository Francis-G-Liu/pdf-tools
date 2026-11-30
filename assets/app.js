/* 纯本地 PDF 工具站 — 所有处理均在浏览器内完成，不上传任何文件 */
import * as pdfjsLib from './vendor/pdf.min.mjs';
pdfjsLib.GlobalWorkerOptions.workerSrc = './assets/vendor/pdf.worker.min.mjs';
const { PDFDocument } = window.PDFLib;

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const fmt = n => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(2) + ' MB';
const readBuf = f => f.arrayBuffer();
const download = (blob, name) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
const setStatus = (el, msg, cls = '') => { el.textContent = msg; el.className = 'status ' + cls; };
const stem = n => n.replace(/\.pdf$/i, '');

/* ---------- tabs ---------- */
$$('.tabs button').forEach(b => b.addEventListener('click', () => {
  $$('.tabs button').forEach(x => x.classList.remove('active'));
  b.classList.add('active');
  $$('.tool').forEach(t => t.classList.add('hidden'));
  $('#tool-' + b.dataset.tool).classList.remove('hidden');
}));

/* ---------- generic dropzone ---------- */
function wireDrop(zoneId, inputId, onFiles) {
  const zone = $(zoneId), input = $(inputId);
  zone.addEventListener('click', () => input.click());
  zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('over'));
  zone.addEventListener('drop', e => { e.preventDefault(); zone.classList.remove('over'); onFiles([...e.dataTransfer.files]); });
  input.addEventListener('change', () => { onFiles([...input.files]); input.value = ''; });
}

/* ================= 合并 ================= */
const mergeFiles = [];
function renderMergeList() {
  const ul = $('#merge-list'); ul.innerHTML = '';
  mergeFiles.forEach((f, i) => {
    const li = document.createElement('li');
    li.draggable = true;
    li.innerHTML = `<span class="name">${i + 1}. ${f.name}</span><span class="sz">${fmt(f.size)}</span>`;
    const up = document.createElement('button'); up.textContent = '↑';
    up.onclick = () => { if (i > 0) { [mergeFiles[i - 1], mergeFiles[i]] = [mergeFiles[i], mergeFiles[i - 1]]; renderMergeList(); } };
    const dn = document.createElement('button'); dn.textContent = '↓';
    dn.onclick = () => { if (i < mergeFiles.length - 1) { [mergeFiles[i + 1], mergeFiles[i]] = [mergeFiles[i], mergeFiles[i + 1]]; renderMergeList(); } };
    const rm = document.createElement('button'); rm.textContent = '✕';
    rm.onclick = () => { mergeFiles.splice(i, 1); renderMergeList(); };
    li.append(up, dn, rm);
    li.addEventListener('dragstart', e => e.dataTransfer.setData('text/plain', i));
    li.addEventListener('dragover', e => e.preventDefault());
    li.addEventListener('drop', e => { e.preventDefault(); const from = +e.dataTransfer.getData('text/plain'); const [m] = mergeFiles.splice(from, 1); mergeFiles.splice(i, 0, m); renderMergeList(); });
    ul.appendChild(li);
  });
  $('#merge-total').textContent = mergeFiles.length ? `共 ${mergeFiles.length} 个文件，合计 ${fmt(mergeFiles.reduce((a, f) => a + f.size, 0))}` : '';
  $('#merge-run').disabled = mergeFiles.length < 2;
}
wireDrop('#merge-drop', '#merge-input', fs => { fs.filter(f => /\.pdf$/i.test(f.name)).forEach(f => mergeFiles.push(f)); renderMergeList(); });
$('#merge-run').addEventListener('click', async () => {
  const st = $('#merge-status'); setStatus(st, '正在合并…');
  try {
    const out = await PDFDocument.create();
    let totalPages = 0;
    for (const f of mergeFiles) {
      const src = await PDFDocument.load(await readBuf(f));
      const pages = await out.copyPages(src, src.getPageIndices());
      pages.forEach(p => out.addPage(p)); totalPages += pages.length;
    }
    const bytes = await out.save();
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const totalIn = mergeFiles.reduce((a, f) => a + f.size, 0);
    $('#merge-result').innerHTML = `<div class="sizes"><span>合并前合计：<b>${fmt(totalIn)}</b></span><span>合并后：<b>${fmt(blob.size)}</b></span><span>共 <b>${totalPages}</b> 页</span></div>
      <button class="btn green" id="merge-dl">下载合并后的 PDF</button>`;
    $('#merge-dl').onclick = () => download(blob, 'merged.pdf');
    setStatus(st, '合并完成 ✓', 'ok');
  } catch (e) { setStatus(st, '合并失败：' + e.message, 'err'); }
});

/* ================= 拆分 ================= */
let splitFile = null, splitPageCount = 0;
wireDrop('#split-drop', '#split-input', async fs => {
  const f = fs.find(x => /\.pdf$/i.test(x.name)); if (!f) return;
  splitFile = f;
  const pdf = await pdfjsLib.getDocument({ data: await readBuf(f) }).promise;
  splitPageCount = pdf.numPages;
  $('#split-info').textContent = `${f.name} · ${splitPageCount} 页 · ${fmt(f.size)}`;
  $('#split-run').disabled = false;
});
function parseRanges(str, max) {
  const out = [];
  for (const part of str.split(',')) {
    const p = part.trim(); if (!p) continue;
    const m = p.match(/^(\d+)\s*-\s*(\d+)$/);
    if (m) { const a = +m[1], b = +m[2]; if (a < 1 || b > max || a > b) throw new Error(`范围 ${p} 超出 1–${max} 页`); out.push([a, b]); }
    else if (/^\d+$/.test(p)) { const n = +p; if (n < 1 || n > max) throw new Error(`页码 ${p} 超出 1–${max} 页`); out.push([n, n]); }
    else throw new Error(`无法识别的范围：${p}`);
  }
  if (!out.length) throw new Error('请先填写页码范围');
  return out;
}
$('#split-run').addEventListener('click', async () => {
  const st = $('#split-status');
  try {
    const ranges = parseRanges($('#split-ranges').value, splitPageCount);
    setStatus(st, '正在拆分…');
    const src = await PDFDocument.load(await readBuf(splitFile));
    const outs = [];
    for (const [a, b] of ranges) {
      const doc = await PDFDocument.create();
      const idx = []; for (let i = a - 1; i <= b - 1; i++) idx.push(i);
      (await doc.copyPages(src, idx)).forEach(p => doc.addPage(p));
      outs.push({ name: `${stem(splitFile.name)}_p${a}-${b}.pdf`, bytes: await doc.save() });
    }
    const box = $('#split-result');
    box.innerHTML = `<div class="sizes"><span>原文件：<b>${fmt(splitFile.size)}</b>（${splitPageCount} 页）</span><span>拆出 <b>${outs.length}</b> 个文件</span></div>`;
    if (outs.length > 1) {
      const zb = document.createElement('button'); zb.className = 'btn ghost'; zb.textContent = '全部打包下载（ZIP）';
      zb.onclick = async () => { const zip = new JSZip(); outs.forEach(o => zip.file(o.name, o.bytes)); download(await zip.generateAsync({ type: 'blob' }), stem(splitFile.name) + '_split.zip'); };
      box.appendChild(zb); box.appendChild(document.createTextNode(' '));
    }
    outs.forEach(o => {
      const b = document.createElement('button'); b.className = 'btn green'; b.style.margin = '4px 6px 4px 0';
      b.textContent = `下载 ${o.name}（${fmt(o.bytes.length)}）`;
      b.onclick = () => download(new Blob([o.bytes], { type: 'application/pdf' }), o.name);
      box.appendChild(b);
    });
    setStatus(st, '拆分完成 ✓', 'ok');
  } catch (e) { setStatus(st, '拆分失败：' + e.message, 'err'); }
});

/* ================= 压缩 ================= */
let compressFile = null;
wireDrop('#compress-drop', '#compress-input', fs => {
  const f = fs.find(x => /\.pdf$/i.test(x.name)); if (!f) return;
  compressFile = f;
  $('#compress-info').textContent = `${f.name} · 原大小 ${fmt(f.size)}`;
  $('#compress-run').disabled = false;
});
async function rasterizePdf(data, scale, quality) {
  const pdf = await pdfjsLib.getDocument({ data }).promise;
  const out = await PDFDocument.create();
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const vp = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(vp.width); canvas.height = Math.round(vp.height);
    await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
    const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', quality));
    const img = await out.embedJpg(await blob.arrayBuffer());
    const p = out.addPage([vp.width, vp.height]);
    p.drawImage(img, { x: 0, y: 0, width: vp.width, height: vp.height });
  }
  return out.save();
}
$('#compress-run').addEventListener('click', async () => {
  const st = $('#compress-status'), bar = $('#compress-bar');
  const targetMB = parseFloat($('#compress-target').value);
  const target = targetMB * 1024 * 1024;
  const orig = await readBuf(compressFile);
  setStatus(st, '正在压缩（先尝试无损重排，再逐档降低画质）…');
  try {
    // 方案 A：pdf-lib 无损重排（去元数据、对象流压缩），文本型 PDF 常有奇效
    const plain = await PDFDocument.create();
    const srcDoc = await PDFDocument.load(orig);
    (await plain.copyPages(srcDoc, srcDoc.getPageIndices())).forEach(p => plain.addPage(p));
    let best = await plain.save({ useObjectStreams: true });
    let bestLabel = '无损重排';
    // 方案 B：逐档光栅化，直到达标
    const attempts = [[1.5, .85], [1.25, .75], [1.0, .65], [0.85, .55], [0.7, .45], [0.6, .35], [0.5, .3]];
    for (let k = 0; k < attempts.length; k++) {
      if (best.length <= target) break;
      const [s, q] = attempts[k];
      bar.style.width = Math.round((k + 1) / attempts.length * 100) + '%';
      setStatus(st, `正在尝试画质档 ${k + 1}/${attempts.length}（缩放 ${s}×，JPEG ${Math.round(q * 100)}%）…`);
      const bytes = await rasterizePdf(orig, s, q);
      if (bytes.length < best.length) { best = bytes; bestLabel = `光栅化 ${s}× / JPEG ${Math.round(q * 100)}%`; }
      if (best.length <= target) break;
    }
    bar.style.width = '100%';
    const blob = new Blob([best], { type: 'application/pdf' });
    const ratio = Math.round((1 - blob.size / orig.byteLength) * 100);
    const hit = blob.size <= target;
    $('#compress-result').innerHTML = `<div class="sizes">
      <span>压缩前：<b>${fmt(orig.byteLength)}</b></span>
      <span>压缩后：<b>${fmt(blob.size)}</b></span>
      <span>减小 <b>${ratio > 0 ? ratio + '%' : '0%'}</b></span>
      <span>目标：<b>≤ ${targetMB} MB</b> ${hit ? '✅ 已达标' : '⚠️ 已尽力（此档为最小体积，纯图片型 PDF 压缩空间有限）'}</span></div>
      <div style="font-size:13px;color:var(--muted)">采用方案：${bestLabel}</div>
      <button class="btn green" id="compress-dl" style="margin-top:10px">下载压缩后的 PDF</button>`;
    $('#compress-dl').onclick = () => download(blob, stem(compressFile.name) + '_compressed.pdf');
    setStatus(st, hit ? '压缩完成，已达到目标大小 ✓' : '压缩完成，但未达到目标大小（已是最小体积）', hit ? 'ok' : '');
  } catch (e) { setStatus(st, '压缩失败：' + e.message, 'err'); }
});

/* ================= 转图片 ================= */
let imgFile = null, imgPageCount = 0;
wireDrop('#img-drop', '#img-input', async fs => {
  const f = fs.find(x => /\.pdf$/i.test(x.name)); if (!f) return;
  imgFile = f;
  const pdf = await pdfjsLib.getDocument({ data: await readBuf(f) }).promise;
  imgPageCount = pdf.numPages;
  $('#img-info').textContent = `${f.name} · ${imgPageCount} 页 · ${fmt(f.size)}`;
  $('#img-run').disabled = false;
});
$('#img-run').addEventListener('click', async () => {
  const st = $('#img-status'), bar = $('#img-bar');
  const format = $('#img-format').value; // png | jpeg
  const dpi = parseInt($('#img-dpi').value, 10);
  const scale = dpi / 72;
  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  const ext = format === 'png' ? 'png' : 'jpg';
  try {
    const pdf = await pdfjsLib.getDocument({ data: await readBuf(imgFile) }).promise;
    const zip = new JSZip();
    const box = $('#img-result'); box.innerHTML = '';
    let totalBytes = 0;
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const vp = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(vp.width); canvas.height = Math.round(vp.height);
      await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
      const blob = await new Promise(r => canvas.toBlob(r, mime, .92));
      totalBytes += blob.size;
      const name = `${stem(imgFile.name)}_p${i}.${ext}`;
      zip.file(name, blob);
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
      a.textContent = `${name}（${fmt(blob.size)}）`; a.style.display = 'block';
      box.appendChild(a);
      bar.style.width = Math.round(i / pdf.numPages * 100) + '%';
      setStatus(st, `正在导出第 ${i}/${pdf.numPages} 页…`);
    }
    const zipBtn = document.createElement('button'); zipBtn.className = 'btn green'; zipBtn.style.marginTop = '10px';
    zipBtn.textContent = `全部打包下载 ZIP（共 ${fmt(totalBytes)}）`;
    zipBtn.onclick = async () => download(await zip.generateAsync({ type: 'blob' }), stem(imgFile.name) + '_images.zip');
    box.prepend(zipBtn);
    const sum = document.createElement('div'); sum.className = 'sizes'; sum.style.marginTop = '10px';
    sum.innerHTML = `<span>原 PDF：<b>${fmt(imgFile.size)}</b></span><span>共导出 <b>${pdf.numPages}</b> 张 ${format.toUpperCase()}（${dpi} DPI）</span>`;
    box.prepend(sum);
    setStatus(st, '导出完成 ✓', 'ok');
  } catch (e) { setStatus(st, '导出失败：' + e.message, 'err'); }
});

/* ---------- Pro 占位 ---------- */
$$('[data-pro]').forEach(b => b.addEventListener('click', () => {
  alert('Pro 功能即将上线：批量处理 / OCR 文字识别 / 去水印，¥29.9 一次性买断。\n\n基础功能（合并 / 拆分 / 压缩 / 转图片）永久免费不限次。');
}));
