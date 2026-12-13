/* immich-go UI – front-end. Plain JS, no build step. */
'use strict';

const TOKEN = document.querySelector('meta[name="igui-token"]').content;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

// ---------------------------------------------------------------- helpers
// Let replaceChildren take the same loose children as h(): nested arrays, null, false.
{
  const native = Element.prototype.replaceChildren;
  Element.prototype.replaceChildren = function (...kids) {
    return native.apply(this, kids.flat(Infinity).filter((k) => k != null && k !== false));
  };
}
function h(tag, props, ...kids) {
  const el = tag === 'svg' || props?.svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false || k === 'svg') continue;
      if (k === 'class') el.setAttribute('class', v);
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'html') el.innerHTML = v;
      else if (k in el && !(el instanceof SVGElement) && typeof v !== 'string') el[k] = v;
      else if (k === 'value' && 'value' in el) el.value = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

const ICONS = {
  upload: '<path d="M12 16V4m-5 5 5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
  archive: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4"/>',
  stack: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/>',
  google: '<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="9" cy="10" r="2"/><path d="m21 15-4-4-8 8"/>',
  cloud: '<path d="M7 18a5 5 0 1 1 .9-9.9A6 6 0 0 1 19 10a4 4 0 0 1-1 8H7Z"/>',
  picasa: '<circle cx="12" cy="12" r="9"/><path d="M12 3v9l7 5M12 12l-7 5"/>',
  server: '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01"/>',
  album: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',
  filter: '<path d="M3 5h18l-7 8v6l-4 2v-8L3 5Z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
  log: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6Z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
  dots: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  play: '<path d="M7 4v16l13-8L7 4Z"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.9 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  check: '<path d="M5 12l5 5L20 7"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  chev: '<path d="m9 6 6 6-6 6"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6Z"/><path d="M14 3v6h6"/>',
  zip: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6Z"/><path d="M10 4v2m0 2v2m0 2v2m-1 2h2v3H9z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  plug: '<path d="M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0V8ZM12 18v4"/>',
  alert: '<path d="M12 9v4m0 4h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-5m0-3h.01"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  dl: '<path d="M12 4v12m-5-5 5 5 5-5M4 20h16"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  home: '<path d="M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9Z"/>',
  drive: '<rect x="2" y="13" width="20" height="7" rx="2"/><path d="M5 13 7.5 5h9L19 13M6 16.5h.01"/>',
  terminal: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 9 3 3-3 3M13 15h4"/>',
};
function icon(name, cls = '') {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', 'icon ' + cls);
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = ICONS[name] || ICONS.dots;
  return s;
}

async function api(path, opts = {}) {
  const res = await fetch(path, {
    ...opts,
    headers: { 'Content-Type': 'application/json', 'X-IGUI-Token': TOKEN, ...(opts.headers || {}) },
    body: opts.body && typeof opts.body !== 'string' ? JSON.stringify(opts.body) : opts.body,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.error || `HTTP ${res.status}`); e.status = res.status; e.data = data; throw e; }
  return data;
}

function toast(msg, kind = '', action) {
  const t = h('div', { class: 'toast ' + kind, role: 'status' }, h('span', null, msg),
    action ? h('button', { class: 'link-btn', onclick: () => { action.run(); t.remove(); } }, action.label) : null);
  $('#toasts').append(t);
  setTimeout(() => t.remove(), action ? 8000 : 4200);
}

const fmt = {
  n: (x) => (x ?? 0).toLocaleString(),
  dur(ms) {
    if (ms == null || !isFinite(ms)) return '–';
    const s = Math.max(0, Math.round(ms / 1000));
    const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
    return hh ? `${hh}h ${String(mm).padStart(2, '0')}m` : mm ? `${mm}m ${String(ss).padStart(2, '0')}s` : `${ss}s`;
  },
  time: (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
  date: (t) => new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }),
  bytes(b) { if (!b) return ''; const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0; while (b >= 1024 && i < 4) { b /= 1024; i++; } return `${b.toFixed(i ? 1 : 0)} ${u[i]}`; },
};

const LABELS = {
  'api-key': 'API key', 'admin-api-key': 'Admin API key', 'skip-verify-ssl': 'Skip SSL verification', 'api-trace': 'Trace API calls',
  'client-timeout': 'Request timeout', 'device-uuid': 'Device ID', 'time-zone': 'Time zone', 'write-to-folder': 'Write archive to',
  'into-album': 'Put everything in album', 'folder-as-album': 'Folders become albums', 'folder-as-tags': 'Folders become tags',
  'album-path-joiner': 'Album name separator', 'session-tag': 'Tag with session', 'takeout-tag': 'Tag with takeout name', 'people-tag': 'Tag people',
  'sync-albums': 'Recreate albums', 'include-untitled-albums': 'Include untitled albums', 'partner-shared-album': 'Album for partner photos',
  'album-picasa': 'Use Picasa album names', 'from-album-name': 'Only this album', 'date-range': 'Date range', 'include-extensions': 'Only these extensions',
  'exclude-extensions': 'Skip these extensions', 'include-type': 'Only photos or videos', 'ban-file': 'Ignore files matching', 'recursive': 'Include sub-folders',
  'include-archived': 'Include archived', 'include-partner': 'Include partner photos', 'include-trashed': 'Include trashed', 'include-unmatched': 'Include photos without JSON',
  'ignore-sidecar-files': 'Ignore sidecar files', 'date-from-name': 'Date from file name', 'manage-burst': 'Burst photos', 'manage-heic-jpeg': 'HEIC + JPEG pairs',
  'manage-raw-jpeg': 'RAW + JPEG pairs', 'manage-epson-fastfoto': 'Epson FastFoto scans', 'dry-run': 'Dry run', 'overwrite': 'Overwrite server copies',
  'pause-immich-jobs': 'Pause Immich jobs while uploading', 'concurrent-tasks': 'Parallel uploads', 'on-errors': 'On errors', 'log-file': 'Log file',
  'log-level': 'Log level', 'log-type': 'Log format', 'config': 'Config file', 'save-config': 'Save settings to immich-go.yaml', 'no-ui': 'Disable terminal UI',
  'tag': 'Tags', 'memories': 'Import memories as albums', 'server': 'Server address',
};
function label(name) {
  if (LABELS[name]) return LABELS[name];
  const base = name.replace(/^from-/, '');
  if (name.startsWith('from-') && LABELS[base]) return LABELS[base];
  const s = base.replace(/-/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ---------------------------------------------------------------- state
const S = {
  view: 'configure',
  status: null,
  schema: null,
  schemaError: null,
  form: loadForm(),
  conn: {},
  run: null,
  reveal: false,
  flagSearch: '',
  changedOnly: false,
  moreOpen: false,
  showCmd: false,
  matches: {}, // folder + pattern → what it picks up (from /api/match)
};

function loadForm() {
  const def = { mode: 'upload', source: 'from-folder', bySource: {}, shared: {}, remember: false };
  try {
    const f = { ...def, ...JSON.parse(localStorage.getItem('igui.form') || '{}') };
    const secrets = JSON.parse(localStorage.getItem('igui.secrets') || '{}');
    if (f.remember) Object.assign(f.shared, secrets);
    return f;
  } catch { return def; }
}
let saveTimer;
function saveForm() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const f = S.form;
    const shared = {}; const secrets = {};
    for (const [k, v] of Object.entries(f.shared)) (/api-key$/.test(k) ? secrets : shared)[k] = v;
    const bySource = {};
    for (const [key, st] of Object.entries(f.bySource)) {
      const values = {};
      for (const [k, v] of Object.entries(st.values || {})) if (!/api-key$/.test(k)) values[k] = v; else if (f.remember) secrets[k] = v;
      bySource[key] = { values, args: st.args, locs: st.locs };
    }
    localStorage.setItem('igui.form', JSON.stringify({ mode: f.mode, source: f.source, bySource, shared, remember: f.remember }));
    if (f.remember) localStorage.setItem('igui.secrets', JSON.stringify(secrets)); else localStorage.removeItem('igui.secrets');
  }, 250);
}

// Connection flags are shared across sources so you type the server once.
const SHARED = new Set(['server', 'api-key', 'admin-api-key', 'skip-verify-ssl', 'client-timeout', 'device-uuid', 'time-zone',
  'from-server', 'from-api-key', 'from-skip-verify-ssl', 'write-to-folder', 'concurrent-tasks', 'log-level']);

function curMode() { return S.schema?.modes.find((m) => m.id === S.form.mode) || S.schema?.modes[0]; }
function curSource() {
  const m = curMode(); if (!m) return null;
  return m.sources.find((s) => (s.id || null) === (S.form.source || null)) || m.sources[0];
}
function srcKey() { const s = curSource(); return s ? s.command.join(' ') : ''; }
function srcState() {
  const k = srcKey();
  if (!S.form.bySource[k]) S.form.bySource[k] = { values: {}, args: [] };
  const st = S.form.bySource[k];
  st.values = st.values || {}; st.args = st.args || [];
  if (!Array.isArray(st.locs)) { st.locs = st.args.filter((a) => String(a).trim()).map(splitLoc); syncArgs(st); }
  return st;
}

// ---- locations: a folder plus an optional file pattern (takeout-*.zip).
// immich-go expands the wildcards itself, so each location is one argument.
const PRESETS = {
  'from-google-photos': [['Takeout zips', 'takeout-*.zip'], ['Any zip', '*.zip'], ['Whole folder', '']],
  'from-icloud': [['iCloud parts', 'iCloud Photos Part *.zip'], ['Any zip', '*.zip'], ['Whole folder', '']],
};
const DEFAULT_PRESETS = [['Whole folder', ''], ['Zip files', '*.zip']];
function presetsFor(src) { return PRESETS[src?.id] || DEFAULT_PRESETS; }
function defaultPattern(src) { return presetsFor(src)[0][1]; }
function pathSep() { return S.status?.platform === 'win32' ? '\\' : '/'; }
function hasMagic(s) { return /[*?[]/.test(s); }
function splitLoc(arg) {
  const a = String(arg).trim();
  const i = Math.max(a.lastIndexOf('/'), a.lastIndexOf('\\'));
  const base = a.slice(i + 1);
  if (i > 0 && (hasMagic(base) || /\.zip$/i.test(base))) return { folder: a.slice(0, i) || a.slice(0, i + 1), pattern: base };
  return { folder: a, pattern: '' };
}
function composeLoc(l) {
  const folder = l.folder.trim(); const pattern = (l.pattern || '').trim();
  if (!pattern) return folder;
  return /[\\/]$/.test(folder) ? folder + pattern : folder + pathSep() + pattern;
}
function syncArgs(st) { st.args = st.locs.filter((l) => l.folder.trim()).map(composeLoc); }
function getVal(name) { return SHARED.has(name) ? S.form.shared[name] : srcState().values[name]; }
function setVal(name, v) {
  if (SHARED.has(name)) S.form.shared[name] = v; else srcState().values[name] = v;
  saveForm();
}
function effectiveState() {
  const src = curSource(); const st = srcState();
  const values = { ...st.values };
  for (const f of src.flags) if (SHARED.has(f.name) && S.form.shared[f.name] !== undefined) values[f.name] = S.form.shared[f.name];
  return { values, args: st.args.filter((a) => String(a).trim()) };
}
function flagDef(name) { return curSource()?.flags.find((f) => f.name === name); }
function isChanged(f) { return !IGArgs.isDefault(f, effectiveState().values[f.name]); }

// ---------------------------------------------------------------- boot
async function boot() {
  $$('.tabs button').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));
  $('#binPill').addEventListener('click', openBinSettings);
  render();
  await refreshStatus();
  await loadSchema();
  if (S.status?.running) attachRun(S.status.running, true);
}

async function refreshStatus(refresh) {
  try { S.status = await api('/api/status' + (refresh ? '?refresh=1' : '')); }
  catch (e) { S.status = null; toast(e.message, 'err'); }
  renderBinPill();
}

