const status = document.querySelector('#shell-status');
let statusTimer;

const responseFloat = document.querySelector('#response-float');
const responseModuleButton = document.querySelector('[data-shell-action="AI 响应配置"]');
const apiFloat = document.querySelector('#api-float');
const apiModuleButtons = [...document.querySelectorAll('[data-shell-action="API 连接"]')];
const bgFloat = document.querySelector('#bg-float');
const bgModuleButton = document.querySelector('#backgrounds-button');
const apiDragHandle = apiFloat?.querySelector('[data-api-drag-handle]');
const responseDragHandle = responseFloat?.querySelector('[data-drag-handle]');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const floatCloseTimers = new WeakMap();

/* Panels coexist, so they need three things a single panel does not: a slot each
   (so they do not stack on the same spot), a z-order (so the one you touched is
   on top), and a way back to the automatic slot once you have dragged one away. */
const floatPanels = [responseFloat, apiFloat, bgFloat].filter(Boolean);
const floatUserPos = new WeakMap();
const floatUserSize = new WeakMap();
const floatBaseSize = new WeakMap();
const floatLastScale = new WeakMap();
let floatZ = 20;

function clearFloatMotion(element) {
  if (!element) return;
  const timer = floatCloseTimers.get(element);
  if (timer) clearTimeout(timer);
  floatCloseTimers.delete(element);
  element.classList.remove('is-opening', 'is-closing');
}

function showFloat(element) {
  if (!element) return;
  clearFloatMotion(element);
  element.hidden = false;
  element.setAttribute('aria-hidden', 'false');
  layoutFloats();
  raiseFloat(element);
  syncRailState();
  if (reducedMotion.matches) return;
  void element.offsetWidth;
  element.classList.add('is-opening');
  const timer = setTimeout(() => element.classList.remove('is-opening'), 280);
  floatCloseTimers.set(element, timer);
}

function hideFloatImmediately(element) {
  if (!element) return;
  clearFloatMotion(element);
  element.hidden = true;
  element.setAttribute('aria-hidden', 'true');
  layoutFloats();
  syncRailState();
}

function closeFloat(element) {
  if (!element || element.hidden) return;
  if (reducedMotion.matches) {
    hideFloatImmediately(element);
    return;
  }
  clearFloatMotion(element);
  element.setAttribute('aria-hidden', 'true');
  void element.offsetWidth;
  element.classList.add('is-closing');
  syncRailState();
  const timer = setTimeout(() => hideFloatImmediately(element), 180);
  floatCloseTimers.set(element, timer);
}

/* ---- window manager ---- */

function isFloatOpen(element) {
  return Boolean(element) && !element.hidden && !element.classList.contains('is-closing');
}

function raiseFloat(element) {
  if (!element) return;
  floatZ += 1;
  element.style.zIndex = String(floatZ);
}

/* One slot per open panel. Wide screens tile them side by side; narrower ones
   cascade, so every title bar still shows and a drag can pull them apart.
   On a phone the slots start under the header, because a panel that covers the
   rail would leave no way to reach the button that opens the next one. */
function floatSlots(count, vw, vh) {
  const compact = vw < 720;
  const headerBottom = Math.round(document.querySelector('.top-shell')?.getBoundingClientRect().bottom ?? 72);
  const top = compact ? headerBottom + 8 : 72;
  const gap = 16;
  // On wide screens the first undocked window gets space beside the transcript.
  if (document.body.classList.contains('reading-split')) {
    const left = document.querySelector('#sheld').getBoundingClientRect().right + gap;
    return [{ left, top, width: vw - left - gap, maxHeight: vh - top - gap }];
  }
  const width = compact ? vw - 16 : Math.min(920, vw - 32);
  if (count < 2) {
    return [{ left: (vw - width) / 2, top, width, maxHeight: vh - top - (compact ? 8 : 16) }];
  }
  if (vw >= 1200) {
    const tiled = Math.min(920, Math.floor((vw - gap * (count + 1)) / count));
    return Array.from({ length: count }, (_, i) => ({
      left: gap + i * (tiled + gap),
      top,
      width: tiled,
      maxHeight: vh - top - 16,
    }));
  }
  const step = 44;
  return Array.from({ length: count }, (_, i) => ({
    left: (vw - width) / 2,
    top: top + i * step,
    width,
    maxHeight: vh - top - i * step - 16,
  }));
}

function setFloatScale(element, scale) {
  if (floatLastScale.get(element) === scale) return;
  floatLastScale.set(element, scale);
  element.style.setProperty('--ui-scale', String(scale));
}

/* Blend width and height change against the panel's first auto-laid-out box, then
   quantize to 0.02 steps. Stepping means most animation frames only touch box
   geometry and never restyle buttons or gauges, which keeps drag frame rate high. */
function computeFloatScale(element, width, height) {
  const base = floatBaseSize.get(element);
  if (!base || !base.w || !base.h) return 1;
  const raw = 0.65 * (width / base.w) + 0.35 * (height / base.h);
  return Math.round(clamp(raw, 0.76, 1.25) * 50) / 50;
}

function layoutFloats() {
  const open = floatPanels.filter(isFloatOpen);
  document.body.classList.toggle('reading-split',
    document.body.classList.contains('in-chat') && window.innerWidth >= 1200 &&
    open.length === 1 && !floatUserPos.has(open[0]) && !floatUserSize.has(open[0]));
  if (!open.length) return;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const slots = floatSlots(open.length, vw, vh);
  open.forEach((element, index) => {
    const slot = slots[index];
    const user = floatUserPos.get(element);
    const size = floatUserSize.get(element);
    if (!floatBaseSize.has(element)) {
      const r = element.getBoundingClientRect();
      if (r.width && r.height) floatBaseSize.set(element, { w: r.width, h: r.height });
    }
    const minW = Math.min(360, vw - 16);
    const width = size ? Math.round(clamp(size.width, minW, Math.max(minW, vw - 16))) : slot.width;
    const left = Math.round(clamp(user ? user.left : slot.left, 8, Math.max(8, vw - width - 8)));
    const top = Math.round(clamp(user ? user.top : slot.top, 8, Math.max(8, vh - 96)));
    element.style.width = `${width}px`;
    element.style.transform = 'translate3d(0, 0, 0)';
    element.style.left = `${left}px`;
    element.style.top = `${top}px`;

    if (element.classList.contains('is-collapsed')) {
      element.style.height = 'auto';
      element.style.maxHeight = 'none';
    } else if (size && size.height) {
      const maxH = Math.max(120, vh - top - 8);
      const height = Math.round(clamp(size.height, Math.min(160, maxH), maxH));
      element.style.height = `${height}px`;
      element.style.maxHeight = 'none';
      floatUserSize.set(element, { width, height });
      setFloatScale(element, computeFloatScale(element, width, height));
    } else {
      element.style.height = '';
      element.style.maxHeight = `${slot.maxHeight}px`;
      setFloatScale(element, 1);
    }
  });
}

/* The rail marks which panels are open. It never marks a module that opens
   nothing, because yellow there would mean "selected" rather than "open". */
function syncRailState() {
  [[responseFloat, responseModuleButton], [apiFloat, apiModuleButtons], [bgFloat, [bgModuleButton]]].forEach(([float, buttons]) => {
    const open = isFloatOpen(float);
    const list = buttons ? (Array.isArray(buttons) ? buttons : [buttons]) : [];
    list.forEach((button) => {
      if (!button?.classList.contains('module-btn')) return;
      button.classList.toggle('is-active', open);
      button.setAttribute('aria-expanded', String(open));
    });
  });
}

function showStatus(message) {
  notifyShell('空壳状态  ·  ' + message + '  ·  功能待接入');
}

function notifyShell(message) {
  status.textContent = message;
  status.classList.add('is-visible');
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => status.classList.remove('is-visible'), 1800);
}

function openResponseFloat() {
  if (!responseFloat || isFloatOpen(responseFloat)) return;
  showFloat(responseFloat);
  responseFloat.querySelector('[data-float-action="close"]')?.focus({ preventScroll: true });
}

function closeResponseFloat() {
  if (!isFloatOpen(responseFloat)) return;
  closeFloat(responseFloat);
  responseModuleButton?.focus({ preventScroll: true });
}

function openApiFloat() {
  if (!apiFloat || isFloatOpen(apiFloat)) return;
  showFloat(apiFloat);
  apiFloat.querySelector('[data-api-float-action="close"]')?.focus({ preventScroll: true });
}

function closeApiFloat() {
  if (!isFloatOpen(apiFloat)) return;
  closeFloat(apiFloat);
  apiModuleButtons[0]?.focus({ preventScroll: true });
}

function openBgFloat() {
  if (!bgFloat || isFloatOpen(bgFloat)) return;
  showFloat(bgFloat);
  bgFloat.querySelector('[data-bg-action="close"]')?.focus({ preventScroll: true });
}

function closeBgFloat() {
  if (!isFloatOpen(bgFloat)) return;
  closeFloat(bgFloat);
  bgModuleButton?.focus({ preventScroll: true });
}

function toggleBgFloat() {
  if (!bgFloat) return;
  if (isFloatOpen(bgFloat)) closeBgFloat();
  else openBgFloat();
}

/* AI response configuration console, wired to the native #ai_response_configuration markup. */

/* Mirrors changeMainAPI() in SillyTavern's script.js: the response panel shows the
   preset / range / settings block that belongs to the active main API. */
