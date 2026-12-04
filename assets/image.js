// 图片压缩引擎 — 纯本地处理（Canvas），图片不上传。
// 目标：把照片压到指定大小以内（报名、作业、证件照上传常用），可同时改尺寸与格式。

export function fitSize(w, h, maxDim) {
  if (!maxDim || maxDim <= 0) return { w, h };
  const m = Math.max(w, h);
  if (m <= maxDim) return { w, h };
  const s = maxDim / m;
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) };
}

export function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

export function outputName(name, format) {
  const base = (name || "image").replace(/\.[^.]+$/, "");
  const ext = format === "png" ? "png" : format === "webp" ? "webp" : "jpg";
  return `${base}-compressed.${ext}`;
}

// 在质量区间内二分搜索：encode(quality) -> Promise<{size,...}>。
// 返回 { best, tries }：best 为不超过 targetBytes 的最高质量结果；若最低质量仍超标，
// best 为最低质量结果且 best.over 为 true。
export async function searchQuality(encode, targetBytes, { lo = 0.05, hi = 0.95, maxTries = 8 } = {}) {
  let best = null;
  let tries = 0;
  let low = lo, high = hi;
  while (tries < maxTries) {
    const q = tries === 0 ? hi : (low + high) / 2;
    const r = await encode(q);
    tries++;
    if (r.size <= targetBytes) {
      if (!best || q > best.quality) best = { ...r, quality: q, over: false };
      if (q >= hi) break;
      low = q;
    } else {
      high = q;
      if (!best && q <= lo + 0.001) { best = { ...r, quality: q, over: true }; break; }
    }
    if (high - low < 0.02) break;
  }
  if (!best) {
    const r = await encode(lo);
    tries++;
    best = { ...r, quality: lo, over: r.size > targetBytes };
  }
  return { best, tries };
}

if (typeof document !== "undefined") {
  const $ = (id) => document.getElementById(id);
  let current = null; // { bitmap, name, size, w, h }

  function setStatus(msg, kind = "") {
    const s = $("im-status");
    s.textContent = msg;
    s.className = "status" + (kind ? " " + kind : "");
  }

  async function loadFile(file) {
    if (!file) return;
    if (!/^image\//.test(file.type)) { setStatus("请选择图片文件（JPG / PNG / WebP）。", "err"); return; }
    try {
      const bmp = await createImageBitmap(file);
      current = { bitmap: bmp, name: file.name, size: file.size, w: bmp.width, h: bmp.height };
      $("im-info").textContent = `${file.name} · ${bmp.width}×${bmp.height} · ${formatBytes(file.size)}`;
      const url = URL.createObjectURL(file);
      $("im-preview").innerHTML = `<img src="${url}" alt="原图预览" style="max-width:100%;max-height:260px;border-radius:8px;border:1px solid var(--line)">`;
      $("im-run").disabled = false;
      $("im-result").innerHTML = "";
      setStatus("");
    } catch (e) {
      setStatus("图片读取失败，换一张试试（HEIC 请先转 JPG）。", "err");
    }
  }

  function encodeAt(w, h, format, quality) {
    return new Promise((resolve) => {
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      const ctx = c.getContext("2d");
      if (format === "jpeg") { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h); }
      ctx.drawImage(current.bitmap, 0, 0, w, h);
      const mime = format === "png" ? "image/png" : format === "webp" ? "image/webp" : "image/jpeg";
      c.toBlob((blob) => resolve({ blob, size: blob ? blob.size : Infinity }), mime, quality);
    });
  }

  async function run() {
    if (!current) return;
    const targetKB = Number($("im-target").value);
    const targetBytes = targetKB > 0 ? targetKB * 1024 : Infinity;
    const maxDim = Number($("im-maxdim").value);
    const format = $("im-format").value;
    const btn = $("im-run");
    btn.disabled = true;
    setStatus("正在压缩…");
    try {
      let { w, h } = fitSize(current.w, current.h, maxDim);
      let result;
      if (format === "png" || !isFinite(targetBytes)) {
        const q = format === "png" ? undefined : Number($("im-quality").value);
        const r = await encodeAt(w, h, format, q);
        result = { ...r, quality: q, over: r.size > targetBytes, w, h };
      } else {
        // 先按质量二分；仍超标就逐步缩小尺寸再试
        let scaleSteps = 0;
        while (true) {
          const { best } = await searchQuality((q) => encodeAt(w, h, format, q), targetBytes);
          result = { ...best, w, h };
          if (!best.over || scaleSteps >= 4 || Math.max(w, h) <= 320) break;
          const s = fitSize(w, h, Math.round(Math.max(w, h) * 0.75));
          w = s.w; h = s.h; scaleSteps++;
        }
      }
      const url = URL.createObjectURL(result.blob);
      const saved = current.size > 0 ? Math.max(0, Math.round((1 - result.size / current.size) * 100)) : 0;
      $("im-result").innerHTML = `
        <div class="sizes">
          <span>原图 <b>${formatBytes(current.size)}</b></span>
          <span>压缩后 <b>${formatBytes(result.size)}</b></span>
          <span>省了 <b>${saved}%</b></span>
          <span>尺寸 <b>${result.w}×${result.h}</b></span>
        </div>
        ${result.over ? `<p class="status err">已尽力压缩，仍略高于目标 ${targetKB} KB（原图细节太多）。可把「最大边长」调小一档再试。</p>` : ""}
        <img src="${url}" alt="压缩后预览" style="max-width:100%;max-height:260px;border-radius:8px;border:1px solid var(--line);display:block;margin:10px 0">
        <a class="btn green" href="${url}" download="${outputName(current.name, format)}" style="text-decoration:none">下载压缩后的图片</a>`;
      setStatus("完成 ✓ 图片只在你的浏览器里处理，没有上传。", "ok");
    } catch (e) {
      setStatus("压缩失败，换一张图或刷新页面再试。", "err");
    } finally {
      btn.disabled = false;
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    const drop = $("im-drop"), input = $("im-input");
    drop.addEventListener("click", () => input.click());
    input.addEventListener("change", (e) => loadFile(e.target.files[0]));
    ["dragover", "dragenter"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); }));
    ["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
    drop.addEventListener("drop", (e) => loadFile(e.dataTransfer.files[0]));
    $("im-run").addEventListener("click", run);
  });
}