async function loadSchema(refresh) {
  S.schemaError = null;
  try { S.schema = await api('/api/schema' + (refresh ? '?refresh=1' : '')); }
  catch (e) { S.schema = null; S.schemaError = e.message; }
  if (S.schema) {
    if (!S.schema.modes.some((m) => m.id === S.form.mode)) S.form.mode = S.schema.modes[0]?.id;
    const m = curMode();
    if (m && !m.sources.some((s) => (s.id || null) === (S.form.source || null))) S.form.source = m.sources[0]?.id || null;
  }
  render();
}

function renderBinPill() {
  const b = S.status?.bin; const pill = $('#binPill');
  pill.className = 'bin-pill' + (b?.found ? '' : ' bad');
  pill.replaceChildren(h('span', { class: 'dot' }), b?.found ? `immich-go ${b.version}` : 'immich-go not found');
  pill.title = b?.embedded ? `Running from ${b.path}` : b?.found ? `Using ${b.path}. Click to change.` : 'Click to point to immich-go';
}

function setView(v) {
  S.view = v;
  $$('.tabs button').forEach((b) => b.toggleAttribute('aria-current', b.dataset.view === v));
  $$('.tabs button[aria-current]').forEach((b) => b.setAttribute('aria-current', 'page'));
  render();
  window.scrollTo({ top: 0 });
}

function render() {
  const app = $('#app');
  if (S.view === 'configure') app.replaceChildren(renderConfigure());
  else if (S.view === 'run') app.replaceChildren(renderRunView());
  else app.replaceChildren(renderHistory());
}

// ================================================================ SET UP
// The handful of options most people touch; everything else lives in "All options".
const ESSENTIALS = ['into-album', 'folder-as-album', 'sync-albums', 'people-tag', 'tag', 'date-range', 'include-type', 'manage-burst', 'manage-raw-jpeg', 'manage-heic-jpeg', 'from-album-name'];
const PINNED = new Set(['server', 'api-key', 'skip-verify-ssl', 'from-server', 'from-api-key', 'from-skip-verify-ssl', 'write-to-folder', 'dry-run']);

function renderConfigure() {
  if (!S.status) return h('div', { class: 'page' }, h('div', { class: 'skeleton', style: { height: '64px' } }), h('div', { class: 'skeleton', style: { height: '360px' } }));
  if (!S.status.bin?.found) return renderNoBinary();
  if (!S.schema) {
    if (S.schemaError) return h('div', { class: 'page' }, h('div', { class: 'banner err' }, icon('alert'), h('div', null, h('b', null, 'Couldn\'t read immich-go\'s options. '), S.schemaError, ' ', h('button', { class: 'btn sm', onclick: () => loadSchema(true) }, 'Try again'))));
    return h('div', { class: 'page' }, h('div', { class: 'skeleton', style: { height: '64px' } }), h('div', { class: 'skeleton', style: { height: '360px' } }));
  }
  const mode = curMode(); const src = curSource();
  const running = S.status?.running;
  return h('div', { class: 'page setup' },
    running ? h('div', { class: 'banner info' }, h('span', { class: 'spinner' }), h('div', null, 'A run is in progress. ', h('a', { href: '#', onclick: (e) => { e.preventDefault(); setView('run'); } }, 'See progress'))) : null,
    h('header', { class: 'intent' },
      h('div', { class: 'modes', role: 'radiogroup', 'aria-label': 'What to do' }, S.schema.modes.map((m) => h('button', {
        role: 'radio', 'aria-checked': String(m.id === mode.id), class: 'mode',
        onclick: () => {
          S.form.mode = m.id; const mm = curMode();
          if (!mm.sources.some((s) => (s.id || null) === S.form.source)) S.form.source = mm.sources[0].id;
          saveForm(); render();
        },
      }, m.title))),
      h('p', { class: 'mode-blurb' }, mode.blurb)),
    h('div', { class: 'sheet' },
      mode.sources.length > 1 || mode.sources[0].id ? row('From', h('div', { class: 'stack-v' },
        h('div', { class: 'sources', role: 'radiogroup', 'aria-label': 'Source' }, mode.sources.map((s) => h('button', {
          role: 'radio', 'aria-checked': String(S.form.source === s.id), class: 'source',
          onclick: () => { S.form.source = s.id; saveForm(); render(); },
        }, icon(s.icon || 'dots'), s.title))),
        src.blurb && src.id !== 'from-folder' ? h('span', { class: 'hint' }, src.blurb) : null)) : null,
      src.positional ? row(pathsTitle(src), renderPaths(src)) : null,
      hasFlag(src, 'from-server') ? row('Copy from', renderServerBox(src, 'from-')) : null,
      hasFlag(src, 'server') ? row(mode.id === 'archive' ? 'Server' : mode.id === 'stack' ? 'Your server' : 'Upload to', renderServerBox(src, '')) : null,
      hasFlag(src, 'write-to-folder') ? row('Save to', h('div', { class: 'stack-v' }, renderControl(flagDef('write-to-folder')), h('span', { class: 'hint' }, 'Photos are written into YEAR/MONTH folders here.'))) : null,
      renderEssentials(src)),
    renderAllOptions(src),
    h('div', { class: 'actionbar', id: 'actionbar' }, actionBar()));
}

function row(label, ...body) {
  return h('div', { class: 'row-f' }, h('div', { class: 'row-l' }, label), h('div', { class: 'row-c' }, body));
}

function pathsTitle(src) {
  if (src.id === 'from-google-photos') return 'Takeout';
  if (src.id === 'from-icloud') return 'iCloud export';
  return 'Folders';
}
function hasFlag(src, n) { return src.flags.some((f) => f.name === n); }

function renderNoBinary() {
  const b = S.status.bin;
  return h('div', { class: 'page narrow' },
    h('header', { class: 'intent' }, h('h1', { class: 'display' }, 'Find immich-go'), h('p', { class: 'mode-blurb' }, 'This app runs the immich-go command-line tool, which you install separately.', b?.error ? ` (${b.error})` : '')),
    h('div', { class: 'sheet' },
      row('Install it', h('ul', { class: 'plain' },
        h('li', null, 'Windows: ', h('code', null, 'winget install simulot.immich-go')),
        h('li', null, 'macOS or Linux: ', h('code', null, 'brew install immich-go')),
        h('li', null, 'Or unzip a release from ', h('a', { href: 'https://github.com/simulot/immich-go/releases', target: '_blank', rel: 'noopener' }, 'GitHub releases'), ' anywhere.'))),
      row('Or point to it', h('div', { class: 'stack-v' }, h('span', { class: 'hint' }, 'Only needed when immich-go is not on your PATH.'), binPathForm()))));
}

function binPathForm() {
  const inp = h('input', { type: 'text', placeholder: S.status?.platform === 'win32' ? 'C:\\Tools\\immich-go\\immich-go.exe' : '/usr/local/bin/immich-go', value: S.status?.settings?.binPath || '', 'aria-label': 'Path to immich-go' });
  return h('div', { class: 'stack-v' },
    h('div', { class: 'input-group' }, inp,
      h('button', { class: 'btn', onclick: () => openPicker({ title: 'Find the immich-go program', kind: 'file', start: inp.value, onPick: (p) => { inp.value = p; } }) }, 'Browse')),
    h('div', { class: 'inline' },
      h('button', { class: 'btn primary', onclick: async () => {
        try { await api('/api/settings', { method: 'POST', body: { binPath: inp.value } }); await refreshStatus(); await loadSchema(true); closeModal(); toast(S.status.bin.found ? `Using immich-go ${S.status.bin.version}` : S.status.bin.error, S.status.bin.found ? '' : 'err'); }
        catch (e) { toast(e.message, 'err'); }
      } }, 'Save path'),
      h('button', { class: 'btn ghost', onclick: async () => { await refreshStatus(true); await loadSchema(true); } }, 'Search PATH again')));
}

function openBinSettings() {
  const b = S.status?.bin;
  openModal('immich-go program', h('div', { class: 'stack-v' },
    b?.found ? h('p', null, h('b', null, `immich-go ${b.version}`), h('br'), h('code', { class: 'path' }, b.path)) : h('div', { class: 'banner err' }, icon('alert'), h('div', null, h('b', null, 'Not found. '), b?.error || '')),
    b?.embedded ? h('span', { class: 'hint' }, 'This page is built into immich-go and runs this same program for each upload.')
      : [h('span', { class: 'hint' }, 'Leave the path empty to use immich-go from your PATH.'), binPathForm()],
    h('span', { class: 'hint' }, 'Run logs are kept in ', h('code', null, S.status?.logDir || '~/.immich-go-ui/logs'), '.')));
}

// ---------------- paths
// Each location is a folder plus a file pattern; the tray under it lists what
// that picks up, with the part each wildcard matched lit up.
function renderPaths(src) {
  const st = srcState();
  if (!st.locs.length) st.locs.push({ folder: '', pattern: defaultPattern(src) });
  const wrap = h('div', { class: 'stack-v locs' });
  const changed = () => { syncArgs(st); saveForm(); updateBar(); };
  const draw = () => {
    wrap.replaceChildren(
      ...st.locs.map((l, i) => renderLoc(src, st, l, i, { changed, redraw: draw })),
      src.positional.multiple ? h('button', { class: 'link-btn', onclick: () => { st.locs.push({ folder: '', pattern: defaultPattern(src) }); draw(); $$('.loc-folder input', wrap).at(-1)?.focus(); } },
        icon('plus'), 'Add another folder') : null,
      locHint(src));
  };
  draw();
  return wrap;
}

function locHint(src) {
  if (src.id === 'from-google-photos') return h('span', { class: 'hint' }, 'Keep every part of the takeout in one folder: takeout-*.zip picks them all up, so albums and dates match.');
  if (src.id === 'from-icloud') return h('span', { class: 'hint' }, 'Apple sends the export as "iCloud Photos Part 1 of N.zip" files. Already unzipped? Use the whole folder.');
  return null;
}

function renderLoc(src, st, l, i, { changed, redraw }) {
  const n = st.locs.length > 1 ? ` ${i + 1}` : '';
  const tray = h('div', { class: 'tray', 'aria-label': `What folder${n} picks up` });
  const refresh = () => loadMatches(l, tray);
  const later = debounce(refresh, 250);

  const folder = h('input', { type: 'text', value: l.folder, spellcheck: false, autocomplete: 'off', 'aria-label': `Folder${n}`,
    placeholder: (S.status.platform === 'win32' ? 'D:\\' : '/home/me/') + (PRESETS[src.id] ? 'Downloads' : 'Photos'),
    oninput: (e) => { l.folder = e.target.value; changed(); later(); } });
  const pattern = h('input', { type: 'text', value: l.pattern, spellcheck: false, autocomplete: 'off', class: 'mono', 'aria-label': `Files to read in folder${n}`,
    placeholder: 'Whole folder',
    oninput: (e) => { l.pattern = e.target.value; changed(); markPresets(); later(); } });
  const presets = h('div', { class: 'presets', role: 'group', 'aria-label': 'Common choices' },
    presetsFor(src).map(([label, p]) => h('button', { type: 'button', class: 'preset', 'data-p': p,
      onclick: () => { l.pattern = p; pattern.value = p; changed(); markPresets(); refresh(); } }, label)));
  const markPresets = () => $$('.preset', presets).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.p === l.pattern.trim())));
  markPresets();

  const browse = () => openPicker({
    title: 'Choose the folder', kind: 'any', start: l.folder, pattern: l.pattern,
    onPick: (p, entry) => {
      const isFile = entry ? !entry.dir : /\.\w{2,4}$/.test(p);
      if (isFile) { // one file: its folder, and its exact name as the pattern
        const cut = Math.max(p.lastIndexOf('/'), p.lastIndexOf('\\'));
        l.folder = /^[A-Za-z]:$/.test(p.slice(0, cut)) || cut === 0 ? p.slice(0, cut + 1) : p.slice(0, cut);
        l.pattern = p.slice(cut + 1);
      } else l.folder = p;
      folder.value = l.folder; pattern.value = l.pattern; changed(); markPresets(); refresh();
    },
  });

  const el = h('div', { class: 'loc' },
    h('div', { class: 'loc-f loc-folder' }, h('span', { class: 'loc-l' }, 'Folder'),
      h('div', { class: 'input-group' }, folder, h('button', { class: 'btn', type: 'button', onclick: browse }, 'Browse'),
        st.locs.length > 1 ? h('button', { class: 'btn ghost icon-only', type: 'button', 'aria-label': `Remove folder${n}`, title: 'Remove',
          onclick: () => { st.locs.splice(i, 1); changed(); redraw(); } }, icon('x')) : null)),
    h('div', { class: 'loc-f' }, h('span', { class: 'loc-l' }, 'Files'), h('div', { class: 'loc-p' }, pattern, presets)),
    tray);
  drawTray(tray, l, S.matches[matchKey(l)]);
  if (!S.matches[matchKey(l)]) refresh();
  return el;
}