const responseApiBlocks = {
  koboldhorde: { settings: 'kobold_api-settings', presets: 'kobold_api-presets', ranges: null },
  kobold: { settings: 'kobold_api-settings', presets: 'kobold_api-presets', ranges: null },
  textgenerationwebui: { settings: 'textgenerationwebui_api-settings', presets: 'textgenerationwebui_api-presets', ranges: null },
  novel: { settings: 'novel_api-settings', presets: 'novel_api-presets', ranges: 'range_block_novel' },
  openai: { settings: 'openai_settings', presets: 'openai_api-presets', ranges: 'range_block_openai' },
};

function setResponseBlock(id, visible, display = 'block') {
  const element = id ? responseFloat?.querySelector(`#${CSS.escape(id)}`) : null;
  if (!element) return;
  element.style.display = visible ? display : 'none';
}

function updateResponseMainApi() {
  if (!responseFloat) return;
  const mainApi = apiFloat?.querySelector('#main_api');
  const selected = mainApi?.value || 'openai';

  Object.entries(responseApiBlocks).forEach(([name, block]) => {
    const active = name === selected;
    setResponseBlock(block.settings, active);
    setResponseBlock(block.presets, active, name === 'openai' ? 'flex' : 'block');
    setResponseBlock(block.ranges, active);
  });

  // The original hides the shared generation block for Chat Completion.
  setResponseBlock('common-gen-settings-block', selected !== 'openai');
  setResponseBlock('ai_module_block_novel', selected === 'novel');
}

function getResponseControlLabel(control) {
  if (control instanceof HTMLSelectElement) {
    return compactText(control.selectedOptions[0]?.textContent) || '响应设置';
  }
  const labelText = compactText(control.labels?.[0]?.textContent);
  return compactText(control.getAttribute('aria-label'))
    || compactText(control.title)
    || labelText
    || control.id
    || '响应设置';
}

function wireResponseRangePair(counter) {
  const rangeId = counter.dataset.for;
  const range = rangeId ? responseFloat.querySelector(`#${CSS.escape(rangeId)}`) : null;
  if (!range) return;
  const min = Number(range.min);
  const max = Number(range.max);
  const stepText = String(range.step || '1');
  const decimals = stepText.includes('.') ? Math.max(0, stepText.split('.')[1].length) : 0;
  const format = (value) => (decimals ? Number(value).toFixed(decimals) : String(Math.round(value)));
  const apply = (rawValue, syncCounter = true) => {
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed)) return;
    const value = Math.min(Math.max(parsed, min), max);
    range.value = String(value);
    if (syncCounter) counter.value = format(value);
  };
  range.addEventListener('input', () => apply(range.value));
  range.addEventListener('change', () => showStatus(`${getResponseControlLabel(range)} ${counter.value}`));
  counter.addEventListener('input', () => {
    if (counter.value.trim() !== '') apply(counter.value, false);
  });
  counter.addEventListener('change', () => apply(counter.value));
  counter.addEventListener('blur', () => apply(counter.value));
}

function wireResponseShell() {
  if (!responseFloat) return;

  updateResponseMainApi();
  apiFloat?.querySelector('#main_api')?.addEventListener('change', updateResponseMainApi);

  responseFloat.querySelectorAll('input[data-for]').forEach(wireResponseRangePair);

  responseFloat.querySelectorAll('input, select, textarea').forEach((control) => {
    if (control.dataset.for) return;
    control.addEventListener('change', () => showStatus(getResponseControlLabel(control)));
  });

  responseFloat.querySelectorAll('form').forEach((form) => {
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      showStatus('表单提交 · 空壳接口占位');
    });
  });

  responseFloat.querySelectorAll('.inline-drawer-toggle').forEach((toggle) => {
    setInlineDrawer(toggle, false);
    toggle.addEventListener('click', () => {
      setInlineDrawer(toggle, toggle.getAttribute('aria-expanded') !== 'true');
    });
    toggle.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      setInlineDrawer(toggle, toggle.getAttribute('aria-expanded') !== 'true');
    });
  });

  responseFloat.querySelectorAll('button').forEach((button) => {
    if (button.matches('[data-float-action]')) return;
    button.addEventListener('click', () => {
      const label = compactText(button.textContent)
        || compactText(button.getAttribute('aria-label'))
        || compactText(button.title)
        || button.id
        || '响应操作';
      showStatus(`${label} · 空壳接口占位`);
    });
  });
}

wireResponseShell();

/* ---------- branch pages ----------
   The 258 native controls are never re-parented into pages; a branch is a filter
   over them. The one exception is the overview, which borrows five real slider
   rows so it can show live values without keeping a second copy of the state. */

const BRANCHES = {
  ov: { tag: 'OV', name: '概览', note: '精选层。预设、五个核心参数与 Token 预算都读自真实控件，改动会写回原位。' },
  style: { tag: 'STYLE', name: '生成风格', note: '采样与惩罚。改这里的值，概览页会同步。' },
  ctx: { tag: 'CTX', name: '上下文', note: '上下文长度、回复长度、备选回复与流式传输。' },
  prompt: { tag: 'PRM', name: '提示词', note: '提示词模板与快速编辑。进入本页时自动展开，可点标题折叠。' },
  adv: { tag: 'ADV', name: '高级', note: '种子、采样器顺序、Logit 偏置，以及各后端专属开关。' },
};

/* First match wins, so the narrower branches are tested before the samplers. */
const BRANCH_RULES = [
  ['prompt', /序言|帮答|世界书格式|场景格式|角色设定格式|群聊推进|新聊天|新群聊|新示例聊天|继续推进|快速提示词|实用提示词|助手预填/],
  ['ctx', /上下文长度|最大回复|备选回复|中间向外变换|最大提示词开销|解锁上下文|流式|回复长度/],
  ['adv', /种子|采样器顺序|采样器优先级|序列打断符|黑名单|Logit 偏置|函数调用|推理强度|图片|Tool Call|AI 模块|角色名称行为|续写后缀|替换空消息|重置采样器|选择采样器|续写预填充|压缩系统消息|使用系统提示词|联网搜索|交错思维|内联媒体|思维链/],
  ['style', /温度|Top P|Top K|Min P|Typical P|Top A|无尾采样|重复惩罚|频率惩罚|存在惩罚|Mirostat|线性|二次|置信度|最小长度|短语重复惩罚|采样|负面提示词/],
];

const BRANCH_CONTAINERS = [
  'respective-presets-block', 'common-gen-settings-block', 'pro-settings-block',
  'range_block_novel', 'range_block_openai', 'kobold_api-settings', 'novel_api-settings',
  'textgenerationwebui_api-settings', 'openai_settings',
];

const branchUnits = [];
const overviewBorrowed = [];
let currentBranch = 'ov';
let overviewTokenHost = null;

/* A unit is a row that moves as a whole. Besides the native .range-block and
   .inline-drawer, Kobold and TextGen build their sampler rows out of a bare
   flex column holding a <small> label, a track and a counter -- 55 rows that
   carry no class of their own, so the element shape is what identifies them. */
const UNIT_SELECTOR = '.range-block, .inline-drawer, :is(div):has(> input[type="range"])';

function isBranchUnit(el) {
  return el.matches(UNIT_SELECTOR);
}

function unitTitle(unit) {
  const title = unit.querySelector('.range-block-title')
    || unit.querySelector('.inline-drawer-toggle')
    || unit.querySelector('small');
  return (title?.textContent || unit.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60);
}

function makeEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text != null) el.textContent = text;
  return el;
}

function collectBranchUnits() {
  const config = responseFloat?.querySelector('#ai_response_configuration');
  if (!config) return;
  const seen = new Set();
  const push = (el) => {
    if (el && !seen.has(el)) { seen.add(el); branchUnits.push(el); }
  };

  /* Only the outermost unit counts: a slider row inside a prompt drawer travels
     with that drawer, otherwise the drawer would lose its own contents. */
  config.querySelectorAll(UNIT_SELECTOR).forEach((el) => {
    if (!el.parentElement?.closest(UNIT_SELECTOR)) push(el);
  });

  BRANCH_CONTAINERS.forEach((id) => {
    const container = config.querySelector(`#${CSS.escape(id)}`);
    if (!container) return;
    [...container.children].forEach((child) => {
      if (isBranchUnit(child) || BRANCH_CONTAINERS.includes(child.id)) return;
      if (child.querySelector(UNIT_SELECTOR)) return;
      push(child);
    });
  });

  /* A control can sit in a row that is not a unit at all: Kobold's seed and GBNF
     grammar, TextGen's token switches, OpenAI's reasoning dropdowns. Those rows
     show whenever their container does, but they carry no data-branch, so the
     change tracker resolves them to nothing -- edit one and the count never
     moves, and "restore" has no row to mark. Adopt the row itself. */
  const unitSet = new Set(branchUnits);
  config.querySelectorAll('input, select, textarea').forEach((control) => {
    let node = control.parentElement;
    while (node && node !== config) {
      if (unitSet.has(node)) return;
      node = node.parentElement;
    }
    let row = control.parentElement;
    while (row && row !== config && row.querySelector(UNIT_SELECTOR)) row = row.parentElement;
    if (row && row !== config) push(row);
  });

  branchUnits.forEach((unit) => {
    const text = unitTitle(unit);
    let branch = BRANCH_RULES.find(([, rx]) => rx.test(text))?.[0];
    if (!branch) {
      if (unit.id.endsWith('-presets')) branch = 'ov';
      /* An unlabelled row that still carries a track is a sampler parameter. */
      else if (unit.querySelector('input[type="range"]')) branch = 'style';
      /* A row that holds a control but matches no rule is a backend-specific
         switch. 'none' would hide it for good, which is worse than filing it
         under the page that already collects the other backend extras. */
      else if (unit.querySelector('input, select, textarea')) branch = 'adv';
      else branch = 'none';
    }
    unit.dataset.branch = branch;
  });

  const tips = responseFloat.querySelector('#clickSlidersTips');
  if (tips) { tips.dataset.branch = 'style'; push(tips); }
  responseFloat.querySelectorAll('.response-native > .notes-link').forEach((el) => {
    el.dataset.branch = 'style';
    push(el);
  });
}

