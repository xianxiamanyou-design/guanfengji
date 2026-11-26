/**
 * 正文标注的两层读法：
 * 1. 悬停 / 聚焦先出「注释签」，点一下钉住，再点一下进入抽屉；
 * 2. 抽屉保留完整解释与词条链接，不让读者离开当前这首诗。
 * 纯 JavaScript，不含类型语法。
 */
(function () {
  var drawer = document.getElementById('drawer');
  var scrim = document.getElementById('drawerScrim');
  var kindEl = document.getElementById('drawerKind');
  var titleEl = document.getElementById('drawerTitle');
  var bodyEl = document.getElementById('drawerBody');
  var moreEl = document.getElementById('drawerMore');
  var closeBtn = document.getElementById('drawerClose');
  if (!drawer || !scrim || !kindEl || !titleEl || !bodyEl || !moreEl) return;

  var note = document.getElementById('markNote');
  var noteKind = document.getElementById('mnKind');
  var noteTitle = document.getElementById('mnTitle');
  var noteText = document.getElementById('mnText');
  var noteOpen = document.getElementById('mnOpen');
  var noteLink = document.getElementById('mnLink');
  var hasNote = note && noteKind && noteTitle && noteText && noteOpen && noteLink;

  var lastFocus = null;
  var pinnedMark = null;
  var previewMark = null;
  var noteMark = null;
  var hideToken = 0;
  var previewTimer = 0;
  var unpreviewTimer = 0;

  function summaryOf(el) {
    return el.getAttribute('data-summary') || '这一条暂时只有名称，解释与例句还在整理。';
  }

  function entryLinkLabel(kind) {
    if (kind === '意象') return '意象词条 →';
    if (kind === '典故') return '典故词条 →';
    if (kind === '通假字') return '字词说明 →';
    return '完整词条 →';
  }

  function fillNote(el) {
    var kind = el.getAttribute('data-kind') || '注解';
    noteKind.textContent = kind;
    noteTitle.textContent = el.getAttribute('data-title') || '';
    noteText.textContent = summaryOf(el);
    var href = el.getAttribute('data-href') || '';
    if (href) {
      noteLink.hidden = false;
      noteLink.setAttribute('href', href);
      noteLink.textContent = entryLinkLabel(kind);
    } else {
      noteLink.hidden = true;
      noteLink.removeAttribute('href');
    }
    noteMark = el;
  }

  function positionNote(el) {
    if (!el || !el.isConnected) return;
    var narrow = window.innerWidth < 544;
    if (narrow) {
      note.style.left = '';
      note.style.top = '';
      return;
    }
    var rect = el.getBoundingClientRect();
    var w = note.offsetWidth || 280;
    var h = note.offsetHeight || 150;
    var gap = 10;
    var x;
    var y;
    var body = el.closest('.poem-body');
    var bodyRect = body ? body.getBoundingClientRect() : null;
    // 宽屏优先把注释签放到正文笺纸外侧，像旁批一样贴着行，不压住下一句诗。
    if (bodyRect && bodyRect.right + 18 + w <= window.innerWidth - 12) {
      x = bodyRect.right + 18;
      y = rect.top - Math.min(42, h * 0.3);
    } else if (bodyRect && bodyRect.left - 18 - w >= 12) {
      x = bodyRect.left - 18 - w;
      y = rect.top - Math.min(42, h * 0.3);
    } else {
      x = rect.left + rect.width / 2 - w / 2;
      x = Math.max(12, Math.min(window.innerWidth - w - 12, x));
      y = rect.bottom + gap;
      if (y + h > window.innerHeight - 12) y = rect.top - h - gap;
    }
    y = Math.max(12, Math.min(window.innerHeight - h - 12, y));
    note.style.left = x + 'px';
    note.style.top = y + 'px';
  }

  function showNote(el) {
    if (!hasNote || !el) return;
    window.clearTimeout(previewTimer);
    window.clearTimeout(unpreviewTimer);
    hideToken++;
    if (noteMark !== el || note.hidden) fillNote(el);
    note.hidden = false;
    positionNote(el);
    window.requestAnimationFrame(function () {
      if (noteMark === el) note.classList.add('on');
    });
  }

  function clearPin() {
    if (pinnedMark) pinnedMark.classList.remove('picked');
    pinnedMark = null;
  }

  function hideNote(clearPinned) {
    if (!hasNote) return;
    previewMark = null;
    if (clearPinned) clearPin();
    note.classList.remove('on');
    var token = ++hideToken;
    window.setTimeout(function () {
      if (token === hideToken) {
        note.hidden = true;
        noteMark = null;
      }
    }, 170);
  }

  function pin(mark) {
    clearPin();
    pinnedMark = mark;
    previewMark = null;
    mark.classList.add('picked');
    showNote(mark);
  }

  function schedulePreview(mark) {
    if (!hasNote) return;
    window.clearTimeout(previewTimer);
    window.clearTimeout(unpreviewTimer);
    previewTimer = window.setTimeout(function () {
      previewMark = mark;
      showNote(mark);
    }, 90);
  }

  function scheduleUnpreview(mark) {
    if (!hasNote) return;
    window.clearTimeout(unpreviewTimer);
    unpreviewTimer = window.setTimeout(function () {
      if (previewMark !== mark) return;
      previewMark = null;
      if (pinnedMark) showNote(pinnedMark);
      else hideNote(false);
    }, 150);
  }

  function open(el) {
    hideNote(true);
    lastFocus = el;
    kindEl.textContent = el.getAttribute('data-kind') || '注解';
    titleEl.textContent = el.getAttribute('data-title') || '';
    var summary = el.getAttribute('data-summary') || '';
    bodyEl.innerHTML = '';
    var p = document.createElement('p');
    if (summary) {
      p.textContent = summary;
    } else {
      p.className = 'is-empty';
      p.textContent = '这一条暂时只有名称，解释与例句还在整理。';
    }
    bodyEl.appendChild(p);
    var href = el.getAttribute('data-href') || '';
    if (href.length) {
      moreEl.hidden = false;
      moreEl.setAttribute('href', href);
    } else {
      moreEl.hidden = true;
    }
    drawer.hidden = false;
    scrim.hidden = false;
    if (closeBtn) closeBtn.focus();
  }

  function close() {
    if (drawer.hidden) return;
    drawer.hidden = true;
    scrim.hidden = true;
    if (lastFocus) lastFocus.focus();
  }

  if (hasNote) {
    document.addEventListener('pointerover', function (ev) {
      if (ev.pointerType !== 'mouse') return;
      var t = ev.target;
      var mark = t && t.closest ? t.closest('.mark') : null;
      if (mark) schedulePreview(mark);
    });
    document.addEventListener('pointerout', function (ev) {
      if (ev.pointerType !== 'mouse') return;
      var t = ev.target;
      var mark = t && t.closest ? t.closest('.mark') : null;
      if (!mark) return;
      var to = ev.relatedTarget;
      if (to && to.closest && (to.closest('#markNote') || to.closest('.mark') === mark)) return;
      scheduleUnpreview(mark);
    });
    document.addEventListener('focusin', function (ev) {
      var mark = ev.target && ev.target.closest ? ev.target.closest('.mark') : null;
      if (mark) schedulePreview(mark);
    });
    document.addEventListener('focusout', function (ev) {
      var mark = ev.target && ev.target.closest ? ev.target.closest('.mark') : null;
      if (mark) scheduleUnpreview(mark);
    });
    note.addEventListener('pointerenter', function () {
      window.clearTimeout(unpreviewTimer);
    });
    note.addEventListener('pointerleave', function () {
      if (pinnedMark) showNote(pinnedMark);
      else hideNote(false);
    });
    window.addEventListener('resize', function () {
      if (!note.hidden && noteMark) positionNote(noteMark);
    });
    window.addEventListener(
      'scroll',
      function () {
        if (!note.hidden && noteMark) positionNote(noteMark);
      },
      { passive: true },
    );
  }

  document.addEventListener('click', function (ev) {
    var t = ev.target;
    if (!t || !t.closest) return;

    var openButton = t.closest('#mnOpen');
    if (openButton && noteMark) {
      ev.stopPropagation();
      open(noteMark);
      return;
    }

    var mark = t.closest('.mark');
    if (mark) {
      if (pinnedMark === mark) open(mark);
      else pin(mark);
      return;
    }

    if (t.closest('#markNote')) return;
    if (t === scrim || t.closest('#drawerClose')) {
      close();
      return;
    }
    if (!t.closest('#drawer')) hideNote(true);
  });

  document.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Escape') return;
    if (!drawer.hidden) close();
    else hideNote(true);
  });
})();
