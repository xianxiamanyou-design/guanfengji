/**
 * 阅读器设置：背景（内置 + 用户上传）、字号、导航标签自定义名。纯 JavaScript，不含类型语法。
 * 全部存在本机（localStorage + IndexedDB），不经过服务器；换设备就没了，是 D004 的取舍。
 */
(function () {
  var LS = { bg: 'gfj.bg', scale: 'gfj.fontScale', nav: 'gfj.nav' };
  var SCALES = [0.92, 1, 1.12, 1.28];

  function layer() {
    return document.getElementById('bgLayer');
  }

  /** 图片存 IndexedDB：localStorage 只有约 5MB 配额，放不下一张图 */
  function openDb() {
    return new Promise(function (resolve, reject) {
      var req = indexedDB.open('guanfengji', 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains('assets')) db.createObjectStore('assets');
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function idbSet(key, val) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction('assets', 'readwrite');
        tx.objectStore('assets').put(val, key);
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  function idbGet(key) {
    return openDb().then(function (db) {
      return new Promise(function (resolve) {
        var req = db.transaction('assets', 'readonly').objectStore('assets').get(key);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { resolve(null); };
      });
    });
  }

  function bgMap() {
    var el = document.getElementById('bg-data');
    if (!el) return {};
    try {
      return JSON.parse(el.textContent);
    } catch (e) {
      return {};
    }
  }

  /** 页脚逐图署名跟着当前背景走；出处链接只接受 https，避免把本机存储里的值直接当地址用 */
  function applyCredit(id, custom) {
    var t = document.getElementById('bgCreditText');
    var a = document.getElementById('bgCreditLink');
    if (!t) return;
    var info = bgMap()[id];
    if (custom) {
      t.textContent = '背景是你上传的图片，只存在本机，不经过服务器';
      if (a) a.hidden = true;
      return;
    }
    t.textContent = '背景：' + ((info && info.credit) || '素宣（无画）');
    if (a) {
      var url = (info && info.creditUrl) || '';
      a.hidden = !/^https:\/\//.test(url);
      if (!a.hidden) a.href = url;
    }
  }

  function applyBuiltin(id) {
    var el = layer();
    if (!el) return;
    if (!id || id === 'plain') {
      el.style.backgroundImage = '';
      el.setAttribute('data-bg', 'plain');
      applyCredit('plain');
      return;
    }
    var map = bgMap();
    // 旧版本存过的背景 id 可能已被替换（如 fuchun 换成 qingyuan），回落到默认而不是留一张空白
    if (!map[id]) id = 'xishan';
    var src = (map[id] && map[id].src) || '';
    if (!src) {
      var btn = document.querySelector('[data-bg-pick="' + id + '"]');
      src = btn ? btn.getAttribute('data-bg-src') : '';
    }
    el.style.backgroundImage = src ? 'url("' + src + '")' : '';
    el.setAttribute('data-bg', id);
    applyCredit(id);
  }

  function applyCustom() {
    var el = layer();
    if (!el) return Promise.resolve(false);
    return idbGet('background').then(function (blob) {
      if (!blob) return false;
      el.style.backgroundImage = 'url("' + URL.createObjectURL(blob) + '")';
      el.setAttribute('data-bg', 'custom');
      applyCredit('custom', true);
      return true;
    });
  }

  function applyScale(s) {
    var n = Number(s);
    document.documentElement.style.fontSize =
      n !== 1 && SCALES.indexOf(n) >= 0 ? 'calc(clamp(15px, 0.55vw + 13.4px, 18px) * ' + n + ')' : '';
  }

  /** 字号与导航名只依赖同步的 localStorage，不能等背景图的 IndexedDB promise */
  function restoreUI() {
    applyScale(localStorage.getItem(LS.scale) || '1');
    var names = {};
    try {
      names = JSON.parse(localStorage.getItem(LS.nav) || '{}');
    } catch (e) {
      names = {};
    }
    var links = document.querySelectorAll('[data-nav-key]');
    for (var i = 0; i < links.length; i++) {
      var k = links[i].getAttribute('data-nav-key');
      if (k && names[k]) links[i].textContent = names[k];
    }
    if (names.site) {
      var b = document.querySelector('[data-nav-override="site"]');
      if (b) b.textContent = names.site;
    }
  }

  function restore() {
    restoreUI();
    var choice = localStorage.getItem(LS.bg) || 'xishan';
    if (choice === 'custom') {
      return applyCustom().then(function (ok) {
        if (!ok) applyBuiltin('xishan');
      });
    }
    applyBuiltin(choice);
    return Promise.resolve();
  }

  function setStatus(msg, bad) {
    var el = document.getElementById('bgStatus');
    if (!el) return;
    el.textContent = msg;
    el.style.color = bad ? 'var(--seal-red)' : '';
  }

  /**
   * 上传图必须压：手机原图 8–20MB，iOS Safari 吃不下会直接崩标签页。
   * 压到长边 ≤2560、JPEG 0.8，仍大于 2MB 就降质量再压一次。
   */
  function compress(file) {
    return createImageBitmap(file).then(function (bitmap) {
      var max = 2560;
      var ratio = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
      var w = Math.round(bitmap.width * ratio);
      var h = Math.round(bitmap.height * ratio);
      var canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      var ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('本浏览器不支持图片处理');
      ctx.drawImage(bitmap, 0, 0, w, h);
      function toBlob(q) {
        return new Promise(function (r) {
          canvas.toBlob(r, 'image/jpeg', q);
        });
      }
      return toBlob(0.8).then(function (blob) {
        if (blob && blob.size > 2 * 1024 * 1024) return toBlob(0.62);
        return blob;
      });
    });
  }

  function isHeic(file) {
    return /\.heic$/i.test(file.name) || /hei[ck]/i.test(file.type || '');
  }

  function wire() {
    restore();

    var picks = document.querySelectorAll('[data-bg-pick]');
    for (var i = 0; i < picks.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          var id = btn.getAttribute('data-bg-pick');
          if (id === 'custom') {
            applyCustom().then(function (had) {
              if (!had) {
                setStatus('还没有上传过图片，先用下面的「选择图片」。', true);
                return;
              }
              localStorage.setItem(LS.bg, 'custom');
              setStatus('已切换为你上传的图片。');
            });
            return;
          }
          applyBuiltin(id);
          localStorage.setItem(LS.bg, id);
          setStatus(id === 'plain' ? '已切换为素宣（无画作背景）。' : '已切换内置背景。');
        });
      })(picks[i]);
    }

    var input = document.getElementById('bgFile');
    if (input) {
      input.addEventListener('change', function () {
        var file = input.files && input.files[0];
        if (!file) return;
        if (isHeic(file)) {
          setStatus(
            '这是 iPhone 的 HEIC 格式，Chrome / Firefox 认不了。请在 iPhone 上另存为 JPEG，或在相机设置里开启「兼容性优先」后重新导出。',
            true,
          );
          return;
        }
        setStatus('正在压缩（大图会拖慢网页）…');
        compress(file)
          .then(function (blob) {
            return idbSet('background', blob).then(function () {
              return applyCustom().then(function () {
                localStorage.setItem(LS.bg, 'custom');
                setStatus(
                  '已保存为你上传的背景，压缩后约 ' + (blob.size / 1024 / 1024).toFixed(2) + ' MB。只存在这台设备的浏览器里，清除浏览器数据会丢失。',
                );
              });
            });
          })
          .catch(function () {
            setStatus('这张图无法处理，换一张试试（建议 JPEG / PNG）。', true);
          })
          .then(function () {
            input.value = '';
          });
      });
    }

    var scaleSel = document.getElementById('fontScale');
    if (scaleSel) {
      var cur = Number(localStorage.getItem(LS.scale) || '1');
      scaleSel.value = String(SCALES.indexOf(cur) >= 0 ? cur : 1);
      scaleSel.addEventListener('change', function () {
        localStorage.setItem(LS.scale, scaleSel.value);
        applyScale(scaleSel.value);
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', wire);
  } else {
    wire();
  }

  // 从往返缓存（bfcache）恢复时，内联字号可能被还原，重贴一次
  window.addEventListener('pageshow', function (e) {
    if (e.persisted) restoreUI();
  });
})();