/* A unit can be on-branch and still be hidden because the active main API owns
   another backend's block, so both filters have to agree before it counts. */
function isShownByApi(el, stopAt) {
  let node = el;
  while (node && node !== stopAt) {
    if (node.style?.display === 'none') return false;
    node = node.parentElement;
  }
  return true;
}

function unitsOnBranch(branch) {
  const config = responseFloat.querySelector('#ai_response_configuration');
  return branchUnits.filter((unit) => unit.dataset.branch === branch && isShownByApi(unit, config));
}

function unitNumber(unit) {
  const input = unit?.querySelector('input[type="number"]');
  const value = Number(input?.value);
  return Number.isFinite(value) ? value : null;
}

function releaseOverview() {
  while (overviewBorrowed.length) {
    const { node, parent, next } = overviewBorrowed.pop();
    parent.insertBefore(node, next);
  }
  overviewTokenHost = null;
}

function renderBranchHead(branch) {
  const head = responseFloat.querySelector('[data-branch-head]');
  if (!head) return;
  if (branch === 'ov') { head.hidden = true; return; }
  const meta = BRANCHES[branch];
  const eyebrow = makeEl('p', 'response-branch-head__eyebrow');
  const slash = makeEl('i', 'response-branch-head__slash', '///');
  slash.setAttribute('aria-hidden', 'true');
  eyebrow.append(slash, makeEl('span', null, meta.tag));
  head.replaceChildren(
    eyebrow,
    makeEl('h3', 'response-branch-head__title', meta.name),
    makeEl('p', 'response-branch-head__note', meta.note),
  );
  head.hidden = false;
}

function sectionHead(title, tag) {
  const head = makeEl('div', 'ov-section__head');
  const slash = makeEl('i', 'ov-section__slash', '///');
  slash.setAttribute('aria-hidden', 'true');
  head.append(slash, makeEl('span', 'ov-section__title', title), makeEl('span', 'ov-section__tag', tag));
  return head;
}

function activePresetSelect() {
  return activePresetUnit()?.querySelector('select') || null;
}

/* The preset row is the one unit that belongs to the overview itself: every
   backend ships the same shape -- a header with import/export/delete, then a
   select with update/rename/save-as beside it. Borrowing the real row keeps the
   whole toolbar, not just the option list. */
function activePresetUnit() {
  const config = responseFloat.querySelector('#ai_response_configuration');
  return branchUnits.find((unit) => unit.dataset.branch === 'ov' && isShownByApi(unit, config)) || null;
}

function gaugeArc(ratio) {
  const p = Math.min(1, Math.max(0, ratio || 0));
  const theta = ((180 - p * 180) * Math.PI) / 180;
  const x = 84 + 76 * Math.cos(theta);
  const y = 84 - 76 * Math.sin(theta);
  return `M8 84 A76 76 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)}`;
}

const numberFormat = new Intl.NumberFormat('en-US');

function renderTokenBudget() {
  if (!overviewTokenHost) return;
  const ctxUnits = unitsOnBranch('ctx');
  const find = (rx) => ctxUnits.find((unit) => rx.test(unitTitle(unit)))
    || ctxUnits.find((unit) => rx.test(unit.textContent || ''));
  const total = unitNumber(find(/上下文长度/));
  /* Kobold labels the same row "回复长度 (Token)", so both names have to hit. */
  const reply = unitNumber(find(/最大回复长度|^回复长度/));
  const swipes = Math.max(1, unitNumber(find(/备选回复/)) ?? 1);

  overviewTokenHost.replaceChildren(sectionHead('Token 预算', 'BUDGET'));
  if (total == null || total <= 0) {
    overviewTokenHost.append(makeEl('p', 'ov-empty', '当前后端没有可读的上下文长度，预算表不显示。'));
    return;
  }
  const reserved = Math.min(total, Math.max(0, (reply ?? 0) * swipes));
  const free = Math.max(0, total - reserved);

  const body = makeEl('div', 'ov-token');
  const gauge = makeEl('div', 'ov-gauge');
  gauge.innerHTML = '<svg viewBox="0 0 168 92" aria-hidden="true"><path class="ov-gauge__track" d="M8 84 A76 76 0 0 1 160 84"/><path class="ov-gauge__value" d=""/></svg>';
  /* The arc is the room left for the prompt and the history, so a full ring means
     the budget is barely spent and a short one means replies are eating it. */
  gauge.querySelector('.ov-gauge__value').setAttribute('d', gaugeArc(free / total));
  gauge.append(makeEl('span', 'ov-gauge__num', numberFormat.format(total)), makeEl('span', 'ov-gauge__unit', 'TOKEN'));

  const bars = makeEl('div', 'ov-bars');
  [
    ['上下文总预算', total, total, 'ov-bar__fill--quiet'],
    ['回复预留', reserved, total, ''],
    ['提示词与历史', free, total, ''],
  ].forEach(([label, value, max, quiet]) => {
    const row = makeEl('div', 'ov-bar');
    const track = makeEl('div', 'ov-bar__track');
    const fill = makeEl('div', `ov-bar__fill ${quiet}`.trim());
    fill.style.width = `${Math.round((value / max) * 100)}%`;
    track.append(fill);
    row.append(makeEl('span', null, label), track, makeEl('span', 'ov-bar__num', numberFormat.format(value)));
    bars.append(row);
  });

  body.append(gauge, bars);
  overviewTokenHost.append(body);
}

const OVERVIEW_GROUPS = [
  ['种子', /种子/],
  ['采样器顺序', /采样器顺序/],
  ['序列打断符', /序列打断符/],
  ['黑名单 Token', /黑名单/],
  ['Logit 偏置', /Logit 偏置/],
  ['请求思维链', /思维链/],
];

function renderOverview() {
  const host = responseFloat.querySelector('[data-branch-panel="ov"]');
  if (!host) return;
  releaseOverview();
  host.replaceChildren();

  const presetSection = makeEl('section', 'ov-section');
  presetSection.append(sectionHead('响应预设', 'PRESET'));
  const presetUnit = activePresetUnit();
  const select = presetUnit?.querySelector('select') || null;
  if (!presetUnit || !select) {
    presetSection.append(makeEl('p', 'ov-empty', '当前后端没有预设列表。'));
  } else {
    const grid = makeEl('div', 'ov-presets');
    [...select.options].forEach((option) => {
      const current = option.value === select.value;
      const card = makeEl('button', 'ov-preset');
      card.type = 'button';
      card.setAttribute('aria-pressed', String(current));
      card.append(
        makeEl('span', 'ov-preset__name', option.textContent.trim() || option.value),
        makeEl('span', 'ov-preset__hint', current ? '当前' : '切换'),
      );
      card.addEventListener('click', () => {
        select.value = option.value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
        renderOverview();
      });
      grid.append(card);
    });
    presetSection.append(grid);

    /* The cards are a projection of the option list; the operations are not.
       Borrow the real toolbar -- import / export / delete / bind in the header,
       update / rename / save-as / restore beside the select -- so nothing the
       native row offers goes missing. Read the title before moving anything. */
    const tools = makeEl('div', 'ov-preset-tools');
    const title = presetUnit.querySelector('.standoutHeader strong');
    if (title) tools.append(makeEl('span', 'ov-preset-tools__title', title.textContent.trim()));
    [
      presetUnit.querySelector('.standoutHeader > .flex-container'),
      presetUnit.querySelector('.standoutHeader strong .notes-link'),
      presetUnit.querySelector('.marginLeft5'),
    ].filter(Boolean).forEach((node) => {
      overviewBorrowed.push({ node, parent: node.parentElement, next: node.nextElementSibling });
      tools.append(node);
    });
    presetSection.append(tools);
  }
  host.append(presetSection);

  const coreSection = makeEl('section', 'ov-section');
  coreSection.append(sectionHead('核心参数', 'CORE'));
  const core = makeEl('div', 'ov-core');
  const styleUnits = unitsOnBranch('style');
  const ctxUnits = unitsOnBranch('ctx');
  /* Prefer a title match; fall back to the row's own text, because some backends
     put the label in a <small> next to the track instead of a title element. */
  const pick = (rx, pool) => pool.find((unit) => rx.test(unitTitle(unit)))
    || pool.find((unit) => rx.test(unit.textContent || ''));
  [
    pick(/^温度/, styleUnits),
    pick(/^Top P/, styleUnits),
    pick(/最大回复长度|^回复长度/, ctxUnits),
    pick(/上下文长度/, ctxUnits),
    pick(/流式传输/, ctxUnits),
  ].filter(Boolean).forEach((unit) => {
    overviewBorrowed.push({ node: unit, parent: unit.parentElement, next: unit.nextElementSibling });
    unit.classList.remove('is-off-branch');
    core.append(unit);
  });
  if (!core.children.length) core.append(makeEl('p', 'ov-empty', '当前后端没有可投影的核心参数。'));
  coreSection.append(core);
  host.append(coreSection);

  overviewTokenHost = makeEl('section', 'ov-section');
  host.append(overviewTokenHost);
  renderTokenBudget();

  const groupSection = makeEl('section', 'ov-section');
  groupSection.append(sectionHead('高级组入口', 'ADVANCED'));
  const advUnits = unitsOnBranch('adv');
  const grid = makeEl('div', 'ov-groups');
  OVERVIEW_GROUPS.forEach(([label, rx]) => {
    const unit = advUnits.find((candidate) => rx.test(unitTitle(candidate)));
    if (!unit) return;
    const chip = makeEl('button', 'ov-group');
    chip.type = 'button';
    chip.append(makeEl('span', null, label), makeEl('span', 'ov-group__count', '跳转'));
    chip.addEventListener('click', () => {
      applyBranch('adv');
      unit.scrollIntoView({ block: 'center' });
    });
    grid.append(chip);
  });
  if (!grid.children.length) groupSection.append(makeEl('p', 'ov-empty', '当前后端没有可跳转的高级组。'));
  else groupSection.append(grid);
  host.append(groupSection);
}