function matchKey(l) { return l.folder.trim() + '\n' + (l.pattern || '').trim(); }

async function loadMatches(l, tray) {
  const key = matchKey(l);
  tray.dataset.want = key;
  if (!l.folder.trim()) { drawTray(tray, l, null); return; }
  const slow = setTimeout(() => tray.classList.add('busy'), 150);
  try {
    const m = await api(`/api/match?dir=${encodeURIComponent(l.folder.trim())}&pattern=${encodeURIComponent((l.pattern || '').trim())}`);
    S.matches[key] = m;
    if (tray.dataset.want === key) drawTray(tray, l, m);
  } catch (e) {
    if (tray.dataset.want === key) drawTray(tray, l, { error: 'failed', message: e.message });
  } finally {
    clearTimeout(slow); if (tray.dataset.want === key) tray.classList.remove('busy');
    updateBar();
  }
}

// A RegExp for the pattern's last part with a group per wildcard, so a name can
// be drawn with the matched parts lit. Same rules as Go's filepath.Match.
function patternRe(pat) {
  let re = '';
  for (let i = 0; i < pat.length; i++) {
    const c = pat[i];
    if (c === '*') re += '(.*?)';
    else if (c === '?') re += '(.)';
    else if (c === '[') { const end = pat.indexOf(']', i + 2); if (end < 0) return null; const cls = pat.slice(i + 1, end); re += '([' + (cls[0] === '^' ? '^' + cls.slice(1) : cls).replace(/\\/g, '\\\\') + '])'; i = end; }
    else re += c.replace(/[.+^${}()|\\/\]]/g, '\\$&');
  }
  try { return new RegExp('^' + re + '$', 'd'); } catch { return null; }
}
function litName(name, pat) {
  const sep = Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\'));
  const dir = name.slice(0, sep + 1); const base = name.slice(sep + 1);
  const re = pat && hasMagic(pat) ? patternRe(pat.split(/[\\/]/).pop()) : null;
  const m = re && re.exec(base);
  if (!m || !m.indices) return [dir ? h('span', { class: 'dim' }, dir) : null, base];
  const out = [dir ? h('span', { class: 'dim' }, dir) : null]; let at = 0;
  for (let g = 1; g < m.indices.length; g++) {
    const [s, e] = m.indices[g]; if (e <= s) continue;
    out.push(base.slice(at, s), h('mark', null, base.slice(s, e))); at = e;
  }
  out.push(base.slice(at));
  return out;
}

function drawTray(tray, l, m) {
  const pat = (l.pattern || '').trim();
  const head = (cls, ...kids) => h('div', { class: 'tray-h ' + cls, role: 'status' }, ...kids);
  if (!l.folder.trim()) {
    tray.replaceChildren(head('idle', 'Choose a folder to see what will be read.')); return;
  }
  if (!m) { tray.replaceChildren(head('idle', 'Looking…')); return; }
  if (m.error === 'not-found') { tray.replaceChildren(head('err', icon('alert'), `No folder at ${l.folder.trim()}. Check the path, or use Browse.`)); return; }
  if (m.error === 'bad-pattern') { tray.replaceChildren(head('err', icon('alert'), m.message || 'This pattern is not valid.')); return; }
  if (m.error) { tray.replaceChildren(head('err', icon('alert'), `Can't read this folder: ${m.message || m.error}`)); return; }

  const use = (label, p) => h('button', { type: 'button', class: 'link-btn', onclick: () => { l.pattern = p; const loc = tray.closest('.loc'); const inp = loc.querySelector('.loc-p input'); inp.value = p; inp.dispatchEvent(new Event('input')); } }, label);
  if (m.whole) {
    const parts = [m.here.folders && plural(m.here.folders, 'folder'), m.here.files && plural(m.here.files, 'file')].filter(Boolean);
    if (!parts.length) { tray.replaceChildren(head('warn', icon('alert'), 'This folder is empty.')); return; }
    tray.replaceChildren(head('ok', h('b', null, 'Whole folder'), `: ${parts.join(' and ')} at the top, sub-folders included.`), trayList(m, ''));
    return;
  }
  if (!m.total) {
    const empty = !m.here.files && !m.here.folders;
    tray.replaceChildren(head('warn', icon('alert'), h('span', null, empty ? 'This folder is empty.' : ['Nothing here matches ', h('code', null, pat), '. Names are case-sensitive.']),
      empty ? null : h('span', { class: 'tray-acts' },
        m.here.zips && pat !== '*.zip' ? use(`Use any zip (${fmt.n(m.here.zips)})`, '*.zip') : null,
        use('Use the whole folder', ''))));
    return;
  }
  const what = [m.files && plural(m.files, 'file'), m.folders && plural(m.folders, 'folder')].filter(Boolean).join(' and ');
  tray.replaceChildren(
    head('ok', h('b', { class: 'num' }, what), m.total === 1 ? ' matches' : ' match', m.bytes ? `, ${fmt.bytes(m.bytes)} in total` : '', '.'),
    trayList(m, pat));
}
function plural(n, w) { return `${fmt.n(n)} ${w}${n === 1 ? '' : 's'}`; }
function trayList(m, pat) {
  return h('div', { class: 'tray-b' },
    h('ul', { class: 'tray-l' }, m.items.map((it) => h('li', null,
      icon(it.dir ? 'folder' : /\.zip$/i.test(it.name) ? 'zip' : 'file'),
      h('span', { class: 'nm', title: it.path }, litName(it.name, pat)),
      it.dir ? h('span', { class: 'sz' }, 'folder') : h('span', { class: 'sz num' }, fmt.bytes(it.size))))),
    m.truncated ? h('div', { class: 'tray-more' }, `Showing ${fmt.n(m.items.length)} of ${fmt.n(m.total)}.`) : null);
}

// ---------------- server
function renderServerBox(src, prefix) {
  const fServer = flagDef(prefix + 'server'), fKey = flagDef(prefix + 'api-key'), fSsl = flagDef(prefix + 'skip-verify-ssl');
  const result = h('div', { class: 'conn', 'aria-live': 'polite' });
  const showRes = (r) => {
    if (!r) { result.replaceChildren(); return; }
    if (r.ok) {
      const bits = [r.user ? `as ${r.user.name || r.user.email}` : '', r.version ? `Immich ${r.version}` : '', r.stats ? `${fmt.n((r.stats.images || 0) + (r.stats.videos || 0))} assets on the server` : ''].filter(Boolean);
      result.replaceChildren(h('span', { class: 'conn-ok' }, icon('check'), `Connected ${bits.shift() || ''}`), bits.length ? h('span', { class: 'hint' }, bits.join(', ')) : null);
    } else {
      const bad = r.steps.find((s) => !s.ok);
      result.replaceChildren(h('span', { class: 'conn-bad' }, icon('x'), ({ 'Reach server': 'Can\'t reach the server', 'API key': 'API key not accepted', 'Server address': 'Enter the server address' })[bad?.label] || 'Couldn\'t connect'), bad?.detail ? h('span', { class: 'hint' }, bad.detail) : null);
    }
  };
  showRes(S.conn[prefix]);
  const btn = h('button', { class: 'btn', onclick: async () => {
    btn.disabled = true; btn.replaceChildren(h('span', { class: 'spinner' }), 'Testing…');
    try {
      const r = await api('/api/test-connection', { method: 'POST', body: { server: getVal(prefix + 'server'), apiKey: getVal(prefix + 'api-key'), skipVerify: !!getVal(prefix + 'skip-verify-ssl') } });
      S.conn[prefix] = r; showRes(r); updateBar();
    } catch (e) { toast(e.message, 'err'); }
    btn.disabled = false; btn.replaceChildren('Test connection');
  } }, 'Test connection');
  return h('div', { class: 'stack-v' },
    h('div', { class: 'pair' },
      fServer && h('label', { class: 'field' }, h('span', { class: 'lbl' }, 'Address'), renderControl(fServer)),
      fKey && h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'API key ', h('a', { class: 'hint-link', href: '#', onclick: (e) => { e.preventDefault(); explainKey(); } }, 'Where do I get one?')), renderControl(fKey))),
    h('div', { class: 'inline wrap' }, btn, result),
    h('div', { class: 'inline wrap quiet' },
      fSsl && h('label', { class: 'check' }, renderControl(fSsl), 'Accept self-signed certificates'),
      prefix === '' ? h('label', { class: 'check' },
        h('input', { type: 'checkbox', checked: !!S.form.remember, onchange: (e) => { S.form.remember = e.target.checked; saveForm(); } }),
        'Remember API keys in this browser (unencrypted)') : null));
}

function explainKey() {
  openModal('Get an Immich API key', h('ol', { class: 'steps' },
    h('li', null, 'Open Immich in your browser and sign in.'),
    h('li', null, 'Click your avatar, then ', h('b', null, 'Account Settings'), '.'),
    h('li', null, 'Open ', h('b', null, 'API Keys'), ' and click ', h('b', null, 'New API Key'), '.'),
    h('li', null, 'Name it "immich-go", allow all permissions, and paste the key here.'),
    h('li', null, 'Pausing server jobs during upload needs an admin key. Without one, turn off "Pause Immich jobs" in All options.')));
}

// ---------------- options
function renderEssentials(src) {
  const list = ESSENTIALS.map(flagDef).filter((f) => f && !f.managed).slice(0, 5);
  if (!list.length) return null;
  return row('Options', h('div', { class: 'flags' }, list.map((f) => renderFlagRow(f, ''))));
}

function renderAllOptions(src) {
  const shown = new Set(ESSENTIALS.map(flagDef).filter((f) => f && !f.managed).slice(0, 5).map((f) => f.name));
  const flags = src.flags.filter((f) => !PINNED.has(f.name) && !shown.has(f.name));
  const changed = flags.filter(isChanged).length;
  const det = h('details', { class: 'all-options', id: 'allOptions', open: S.moreOpen ? true : null },
    h('summary', null, icon('chev', 'chev'), h('span', null, 'All options'), h('span', { class: 'hint' }, `${flags.length} more flags for `, h('code', null, src.command.join(' '))), changed ? h('span', { class: 'badge accent' }, `${changed} changed`) : null),
    S.moreOpen ? optionsBody(flags) : null);
  det.addEventListener('toggle', () => {
    S.moreOpen = det.open;
    if (det.open && !det.querySelector('.opt-body')) det.append(optionsBody(flags));
  });
  return det;
}

