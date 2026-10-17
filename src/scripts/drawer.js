/** 抽屉：点正文里的标注，在侧边滑出解释，不离开当前这首诗（方案 D2） */
const drawer = document.getElementById('drawer') as HTMLElement | null;
const scrim = document.getElementById('drawerScrim') as HTMLElement | null;
const kindEl = document.getElementById('drawerKind');
const titleEl = document.getElementById('drawerTitle');
const bodyEl = document.getElementById('drawerBody');
const moreEl = document.getElementById('drawerMore') as HTMLAnchorElement | null;
const closeBtn = document.getElementById('drawerClose');

let lastFocus: HTMLElement | null = null;

function open(el: HTMLElement) {
  if (!drawer || !scrim || !kindEl || !titleEl || !bodyEl) return;
  lastFocus = el;
  kindEl.textContent = el.dataset.kind ?? '注解';
  titleEl.textContent = el.dataset.title ?? '';
  const summary = el.dataset.summary ?? '';
  bodyEl.innerHTML = '';
  const p = document.createElement('p');
  if (summary) {
    p.textContent = summary;
  } else {
    p.className = 'is-empty';
    p.textContent = '这一条还没有写内容。M3 内容阶段会补上解释与例句。';
  }
  bodyEl.appendChild(p);
  const href = el.dataset.href;
  if (moreEl) {
    moreEl.hidden = !(href && href.length > 0);
    if (href) moreEl.href = href;
  }
  drawer.hidden = false;
  scrim.hidden = false;
  closeBtn?.focus();
}

function close() {
  if (!drawer || drawer.hidden) return;
  drawer.hidden = true;
  if (scrim) scrim.hidden = true;
  lastFocus?.focus();
}

document.addEventListener('click', (ev) => {
  const target = ev.target as HTMLElement;
  const mark = target.closest<HTMLElement>('.mark');
  if (mark) {
    open(mark);
    return;
  }
  if (target === scrim || target.closest('#drawerClose')) close();
});

document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') close();
});