function applyBranch(branch) {
  if (!responseFloat || !BRANCHES[branch]) return;
  currentBranch = branch;
  const isOverview = branch === 'ov';
  const config = responseFloat.querySelector('#ai_response_configuration');

  releaseOverview();

  branchUnits.forEach((unit) => {
    unit.classList.toggle('is-off-branch', isOverview || unit.dataset.branch !== branch);
  });

  BRANCH_CONTAINERS.forEach((id) => {
    const container = responseFloat.querySelector(`#${CSS.escape(id)}`);
    if (!container) return;
    const alive = [...container.querySelectorAll('[data-branch]')].some(
      (unit) => !unit.classList.contains('is-off-branch') && isShownByApi(unit, config),
    );
    container.classList.toggle('is-off-branch', !alive);
  });

  const nativePanel = responseFloat.querySelector('[data-branch-panel="native"]');
  const overviewPanel = responseFloat.querySelector('[data-branch-panel="ov"]');
  if (nativePanel) nativePanel.hidden = isOverview;
  if (overviewPanel) overviewPanel.hidden = !isOverview;

  responseFloat.querySelectorAll('.response-branch').forEach((button) => {
    button.setAttribute('aria-selected', String(button.dataset.branch === branch));
  });

  renderBranchHead(branch);
  syncPromptDrawers(branch);
  if (isOverview) renderOverview();
}

/* The prompt page is only two collapsed rows otherwise, so entering it opens the
   drawers it owns and leaving it puts them back the way they were. */
const autoOpenedDrawers = new Set();

function syncPromptDrawers(branch) {
  autoOpenedDrawers.forEach((toggle) => setInlineDrawer(toggle, false));
  autoOpenedDrawers.clear();
  if (branch !== 'prompt') return;
  branchUnits
    .filter((unit) => unit.dataset.branch === 'prompt' && !unit.classList.contains('is-off-branch'))
    .forEach((unit) => unit.querySelectorAll('.inline-drawer-toggle').forEach((toggle) => {
      setInlineDrawer(toggle, true);
      autoOpenedDrawers.add(toggle);
    }));
}

/* ---- changed-control tracking ---- */

const controlBaseline = new WeakMap();

function configControls() {
  return responseFloat?.querySelectorAll('#ai_response_configuration input, #ai_response_configuration select, #ai_response_configuration textarea') || [];
}

/* Numbers compare as numbers: the slider pair rewrites its counter through a
   fixed-decimal formatter, so "1" and "1.00" are the same setting, not a change. */
function controlValue(control) {
  if (control.type === 'checkbox' || control.type === 'radio') return control.checked;
  if (control.type === 'number' || control.type === 'range') {
    const numeric = Number(control.value);
    return Number.isFinite(numeric) ? numeric : control.value;
  }
  return control.value;
}

/* The baseline keeps the raw string as well as the comparable value: writing a
   number back into a control lets the browser clamp it to min/step, which would
   turn "restore" into a new change. Restoring the original string cannot drift. */
function snapshotControls() {
  configControls().forEach((control) => {
    const raw = control.type === 'checkbox' || control.type === 'radio' ? control.checked : control.value;
    controlBaseline.set(control, { raw, value: controlValue(control) });
  });
}

function updateDirty() {
  if (!responseFloat) return;
  const dirty = new Set();
  configControls().forEach((control) => {
    const base = controlBaseline.get(control);
    if (!base || base.value === controlValue(control)) return;
    /* Resolve to the collected unit, not the innermost .range-block: a slider
       inside a prompt drawer belongs to that drawer, which is what moves. */
    const unit = control.closest('[data-branch]');
    if (unit) dirty.add(unit);
  });
  branchUnits.forEach((unit) => unit.classList.toggle('is-dirty', dirty.has(unit)));
  const badge = responseFloat.querySelector('.response-foot__dirty');
  const count = responseFloat.querySelector('[data-dirty-count]');
  if (count) count.textContent = String(dirty.size);
  badge?.classList.toggle('is-dirty', dirty.size > 0);
  if (currentBranch === 'ov') renderTokenBudget();
}

collectBranchUnits();
snapshotControls();
applyBranch('ov');

responseFloat?.querySelectorAll('.response-branch').forEach((button) => {
  button.addEventListener('click', () => applyBranch(button.dataset.branch));
});

/* The main-API switch re-hides whole backends, so the open branch has to re-run. */
apiFloat?.querySelector('#main_api')?.addEventListener('change', () => applyBranch(currentBranch));

responseFloat?.addEventListener('change', updateDirty);
responseFloat?.addEventListener('input', updateDirty);

responseFloat?.querySelector('[data-foot-action="reset"]')?.addEventListener('click', () => {
  configControls().forEach((control) => {
    const base = controlBaseline.get(control);
    if (!base) return;
    /* A numeric control that started empty was never initialised. Writing "" back
       makes the slider pair parse it as 0 and zero the whole row, so it is left
       alone -- and controls that never moved are not touched either, so no
       paired listener fires for nothing. */
    const numeric = control.type === 'number' || control.type === 'range';
    if (numeric && base.raw === '') return;
    if (base.value === controlValue(control)) return;
    if (control.type === 'checkbox' || control.type === 'radio') control.checked = base.raw;
    else control.value = base.raw;
    control.dispatchEvent(new Event('input', { bubbles: true }));
    control.dispatchEvent(new Event('change', { bubbles: true }));
  });
  updateDirty();
  showStatus('已恢复到打开时的取值');
});

responseFloat?.querySelector('[data-foot-action="apply"]')?.addEventListener('click', () => {
  const count = responseFloat.querySelector('[data-dirty-count]')?.textContent || '0';
  showStatus(`应用更改 · ${count} 项 · 空壳接口占位`);
});

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

/* One drag implementation for every panel. A drag pins the panel where you put
   it; double-clicking the title bar hands it back to the automatic slot. */
function wireFloatDrag(element, handle) {
  if (!element || !handle) return;
  let state = null;
  handle.setAttribute('aria-label', `${element.querySelector('h2')?.textContent || ''}浮窗标题栏：拖动移动，Shift+方向键调整大小，双击复位位置和大小`);

  function begin(event) {
    if (event.target.closest('button') || (event.pointerType === 'mouse' && event.button !== 0)) return;
    event.preventDefault();
    const rect = element.getBoundingClientRect();
    element.style.left = `${rect.left}px`;
    element.style.top = `${rect.top}px`;
    element.style.transform = 'translate3d(0, 0, 0)';
    state = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
      nextLeft: rect.left,
      nextTop: rect.top,
      frame: 0,
    };
    element.classList.add('is-dragging');
    handle.setPointerCapture(event.pointerId);
  }

  function move(event) {
    if (!state || event.pointerId !== state.pointerId) return;
    event.preventDefault();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    state.nextLeft = clamp(state.left + event.clientX - state.startX, 8, Math.max(8, vw - state.width - 8));
    state.nextTop = clamp(state.top + event.clientY - state.startY, 8, Math.max(8, vh - state.height - 8));
    if (state.frame) return;
    state.frame = requestAnimationFrame(() => {
      if (!state) return;
      element.style.transform = `translate3d(${state.nextLeft - state.left}px, ${state.nextTop - state.top}px, 0)`;
      state.frame = 0;
    });
  }

  function settle() {
    if (state.frame) cancelAnimationFrame(state.frame);
    element.style.left = `${state.nextLeft}px`;
    element.style.top = `${state.nextTop}px`;
    element.style.transform = 'translate3d(0, 0, 0)';
    floatUserPos.set(element, { left: state.nextLeft, top: state.nextTop });
    state = null;
    element.classList.remove('is-dragging');
  }

  function end(event) {
    if (!state || event.pointerId !== state.pointerId) return;
    settle();
    if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId);
  }

  handle.addEventListener('pointerdown', begin);
  handle.addEventListener('pointermove', move);
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
  handle.addEventListener('lostpointercapture', () => { if (state) settle(); });
  handle.addEventListener('keydown', (event) => {
    if (!event.shiftKey || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const rect = element.getBoundingClientRect();
    const dW = event.key === 'ArrowRight' ? 24 : event.key === 'ArrowLeft' ? -24 : 0;
    const dH = event.key === 'ArrowDown' ? 24 : event.key === 'ArrowUp' ? -24 : 0;
    applyFloatResize(element, {
      left: rect.left,
      top: rect.top,
      width: rect.width + dW,
      height: rect.height + dH,
    }, element.classList.contains('is-collapsed'));
  });
  handle.addEventListener('dblclick', (event) => {
    if (event.target.closest('button')) return;
    floatUserPos.delete(element);
    floatUserSize.delete(element);
    setFloatScale(element, 1);
    layoutFloats();
    raiseFloat(element);
  });
}

/* ---- border & corner resize ----
   Handles live on the border box (half outside it, so they never cover inner
   buttons or scrollbars). All pointermove math runs on cached numbers with zero
   DOM reads; writes are coalesced into one rAF per frame and rounded to integer
   pixels. Buttons and graphics follow --ui-scale; slider tracks flex on their
   own. */