function optionsBody(flags) {
  const q = S.flagSearch.trim().toLowerCase();
  const visible = flags.filter((f) => (!q || f.name.includes(q) || label(f.name).toLowerCase().includes(q) || f.description.toLowerCase().includes(q)) && (!S.changedOnly || isChanged(f)));
  const changed = flags.filter(isChanged).length;
  const groups = [];
  for (const g of S.schema.groups) {
    const gf = visible.filter((f) => f.group === g.id);
    if (gf.length) groups.push(h('section', { class: 'opt-group' }, h('h3', null, g.title), h('div', { class: 'flags' }, gf.map((f) => renderFlagRow(f, q)))));
  }
  const search = h('input', { type: 'search', placeholder: 'Search by name or description', value: S.flagSearch, 'aria-label': 'Search options' });
  search.addEventListener('input', debounce(() => { S.flagSearch = search.value; rerenderOptions(); }, 120));
  return h('div', { class: 'opt-body' },
    h('div', { class: 'opt-tools' },
      h('div', { class: 'search' }, icon('search'), search),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: S.changedOnly, onchange: (e) => { S.changedOnly = e.target.checked; rerenderOptions(); } }), `Only changed (${changed})`),
      changed ? h('button', { class: 'btn ghost sm', onclick: () => resetAll(flags) }, icon('undo'), 'Reset all') : null),
    groups.length ? groups : h('div', { class: 'empty' }, S.changedOnly ? 'Nothing changed. Every option is on immich-go\'s default.' : [`No option matches "${S.flagSearch}". `, h('button', { class: 'link-btn', onclick: () => { S.flagSearch = ''; rerenderOptions(); } }, 'Clear search')]));
}

function rerenderOptions() {
  const old = $('#allOptions .opt-body'); if (!old) return;
  const focused = document.activeElement?.type === 'search';
  const src = curSource();
  const shown = new Set(ESSENTIALS.map(flagDef).filter((f) => f && !f.managed).slice(0, 5).map((f) => f.name));
  old.replaceWith(optionsBody(src.flags.filter((f) => !PINNED.has(f.name) && !shown.has(f.name))));
  if (focused) { const s = $('#allOptions input[type=search]'); s.focus(); s.setSelectionRange(s.value.length, s.value.length); }
}

function resetAll(flags) {
  const before = { shared: { ...S.form.shared }, values: { ...srcState().values } };
  for (const f of flags) resetFlag(f);
  render();
  toast('All options reset to defaults', '', { label: 'Undo', run: () => { S.form.shared = before.shared; srcState().values = before.values; saveForm(); render(); } });
}
function resetFlag(f) { if (SHARED.has(f.name)) delete S.form.shared[f.name]; else delete srcState().values[f.name]; saveForm(); }

function hl(text, q) {
  if (!q) return text;
  const i = text.toLowerCase().indexOf(q);
  if (i < 0) return text;
  return [text.slice(0, i), h('mark', null, text.slice(i, i + q.length)), text.slice(i + q.length)];
}

function renderFlagRow(f, q) {
  const ch = isChanged(f);
  const row = h('div', { class: 'flag' + (ch ? ' changed' : '') + (f.managed ? ' locked' : ''), 'data-flag': f.name });
  const defText = describeDefault(f);
  const reset = h('button', { class: 'btn ghost icon-only reset', title: 'Back to default', 'aria-label': `Reset ${label(f.name)} to default`, onclick: () => { resetFlag(f); row.replaceWith(renderFlagRow(f, q)); updateBar(); } }, icon('undo'));
  row.append(
    h('div', { class: 'meta' },
      h('div', { class: 'name' }, h('span', { class: 'title' }, hl(label(f.name), q)), h('code', null, hl('--' + f.name, q))),
      h('div', { class: 'desc' }, hl(f.description, q), !f.description || /[.!?)]$/.test(f.description.trim()) ? null : '.',
        f.managed ? h('span', { class: 'def' }, ' ', f.managedReason) : defText ? h('span', { class: 'def' }, ` Default: ${defText}.`) : null,
        f.note ? h('span', { class: 'def' }, ' ', f.note) : null),
      f.builtin ? h('div', { class: 'chips static' }, f.builtin.map((b) => h('span', { class: 'chip builtin' }, b))) : null),
    h('div', { class: 'ctl' }, f.managed ? h('span', { class: 'hint' }, 'Set by this app') : renderControl(f, () => {
      const c = isChanged(f); row.classList.toggle('changed', c);
    }), f.managed ? null : reset));
  return row;
}

function describeDefault(f) {
  if (f.widget === 'bool') return f.default ? 'on' : 'off';
  if (f.widget === 'list') return '';
  if (f.rawDefault == null || f.rawDefault === '') return '';
  return f.rawDefault;
}

// The single place a value widget is built. onChange runs after state is saved.
function renderControl(f, onChange) {
  const v = getVal(f.name);
  const commit = (val) => { setVal(f.name, val); onChange && onChange(); updateBar(); };
  switch (f.widget) {
    case 'bool': {
      const cb = h('input', { type: 'checkbox', checked: v === undefined ? !!f.default : !!v, 'aria-label': label(f.name), onchange: (e) => commit(e.target.checked) });
      return h('span', { class: 'switch' }, cb, h('span'));
    }
    case 'select': {
      return h('select', { 'aria-label': label(f.name), onchange: (e) => commit(e.target.value) },
        f.choices.map((c) => h('option', { value: c, selected: String(v ?? f.default) === c ? true : null }, c === '' ? (f.type === 'IncludeType' ? 'Photos & videos' : '(none)') : c)));
    }
    case 'number': {
      return h('input', { type: 'number', value: v ?? '', placeholder: f.default ?? '', 'aria-label': label(f.name), min: f.name.includes('concurrent') ? 1 : null, max: f.name.includes('concurrent') ? 20 : null, oninput: (e) => commit(e.target.value === '' ? undefined : Number(e.target.value)) });
    }
    case 'secret': {
      const inp = h('input', { type: 'password', value: v ?? '', placeholder: 'Paste the key', autocomplete: 'off', spellcheck: false, 'aria-label': label(f.name), oninput: (e) => commit(e.target.value) });
      const eye = h('button', { class: 'btn', type: 'button', title: 'Show / hide', 'aria-label': 'Show or hide key', onclick: () => { inp.type = inp.type === 'password' ? 'text' : 'password'; eye.replaceChildren(icon(inp.type === 'password' ? 'eye' : 'eyeOff')); } }, icon('eye'));
      return h('div', { class: 'input-group' }, inp, eye);
    }
    case 'path': {
      const inp = h('input', { type: 'text', value: v ?? '', placeholder: f.placeholder || '', 'aria-label': label(f.name), oninput: (e) => commit(e.target.value) });
      return h('div', { class: 'input-group' }, inp, h('button', { class: 'btn', type: 'button', onclick: () => openPicker({ title: label(f.name), kind: f.pathKind === 'dir' ? 'dir' : 'any', start: inp.value, onPick: (p) => { inp.value = p; commit(p); } }) }, 'Browse'));
    }
    case 'list': {
      const items = Array.isArray(v) ? [...v] : [];
      const wrap = h('div', { class: 'chips', onclick: () => input.focus() });
      const input = h('input', { type: 'text', placeholder: items.length ? '' : (f.placeholder || 'Type and press Enter'), 'aria-label': label(f.name) });
      const draw = () => {
        wrap.replaceChildren(...items.map((it, i) => h('span', { class: 'chip' }, it, h('button', { type: 'button', 'aria-label': `Remove ${it}`, onclick: (e) => { e.stopPropagation(); items.splice(i, 1); commit([...items]); draw(); input.focus(); } }, '×'))), input);
        input.placeholder = items.length ? '' : (f.placeholder || 'Type and press Enter');
      };
      const add = () => {
        const parts = f.type === 'ExtensionList' ? input.value.split(/[,\s]+/) : [input.value];
        let added = false;
        for (let p of parts) { p = p.trim(); if (!p) continue; if (f.type === 'ExtensionList' && !p.startsWith('.')) p = '.' + p; if (!items.includes(p)) { items.push(p); added = true; } }
        input.value = '';
        if (added) { commit([...items]); draw(); input.focus(); }
      };
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || (e.key === ',' && f.type !== 'FileList')) { e.preventDefault(); add(); }
        else if (e.key === 'Backspace' && !input.value && items.length) { items.pop(); commit([...items]); draw(); input.focus(); }
      });
      input.addEventListener('blur', add);
      draw();
      return wrap;
    }
    case 'daterange': {
      const inp = h('input', { type: 'text', value: v ?? '', placeholder: 'any date', 'aria-label': label(f.name), oninput: (e) => { commit(e.target.value.trim()); check(); } });
      const msg = h('div', { class: 'small', style: { color: 'var(--err)' } });
      const check = () => { const val = inp.value.trim(); msg.textContent = !val || /^\d{4}(-\d{2}(-\d{2})?)?(,\d{4}(-\d{2}(-\d{2})?)?)?$/.test(val) ? '' : 'Use YYYY, YYYY-MM, YYYY-MM-DD or two of them separated by a comma'; };
      const y = new Date().getFullYear();
      const preset = (txt, val) => h('button', { class: 'btn ghost sm', type: 'button', onclick: () => { inp.value = val; commit(val); check(); } }, txt);
      check();
      return h('div', { class: 'stack-v', style: { gap: '6px' } }, inp, h('div', { class: 'row', style: { gap: '2px', flexWrap: 'wrap' } }, preset(String(y), String(y)), preset(String(y - 1), String(y - 1)), preset('Last 30 days', `${isoDay(-30)},${isoDay(0)}`), preset('Clear', '')), msg);
    }
    case 'onerrors': {
      const cur = String(v ?? f.default ?? 'stop');
      const isN = /^\d+$/.test(cur);
      const num = h('input', { type: 'number', min: 1, value: isN ? cur : 10, style: { width: '90px', flex: 'none' }, 'aria-label': 'Max errors', oninput: (e) => commit(String(e.target.value || 1)) });
      num.hidden = !isN;
      const sel = h('select', { 'aria-label': label(f.name), onchange: (e) => { const val = e.target.value; num.hidden = val !== 'n'; commit(val === 'n' ? String(num.value || 10) : val); } },
        h('option', { value: 'stop', selected: cur === 'stop' ? true : null }, 'Stop at first error'),
        h('option', { value: 'continue', selected: cur === 'continue' ? true : null }, 'Keep going'),
        h('option', { value: 'n', selected: isN ? true : null }, 'Allow up to N errors'));
      return h('div', { class: 'row' }, sel, num);
    }
    default: {
      return h('input', { type: 'text', value: v ?? '', placeholder: f.placeholder || (f.default ? String(f.default) : ''), 'aria-label': label(f.name), spellcheck: false, oninput: (e) => commit(e.target.value) });
    }
  }
}
function isoDay(off) { const d = new Date(Date.now() + off * 864e5); return d.toISOString().slice(0, 10); }
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

