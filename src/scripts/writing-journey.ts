import { farewellRoutes } from '../data/farewell';
import { appendVersion, emptyContext, readContext, readVersions, VERSION_LIMIT } from '../lib/writing-history';
import type { WritingContext, WritingVersion } from '../lib/writing-history';

type Options = {
  getText: () => string;
  setText: (text: string) => void;
  changed: () => void;
  focusBody: () => void;
  useEmotion: (emotion: string) => void;
};

export function initWritingJourney(options: Options) {
  const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const guide = el('journeyGuide');
  const toggle = el<HTMLButtonElement>('toggleJourney');
  const person = el<HTMLInputElement>('journeyPerson');
  const detail = el<HTMLTextAreaElement>('journeyDetail');
  const intention = el<HTMLInputElement>('journeyIntention');
  const tone = el<HTMLSelectElement>('journeyTone');
  const status = el('journeyStatus');
  const revisionReason = el<HTMLTextAreaElement>('revisionReason');
  const versionSelect = el<HTMLSelectElement>('versionSelect');
  const versionStatus = el('versionStatus');
  let active = false;
  let context = emptyContext();
  let versions: WritingVersion[] = [];
  let pendingReason = '';

  function openGuide(open: boolean) {
    guide.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? '收起引导' : '展开引导';
  }
  function showStep(next: number) {
    for (let i = 1; i <= 3; i++) {
      el(`journeyStep${i}`).hidden = i !== next;
      const marker = document.querySelector(`[data-journey-step="${i}"]`)!;
      if (i === next) marker.setAttribute('aria-current', 'step');
      else marker.removeAttribute('aria-current');
    }
  }
  function updateContext() {
    context = { ...context, person: person.value.trim(), detail: detail.value.trim(),
      intention: intention.value.trim(), tone: tone.value };
    active = !!(context.person || context.detail || context.intention || context.route);
    renderContext();
    options.changed();
  }
  function renderContext() {
    const summary = el('journeySummary');
    summary.hidden = !active;
    summary.textContent = [context.person && `送给：${context.person}`, context.detail && `记住：${context.detail}`,
      context.intention && `想说：${context.intention}`].filter(Boolean).join(' · ');
    const route = farewellRoutes.find((r) => r.id === context.route);
    el('journeyPrompt').textContent = route ? `${route.prompt}\n\n你的细节：${context.detail}` : '';
    el('revisionPrompt').textContent = route ? route.prompt : '选一句你想再改改的文字，一次只改一处，再比较它是否更贴近你的意思。';
    el('journeyDetailHint').textContent = active && context.detail ? `回看你记下的真事：${context.detail}` : '写出你见过的景物或做过的动作，比堆叠古典词语更贴近自己的经历。';
  }
  function renderComparison() {
    const index = Number(versionSelect.value || 0);
    const version = versions[index];
    el('versionBefore').textContent = version?.text || '还没有留下初稿。写几句后，点「留下初稿」。';
    el('versionAfter').textContent = options.getText() || '写作区还没有内容。';
    el('versionReason').textContent = version ? (version.reason ? `记录：${version.reason}` : '这一稿没有填写修改缘由。') : '';
    el<HTMLButtonElement>('restoreVersion').disabled = !version || version.text === options.getText().trim();
    el<HTMLButtonElement>('captureFirst').disabled = versions.length > 0;
  }
  function renderVersions() {
    const previous = versionSelect.value;
    versionSelect.replaceChildren();
    versions.forEach((v, i) => {
      const option = document.createElement('option');
      option.value = String(i);
      option.textContent = `${i === 0 ? '初稿' : `修改稿 ${i}`} · ${new Date(v.at).toLocaleString('zh-CN')}`;
      versionSelect.append(option);
    });
    if (Number(previous) < versions.length) versionSelect.value = previous || '0';
    versionSelect.disabled = versions.length === 0;
    el('versionCount').textContent = versions.length ? `已留 ${versions.length} 稿 · 初稿与最近的修改稿最多保留 ${VERSION_LIMIT} 稿，导出可备份。` : '先留住初稿，再慢慢改。也可以直接保存作品。';
    renderComparison();
  }
  function capture(reason: string) {
    const text = options.getText();
    if (!text.trim()) { versionStatus.textContent = '先在写作区写几句，再留下一稿。'; return false; }
    const next = appendVersion(versions, text, reason);
    if (next === versions) { versionStatus.textContent = '正文与最近一稿相同，改过以后再记录。'; return false; }
    versions = next;
    revisionReason.value = '';
    pendingReason = '';
    renderVersions();
    options.changed();
    versionStatus.textContent = versions.length === 1 ? '初稿已留下。现在可以放心修改，随时与初稿比较。' : '这一稿与修改缘由已留下。记得保存到诗集。';
    return true;
  }
  function keepCurrent(reason: string, amendReason = true) {
    const next = appendVersion(versions, options.getText(), reason);
    if (next === versions && amendReason && reason.trim() && versions.length) {
      versions = versions.map((version, i) => i === versions.length - 1 ? { ...version, reason: reason.trim() } : version);
    } else versions = next;
    pendingReason = ''; revisionReason.value = '';
  }

  toggle.addEventListener('click', () => openGuide(guide.hidden));
  for (const field of [person, detail, intention, tone]) field.addEventListener('input', updateContext);
  el<HTMLFormElement>('journeyForm').addEventListener('submit', (event) => {
    event.preventDefault(); updateContext(); showStep(2);
    el('journeyStep2').scrollIntoView({ block: 'start' });
    document.querySelector<HTMLInputElement>('input[name="journeyRoute"]')?.focus({ preventScroll: true });
  });
  document.querySelectorAll<HTMLInputElement>('input[name="journeyRoute"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      context.route = radio.value as WritingContext['route']; active = true;
      renderContext(); options.changed(); el('routeStatus').textContent = '已选好。可以带着自己的细节去起笔。';
    });
  });
  el('journeyBack').addEventListener('click', () => { showStep(1); detail.focus(); });
  el('journeyChangeRoute').addEventListener('click', () => showStep(2));
  el('journeyStart').addEventListener('click', () => {
    if (!context.route) { el('routeStatus').textContent = '先选一种起笔方法。'; return; }
    showStep(3);
    options.useEmotion(context.tone === '开阔' ? '旷达' : '离别');
    status.textContent = '细节与写法已记下。展开引导可以随时回来，不会覆盖正文。';
    options.changed();
    el('journeyContinue').focus();
  });
  el('journeyContinue').addEventListener('click', () => { openGuide(false); options.focusBody(); });
  el('captureFirst').addEventListener('click', () => capture('初稿'));
  el('recordRevision').addEventListener('click', () => {
    if (versions.length && !revisionReason.value.trim()) {
      versionStatus.textContent = '用一句话记下这次为什么改，之后更容易回看。'; revisionReason.focus(); return;
    }
    capture(revisionReason.value);
  });
  revisionReason.addEventListener('input', () => { pendingReason = revisionReason.value; options.changed(); });
  versionSelect.addEventListener('change', renderComparison);
  el('restoreVersion').addEventListener('click', () => {
    const target = versions[Number(versionSelect.value)];
    if (!target) return;
    keepCurrent(pendingReason.trim() || '恢复旧稿前留存', !!pendingReason.trim());
    options.setText(target.text);
    renderVersions(); options.changed();
    versionStatus.textContent = '已放回所选稿。刚才的正文也已留存，可以在稿件列表找回。';
  });
  document.querySelectorAll<HTMLButtonElement>('[data-revision-task]').forEach((button) => {
    button.addEventListener('click', () => {
      const tasks: Record<string, string> = {
        detail: '圈出一句直说心情的地方，试着换成一个动作或眼前的景物。先保留原稿，再用自己的话改一遍。',
        repetition: '看看相邻两句是否在说同一件事。留一句写眼前，另一句转向前路、回忆或约定，不必每句都说“思念”。',
        intention: context.intention ? `你最想说的是「${context.intention}」。读一遍现在的句子：有没有哪个字把这份心意写重了，或写偏了？` : '先说清楚这首诗最想表达什么，再逐句看它是否支持这份心意。可以回到上方引导补充。',
      };
      el('revisionPrompt').textContent = tasks[button.dataset.revisionTask || 'detail'];
      document.querySelectorAll('[data-revision-task]').forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
    });
  });

  return {
    restore(saved: { context?: unknown; versions?: unknown; revisionReason?: unknown }, hasDraft: boolean) {
      context = readContext(saved.context) || emptyContext();
      active = !!readContext(saved.context);
      versions = readVersions(saved.versions);
      person.value = context.person; detail.value = context.detail; intention.value = context.intention;
      tone.value = ['温和', '开阔', '略带惆怅'].includes(context.tone) ? context.tone : '温和';
      context.tone = tone.value;
      pendingReason = typeof saved.revisionReason === 'string' ? saved.revisionReason.slice(0, 500) : '';
      revisionReason.value = pendingReason;
      const radio = document.querySelector<HTMLInputElement>(`input[name="journeyRoute"][value="${context.route}"]`);
      if (radio) radio.checked = true;
      showStep(context.route ? 3 : 1);
      openGuide(!hasDraft || (!context.route && active));
      renderContext(); renderVersions();
    },
    snapshot() { return { context: active ? { ...context } : undefined, versions, revisionReason: pendingReason }; },
    captureForSave() {
      keepCurrent(pendingReason);
      renderVersions();
      return { context: active ? { ...context } : undefined, versions };
    },
    refresh: renderComparison,
    reset() {
      active = false; context = emptyContext(); versions = []; pendingReason = '';
      person.value = ''; detail.value = ''; intention.value = ''; tone.value = '温和'; revisionReason.value = '';
      document.querySelectorAll<HTMLInputElement>('input[name="journeyRoute"]').forEach((r) => { r.checked = false; });
      status.textContent = ''; versionStatus.textContent = ''; showStep(1); openGuide(false); renderContext(); renderVersions();
    },
  };
}