const RESIZE_DIRS = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
const RESIZE_CURSORS = {
  n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize',
  ne: 'nesw-resize', sw: 'nesw-resize', nw: 'nwse-resize', se: 'nwse-resize',
};

function applyFloatResize(element, next, collapsed) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const minW = Math.min(360, vw - 16);
  const width = Math.round(clamp(next.width, minW, Math.max(minW, vw - 16)));
  const maxH = Math.max(120, vh - next.top - 8);
  const height = Math.round(clamp(next.height, Math.min(160, maxH), maxH));
  const left = Math.round(clamp(next.left, 8, Math.max(8, vw - width - 8)));
  const top = Math.round(clamp(next.top, 8, Math.max(8, vh - 96)));

  element.style.left = `${left}px`;
  element.style.top = `${top}px`;
  element.style.width = `${width}px`;
  element.style.transform = 'translate3d(0, 0, 0)';
  element.style.maxHeight = 'none';
  if (!collapsed) element.style.height = `${height}px`;

  if (!collapsed) setFloatScale(element, computeFloatScale(element, width, height));

  floatUserPos.set(element, { left, top });
  floatUserSize.set(element, {
    width,
    height: collapsed ? (floatUserSize.get(element)?.height || null) : height,
  });
}

function wireFloatResize(element) {
  if (!element) return;
  const handles = RESIZE_DIRS.map((dir) => {
    const handle = document.createElement('div');
    handle.className = `float-resize float-resize--${dir}`;
    handle.dataset.resizeDir = dir;
    handle.setAttribute('aria-hidden', 'true');
    element.appendChild(handle);
    return handle;
  });
  let state = null;

  function begin(dir, handle, event) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    raiseFloat(element);
    const rect = element.getBoundingClientRect();
    const collapsed = element.classList.contains('is-collapsed');
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    state = {
      dir,
      handle,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
      right: rect.right,
      bottom: rect.bottom,
      minW: Math.min(360, vw - 16),
      minH: Math.min(160, vh - 16),
      collapsed,
      next: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
      frame: 0,
    };
    document.documentElement.style.setProperty('--float-resize-cursor', RESIZE_CURSORS[dir]);
    document.documentElement.classList.add('float-resizing');
    element.classList.add('is-resizing');
    handle.classList.add('is-active');
    handle.setPointerCapture(event.pointerId);
  }

  function flush() {
    if (!state) return;
    state.frame = 0;
    applyFloatResize(element, state.next, state.collapsed);
  }

  function move(event) {
    if (!state || event.pointerId !== state.pointerId) return;
    event.preventDefault();
    const dx = event.clientX - state.startX;
    const dy = event.clientY - state.startY;
    const dir = state.dir;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = state.left;
    let top = state.top;
    let width = state.width;
    let height = state.height;

    if (dir.includes('w')) {
      width = clamp(state.width - dx, state.minW, state.right - 8);
      left = state.right - width;
    } else if (dir.includes('e')) {
      width = clamp(state.width + dx, state.minW, Math.max(state.minW, vw - state.left - 8));
    }
    if (!state.collapsed) {
      if (dir.includes('n')) {
        height = clamp(state.height - dy, state.minH, state.bottom - 8);
        top = state.bottom - height;
      } else if (dir.includes('s')) {
        height = clamp(state.height + dy, state.minH, Math.max(state.minH, vh - state.top - 8));
      }
    }

    state.next = { left, top, width, height };
    if (!state.frame) state.frame = requestAnimationFrame(flush);
  }

  function settle() {
    if (!state) return;
    if (state.frame) cancelAnimationFrame(state.frame);
    applyFloatResize(element, state.next, state.collapsed);
    if (state.collapsed) element.style.height = 'auto';
    state.handle.classList.remove('is-active');
    element.classList.remove('is-resizing');
    document.documentElement.classList.remove('float-resizing');
    document.documentElement.style.removeProperty('--float-resize-cursor');
    state = null;
  }

  function end(event) {
    if (!state || event.pointerId !== state.pointerId) return;
    const handle = state.handle;
    settle();
    if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId);
  }

  handles.forEach((handle) => {
    const dir = handle.dataset.resizeDir;
    handle.addEventListener('pointerdown', (event) => begin(dir, handle, event));
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
    handle.addEventListener('lostpointercapture', () => { if (state) settle(); });
  });
}

wireFloatDrag(responseFloat, responseDragHandle);
wireFloatDrag(apiFloat, apiDragHandle);
wireFloatDrag(bgFloat, document.getElementById('bg-float-chrome'));
floatPanels.forEach(wireFloatResize);

/* Touching a panel brings it to the front; the window size re-runs the slots. */
floatPanels.forEach((element) => {
  element.addEventListener('pointerdown', () => raiseFloat(element));
});
window.addEventListener('resize', layoutFloats);
syncRailState();

const apiMainPanels = {
  koboldhorde: 'kobold_horde',
  kobold: 'kobold_api',
  textgenerationwebui: 'textgenerationwebui_api',
  novel: 'novel_api',
  openai: 'openai_api',
};

function compactText(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function getApiControlLabel(control) {
  if (control instanceof HTMLSelectElement) {
    return compactText(control.selectedOptions[0]?.textContent) || 'API 设置';
  }
  const labelText = compactText(control.labels?.[0]?.textContent);
  return compactText(control.getAttribute('aria-label'))
    || compactText(control.title)
    || labelText
    || 'API 设置';
}

function matchesConditional(element, valueAttribute, modeAttribute, currentValue) {
  const values = String(element.getAttribute(valueAttribute) || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  const matches = values.includes(currentValue) || values.includes('all');
  const except = String(element.getAttribute(modeAttribute) || '').trim().toLowerCase() === 'except';
  return except ? !matches : matches;
}

function updateApiMainPanel() {
  const mainApi = apiFloat?.querySelector('#main_api');
  if (!mainApi) return;
  Object.entries(apiMainPanels).forEach(([value, id]) => {
    const panel = apiFloat.querySelector(`#${id}`);
    if (panel) panel.hidden = mainApi.value !== value;
  });
}

function updateChatCompletionSource() {
  const source = apiFloat?.querySelector('#chat_completion_source');
  if (!source) return;
  apiFloat.querySelectorAll('[data-source]').forEach((element) => {
    element.hidden = !matchesConditional(element, 'data-source', 'data-source-mode', source.value);
  });
}

function updateTextGenerationType() {
  const type = apiFloat?.querySelector('#textgen_type');
  if (!type) return;
  apiFloat.querySelectorAll('[data-tg-type]').forEach((element) => {
    element.hidden = !matchesConditional(element, 'data-tg-type', 'data-tg-type-mode', type.value);
  });
}

function updateVertexAuthMode() {
  const mode = apiFloat?.querySelector('#vertexai_auth_mode');
  const form = apiFloat?.querySelector('#vertexai_form');
  if (!mode || !form) return;
  form.querySelectorAll('[data-mode]').forEach((element) => {
    const visible = element.dataset.mode === mode.value;
    element.hidden = !visible;
  });
  form.querySelectorAll('option[data-mode]').forEach((option) => {
    option.hidden = option.dataset.mode !== mode.value;
  });
}

function updateConnectionProfileActions() {
  const profiles = apiFloat?.querySelector('#connection_profiles');
  if (!profiles) return;
  const hasProfile = profiles.value !== '';
  ['update_connection_profile', 'reload_connection_profile', 'delete_connection_profile'].forEach((id) => {
    const button = apiFloat.querySelector(`#${id}`);
    if (button) button.disabled = !hasProfile;
  });
}

function updateOnlineStatusIndicators() {
  apiFloat?.querySelectorAll('.online_status').forEach((statusLine) => {
    const text = compactText(statusLine.querySelector('.online_status_text')?.textContent);
    statusLine.classList.toggle('is-online', text === '有效的');
  });
}

function setProfileDetails(open) {
  const view = apiFloat?.querySelector('#view_connection_profile');
  const details = apiFloat?.querySelector('#connection_profile_details_content');
  if (!view || !details) return;
  details.textContent = '接入接口后显示配置详情';
  details.hidden = !open;
  view.setAttribute('aria-expanded', String(open));
}

function setInlineDrawer(toggle, open) {
  const content = toggle.nextElementSibling;
  toggle.setAttribute('aria-expanded', String(open));
  toggle.classList.toggle('is-open', open);
  if (content) content.hidden = !open;
}

function wireApiRoleButton(element, label) {
  if (!element) return;
  const activate = (event) => {
    event.preventDefault();
    showStatus(`${label} · 空壳接口占位`);
  };
  element.addEventListener('click', activate);
  element.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    activate(event);
  });
}