// ---------------- action bar (sticky)
// Returns the first thing stopping a start, in words that say what to do.
function blocker() {
  const src = curSource(); const st = effectiveState(); const mode = curMode();
  if (S.status?.running) return 'Another run is in progress';
  if (src.positional && !st.args.length) return mode.id === 'archive' ? 'Add a folder to archive' : 'Add a folder to upload from';
  if (src.positional) {
    for (const l of srcState().locs) {
      const m = S.matches[matchKey(l)];
      if (!l.folder.trim() || !m) continue;
      if (m.error === 'not-found') return `Folder not found: ${l.folder.trim()}`;
      if (m.error === 'bad-pattern') return 'Fix the file pattern';
      if (!m.whole && !m.total) return `Nothing matches ${l.pattern.trim()}`;
    }
  }
  for (const pre of ['from-', '']) {
    if (!hasFlag(src, pre + 'server')) continue;
    const who = pre ? 'source server' : 'server';
    const sv = st.values[pre + 'server'];
    if (!sv) return `Enter the ${who} address`;
    if (!/^https?:\/\//i.test(sv)) return `Start the ${who} address with http:// or https://`;
    if (!st.values[pre + 'api-key']) return `Paste the ${pre ? "source server " : ""}API key`;
  }
  if (hasFlag(src, 'write-to-folder') && !st.values['write-to-folder']) return 'Choose where to save the archive';
  const ct = st.values['concurrent-tasks'];
  if (ct && (ct < 1 || ct > 20)) return 'Set parallel uploads between 1 and 20';
  return null;
}

function actionBar() {
  const src = curSource(); const st = effectiveState(); const mode = curMode();
  const block = blocker();
  const dry = !!st.values['dry-run'];
  const verb = mode.id === 'archive' ? 'Start archive' : mode.id === 'stack' ? 'Start stacking' : 'Start upload';
  const cmd = IGArgs.displayCommand(src, st, { mask: !S.reveal });
  const changed = src.flags.filter((f) => !f.managed && !PINNED.has(f.name) && isChanged(f)).length;
  return [
    S.showCmd ? h('div', { class: 'cmd-panel' },
      h('div', { class: 'cmd', html: colorCmd(cmd) }),
      h('div', { class: 'inline' },
        h('span', { class: 'hint grow' }, 'This is exactly what runs. The app also adds --log-file to follow progress.'),
        h('button', { class: 'btn ghost sm', onclick: () => { S.reveal = !S.reveal; updateBar(); } }, icon(S.reveal ? 'eyeOff' : 'eye'), S.reveal ? 'Hide keys' : 'Show keys'),
        h('button', { class: 'btn ghost sm', onclick: () => { navigator.clipboard.writeText(cmd); toast(S.reveal ? 'Command copied, with keys' : 'Command copied, keys masked'); } }, icon('copy'), 'Copy'))) : null,
    h('div', { class: 'bar-row' },
      hasFlag(src, 'dry-run') ? h('label', { class: 'check dry', title: 'Go through everything but change nothing' }, renderControl(flagDef('dry-run'), () => { const r = $('.flag[data-flag="dry-run"]'); if (r) r.replaceWith(renderFlagRow(flagDef('dry-run'), '')); }), 'Dry run') : null,
      h('button', { class: 'link-btn', 'aria-expanded': String(!!S.showCmd), onclick: () => { S.showCmd = !S.showCmd; updateBar(); } }, icon('terminal'), S.showCmd ? 'Hide command' : 'Show command', changed ? h('span', { class: 'hint' }, ` (${changed} ${changed === 1 ? 'option' : 'options'} changed)`) : null),
      h('span', { class: 'grow' }),
      block ? h('span', { class: 'why', id: 'whyBlocked' }, block) : null,
      h('button', { class: 'btn primary lg', disabled: block ? true : null, 'aria-describedby': block ? 'whyBlocked' : null, onclick: startRun }, icon('play'), dry ? 'Start dry run' : verb)),
  ];
}
function updateBar() { const b = $('#actionbar'); if (b) b.replaceChildren(...actionBar()); }

function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function colorCmd(cmd) {
  const parts = cmd.match(/'(?:[^']|'')*'|--[\w-]+=(?:'(?:[^']|'')*'|\S+)|\S+/g) || [];
  return parts.map((p, i) => {
    if (i === 0) return `<span class="bin">${esc(p)}</span>`;
    if (p.startsWith('--')) { const eq = p.indexOf('='); return eq < 0 ? `<span class="fl">${esc(p)}</span>` : `<span class="fl">${esc(p.slice(0, eq + 1))}</span><span class="val">${esc(p.slice(eq + 1))}</span>`; }
    if (i <= 2 && /^[a-z-]+$/.test(p)) return `<span class="sub">${esc(p)}</span>`;
    return `<span class="arg">${esc(p)}</span>`;
  }).join(' ');
}

async function startRun() {
  const st = effectiveState();
  const body = { mode: S.form.mode, source: curSource().id, values: st.values, args: st.args };
  try {
    const { id } = await api('/api/runs', { method: 'POST', body });
    await refreshStatus();
    attachRun(id, true);
  } catch (e) { toast(e.message, 'err'); }
}

// ================================================================ PROGRESS
function renderRunView() {
  const r = S.run;
  if (!r) {
    return h('div', { class: 'page narrow' }, h('div', { class: 'empty big' },
      h('p', { class: 'display-s' }, 'Nothing running'),
      h('p', null, 'Set up an upload and press Start. Its progress shows here.'),
      h('div', { class: 'inline center' }, h('button', { class: 'btn primary', onclick: () => setView('configure') }, 'Set up a run'), h('button', { class: 'btn ghost', onclick: () => setView('history') }, 'See past runs'))));
  }
  r.full = true;
  const root = h('div', { class: 'page run', id: 'runRoot' },
    h('div', { id: 'runHead' }), h('div', { id: 'runBanner' }),
    h('section', { class: 'sheet progress', id: 'runProgress' },
      h('div', { id: 'runStats' }),
      h('div', { class: 'phases', id: 'runPhases' }),
      h('div', { class: 'grid-wrap' }, h('canvas', { id: 'grid', role: 'img', 'aria-label': 'One square per photo or video, coloured by what happened to it' }), h('div', { class: 'grid-empty', id: 'gridEmpty' })),
      h('div', { class: 'legend', id: 'legend', role: 'group', 'aria-label': 'Filter the activity list' })),
    h('section', { class: 'sheet tabsheet' }, h('div', { class: 'subtabs', role: 'tablist', id: 'runSubtabs' }), h('div', { id: 'runTabBody' })));
  queueMicrotask(() => updateRunView());
  return root;
}

function updateRunView() {
  const r = S.run; if (!r || !$('#runRoot')) return;
  const d = r.d;
  if (!d) { $('#runHead').replaceChildren(h('div', { class: 'skeleton', style: { height: '48px', width: '50%' } })); return; }
  const full = r.full; r.full = false;
  $('#runHead').replaceChildren(runHeader(r));
  $('#runBanner').replaceChildren(...runBanners(r));
  $('#runStats').replaceChildren(statsLine(r));
  $('#runPhases').replaceChildren(...phaseBar(r));
  drawGrid(r);
  renderLegend(r);
  renderSubtabs(r, full);
}

function elapsed(d) { return (d.endedAt || (Date.now() - (S.run?.clockSkew || 0))) - d.startedAt; }

function runTitle(d) {
  const mode = d.meta?.mode || 'upload';
  const noun = { upload: 'Upload', archive: 'Archive', stack: 'Stacking' }[mode] || 'Run';
  const ing = { upload: 'Uploading', archive: 'Archiving', stack: 'Stacking' }[mode] || 'Running';
  const n = d.cat?.error || 0;
  return {
    running: d.meta?.dryRun ? `${ing} (dry run)` : ing,
    done: `${noun} finished`,
    partial: `${noun} finished with ${fmt.n(n)} ${n === 1 ? 'error' : 'errors'}`,
    failed: `${noun} failed`,
    stopped: `${noun} stopped`,
  }[d.status] || noun;
}

