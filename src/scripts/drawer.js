/** 抽屉：点正文里的标注，在侧边滑出解释，不离开当前这首诗（方案 D2）。纯 JavaScript，不含类型语法。 */
(function () {
  var drawer = document.getElementById('drawer');
  var scrim = document.getElementById('drawerScrim');
  var kindEl = document.getElementById('drawerKind');
  var titleEl = document.getElementById('drawerTitle');
  var bodyEl = document.getElementById('drawerBody');
  var moreEl = document.getElementById('drawerMore');
  var closeBtn = document.getElementById('drawerClose');
  if (!drawer || !scrim || !kindEl || !titleEl || !bodyEl || !moreEl) return;

  var lastFocus = null;

  function open(el) {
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
      p.textContent = '这一条还没有写内容。M3 内容阶段会补上解释与例句。';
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

  document.addEventListener('click', function (ev) {
    var t = ev.target;
    if (!t || !t.closest) return;
    var mark = t.closest('.mark');
    if (mark) {
      open(mark);
      return;
    }
    if (t === scrim || t.closest('#drawerClose')) close();
  });

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') close();
  });
})();