function wireApiShell() {
  if (!apiFloat) return;
  const mainApi = apiFloat.querySelector('#main_api');
  const source = apiFloat.querySelector('#chat_completion_source');
  const textgenType = apiFloat.querySelector('#textgen_type');
  const vertexMode = apiFloat.querySelector('#vertexai_auth_mode');
  const profiles = apiFloat.querySelector('#connection_profiles');
  const profileView = apiFloat.querySelector('#view_connection_profile');
  const customModelSelect = apiFloat.querySelector('#model_custom_select');
  const customModelId = apiFloat.querySelector('#custom_model_id');

  updateApiMainPanel();
  updateChatCompletionSource();
  updateTextGenerationType();
  updateVertexAuthMode();
  updateConnectionProfileActions();
  updateOnlineStatusIndicators();
  setProfileDetails(false);

  mainApi?.addEventListener('change', updateApiMainPanel);
  source?.addEventListener('change', updateChatCompletionSource);
  textgenType?.addEventListener('change', updateTextGenerationType);
  vertexMode?.addEventListener('change', updateVertexAuthMode);
  profiles?.addEventListener('change', updateConnectionProfileActions);

  profileView?.addEventListener('click', () => {
    setProfileDetails(profileView.getAttribute('aria-expanded') !== 'true');
    showStatus('查看 API 连接配置 · 空壳接口占位');
  });

  customModelSelect?.addEventListener('change', () => {
    if (customModelSelect.value && customModelId) customModelId.value = customModelSelect.value;
  });

  apiFloat.querySelectorAll('input, select, textarea').forEach((control) => {
    control.addEventListener('change', () => showStatus(getApiControlLabel(control)));
  });

  apiFloat.querySelectorAll('form').forEach((form) => {
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      showStatus('表单提交 · 空壳接口占位');
    });
  });

  apiFloat.querySelectorAll('.inline-drawer-toggle').forEach((toggle) => {
    setInlineDrawer(toggle, false);
    toggle.addEventListener('click', () => {
      setInlineDrawer(toggle, toggle.getAttribute('aria-expanded') !== 'true');
    });
    toggle.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      setInlineDrawer(toggle, toggle.getAttribute('aria-expanded') !== 'true');
    });
  });

  apiFloat.querySelectorAll('button').forEach((button) => {
    if (button.matches('[data-api-float-action], #view_connection_profile')) return;
    button.addEventListener('click', () => {
      const label = compactText(button.textContent)
        || compactText(button.getAttribute('aria-label'))
        || compactText(button.title)
        || button.id
        || 'API 操作';
      showStatus(`${label} · 空壳接口占位`);
    });
  });

  wireApiRoleButton(apiFloat.querySelector('#viewSecrets'), '查看隐藏的 API 密钥');
  wireApiRoleButton(apiFloat.querySelector('#horde_kudos'), '查看我的荣誉');
}

wireApiShell();

[apiFloat, responseFloat].forEach((float) => {
  float?.addEventListener('animationend', (event) => {
    if (event.target !== float) return;
    if (float.classList.contains('is-closing')) {
      hideFloatImmediately(float);
      return;
    }
    float.classList.remove('is-opening');
  });
});

apiFloat?.querySelector('[data-api-float-action="close"]')?.addEventListener('click', () => {
  closeApiFloat();
  showStatus('关闭 API 连接');
});

apiFloat?.querySelector('[data-api-float-action="collapse"]')?.addEventListener('click', (event) => {
  const button = event.currentTarget;
  const collapsed = apiFloat.classList.toggle('is-collapsed');
  apiFloat.querySelector('.api-float__body').hidden = collapsed;
  button.setAttribute('aria-label', collapsed ? '展开窗口' : '收起窗口');
  button.setAttribute('aria-expanded', String(!collapsed));
  button.querySelector('b').textContent = collapsed ? '展开' : '收起';
  button.querySelector('span').textContent = collapsed ? '+' : '—';
  layoutFloats();
  showStatus(collapsed ? '收起 API 连接' : '展开 API 连接');
});

apiFloat?.querySelector('[data-api-float-action="pin"]')?.addEventListener('click', (event) => {
  const button = event.currentTarget;
  const pinned = apiFloat.classList.toggle('is-pinned');
  button.classList.toggle('is-active', pinned);
  button.setAttribute('aria-label', pinned ? '取消固定窗口' : '固定窗口');
  button.setAttribute('aria-pressed', String(pinned));
  button.querySelector('b').textContent = pinned ? '已固定' : '固定';
  showStatus(pinned ? '固定 API 连接' : '取消固定');
});

responseFloat?.querySelector('[data-float-action="close"]')?.addEventListener('click', () => {
  closeResponseFloat();
  showStatus('关闭 AI 响应配置');
});

responseFloat?.querySelector('[data-float-action="collapse"]')?.addEventListener('click', (event) => {
  const button = event.currentTarget;
  const collapsed = responseFloat.classList.toggle('is-collapsed');
  responseFloat.querySelector('.response-float__body').hidden = collapsed;
  button.setAttribute('aria-label', collapsed ? '展开窗口' : '收起窗口');
  button.setAttribute('aria-expanded', String(!collapsed));
  button.querySelector('b').textContent = collapsed ? '展开' : '收起';
  button.querySelector('span').textContent = collapsed ? '+' : '—';
  layoutFloats();
  showStatus(collapsed ? '收起 AI 响应配置' : '展开 AI 响应配置');
});

responseFloat?.querySelector('[data-float-action="pin"]')?.addEventListener('click', (event) => {
  const button = event.currentTarget;
  const pinned = responseFloat.classList.toggle('is-pinned');
  button.classList.toggle('is-active', pinned);
  button.setAttribute('aria-label', pinned ? '取消固定窗口' : '固定窗口');
  button.setAttribute('aria-pressed', String(pinned));
  button.querySelector('b').textContent = pinned ? '已固定' : '固定';
  showStatus(pinned ? '固定 AI 响应配置' : '取消固定');
});

/* The rail toggles panels rather than switching between them: opening one never
   closes another, and pressing the button of an open panel closes it. */
document.querySelectorAll('[data-shell-action]').forEach((button) => {
  button.addEventListener('click', () => {
    const label = button.dataset.shellAction || '此按钮';
    if (label === '临时聊天') {
      conversation.open('temporary');
      return;
    }
    if (label === 'API 连接') {
      if (isFloatOpen(apiFloat)) {
        closeApiFloat();
        showStatus('关闭 API 连接');
      } else {
        openApiFloat();
        showStatus('打开 API 连接');
      }
      return;
    }
    if (label === 'AI 响应配置') {
      if (isFloatOpen(responseFloat)) {
        closeResponseFloat();
        showStatus('关闭 AI 响应配置');
      } else {
        openResponseFloat();
        showStatus('打开 AI 响应配置');
      }
      return;
    }
    if (label === '背景选择') {
      toggleBgFloat();
      notifyShell(isFloatOpen(bgFloat) ? '打开背景库' : '关闭背景库');
      return;
    }
    if (label === '关闭') {
      if (window.EuropaSplash && !window.EuropaSplash.isActive()) {
        floatPanels.filter(isFloatOpen).forEach((el) => closeFloat(el));
        window.EuropaSplash.enter({ returning: true });
      }
      return;
    }
    showStatus(label);
  });
});

/* Escape closes the panel you were last working in, not all of them. */
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  const open = floatPanels.filter(isFloatOpen);
  if (!open.length) return;
  const top = open.reduce((a, b) => (Number(b.style.zIndex || 0) > Number(a.style.zIndex || 0) ? b : a));
  if (top === apiFloat) closeApiFloat();
  else if (top === bgFloat) closeBgFloat();
  else closeResponseFloat();
});

(() => {
  const form = document.querySelector('#message-form');
  const input = document.querySelector('#message-input');
  const expand = document.querySelector('#home-expand');
  const fullHint = input.placeholder;
  const compact = matchMedia('(max-width: 480px)');
  function syncHint() {
    input.placeholder = compact.matches ? '输入消息，/? 获取帮助' : fullHint;
  }
  syncHint();
  compact.addEventListener('change', syncHint);

  function fit() {
    input.style.height = 'auto';
    input.style.height = input.scrollHeight + 'px';
  }
  function expandInput(on) {
    form.classList.toggle('expanded', on);
    expand.setAttribute('aria-pressed', on);
    expand.title = on ? '收起输入框' : '展开输入框';
    expand.setAttribute('aria-label', expand.title);
    fit();
  }
  expand.addEventListener('click', () => {
    expandInput(!form.classList.contains('expanded'));
    input.focus();
  });
  input.addEventListener('input', fit);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.isComposing && !event.shiftKey && event.keyCode !== 229) {
      event.preventDefault();
      form.requestSubmit();
    }
  });
  document.addEventListener('keydown', (event) => {
    if (document.body.classList.contains('in-chat') || event.key !== 'Escape') return;
    if (floatPanels.some(isFloatOpen)) return;
    if (form.classList.contains('expanded')) expandInput(false);
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const value = input.value.trim();
    if (!value) return input.focus();
    if (value === '/?') {
      notifyShell('Enter 发送 · Shift + Enter 换行 · 左下菜单返回主页');
      return;
    }
    input.value = '';
    fit();
    expandInput(false);
    conversation.open('temporary', value);
  });
})();

/* Local, in-memory conversations. Keep the sample separate from the message
   renderer so a future SillyTavern adapter can supply the same rows. */