function runSubtitle(d) {
  const m = S.schema?.modes.find((x) => x.id === d.meta?.mode);
  const s = m?.sources.find((x) => x.id === d.meta?.source);
  const paths = d.meta?.paths || [];
  const from = paths.length ? (paths.length === 1 ? paths[0] : `${paths[0]} and ${paths.length - 1} more`) : s?.id ? s.title : '';
  const to = d.meta?.server ? d.meta.server.replace(/^https?:\/\//, '').replace(/\/+$/, '') : '';
  return [from && h('span', null, 'From ', h('b', null, from)), to && d.meta?.mode === 'upload' && h('span', null, ' to ', h('b', null, to))];
}

function runHeader(r) {
  const d = r.d;
  const running = d.status === 'running';
  return h('header', { class: 'run-head' },
    h('div', { class: 'grow' },
      h('h1', { class: 'display ' + d.status }, runTitle(d)),
      h('p', { class: 'sub' }, runSubtitle(d)),
      h('p', { class: 'hint', id: 'elapsed' }, elapsedText(d))),
    running ? h('button', { class: 'btn danger', onclick: stopRun }, icon('stop'), 'Stop') : h('div', { class: 'inline' },
      h('a', { class: 'btn ghost', href: `/api/runs/${d.id}/log?token=${encodeURIComponent(TOKEN)}`, download: '' }, icon('dl'), 'Download log'),
      h('button', { class: 'btn primary', onclick: () => setView('configure') }, 'New run')));
}
function elapsedText(d) { return d.status === 'running' ? `Running for ${fmt.dur(elapsed(d))}` : `Took ${fmt.dur(elapsed(d))}, started ${fmt.time(d.startedAt)}`; }

function runBanners(r) {
  const d = r.d; const out = [];
  if (d.status === 'failed') {
    // immich-go prints "Error: <reason>" followed by the usage text; show the reason
    let errIdx = -1;
    for (let i = r.console.length - 1; i >= 0; i--) if (/^Error:/.test(r.console[i].text)) { errIdx = i; break; }
    let why = '';
    if (errIdx >= 0) { why = r.console[errIdx].text.replace(/^Error:\s*/, ''); for (let i = errIdx + 1; i < r.console.length && i < errIdx + 4 && r.console[i].text && !/^Usage:/.test(r.console[i].text); i++) why += '\n' + r.console[i].text; }
    if (!why) why = (r.errors[r.errors.length - 1]?.detail || r.errors[r.errors.length - 1]?.msg || 'See the console in Details.');
    out.push(h('div', { class: 'banner err' }, icon('alert'), h('div', null, h('b', null, `immich-go stopped with exit code ${d.exitCode}.`), hint(why),
      h('pre', { class: 'why-text' }, why.slice(0, 800)))));
  }
  if (d.status === 'stopped' && d.meta?.mode !== 'archive') {
    out.push(h('div', { class: 'banner warn' }, icon('alert'), h('div', null, h('b', null, 'Stopped before immich-go could tidy up. '),
      'If "Pause Immich jobs" was on, resume them in Immich under Administration, Jobs. Running the same upload again is safe: files already on the server are skipped.')));
  }
  if (d.status === 'partial' || (d.status === 'done' && d.cat.error)) {
    // with --on-errors=stop (the default) immich-go gives up at the first failures
    const left = d.cat.discovered - d.cat.processed - d.cat.skipped - d.cat.discarded - d.cat.error;
    const early = d.status === 'partial' && left > 0
      ? `immich-go stopped early, so ${fmt.n(left)} ${left === 1 ? 'file was' : 'files were'} not tried. To keep going past failures, set "On errors" to "Keep going" under All options.` : '';
    out.push(h('div', { class: 'banner warn' }, icon('alert'), h('div', null, `${fmt.n(d.cat.error)} ${d.cat.error === 1 ? 'file' : 'files'} failed. ${early}The Errors tab lists them. Running it again only sends what is missing. `,
      h('button', { class: 'link-btn', onclick: () => { r.tab = 'errors'; r.full = true; updateRunView(); $('#runSubtabs')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }, 'Show errors'))));
  } else if (d.status === 'done') {
    out.push(h('div', { class: 'banner ok' }, icon('check'), h('div', null, doneSentence(d))));
  }
  return out;
}
function hint(why) {
  const tips = [
    [/ping API|connect(ex)?:|ECONNREFUSED|no such host|actively refused/i, 'immich-go couldn\'t reach the server. Check the address and port (usually 2283) and that the server is running, then use Test connection in Set up.'],
    [/401|Unauthorized|Invalid API key/i, 'The server rejected the API key. Create a new one in Immich under Account Settings, API Keys.'],
    [/403|Forbidden|Missing required permission/i, 'The API key is missing a permission. Allow more permissions, or turn off "Pause Immich jobs" if it is not an admin key.'],
    [/x509|certificate/i, 'The server\'s certificate isn\'t trusted. If it is self-signed, tick "Accept self-signed certificates".'],
    [/no such file|cannot find|The system cannot find/i, 'One of the folders doesn\'t exist. Check the paths in Set up.'],
  ];
  const t = tips.find(([re]) => re.test(why));
  return t ? h('p', { class: 'tip' }, t[1]) : null;
}
function doneSentence(d) {
  const c = d.counts; const bits = [];
  if (c.uploaded) bits.push(`${fmt.n(c.uploaded)} uploaded`);
  if (c.archived) bits.push(`${fmt.n(c.archived)} archived`);
  if (c.serverDuplicate) bits.push(`${fmt.n(c.serverDuplicate)} already on the server`);
  if (d.cat.discarded) bits.push(`${fmt.n(d.cat.discarded)} skipped`);
  if (c.stacked) bits.push(`${fmt.n(c.stacked)} stacked`);
  if (!bits.length) return 'immich-go finished without handling any photos. Check the folders and filters.';
  const s = bits.length > 1 ? bits.slice(0, -1).join(', ') + ' and ' + bits[bits.length - 1] : bits[0];
  return s.charAt(0).toUpperCase() + s.slice(1) + '.' + (d.meta?.dryRun ? ' Dry run, so nothing was changed.' : '');
}

const PHASES = {
  upload: [['connecting', 'Connect'], ['indexing', 'Read server'], ['scanning', 'Scan files'], ['uploading', 'Upload'], ['finishing', 'Tidy up']],
  archive: [['scanning', 'Scan files'], ['uploading', 'Write files']],
  stack: [['connecting', 'Connect'], ['scanning', 'Read server'], ['uploading', 'Stack']],
};
function phaseBar(r) {
  const d = r.d;
  const list = PHASES[d.meta?.mode] || PHASES.upload;
  const reached = new Set(d.milestones.map((m) => m.id));
  if (reached.has('connected')) reached.add('connecting');
  if (reached.has('archive')) reached.add('scanning');
  if (d.progress) { reached.add('connecting'); reached.add('indexing'); }
  let lastIdx = -1;
  list.forEach(([id], i) => { if (reached.has(id)) lastIdx = i; });
  const running = d.status === 'running';
  const ok = d.status === 'done' || d.status === 'partial';
  return list.map(([id, txt], i) => {
    let cls = 'todo';
    if (ok || i < lastIdx) cls = 'done';
    else if (i === lastIdx || (lastIdx < 0 && i === 0)) cls = running ? 'now' : 'halted';
    const ms = d.milestones.find((m) => m.id === id);
    return h('span', { class: 'phase ' + cls, title: ms ? `${ms.label} at ${fmt.time(ms.t)}` : '', 'aria-current': cls === 'now' ? 'step' : null }, txt);
  });
}

function rate(r) {
  const s = r.samples; if (s.length < 2) return 0;
  const last = s[s.length - 1];
  let first = s[0];
  for (let i = s.length - 1; i >= 0; i--) { if (last.t - s[i].t > 15000) { first = s[i]; break; } first = s[i]; }
  const dt = (last.t - first.t) / 1000;
  return dt > 0.5 ? (last.done - first.done) / dt : 0;
}

function totals(d) {
  const c = d.cat;
  const done = c.processed + c.skipped + c.discarded + c.error;
  return { done, total: Math.max(c.discovered, done) };
}

function statsLine(r) {
  const d = r.d;
  const { done, total } = totals(d);
  const pct = total ? Math.min(100, (done / total) * 100) : 0;
  const running = d.status === 'running';
  const rt = rate(r);
  // immich-go keeps finding files while it uploads, so the total can still grow
  const scanning = running && (d.phase === 'scanning' || (r.lastDisc && Date.now() - r.lastDisc < 10000));
  const eta = running && rt > 0 && total > done ? ((total - done) / rt) * 1000 : null;
  const noun = d.meta?.mode === 'stack' ? 'assets' : 'files';
  return h('div', { class: 'stats' },
    h('div', { class: 'pct', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(pct), 'aria-label': 'Progress' }, total ? Math.floor(pct) : '0', h('span', null, '%')),
    h('dl', { class: 'facts' },
      h('div', null, h('dt', null, 'Handled'), h('dd', null, `${fmt.n(done)} of ${fmt.n(total)}${scanning ? '+' : ''} ${noun}`)),
      h('div', null, h('dt', null, 'Speed'), h('dd', null, running ? (rt ? `${rt.toFixed(rt < 10 ? 1 : 0)} per second` : 'Measuring…') : `${(done / Math.max(1, elapsed(d) / 1000)).toFixed(1)} per second on average`)),
      running ? h('div', null, h('dt', null, 'Time left'), h('dd', null, eta != null ? `About ${fmt.dur(eta)}${scanning ? ', still finding files' : ''}` : scanning ? 'Still finding files' : 'Working it out…')) : null,
      running && d.progress && d.progress.immichRead < 100 ? h('div', null, h('dt', null, 'Reading server'), h('dd', null, `${d.progress.immichRead}%`)) : null));
}

// ---- contact sheet: one frame per asset, in the order they finished
const GRID_CATS = ['processed', 'skipped', 'discarded', 'error'];
function trackSeq(r, prev, d) {
  if (!r.seq) r.seq = [];
  const push = (cat, n) => { if (n <= 0) return; const last = r.seq[r.seq.length - 1]; if (last && last[0] === cat) last[1] += n; else r.seq.push([cat, n]); };
  if (!prev) { r.seq = []; for (const k of GRID_CATS) push(k, d.cat[k]); return; }
  // interleave this batch's growth so frames look like the real mixed order
  const grow = GRID_CATS.map((k) => [k, Math.max(0, d.cat[k] - prev.cat[k])]);
  let left = grow.reduce((a, [, n]) => a + n, 0);
  const steps = Math.min(left, 12);
  for (let s = 0; s < steps; s++) for (const g of grow) { const n = Math.ceil(g[1] / (steps - s)); push(g[0], n); g[1] -= n; }
}

function drawGrid(r) {
  const cv = $('#grid'); if (!cv) return;
  const d = r.d; const { done, total } = totals(d);
  const empty = $('#gridEmpty');
  const W = cv.parentElement.clientWidth;
  if (!total) {
    cv.width = 0; cv.height = 0; cv.style.height = '0';
    empty.textContent = d.status === 'running' ? 'Looking for photos and videos…' : 'No photos or videos were found.';
    empty.hidden = false; return;
  }
  empty.hidden = true;
  const per = Math.max(1, Math.ceil(total / 3000));
  const N = Math.ceil(total / per);
  let s = 4, gap = 1, cols = 1, rows = 1;
  for (const size of [18, 14, 12, 10, 8, 6, 5, 4]) {
    s = size; gap = size >= 8 ? 3 : size >= 6 ? 2 : 1;
    cols = Math.max(1, Math.floor((W + gap) / (s + gap)));
    rows = Math.ceil(N / cols);
    if (rows * (s + gap) <= 220) break;
  }
  const H = rows * (s + gap) - gap;
  const dpr = window.devicePixelRatio || 1;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const css = getComputedStyle(document.documentElement);
  const col = { processed: css.getPropertyValue('--f-ok'), skipped: css.getPropertyValue('--f-skip'), discarded: css.getPropertyValue('--f-disc'), error: css.getPropertyValue('--f-err') };
  const wait = css.getPropertyValue('--f-wait');
  const radius = s >= 8 ? 2 : 0;
  let run = 0, runEnd = r.seq?.[0]?.[1] || 0;
  for (let i = 0; i < N; i++) {
    const last = Math.min((i + 1) * per, total) - 1;
    const x = (i % cols) * (s + gap), y = Math.floor(i / cols) * (s + gap);
    if (last < done && r.seq?.length) {
      while (last >= runEnd && run < r.seq.length - 1) { run++; runEnd += r.seq[run][1]; }
      ctx.fillStyle = col[r.seq[run][0]];
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, s, s, radius) : ctx.rect(x, y, s, s); ctx.fill();
      if (r.seq[run][0] === 'error' && s >= 8) { ctx.strokeStyle = css.getPropertyValue('--sheet'); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x + 2.5, y + 2.5); ctx.lineTo(x + s - 2.5, y + s - 2.5); ctx.moveTo(x + s - 2.5, y + 2.5); ctx.lineTo(x + 2.5, y + s - 2.5); ctx.stroke(); }
    } else {
      ctx.strokeStyle = wait; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x + 0.5, y + 0.5, s - 1, s - 1, radius) : ctx.rect(x + 0.5, y + 0.5, s - 1, s - 1); ctx.stroke();
    }
  }
  cv.title = per > 1 ? `Each square is about ${per} files` : '';
}

function renderLegend(r) {
  const d = r.d; const c = d.cat; const arch = d.meta?.mode === 'archive';
  const items = [
    ['all', 'Everything', null, r.events.length ? null : null],
    ['processed', arch ? 'Archived' : d.meta?.mode === 'stack' ? 'Stacked' : 'Uploaded', c.processed],
    arch ? null : ['skipped', 'Already on server', c.skipped],
    ['discarded', 'Skipped', c.discarded],
    ['error', 'Errors', c.error],
  ].filter(Boolean);
  const { done, total } = totals(d);
  $('#legend').replaceChildren(
    ...items.map(([id, txt, n]) => h('button', { class: 'key k-' + id, 'aria-pressed': String(r.filter === id), onclick: () => { r.filter = id; if (r.tab !== 'activity') { r.tab = 'activity'; r.full = true; } updateRunView(); } },
      id !== 'all' ? h('i') : null, txt, n != null ? h('b', null, fmt.n(n)) : null)),
    total > done ? h('span', { class: 'key k-wait static' }, h('i'), 'Waiting', h('b', null, fmt.n(total - done))) : null);
}

// ---- tabs
function renderSubtabs(r, full) {
  const d = r.d;
  const tabs = [['activity', 'Activity'], ['errors', 'Errors', d.errorCount || r.errors.length], ['details', 'Details']];
  if (!tabs.some((t) => t[0] === r.tab)) r.tab = 'activity';
  $('#runSubtabs').replaceChildren(...tabs.map(([id, txt, n]) => h('button', { role: 'tab', 'aria-selected': String(r.tab === id), onclick: () => { r.tab = id; r.full = true; updateRunView(); } },
    txt, n ? h('span', { class: 'n err' }, fmt.n(n)) : null)));
  const body = $('#runTabBody');
  if (full || body.dataset.tab !== r.tab) {
    body.dataset.tab = r.tab;
    body.replaceChildren(...tabShell(r));
  }
  tabUpdate(r, full);
}

function tabShell(r) {
  switch (r.tab) {
    case 'activity': {
      const q = h('input', { type: 'search', placeholder: 'Find a file', value: r.q, 'aria-label': 'Find a file', oninput: debounce((e) => { r.q = e.target.value.toLowerCase(); tabUpdate(r, true); }, 120) });
      const label = { all: 'Everything', processed: 'Uploaded', skipped: 'Already on server', discarded: 'Skipped', error: 'Errors' }[r.filter];
      return [h('div', { class: 'feed-tools' }, h('span', { class: 'hint' }, r.filter === 'all' ? 'Latest first. Pick a colour above to filter.' : ['Showing ', h('b', null, label), '. ', h('button', { class: 'link-btn', onclick: () => { r.filter = 'all'; r.full = true; updateRunView(); } }, 'Show everything')]), h('div', { class: 'search' }, icon('search'), q)),
        h('div', { class: 'feed', id: 'feed' })];
    }
    case 'errors': return [h('div', { class: 'feed', id: 'errfeed' })];
    case 'details': return [h('div', { id: 'details' })];
    default: return [];
  }
}

