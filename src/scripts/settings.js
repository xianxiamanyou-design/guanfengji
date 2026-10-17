/**
 * 阅读器设置：背景（内置 + 用户上传）、字号、导航标签自定义名。
 * 全部存在本机（localStorage + IndexedDB），不经过服务器；换电脑就没了，是 D004 的取舍。
 */
const LS = { bg: 'gfj.bg', scale: 'gfj.fontScale', nav: 'gfj.nav' };
const SCALES = [0.92, 1, 1.12, 1.28];

/** 图片存 IndexedDB：localStorage 只有 5MB 配额，放不下一张图 */
function openDb() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('guanfengji', 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('assets')) db.createObjectStore('assets');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function idbSet(key, val) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('assets', 'readwrite');
    tx.objectStore('assets').put(val, key);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}
async function idbGet(key) {
  const db = await openDb();
  return new Promise((resolve) => {
    const tx = db.transaction('assets', 'readonly');
    const req = tx.objectStore('assets').get(key);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => resolve(null);
  });
}

function layer() {
  return document.getElementById('bgLayer');
}

function applyBuiltin(id) {
  const el = layer();
  if (!el) return;
  if (!id || id === 'plain') {
    el.style.backgroundImage = '';
    el.dataset.bg = 'plain';
    return;
  }
  // 内置背景的地址由按钮上的 data-bg-src 提供，避免脚本里再抄一遍配置
  const btn = document.querySelector(`[data-bg-pick="${id}"]`);
  const src = btn?.getAttribute('data-bg-src') ?? '';
  el.style.backgroundImage = src ? `url("${src}")` : '';
  el.dataset.bg = id;
}

async function applyCustom() {
  const el = layer();
  if (!el) return;
  const blob = await idbGet('background');
  if (!blob) return false;
  el.style.backgroundImage = `url("${URL.createObjectURL(blob)}")`;
  el.dataset.bg = 'custom';
  return true;
}

async function restore() {
  const choice = localStorage.getItem(LS.bg) ?? 'xishan';
  if (choice === 'custom') {
    const ok = await applyCustom();
    if (!ok) applyBuiltin('xishan');
  } else {
    applyBuiltin(choice);
  }
  const s = Number(localStorage.getItem(LS.scale) ?? 1);
  document.documentElement.style.setProperty('--gfj-scale', String(s));
  document.documentElement.style.fontSize = '';
  if (s !== 1) {
    document.documentElement.style.fontSize = `calc(clamp(15px, 0.55vw + 13.4px, 18px) * ${s})`;
  }
  const names = JSON.parse(localStorage.getItem(LS.nav) ?? '{}');
  document.querySelectorAll('[data-nav-key]').forEach((a) => {
    const k = a.getAttribute('data-nav-key');
    if (k && names[k] && a instanceof HTMLElement) a.textContent = names[k];
  });
  if (names.site) {
    const b = document.querySelector('[data-nav-override="site"]');
    if (b instanceof HTMLElement) b.textContent = names.site;
  }
}

/**
 * 上传图必须压：手机原图 8–20MB，iOS Safari 直接吃不下（会崩标签页）。
 * 压到长边 ≤2560、JPEG 0.8，仍大于 2MB 就降质量再压一次。
 */
async function compress(file) {
  const bitmap = await createImageBitmap(file);
  const max = 2560;
  const ratio = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * ratio);
  const h = Math.round(bitmap.height * ratio);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('本浏览器不支持图片处理');
  ctx.drawImage(bitmap, 0, 0, w, h);
  let quality = 0.8;
  let blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', quality));
  if (blob && blob.size > 2 * 1024 * 1024) {
    quality = 0.62;
    blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', quality));
  }
  bitmap.close?.();
  return blob;
}

function isHeic(file) {
  return /\.heic$/i.test(file.name) || /hei[c k]/i.test(file.type || '');
}

function setStatus(msg, bad) {
  const el = document.getElementById('bgStatus');
  if (!el) return;
  el.textContent = msg;
  el.style.color = bad ? 'var(--seal-red)' : '';
}

async function wire() {
  await restore();

  document.querySelectorAll('[data-bg-pick]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-bg-pick');
      if (id === 'custom') {
        const had = await applyCustom();
        if (!had) return setStatus('还没有上传过图片，先用下面的「选择图片」。', true);
        localStorage.setItem(LS.bg, 'custom');
        return setStatus('已切换为你上传的图片。');
      }
      applyBuiltin(id);
      localStorage.setItem(LS.bg, id);
      setStatus(id === 'plain' ? '已切换为素宣（无画作背景）。' : '已切换内置背景。');
    });
  });

  const input = document.getElementById('bgFile');
  if (input instanceof HTMLInputElement) {
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      if (!file) return;
      if (isHeic(file)) {
        return setStatus(
          '这是 iPhone 的 HEIC 格式，Chrome / Firefox 认不了。请在 iPhone 上另存为 JPEG，或在设置里开启「兼容性优先」后重新导出。',
          true,
        );
      }
      setStatus('正在压缩（大图会拖慢网页）…');
      try {
        const blob = await compress(file);
        await idbSet('background', blob);
        await applyCustom();
        localStorage.setItem(LS.bg, 'custom');
        setStatus(
          `已保存为你上传的背景，压缩后约 ${(blob.size / 1024 / 1024).toFixed(2)} MB。只存在这台设备的浏览器里，清除浏览器数据会丢失。`,
        );
      } catch (e) {
        setStatus('这张图无法处理，换一张试试（建议 JPEG / PNG）。', true);
      } finally {
        input.value = '';
      }
    });
  }

  const scaleSel = document.getElementById('fontScale');
  if (scaleSel instanceof HTMLSelectElement) {
    const cur = Number(localStorage.getItem(LS.scale) ?? 1);
    scaleSel.value = String(SCALES.includes(cur) ? cur : 1);
    scaleSel.addEventListener('change', () => {
      localStorage.setItem(LS.scale, scaleSel.value);
      location.reload();
    });
  }
}

window.GFJ_SETTINGS = { wire, setStatus };
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => wire());
} else {
  wire();
}