const conversation = (() => {
  const reader = document.querySelector('#sheld');
  const chat = reader.querySelector('#chat');
  const form = reader.querySelector('#send_form');
  const input = form.querySelector('#send_textarea');
  const template = document.querySelector('#message_template');
  const recent = document.querySelector('#open-story');
  const expand = form.querySelector('#chat-expand');
  const fullHint = input.placeholder;
  const compact = matchMedia('(max-width: 480px)');
  function setHint() {
    input.placeholder = compact.matches ? '输入消息，/? 获取帮助' : fullHint;
  }
  setHint();
  compact.addEventListener('change', setHint);
  const message = (user, time, ...variants) => ({ user, time, variants, current: 0 });
  const sample = () => [
    message(true, '22:14', '晚星，能听见吗？\n我把无人车停在了裂谷边上。你那边能看到画面吗？'),
    message(false, '22:15', '「看到了。把灯往左偏一点。」\n耳机里传来一阵细微的电流声。探照灯缓缓扫过冰面，照亮了两行一直延伸到黑暗里的脚印。\n她沉默了几秒。\n「这次出舱的，只有你一个人吗？」'),
    message(true, '22:16', '我低头看了一眼手边的头盔。\n「我还在舱里。出去的只有那台车。」'),
    message(false, '22:16',
      '「那就好。」\n她的声音轻了下来。我正要问她为什么，屏幕上的画面忽然动了一下。\n无人车没动。雪地里却多出了一个脚印。\n「别开门。」\n这一次，声音是从舱门外传来的。',
      '晚星把两幅画面并排放在我面前。\n「左边是实时画面，右边是六小时前的录像。」\n两行脚印分毫不差。只有右边的画面里，多了一个站在车旁的我。',
      '「先关掉车灯。」\n黑暗里，两行脚印泛起微弱的光。一点，又一点，像是在给某个人指路。\n「它们往回走了。」')
  ];
  const sessions = { story: { rows: sample() }, temporary: { rows: [] } };
  let session;
  let menu;
  let editor;
  let opener;
  const textOf = row => row.variants[row.current];
  const bottom = () => { chat.scrollTop = chat.scrollHeight; };

  function paintText(block, value) {
    block.replaceChildren();
    for (const line of value.split('\n')) {
      const p = document.createElement('p');
      p.textContent = line || '\u00a0';
      if (line.startsWith('「')) p.className = 'dialogue';
      block.append(p);
    }
  }

  function updateSwipePosition(el, row) {
    const count = row.variants.length;
    el.querySelector('.swipes-counter').textContent = (row.current + 1) + '/' + count;
    el.style.setProperty('--segment', 100 / count + '%');
    el.style.setProperty('--progress', 100 * row.current / Math.max(1, count - 1) + '%');
  }

  function draw() {
    const fragment = document.createDocumentFragment();
    session.rows.forEach((row, i) => {
      const el = template.content.firstElementChild.cloneNode(true);
      const name = row.user ? '你' : '晚星';
      el.setAttribute('mesid', i);
      el.setAttribute('is_user', row.user);
      el.setAttribute('ch_name', name);
      el.classList.toggle('has-swipes', i === session.rows.length - 1 && row.variants.length > 1);
      el.querySelector('.name_text').textContent = name;
      el.querySelector('.timestamp').textContent = row.time;
      updateSwipePosition(el, row);
      paintText(el.querySelector('.mes_text'), textOf(row));
      fragment.append(el);
    });
    chat.replaceChildren(fragment);
  }

  function fit(field) {
    field.style.height = 'auto';
    field.style.height = field.scrollHeight + 'px';
  }

  function expandInput(on) {
    form.classList.toggle('expanded', on);
    expand.setAttribute('aria-pressed', on);
    expand.title = on ? '收起输入框' : '展开输入框';
    expand.setAttribute('aria-label', expand.title);
    fit(input);
  }

  function hideMenu() {
    if (!menu) return;
    menu.hidden = true;
    menu.previousElementSibling.setAttribute('aria-expanded', 'false');
    menu = null;
  }

  function toggleMenu(button, keyboard = false) {
    const target = button.nextElementSibling;
    const show = target.hidden;
    hideMenu();
    if (!show) return;
    menu = target;
    menu.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    if (keyboard && chat.contains(menu)) menu.querySelector('button').focus({ preventScroll: true });
  }

  function open(key, initial = '') {
    opener = document.activeElement;
    session = sessions[key];
    document.body.classList.add('in-chat');
    reader.hidden = false;
    reader.setAttribute('aria-label', key === 'story' ? '冰下回声' : '临时聊天');
    input.value = session.draft || '';
    form.querySelector('[data-chat="reset"]').hidden = key !== 'story';
    draw();
    expandInput(false);
    layoutFloats();
    bottom();
    if (initial) send(initial);
    else if (!session.rows.length) input.focus();
  }

  function home() {
    session.draft = input.value;
    if (session === sessions.story) {
      recent.querySelector('small').textContent = textOf(session.rows.at(-1)).split('\n').slice(-2).join('').slice(0, 60);
    }
    hideMenu();
    reader.hidden = true;
    document.body.classList.remove('in-chat');
    layoutFloats();
    opener?.focus({ preventScroll: true });
  }

  function send(value) {
    if (!value) return input.focus();
    if (value === '/?') {
      notifyShell('Enter 发送 · Shift + Enter 换行 · 左下菜单返回主页');
    } else {
      const time = new Date().toTimeString().slice(0, 5);
      session.rows.push(message(true, time, value));
      draw();
    }
    input.value = '';
    expandInput(false);
    bottom();
    input.focus();
  }

  function edit(el, row) {
    const block = el.querySelector('.mes_text');
    const field = document.createElement('textarea');
    field.className = 'edit_textarea';
    field.setAttribute('aria-label', '编辑消息');
    field.value = textOf(row);
    const bar = document.createElement('div');
    bar.className = 'edit-actions';
    for (const [key, label] of [['save', '保存'], ['cancel', '取消']]) {
      const button = document.createElement('button');
      button.dataset.chat = key;
      button.textContent = label;
      bar.append(button);
    }
    block.replaceChildren(field, bar);
    editor = { field, row, block };
    field.oninput = () => fit(field);
    fit(field);
    field.focus();
    bar.scrollIntoView({ block: 'nearest' });
  }

  function finishEdit(save) {
    const { field, row, block } = editor;
    if (save && !field.value.trim()) return field.focus();
    if (save) row.variants[row.current] = field.value;
    paintText(block, textOf(row));
    editor = null;
    block.closest('.mes').querySelector('.mes_edit').focus({ preventScroll: true });
  }

  function swipe(step) {
    const el = chat.querySelector('.has-swipes');
    if (!el || editor) return;
    const row = session.rows.at(-1);
    row.current = (row.current + step + row.variants.length) % row.variants.length;
    paintText(el.querySelector('.mes_text'), textOf(row));
    updateSwipePosition(el, row);
    bottom();
  }

  recent.onclick = () => open('story');
  let touchStart;
  chat.addEventListener('touchstart', event => {
    touchStart = event.touches.length === 1 && event.target.closest('.has-swipes .mes_text')
      ? event.touches[0] : null;
  }, { passive: true });
  chat.addEventListener('touchend', event => {
    if (!touchStart) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - touchStart.clientX;
    const dy = end.clientY - touchStart.clientY;
    touchStart = null;
    if (Math.abs(dx) > Math.max(56, 2 * Math.abs(dy)) && window.getSelection().isCollapsed) {
      swipe(dx < 0 ? 1 : -1);
    }
  }, { passive: true });
  document.addEventListener('click', event => {
    if (menu && !menu.contains(event.target) && !menu.previousElementSibling.contains(event.target)) hideMenu();
  });
  reader.addEventListener('click', async event => {
    const button = event.target.closest('button');
    if (!button) return;
    const action = button.dataset.chat === 'copy' && event.shiftKey ? 'quote' : button.dataset.chat;
    if (editor && !['save','cancel'].includes(action)) {
      notifyShell('请先保存或取消编辑');
      editor.field.focus();
      return;
    }
    if (button.matches('#options_button, #chat-wand') || action === 'more') return toggleMenu(button, event.detail === 0);
    hideMenu();
    const el = button.closest('.mes');
    const row = el && session.rows[Number(el.getAttribute('mesid'))];
    if (button === expand) {
      expandInput(!form.classList.contains('expanded'));
      input.focus();
    }
    switch (action) {
      case 'translate': case 'brush': case 'speak': case 'eye':
      case 'clip': case 'flag': case 'branch':
        notifyShell(button.title + ' · 功能待接入');
        break;
      case 'home': home(); break;
      case 'bottom': bottom(); break;
      case 'reset':
        if (button.textContent !== '确认重置？') {
          button.textContent = '确认重置？';
          toggleMenu(form.querySelector('#options_button'));
          setTimeout(() => { button.textContent = '重置示例对话'; }, 3000);
          break;
        }
        button.textContent = '重置示例对话';
        session.rows = sample();
        draw();
        bottom();
        break;
      case 'prev': swipe(-1); break;
      case 'next': swipe(1); break;
      case 'edit': edit(el, row); break;
      case 'save': case 'cancel': finishEdit(action === 'save'); break;
      case 'quote': case 'insert': {
        const value = row ? textOf(row).replace(/^/gm, '> ') + '\n' : button.textContent;
        input.setRangeText(value, input.selectionStart, input.selectionEnd, 'end');
        fit(input);
        input.focus();
        break;
      }
      case 'copy':
        try {
          await navigator.clipboard.writeText(textOf(row));
          notifyShell('已复制消息');
        } catch {
          const range = document.createRange();
          range.selectNodeContents(el.querySelector('.mes_text'));
          window.getSelection().removeAllRanges();
          window.getSelection().addRange(range);
          notifyShell('已选中文字，请手动复制');
        }
        break;
    }
  });
  form.onsubmit = event => {
    event.preventDefault();
    if (!editor) send(input.value.trim());
  };
  input.oninput = () => fit(input);
  input.onkeydown = event => {
    if (event.key === 'Enter' && !event.isComposing && !event.shiftKey && event.keyCode !== 229) {
      event.preventDefault();
      form.requestSubmit();
    }
  };
  document.addEventListener('keydown', event => {
    if (reader.hidden || event.isComposing || floatPanels.some(isFloatOpen)) return;
    if (event.key === 'Escape') {
      if (menu) {
        const trigger = menu.previousElementSibling;
        hideMenu();
        trigger.focus({ preventScroll: true });
      }
      else if (editor) finishEdit(false);
      else if (form.classList.contains('expanded')) expandInput(false);
      else home();
    } else if (!menu && !event.target.closest('textarea, input, button, select') &&
               !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      if (event.key === 'ArrowLeft') swipe(-1);
      if (event.key === 'ArrowRight') swipe(1);
    }
  }, true);
  if (new URLSearchParams(location.search).get('chat') === '1') open('story');
  return { open };
})();