function tabUpdate(r, force) {
  const d = r.d;
  if (r.tab === 'activity') {
    const feed = $('#feed'); if (!feed) return;
    const list = [];
    for (let i = r.events.length - 1; i >= 0 && list.length < 400; i--) {
      const e = r.events[i];
      if (r.filter !== 'all' && e.cat !== r.filter) continue;
      if (r.q && !String(e.file || '').toLowerCase().includes(r.q)) continue;
      list.push(e);
    }
    const key = `${list[0]?.seq}|${list.length}|${d.status}|${r.filter}`;
    if (!force && feed.dataset.key === key) return;
    feed.dataset.key = key;
    if (!list.length) {
      feed.replaceChildren(h('div', { class: 'empty' }, r.q ? [`No file matches "${r.q}". `, h('button', { class: 'link-btn', onclick: () => { r.q = ''; r.full = true; updateRunView(); } }, 'Clear search')]
        : r.events.length ? 'Nothing here yet.' : d.status === 'running' ? 'Waiting for immich-go to report files…' : 'No file events were recorded.'));
      return;
    }
    feed.replaceChildren(h('table', null, h('tbody', null, list.map((e) => {
      const f = splitFile(e.file);
      return h('tr', null,
        h('td', { class: 'st' }, h('span', { class: 'pill c-' + e.cat }, h('i'), EV_LABEL[e.key] || e.key)),
        h('td', { class: 'f', title: typeof e.file === 'string' ? e.file : '' }, h('span', { class: 'dir' }, f.dir), f.name, evDetail(e) ? h('span', { class: 'x' }, evDetail(e)) : null),
        h('td', { class: 't' }, fmt.time(e.t)));
    }))), r.dropped ? h('div', { class: 'empty small' }, `${fmt.n(r.dropped)} events came too fast to list. The counts above are exact and the log file has every line.`) : null);
  } else if (r.tab === 'errors') {
    const el = $('#errfeed'); if (!el) return;
    if (el.dataset.n === String(r.errors.length) && !force) return;
    el.dataset.n = String(r.errors.length);
    if (!r.errors.length) { el.replaceChildren(h('div', { class: 'empty' }, d.status === 'running' ? 'No errors so far.' : 'No errors.')); return; }
    el.replaceChildren(h('table', null, h('tbody', null, r.errors.slice().reverse().slice(0, 1000).map((e) => {
      const f = splitFile(e.file);
      return h('tr', null,
        h('td', { class: 'st' }, h('span', { class: 'pill c-error' }, h('i'), e.file ? (e.msg || 'Error') : 'Error')),
        h('td', { class: 'f' }, e.file ? [h('span', { class: 'dir' }, f.dir), f.name] : h('span', { class: 'pre' }, e.msg), e.detail ? h('span', { class: 'x pre' }, e.detail) : null),
        h('td', { class: 't' }, fmt.time(e.t)));
    }))));
  } else if (r.tab === 'details') {
    const el = $('#details'); if (!el) return;
    const key = `${d.status}|${r.flags.length}|${r.notices.length}|${d.milestones.length}|${Object.values(d.counts).reduce((a, b) => a + b, 0)}`;
    if (force || el.dataset.key !== key) {
      el.dataset.key = key;
      const open = new Set($$('details[open]', el).map((x) => x.dataset.k));
      if (!el.childElementCount) open.add('run');
      el.replaceChildren(...detailSections(r).map(([k, title, body]) => {
        const det = h('details', { class: 'drawer', 'data-k': k, open: open.has(k) ? true : null }, h('summary', null, icon('chev', 'chev'), title), h('div', { class: 'drawer-b' }, body));
        if (k === 'console') det.addEventListener('toggle', () => { if (det.open) { const c = $('#console'); c.replaceChildren(); c.dataset.seq = '0'; updateConsole(r); } });
        return det;
      }));
    }
    updateConsole(r);
  }
}

function detailSections(r) {
  const d = r.d; const si = d.serverInfo || {}; const c = d.counts;
  const flags = r.flags.slice().sort((a, b) => (a.origin === 'cli' ? 0 : 1) - (b.origin === 'cli' ? 0 : 1) || a.name.localeCompare(b.name));
  const out = [];
  out.push(['run', 'This run', h('dl', { class: 'kvlist' },
    si.version ? [h('dt', null, 'Immich'), h('dd', null, si.version)] : null,
    si.user ? [h('dt', null, 'Signed in as'), h('dd', null, si.user)] : null,
    si.existingAssets != null ? [h('dt', null, 'Assets before'), h('dd', null, fmt.n(si.existingAssets))] : null,
    h('dt', null, 'Command'), h('dd', null, h('code', { class: 'path' }, d.command.join(' '))),
    h('dt', null, 'Process'), h('dd', null, `pid ${d.pid ?? 'unknown'}${d.exitCode != null ? `, exit code ${d.exitCode}` : ''}`),
    h('dt', null, 'Log file'), h('dd', null, h('code', { class: 'path' }, d.logFile), ' ', h('button', { class: 'link-btn', onclick: () => api('/api/reveal', { method: 'POST', body: { target: d.logFile } }).catch((e) => toast(e.message, 'err')) }, 'Show in folder')))]);
  out.push(['timeline', 'Timeline', h('ol', { class: 'timeline' }, d.milestones.map((m) => h('li', null, h('time', null, fmt.time(m.t)), m.label)),
    r.notices.map((n) => h('li', null, h('time', null, fmt.time(n.t)), n.msg, ' ', h('span', { class: 'hint' }, Object.entries(n.attrs || {}).map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`).join(', ')))))]);
  const rows = BREAKDOWN.map(([title, keys]) => {
    const ks = keys.filter((k) => c[k]);
    return ks.length ? [h('tr', { class: 'h' }, h('th', { colspan: 2, scope: 'colgroup' }, title)), ks.map((k) => h('tr', null, h('td', null, h('span', { class: 'pill c-' + catOf(k) }, h('i'), EV_LABEL[k] || k)), h('td', { class: 'n' }, fmt.n(c[k]))))] : null;
  }).filter(Boolean);
  out.push(['counts', 'Every event, counted', rows.length ? h('table', { class: 'breakdown' }, h('tbody', null, rows)) : h('div', { class: 'empty' }, 'No events yet.')]);
  out.push(['flags', 'Settings immich-go used', flags.length ? [h('p', { class: 'hint' }, 'As immich-go reported them. "cli" means set on the command line, the rest came from a config file or a default.'),
    h('table', { class: 'flagtable' }, h('tbody', null, flags.map((f) => h('tr', { class: f.origin }, h('td', null, '--' + f.name), h('td', null, /api-key/.test(f.name) && f.value ? IGArgs.maskSecret(f.value) : String(f.value)), h('td', { class: 'o' }, h('span', { class: 'badge' + (f.origin === 'cli' ? ' accent' : '') }, f.origin))))))]
    : h('div', { class: 'empty' }, 'Waiting for immich-go to print its settings…')]);
  if (d.report) out.push(['report', 'immich-go\'s report', h('pre', { class: 'report' }, d.report)]);
  out.push(['console', 'Console output', h('div', { class: 'console', id: 'console', role: 'log' })]);
  return out;
}

function updateConsole(r) {
  const el = $('#console'); if (!el || !el.closest('details')?.open) return;
  if (!el.dataset.seq) el.dataset.seq = '0';
  const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
  const from = Number(el.dataset.seq);
  const frag = document.createDocumentFragment();
  for (const c of r.console) {
    if (c.seq <= from) continue;
    const lvl = /^(WARN|ERROR)/.exec(c.text)?.[1] || '';
    frag.append(h('div', { class: `${c.stream} ${lvl}` }, h('span', { class: 'ts' }, fmt.time(c.t) + '  '), c.text));
  }
  if (r.console.length) el.dataset.seq = String(r.console[r.console.length - 1].seq);
  el.querySelector('.log-empty')?.remove();
  el.append(frag);
  while (el.childElementCount > 3000) el.firstChild.remove();
  if (!el.childElementCount) el.append(h('div', { class: 'log-empty' }, 'No output yet.'));
  if (atBottom) el.scrollTop = el.scrollHeight;
}

function stopRun() {
  const d = S.run?.d; if (!d) return;
  const arch = d.meta?.mode === 'archive';
  const win = navigator.platform.startsWith('Win');
  openModal(arch ? 'Stop the archive?' : 'Stop the upload?', h('div', { class: 'stack-v' },
    h('p', null, arch ? 'Files written so far stay on disk.' : 'Files already uploaded stay on the server. Running the same upload again picks up what is missing.'),
    !arch && win ? h('p', { class: 'hint' }, 'On Windows immich-go is ended at once, so it can\'t resume paused Immich jobs. You may need to resume them in Immich under Administration, Jobs.') : null),
  [h('span', { class: 'grow' }), h('button', { class: 'btn', onclick: closeModal }, 'Keep running'),
    h('button', { class: 'btn danger', onclick: async () => { closeModal(); try { await api(`/api/runs/${d.id}/stop`, { method: 'POST' }); toast('Stopping…'); } catch (e) { toast(e.message, 'err'); } } }, arch ? 'Stop archive' : 'Stop upload')]);
}

setInterval(() => {
  if (S.view === 'run' && S.run?.d?.status === 'running') {
    const el = $('#elapsed'); if (el) el.textContent = elapsedText(S.run.d);
  }
}, 1000);
window.addEventListener('resize', debounce(() => { if (S.view === 'run' && S.run?.d) drawGrid(S.run); }, 100));

// ================================================================ HISTORY
function renderHistory() {
  const wrap = h('div', { class: 'page' }, h('header', { class: 'intent' }, h('h1', { class: 'display' }, 'History'), h('p', { class: 'mode-blurb' }, 'Your last 50 runs. Open one to see what happened.')),
    h('div', { class: 'sheet flush', id: 'histCard' }, h('div', { class: 'skeleton', style: { height: '200px', margin: '16px' } })));
  api('/api/runs').then((list) => {
    const card = $('#histCard'); if (!card) return;
    if (!list.length) { card.replaceChildren(h('div', { class: 'empty big' }, h('p', null, 'No runs yet. Finished uploads and archives are listed here.'), h('button', { class: 'btn primary', onclick: () => setView('configure') }, 'Set up a run'))); return; }
    card.replaceChildren(h('table', { class: 'hist' },
      h('thead', null, h('tr', null, ['When', 'What', 'Result', 'Files', 'Errors', 'Took'].map((x) => h('th', { scope: 'col' }, x)))),
      h('tbody', null, list.map((it) => {
        const m = S.schema?.modes.find((x) => x.id === it.meta?.mode); const s = m?.sources.find((x) => x.id === it.meta?.source);
        const what = `${m?.title || it.meta?.mode || ''}${s?.id ? ' from ' + s.title : ''}`;
        const res = { done: 'Finished', partial: 'With errors', failed: 'Failed', stopped: 'Stopped', running: 'Running' }[it.status] || it.status;
        const moved = (it.counts?.uploaded || 0) + (it.counts?.archived || 0);
        return h('tr', null,
          h('td', null, h('button', { class: 'link-btn', onclick: () => openHistoryItem(it) }, fmt.date(it.startedAt))),
          h('td', null, what, it.meta?.dryRun ? h('span', { class: 'badge' }, 'dry run') : null),
          h('td', null, h('span', { class: 'status ' + it.status }, it.status === 'running' ? h('span', { class: 'spinner' }) : h('i'), res)),
          h('td', { class: 'n' }, `${fmt.n(moved)} of ${fmt.n(it.cat?.discovered)}`),
          h('td', { class: 'n' + (it.cat?.error ? ' bad' : '') }, fmt.n(it.cat?.error)),
          h('td', { class: 'n' }, fmt.dur((it.endedAt || Date.now()) - it.startedAt)));
      }))));
  }).catch((e) => toast(e.message, 'err'));
  return wrap;
}
function openHistoryItem(it) {
  attachRun(it.id, true);
  // runs from a previous session have no live stream: show the stored summary
  setTimeout(() => { if (S.run && !S.run.d) { applySummary(S.run, { ...it, now: it.endedAt || Date.now() }); S.run.full = true; updateRunView(); } }, 400);
}

// ================================================================ RUN STATE
const CAT = {
  processed: { label: 'Done', color: 'var(--ok)' },
  skipped: { label: 'Already on server', color: 'var(--skip)' },
  discarded: { label: 'Discarded', color: 'var(--disc)' },
  error: { label: 'Error', color: 'var(--err)' },
  discovered: { label: 'Found', color: 'var(--accent)' },
  side: { label: 'Other file', color: 'var(--warn)' },
  info: { label: 'Info', color: 'var(--info)' },
};
const EV_LABEL = {
  discoveredImage: 'Found photo', discoveredVideo: 'Found video', discoveredSidecar: 'Sidecar', discoveredMetadata: 'Metadata', discoveredUnknown: 'Unknown file',
  discoveredBanned: 'Banned file', discoveredUnsupported: 'Unsupported', uploaded: 'Uploaded', upgraded: 'Upgraded on server', metadataUpdated: 'Metadata updated',
  archived: 'Archived', serverDuplicate: 'Already on server', discardedBanned: 'Banned', discardedUnsupported: 'Unsupported', discardedFiltered: 'Filtered out',
  localDuplicate: 'Duplicate in source', notSelected: 'Not selected', serverBetter: 'Server copy is better', uploadFailed: 'Upload failed', serverError: 'Server error',
  fileAccessError: 'Can\'t read file', incomplete: 'Incomplete', associatedMetadata: 'JSON matched', missingMetadata: 'JSON missing', stacked: 'Stacked',
  addedToAlbum: 'Added to album', tagged: 'Tagged', livePhoto: 'Live photo',
};
const BREAKDOWN = [
  ['Discovery', ['discoveredImage', 'discoveredVideo', 'discoveredSidecar', 'discoveredMetadata', 'discoveredUnknown', 'discoveredBanned', 'discoveredUnsupported']],
  ['Processed', ['uploaded', 'upgraded', 'metadataUpdated', 'archived']],
  ['Skipped / discarded', ['serverDuplicate', 'serverBetter', 'localDuplicate', 'discardedFiltered', 'discardedBanned', 'discardedUnsupported', 'notSelected']],
  ['Errors', ['uploadFailed', 'serverError', 'fileAccessError', 'incomplete']],
  ['Extras', ['addedToAlbum', 'tagged', 'stacked', 'livePhoto', 'associatedMetadata', 'missingMetadata']],
];

function newRunState(id) {
  return { id, d: null, events: [], errors: [], console: [], notices: [], flags: [], samples: [], dropped: 0, tab: 'activity', filter: 'all', q: '', es: null, dirty: true, consoleSeq: 0 };
}

function attachRun(id, switchView) {
  if (S.run?.es) S.run.es.close();
  S.run = newRunState(id);
  if (switchView) setView('run');
  const es = new EventSource(`/api/runs/${id}/stream?token=${encodeURIComponent(TOKEN)}`);
  S.run.es = es;
  const r = S.run;
  es.addEventListener('snapshot', (e) => {
    const d = JSON.parse(e.data);
    r.events = d.events; r.errors = d.errors; r.console = d.console; r.notices = d.notices; r.flags = d.flags;
    r.d = null; applySummary(r, d); r.full = true; scheduleRunRender();
  });
  es.addEventListener('batch', (e) => {
    const d = JSON.parse(e.data);
    for (const ev of d.events) if (ev.cat === 'discovered') r.lastDisc = Date.now();
    if (d.events.length) { r.events.push(...d.events); if (r.events.length > 20000) r.events.splice(0, r.events.length - 20000); }
    r.dropped += d.droppedEvents || 0;
    if (d.errors.length) r.errors.push(...d.errors);
    if (d.console.length) { r.console.push(...d.console); if (r.console.length > 4000) r.console.splice(0, r.console.length - 4000); }
    if (d.notices.length) r.notices.push(...d.notices);
    if (d.flags) r.flags = d.flags;
    applySummary(r, d); scheduleRunRender();
  });
  es.onerror = async () => {
    if (r.d && r.d.status !== 'running') { es.close(); return; }
    // closed by server after finishing, or the run is gone (server restarted)
    es.close();
    try {
      const list = await api('/api/runs');
      const item = list.find((x) => x.id === id);
      if (item) { applySummary(r, item); r.full = true; scheduleRunRender(); }
    } catch { /* ignore */ }
    refreshStatus();
  };
}

function applySummary(r, d) {
  const prev = r.d;
  r.d = { ...d, events: undefined, errors: undefined, console: undefined, notices: undefined, flags: undefined };
  r.clockSkew = Date.now() - d.now;
  const done = d.cat.processed + d.cat.skipped + d.cat.discarded + d.cat.error;
  r.samples.push({ t: d.now || Date.now(), done });
  if (r.samples.length > 600) r.samples.shift();
  trackSeq(r, prev, d);
  if (prev && prev.status === 'running' && d.status !== 'running') {
    refreshStatus(); updateLiveDot();
    notifyDone(d);
  }
  updateLiveDot();
}

function notifyDone(d) {
  toast(runTitle(d), d.status === 'failed' ? 'err' : '');
  if (document.hidden && 'Notification' in window && Notification.permission === 'granted') new Notification('immich-go UI', { body: `Run ${d.status}` });
}

function updateLiveDot() { $('.live-dot').hidden = !(S.run?.d?.status === 'running'); }

let rafPending = false;
function scheduleRunRender() {
  if (rafPending) return;
  rafPending = true;
  requestAnimationFrame(() => { rafPending = false; if (S.view === 'run') updateRunView(); });
}


function splitFile(f) {
  if (f == null) return { dir: '', name: '' };
  const s = typeof f === 'string' ? f : JSON.stringify(f);
  const i = s.indexOf(':'); const rest = i > 0 && i < 40 ? s.slice(i + 1) : s;
  const j = Math.max(rest.lastIndexOf('/'), rest.lastIndexOf('\\'));
  return { dir: j >= 0 ? rest.slice(0, j + 1) : '', name: j >= 0 ? rest.slice(j + 1) : rest };
}
function evDetail(e) {
  const a = e.attrs || {};
  return Object.entries(a).map(([k, v]) => (k === 'reason' || k === 'error' ? String(v) : `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`)).join(' · ');
}
function catOf(k) {
  for (const [cat, keys] of [['discovered', ['discoveredImage', 'discoveredVideo']], ['side', ['discoveredSidecar', 'discoveredMetadata', 'discoveredUnknown', 'discoveredBanned', 'discoveredUnsupported']], ['processed', ['uploaded', 'upgraded', 'metadataUpdated', 'archived']], ['skipped', ['serverDuplicate', 'serverBetter']], ['error', ['uploadFailed', 'serverError', 'fileAccessError', 'incomplete']]]) if (keys.includes(k)) return cat;
  return ['localDuplicate', 'discardedFiltered', 'discardedBanned', 'discardedUnsupported', 'notSelected'].includes(k) ? 'discarded' : 'info';
}

// ================================================================ MODAL / PICKER
function openModal(title, body, footer) {
  const m = $('#modal');
  const box = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { class: 'modal-h' }, h('h3', null, title), h('span', { class: 'grow' }), h('button', { class: 'btn ghost sm', 'aria-label': 'Close', onclick: closeModal }, icon('x'))),
    h('div', { class: 'modal-b' }, body), footer ? h('div', { class: 'modal-f' }, footer) : null);
  m.replaceChildren(box); m.hidden = false;
  m.onclick = (e) => { if (e.target === m) closeModal(); };
  document.addEventListener('keydown', escClose);
  setTimeout(() => (box.querySelector('input,button.primary') || box).focus(), 30);
  return box;
}
function escClose(e) { if (e.key === 'Escape') closeModal(); }
function closeModal() { $('#modal').hidden = true; $('#modal').replaceChildren(); document.removeEventListener('keydown', escClose); }

// kind: 'dir' – folders only, 'file' – a file, 'any' – a folder or a file (zip)
// pattern: entries it matches are marked, so you can tell which folder holds them.
function openPicker({ title, kind, start, onPick, pattern }) {
  let selected = null;
  const pat = (pattern || '').trim();
  const re = pat && !/[\\/]/.test(pat) ? patternRe(pat) : null;
  const crumbs = h('div', { class: 'crumbs' });
  const found = h('div', { class: 'fs-found', role: 'status' });
  const list = h('ul', { class: 'fs-list', role: 'listbox', 'aria-label': 'Folder contents' });
  const pathInput = h('input', { type: 'text', placeholder: 'Type or paste a path', spellcheck: false, 'aria-label': 'Path',
    oninput: () => { selected = null; setUseLabel(); } });
  const pick = () => { const v = pathInput.value.trim(); if (!v) return; onPick(v, selected && selected.path === v ? selected : null); closeModal(); };
  const useBtn = h('button', { class: 'btn primary', onclick: pick }, 'Use this folder');
  const setUseLabel = () => { useBtn.textContent = selected && !selected.dir ? 'Use this file' : 'Use this folder'; };
  const go = async (p) => {
    list.replaceChildren(h('li', { class: 'muted', style: { padding: '10px' } }, 'Loading…'));
    try {
      const r = await api('/api/fs?path=' + encodeURIComponent(p || ''));
      selected = null; setUseLabel();
      pathInput.value = r.path || '';
      drawCrumbs(r);
      const entries = r.entries.filter((e) => e.dir || kind !== 'dir');
      const hits = re && !r.roots ? entries.filter((e) => re.test(e.name)).length : 0;
      found.replaceChildren(hits ? [icon('check'), h('span', null, `${plural(hits, 'item')} here ${hits === 1 ? 'matches' : 'match'} `, h('code', null, pat), '. Use this folder to read them.')] : '');
      found.hidden = !hits;
      list.replaceChildren(
        r.parent != null ? h('li', null, h('button', { onclick: () => go(r.parent) }, icon('back'), '..')) : null,
        ...entries.map((e) => {
          const isZip = /\.zip$/i.test(e.name);
          const hit = re && !r.roots && re.test(e.name);
          const b = h('button', { role: 'option', 'aria-selected': 'false', class: (e.dir ? '' : 'file') + (hit ? ' hit' : ''),
            onclick: () => { $$('[role=option]', list).forEach((x) => x.setAttribute('aria-selected', 'false')); b.setAttribute('aria-selected', 'true'); selected = e; pathInput.value = e.path; setUseLabel(); },
            ondblclick: () => { if (e.dir) go(e.path); else { selected = e; pathInput.value = e.path; pick(); } } },
          icon(r.roots ? 'drive' : e.dir ? 'folder' : isZip ? 'zip' : 'file'), h('span', { class: 'nm' }, hit ? litName(e.name, pat) : e.name),
          hit ? h('span', { class: 'vh' }, ' (matches)') : null,
          e.dir ? null : h('span', { class: 'sz' }, fmt.bytes(e.size)));
          return h('li', null, b);
        }),
        !entries.length ? h('li', { class: 'muted', style: { padding: '10px' } }, kind === 'dir' ? 'No sub-folders here.' : 'Empty folder.') : null);
    } catch (e) {
      list.replaceChildren(h('li', { class: 'banner err', style: { margin: '6px 0' } }, icon('alert'), e.message));
    }
  };
  const drawCrumbs = (r) => {
    const parts = []; let acc = '';
    const sep = r.sep || '/';
    if (r.path) {
      const segs = r.path.split(/[\\/]/).filter(Boolean);
      segs.forEach((s, i) => {
        acc = i === 0 ? (/^[A-Za-z]:$/.test(s) ? s + '\\' : sep + s) : acc.replace(/[\\/]$/, '') + sep + s;
        const target = acc;
        parts.push(h('span', { class: 'sep' }, i ? '›' : ''), h('button', { onclick: () => go(target) }, s));
      });
    }
    crumbs.replaceChildren(
      S.status?.platform === 'win32' ? h('button', { onclick: () => go('') }, icon('drive'), 'This PC') : null,
      h('button', { onclick: () => go(r.home) }, icon('home'), 'Home'), h('span', { class: 'sep' }, '|'), ...parts);
  };
  pathInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(pathInput.value.trim()); });
  found.hidden = true;
  openModal(title, h('div', { class: 'stack-v', style: { gap: '10px' } }, crumbs, found, list),
    [h('div', { class: 'grow' }, pathInput), h('button', { class: 'btn', onclick: closeModal }, 'Cancel'), useBtn]);
  const startDir = start && !/\.\w{2,4}$/.test(start) ? start : start ? start.replace(/[\\/][^\\/]*$/, '') : '';
  go(startDir || S.status?.home || '');
}

// ---------------------------------------------------------------- go
boot();