/* ---- v42 background library (change background image) ----
   Real controls: select to apply immediately, fitting mode, search/sort,
   multi-file upload and reset. Shared with chat via --bg-image / --bg-size on body.
   Kept in memory for this session, consistent with the rest of the shell. */
(() => {
  if (!bgFloat) return;
  const BUILTIN = [{"id":"europa-default","label":"Europa 冰原（默认）","src":"./assets/europa-surface-orbit.png"},{"id":"black","label":"black","src":"./assets/backgrounds/black.jpg"},{"id":"white","label":"white","src":"./assets/backgrounds/white.jpg"},{"id":"bedroom-clean","label":"bedroom clean","src":"./assets/backgrounds/bedroom-clean.jpg"},{"id":"bedroom-cyberpunk","label":"bedroom cyberpunk","src":"./assets/backgrounds/bedroom-cyberpunk.jpg"},{"id":"bedroom-red","label":"bedroom red","src":"./assets/backgrounds/bedroom-red.jpg"},{"id":"bedroom-tatami","label":"bedroom tatami","src":"./assets/backgrounds/bedroom-tatami.jpg"},{"id":"cityscape-medieval-market","label":"cityscape medieval market","src":"./assets/backgrounds/cityscape-medieval-market.jpg"},{"id":"cityscape-medieval-night","label":"cityscape medieval night","src":"./assets/backgrounds/cityscape-medieval-night.jpg"},{"id":"cityscape-postapoc","label":"cityscape postapoc","src":"./assets/backgrounds/cityscape-postapoc.jpg"},{"id":"forest-treehouse-fireworks-air-baloons-by-kallmeflocc","label":"forest treehouse fireworks air baloons (by kallmeflocc)","src":"./assets/backgrounds/forest-treehouse-fireworks-air-baloons-by-kallmeflocc.jpg"},{"id":"japan-classroom-side","label":"japan classroom side","src":"./assets/backgrounds/japan-classroom-side.jpg"},{"id":"japan-classroom","label":"japan classroom","src":"./assets/backgrounds/japan-classroom.jpg"},{"id":"japan-path-cherry-blossom","label":"japan path cherry blossom","src":"./assets/backgrounds/japan-path-cherry-blossom.jpg"},{"id":"japan-university","label":"japan university","src":"./assets/backgrounds/japan-university.jpg"},{"id":"landscape-autumn-great-tree","label":"landscape autumn great tree","src":"./assets/backgrounds/landscape-autumn-great-tree.jpg"},{"id":"landscape-beach-day","label":"landscape beach day","src":"./assets/backgrounds/landscape-beach-day.jpg"},{"id":"landscape-beach-night","label":"landscape beach night","src":"./assets/backgrounds/landscape-beach-night.jpg"},{"id":"landscape-mountain-lake","label":"landscape mountain lake","src":"./assets/backgrounds/landscape-mountain-lake.jpg"},{"id":"landscape-postapoc","label":"landscape postapoc","src":"./assets/backgrounds/landscape-postapoc.jpg"},{"id":"landscape-winter-lake-house","label":"landscape winter lake house","src":"./assets/backgrounds/landscape-winter-lake-house.jpg"},{"id":"royal","label":"royal","src":"./assets/backgrounds/royal.jpg"},{"id":"tavern-day","label":"tavern day","src":"./assets/backgrounds/tavern-day.jpg"}];
  const FIT_SIZE = { classic: 'cover', cover: 'cover', contain: 'contain', stretch: '100% 100%', center: 'auto' };
  const grid = bgFloat.querySelector('#bg-grid');
  const empty = bgFloat.querySelector('#bg-empty');
  const countEl = bgFloat.querySelector('#bg-count');
  const currentName = bgFloat.querySelector('#bg-current-name');
  const filterInput = bgFloat.querySelector('#bg-filter');
  const sortSelect = bgFloat.querySelector('#bg-sort');
  const fitSelect = bgFloat.querySelector('#bg-fitting');
  const uploadBtn = bgFloat.querySelector('#bg-upload-btn');
  const uploadInput = bgFloat.querySelector('#bg-upload-input');
  const resetBtn = bgFloat.querySelector('#bg-reset-btn');
  const customItems = [];
  let selectedId = 'europa-default';
  let rendered = false;

  function allItems() { return [...customItems, ...BUILTIN]; }
  function findItem(id) { return allItems().find((item) => item.id === id); }

  function applyItem(item) {
    if (!item) return;
    selectedId = item.id;
    document.body.style.setProperty('--bg-image', `url("${item.src.replace(/"/g, '%22')}")`);
    document.body.style.setProperty('--bg-size', FIT_SIZE[fitSelect.value] || 'cover');
    currentName.textContent = item.label;
    grid.querySelectorAll('.bg-card').forEach((card) => {
      const active = card.dataset.bgId === item.id;
      card.classList.toggle('is-selected', active);
      card.setAttribute('aria-selected', String(active));
    });
  }

  function visibleItems() {
    const q = filterInput.value.trim().toLowerCase();
    const list = allItems().filter((item) => !q || item.label.toLowerCase().includes(q) || item.id.includes(q));
    const customList = customItems.filter((item) => list.includes(item));
    const builtinList = list.filter((item) => item.id !== 'europa-default' && !customItems.includes(item));
    const dir = sortSelect.value === 'za' ? -1 : 1;
    builtinList.sort((a, b) => dir * a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }));
    customList.sort((a, b) => dir * a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }));
    const pinnedDefault = (!q || 'europa'.includes(q) || '冰原'.includes(q)) && list.includes(BUILTIN[0]) ? [BUILTIN[0]] : [];
    return [...pinnedDefault, ...customList, ...builtinList];
  }

  function makeCard(item) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'bg-card' + (item.id === selectedId ? ' is-selected' : '');
    card.dataset.bgId = item.id;
    card.setAttribute('role', 'option');
    card.setAttribute('aria-selected', String(item.id === selectedId));
    card.title = item.label;

    const thumb = document.createElement('span');
    thumb.className = 'bg-card__thumb';
    const img = document.createElement('img');
    img.src = item.src;
    img.alt = item.label;
    img.loading = 'lazy';
    const flag = document.createElement('b');
    flag.className = 'bg-card__flag';
    flag.textContent = '已选';
    thumb.append(img, flag);

    const name = document.createElement('span');
    name.className = 'bg-card__name';
    name.textContent = item.label;
    card.append(thumb, name);
    card.addEventListener('click', () => {
      applyItem(item);
      notifyShell('已切换背景 · ' + item.label);
    });
    return card;
  }

  function renderGrid() {
    const items = visibleItems();
    const total = allItems().length;
    grid.replaceChildren(...items.map(makeCard));
    empty.hidden = items.length > 0;
    countEl.textContent = `${items.length} / ${total} 项`;
    rendered = true;
  }

  bgFloat.querySelectorAll('[data-bg-action]').forEach((button) => {
    button.addEventListener('click', (event) => {
      const action = event.currentTarget.dataset.bgAction;
      if (action === 'close') {
        closeBgFloat();
        notifyShell('关闭更改背景图片');
      } else if (action === 'collapse') {
        const collapsed = bgFloat.classList.toggle('is-collapsed');
        const body = bgFloat.querySelector('.bg-float__body');
        if (body) body.hidden = collapsed;
        button.setAttribute('aria-label', collapsed ? '展开窗口' : '收起窗口');
        button.setAttribute('aria-expanded', String(!collapsed));
        button.querySelector('b').textContent = collapsed ? '展开' : '收起';
        button.querySelector('span').textContent = collapsed ? '+' : '—';
        layoutFloats();
      } else if (action === 'pin') {
        const pinned = bgFloat.classList.toggle('is-pinned');
        button.classList.toggle('is-active', pinned);
        button.setAttribute('aria-label', pinned ? '取消固定窗口' : '固定窗口');
        button.setAttribute('aria-pressed', String(pinned));
        button.querySelector('b').textContent = pinned ? '已固定' : '固定';
      }
    });
  });

  fitSelect.addEventListener('change', () => {
    const item = findItem(selectedId) || BUILTIN[0];
    applyItem(item);
    notifyShell('背景适配 · ' + fitSelect.selectedOptions[0].textContent);
  });
  filterInput.addEventListener('input', renderGrid);
  sortSelect.addEventListener('change', renderGrid);
  uploadBtn.addEventListener('click', () => uploadInput.click());
  uploadInput.addEventListener('change', () => {
    const files = [...(uploadInput.files || [])].filter((file) => file.type.startsWith('image/'));
    if (!files.length) return;
    const stamp = Date.now();
    const created = files.map((file, i) => ({
      id: `upload-${stamp}-${i}`,
      label: file.name.replace(/\.[^.]+$/, ''),
      src: URL.createObjectURL(file),
      custom: true,
    }));
    customItems.unshift(...created);
    filterInput.value = '';
    renderGrid();
    applyItem(created[0]);
    notifyShell(`已上传 ${created.length} 张图片并应用第一张`);
    uploadInput.value = '';
  });
  resetBtn.addEventListener('click', () => {
    fitSelect.value = 'classic';
    applyItem(BUILTIN[0]);
    notifyShell('已恢复默认 Europa 冰原背景');
  });

  // Render once up front so opening is instant; refresh on open via click dispatch.
  renderGrid();
  applyItem(BUILTIN[0]);
  bgFloat.addEventListener('transitionend', () => { if (!rendered) renderGrid(); });
})();
