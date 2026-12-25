'use strict';
/* Job Log - offline completion paperwork. No network calls, no analytics. */

const KEY = 'joblog.v1';
const BAK = 'joblog.v1.bak';
const APP_V = 'v1.0';
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id' + Date.now() + Math.random().toString(16).slice(2));
const esc = (x) => String(x == null ? '' : x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONF = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function todayISO() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function nowHHMM() {
  const d = new Date();
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}
function parts(iso) {
  if (!iso) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return null;
  return { y: +m[1], m: +m[2], d: +m[3] };
}
function fmtLogDate(iso) { const p = parts(iso); return p ? p.d + '-' + MON[p.m - 1] + '-' + p.y : ''; }
function fmtShortDate(iso) { const p = parts(iso); return p ? p.d + '-' + MON[p.m - 1] + '-' + String(p.y).slice(2) : ''; }
function fmtLongDate(iso) { const p = parts(iso); return p ? MONF[p.m - 1] + ' ' + p.d + ', ' + p.y : ''; }
function fmtTime(t) {
  if (!t) return '';
  const m = /^(\d{1,2}):(\d{2})/.exec(t);
  if (!m) return t;
  const h = +m[1];
  return (h === 0 ? '00' : String(h)) + ':' + m[2];
}
function dayDiffInclusive(a, b) {
  const pa = parts(a), pb = parts(b);
  if (!pa || !pb) return '';
  const d1 = Date.UTC(pa.y, pa.m - 1, pa.d), d2 = Date.UTC(pb.y, pb.m - 1, pb.d);
  const n = Math.round((d2 - d1) / 86400000) + 1;
  return n > 0 ? n : '';
}
function weekday(iso) { const p = parts(iso); if (!p) return ''; const d = new Date(p.y, p.m - 1, p.d); return ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][d.getDay()]; }

/* ---------------- state ---------------- */
const blankSettings = () => ({
  bhRep: '', customerRep: '', sdCoordinator: '', section: 'UPPER COMPLETION',
  ticketCompany: 'BAKER HUGHES EHO LTD.', ticketAddress: 'Kilo_11_Kattamya_Ain_El_Shokhna_Road',
  docTitle: 'Job Workbook - Completions',
  docCode: 'OPS-GLB-CWI-107292 Rev: M', docDate: 'Effective Date: 24-Jan-2025',
  country: 'Egypt'
});
const startState = () => ({ v: 1, settings: blankSettings(), catalogue: [], jobs: [], lastBackupAt: 0 });

function fixState(s) {
  if (!s || typeof s !== 'object') return startState();
  if (!s.settings || typeof s.settings !== 'object') s.settings = blankSettings();
  Object.keys(blankSettings()).forEach((k) => { if (typeof s.settings[k] !== 'string') s.settings[k] = blankSettings()[k]; });
  if (/Rev\.\s*F\b/.test(s.settings.docCode || '')) s.settings.docCode = blankSettings().docCode;
  if (/26-Aug-2021/.test(s.settings.docDate || '')) s.settings.docDate = blankSettings().docDate;
  if (!s.settings.docTitle) s.settings.docTitle = blankSettings().docTitle;
  if (!Array.isArray(s.catalogue)) s.catalogue = [];
  if (!Array.isArray(s.jobs)) s.jobs = [];
  s.jobs.forEach(fixJob);
  s.v = 1;
  return s;
}
function fixJob(j) {
  if (!j.h || typeof j.h !== 'object') j.h = {};
  if (!j.t || typeof j.t !== 'object') j.t = {};
  if (!j.m || typeof j.m !== 'object') j.m = {};
  if (!Array.isArray(j.ops)) j.ops = [];
  if (!Array.isArray(j.eq)) j.eq = [];
  if (!Array.isArray(j.people)) j.people = [];
  j.ops.forEach((o) => { if (!o.id) o.id = uid(); });
  j.eq.forEach((e) => { if (!e.id) e.id = uid(); if (!Array.isArray(e.serials)) e.serials = []; if (e.onTicket === undefined) e.onTicket = true; if (e.commCust === undefined) e.commCust = ''; ['assyNo','basketNo','outDate','inDate','requestedDate'].forEach((k) => { if (e[k] === undefined) e[k] = ''; }); });
  j.people.forEach((p) => { if (!p.id) p.id = uid(); });
  return j;
}

let state = startState();
let saveWarn = '';
try {
  const raw = localStorage.getItem(KEY);
  if (raw) state = fixState(JSON.parse(raw));
} catch (e) {
  try { const b = JSON.parse(localStorage.getItem(BAK)); if (b) state = fixState(b); } catch (e2) {}
}
let saveTimer = null;
function save(now) {
  clearTimeout(saveTimer);
  const write = () => {
    try {
      const prev = localStorage.getItem(KEY);
      localStorage.setItem(KEY, JSON.stringify(state));
      if (prev) { try { localStorage.setItem(BAK, prev); } catch (e) {} }
      saveWarn = '';
    } catch (e) { saveWarn = 'Storage is full or unavailable. Save a backup file now.'; }
  };
  if (now) write(); else saveTimer = setTimeout(write, 250);
}
function touch(j) { j.updatedAt = Date.now(); save(); }

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { t.hidden = true; }, 2600);
}

/* ---------------- models ---------------- */
function newJob(seed) {
  const s = state.settings;
  const j = {
    id: uid(), createdAt: Date.now(), updatedAt: Date.now(),
    h: {
      customer: '', jobNumber: '', rig: '', well: '', sdCoordinator: s.sdCoordinator || '',
      customerRep: s.customerRep || '', bhFieldRep: s.bhRep || '', salesOrder: '',
      country: s.country || '', lease: '', field: '', transportFrom: '', transportTo: '', distanceKm: '',
      section: s.section || 'UPPER COMPLETION', operation: '',
      project: '', districtPh: '', jobCenterJobId: ''
    },
    t: { date: todayISO(), fromDate: '', toDate: '', daysPerEng: '', totalDays: '', totalHours: '', totalAmount: '', rentalSalesOrder: '', saleableSalesOrder: '' },
    m: { project: '', rentalPo: '', salesPo: '', wellMaster: '', jobCenterJobId: '', jobRevision: '0', quoteNo: '', issueDate: todayISO(), formType: 'Load Out List', salesOrderRentals: '', salesOrderSales: '', salesOrderCustomerOwned: '' },
    ops: [], eq: [], people: []
  };
  if (seed) {
    // copy the reusable parts of another job's header
    Object.assign(j.h, seed.h);
    Object.assign(j.m, { project: seed.m.project, rentalPo: seed.m.rentalPo, salesPo: seed.m.salesPo, wellMaster: seed.m.wellMaster });
    j.h.customer = seed.h.customer; j.h.country = seed.h.country || s.country || '';
    j.h.sdCoordinator = seed.h.sdCoordinator; j.h.customerRep = seed.h.customerRep;
    j.h.lease = seed.h.lease; j.h.field = seed.h.field;
    j.t.daysPerEng = seed.t.daysPerEng; j.people = [];
  }
  return j;
}
const getJob = (id) => state.jobs.find((j) => j.id === id) || null;
const catById = (id) => state.catalogue.find((c) => c.id === id) || null;

/* ---------------- router ---------------- */
function route() {
  const h = location.hash.replace(/^#\/?/, '');
  const p = h.split('/').filter(Boolean);
  if (p[0] === 'job' && p[1]) return { name: 'job', id: p[1], tab: p[2] || 'info', forms: p[3] || '' };
  if (p[0] === 'catalogue') return { name: 'catalogue' };
  if (p[0] === 'settings') return { name: 'settings' };
  return { name: 'jobs' };
}
function go(hash) { location.hash = hash; }
function render() {
  const r = route();
  closeModal();
  const app = $('#app');
  if (r.name === 'job') {
    const j = getJob(r.id);
    if (!j) { go('#/'); return; }
    app.innerHTML = viewJob(j, r.tab);
    afterJobRender(j, r.tab);
    if (r.tab === 'print' && r.forms) setTimeout(() => openPrint(j, r.forms.split(',')), 60);
  } else if (r.name === 'catalogue') {
    curJob = null;
    app.innerHTML = viewCatalogue();
    bindView(r);
  } else if (r.name === 'settings') {
    curJob = null;
    app.innerHTML = viewSettings();
    bindView(r);
  } else {
    curJob = null;
    app.innerHTML = viewJobs();
    bindView(r);
  }
  app.appendChild(navBar(r));
  window.scrollTo(0, 0);
}

function navBar(r) {
  const el = document.createElement('nav');
  el.className = 'bottom';
  const item = (key, label, hash, path) => '<button data-nav="' + hash + '" aria-pressed="' + (r.name === key ? 'true' : 'false') + '">' + path + '<span>' + label + '</span></button>';
  el.innerHTML =
    item('jobs', 'Jobs', '#/', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 5h16v14H4z"/><path d="M8 9h8M8 13h5"/></svg>') +
    item('catalogue', 'Equipment', '#/catalogue', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 7h18v12H3z"/><path d="M8 7V4h8v3"/><path d="M3 12h18"/></svg>') +
    item('settings', 'Settings', '#/settings', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"/></svg>');
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-nav]');
    if (b) { location.hash = b.dataset.nav; }
  });
  return el;
}

/* ---------------- jobs list ---------------- */
function jobRange(j) {
  const ds = j.ops.map((o) => o.date).filter(Boolean).sort();
  if (ds.length) return ds[0] === ds[ds.length - 1] ? fmtLogDate(ds[0]) : fmtLogDate(ds[0]) + ' - ' + fmtLogDate(ds[ds.length - 1]);
  return j.t.date ? fmtLogDate(j.t.date) : '';
}
function viewJobs() {
  const list = state.jobs.slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const cards = list.map((j) => {
    const title = [j.h.customer, j.h.well].filter(Boolean).join(' - ') || 'Untitled job';
    const meta = [j.h.jobNumber, j.h.rig].filter(Boolean).join(' - ');
    return '<button class="jobCard" data-open="' + j.id + '">' +
      '<b>' + esc(title) + '</b>' +
      (meta ? '<div class="meta">' + esc(meta) + '</div>' : '') +
      '<div class="chips"><span class="chip grey">' + esc(jobRange(j) || 'no dates') + '</span>' +
      '<span class="chip">' + j.ops.length + ' ops</span><span class="chip">' + j.eq.length + ' items</span></div></button>';
  }).join('');
  return '<div class="pageHead"><span class="eyebrow">Completions paperwork</span><h1>Job Log</h1>' +
    '<p class="muted">Job log, service ticket, personnel charges and movement record from one job file.</p></div>' +
    (saveWarn ? '<div class="banner">' + esc(saveWarn) + '</div>' : '') +
    '<div class="row" style="margin:12px 0"><button class="primary grow" id="newJob">+ New job</button></div>' +
    (list.length ? cards : '<div class="card"><p class="empty">No jobs yet. Tap "New job" and fill the header once - the forms build themselves as you add operations and equipment.</p></div>');
}

/* ---------------- modal ---------------- */
function modal(html) {
  closeModal();
  const b = document.createElement('div');
  b.className = 'sheetBackdrop';
  b.innerHTML = '<div class="sheetPanel">' + html + '</div>';
  b.addEventListener('click', (e) => { if (e.target === b) closeModal(); });
  document.body.appendChild(b);
  return b;
}
function closeModal() { $$('.sheetBackdrop').forEach((x) => x.remove()); }

/* ---------------- job view ---------------- */
let curJob = null;
let opFocusOnce = false;
const TABS = [['info', 'Job info'], ['ops', 'Operations'], ['eq', 'Equipment'], ['people', 'Personnel'], ['print', 'Print']];

function field(label, path, val, attrs) {
  return '<label class="field"><span>' + esc(label) + '</span><input data-bind="' + path + '" value="' + esc(val) + '" ' + (attrs || '') + '></label>';
}
function area(label, path, val, rows) {
  return '<label class="field"><span>' + esc(label) + '</span><textarea data-bind="' + path + '" rows="' + (rows || 3) + '">' + esc(val) + '</textarea></label>';
}

function viewJob(j, tab) {
  const title = [j.h.customer, j.h.well].filter(Boolean).join(' - ') || 'New job';
  const sub = [j.h.jobNumber, j.h.rig].filter(Boolean).join(' - ');
  const tabs = TABS.map((t) => '<button data-tab="' + t[0] + '" aria-pressed="' + (tab === t[0] ? 'true' : 'false') + '">' + t[1] + '</button>').join('');
  return '<div class="topbar"><button class="back" data-back aria-label="Back">&#8592;</button>' +
    '<div class="grow"><h1 style="font-size:19px">' + esc(title) + '</h1>' + (sub ? '<div class="muted">' + esc(sub) + '</div>' : '') + '</div>' +
    '<button class="ghost small" data-tab="print">Print</button></div>' +
    (saveWarn ? '<div class="banner">' + esc(saveWarn) + '</div>' : '') +
    '<div class="tabs">' + tabs + '</div>' + jobBody(j, tab);
}

function jobBody(j, tab) {
  if (tab === 'ops') return viewOps(j);
  if (tab === 'eq') return viewEq(j);
  if (tab === 'people') return viewPeople(j);
  if (tab === 'print') return viewPrintTab(j);
  return viewInfo(j);
}

function viewInfo(j) {
  const s = state.settings;
  const others = state.jobs.filter((x) => x.id !== j.id);
  return '<div class="card">' +
    '<div class="secTitle"><h2>Job log header</h2></div>' +
    '<div class="stack">' +
    '<div class="grid2">' + field('Customer', 'h.customer', j.h.customer) + field('Job number', 'h.jobNumber', j.h.jobNumber) + '</div>' +
    '<div class="grid2">' + field('Rig', 'h.rig', j.h.rig) + field('Well', 'h.well', j.h.well) + '</div>' +
    '<div class="grid2">' + field('SD coordinator', 'h.sdCoordinator', j.h.sdCoordinator) + field('Sales order', 'h.salesOrder', j.h.salesOrder) + '</div>' +
    '<div class="grid2">' + field('Customer rep', 'h.customerRep', j.h.customerRep) + field('Baker field rep', 'h.bhFieldRep', j.h.bhFieldRep) + '</div>' +
    '</div></div>' +

    '<div class="card">' +
    '<div class="secTitle"><h2>Service ticket header</h2></div>' +
    '<div class="stack">' +
    '<div class="grid2">' + field('Country', 'h.country', j.h.country) + field('Lease', 'h.lease', j.h.lease) + '</div>' +
    '<div class="grid2">' + field('Field', 'h.field', j.h.field) + field('Distance in km', 'h.distanceKm', j.h.distanceKm, 'inputmode="numeric"') + '</div>' +
    '<div class="grid2">' + field('Transport from', 'h.transportFrom', j.h.transportFrom) + field('Transport to', 'h.transportTo', j.h.transportTo) + '</div>' +
    area('Operation', 'h.operation', j.h.operation, 2) +
    field('Section title (bar above the equipment table)', 'h.section', j.h.section) +
    '</div></div>' +

    '<div class="card">' +
    '<div class="secTitle"><h2>Service ticket dates and totals</h2></div>' +
    '<div class="stack">' +
    '<div class="grid2">' + field('Ticket date', 't.date', j.t.date, 'type="date"') + field('Days / engineer', 't.daysPerEng', j.t.daysPerEng, 'inputmode="numeric"') + '</div>' +
    '<div class="grid2">' + field('From', 't.fromDate', j.t.fromDate, 'type="date"') + field('To', 't.toDate', j.t.toDate, 'type="date"') + '</div>' +
    '<div class="grid2">' + field('Total days (1 engineer)', 't.totalDays', j.t.totalDays, 'inputmode="numeric"') + field('Total operating hours', 't.totalHours', j.t.totalHours) + '</div>' +
    field('Total amount', 't.totalAmount', j.t.totalAmount) +
    '<div class="grid2">' + field('Rental ticket sales order (if different)', 't.rentalSalesOrder', j.t.rentalSalesOrder) + field('Saleable ticket sales order (if different)', 't.saleableSalesOrder', j.t.saleableSalesOrder) + '</div>' +
    '<p class="muted">Days auto-fill from the from/to dates when the box is empty.</p>' +
    '</div></div>' +

    '<div class="card">' +
    '<div class="secTitle"><h2>Equipment movement record</h2></div>' +
    '<div class="stack">' +
    '<div class="grid2">' + field('Customer', 'h.customer', j.h.customer) + field('Project', 'm.project', j.m.project) + '</div>' +
    '<div class="grid2">' + field('Rental PO', 'm.rentalPo', j.m.rentalPo) + field('Sales PO', 'm.salesPo', j.m.salesPo) + '</div>' +
    '<div class="grid2">' + field('Well master #', 'm.wellMaster', j.m.wellMaster) + field('Job center job ID', 'm.jobCenterJobId', j.m.jobCenterJobId) + '</div>' +
    '<div class="grid2">' + field('Job revision', 'm.jobRevision', j.m.jobRevision) + field('Job / quote #', 'm.quoteNo', j.m.quoteNo) + '</div>' +
    '<div class="grid2">' + field('Issue date', 'm.issueDate', j.m.issueDate, 'type="date"') + field('Form type', 'm.formType', j.m.formType) + '</div>' +
    '</div></div>' +

    '<div class="card">' +
    '<div class="secTitle"><h2>Job log extras</h2></div>' +
    '<div class="stack">' +
    '<div class="grid2">' + field('Project', 'h.project', j.h.project) + field('District Ph', 'h.districtPh', j.h.districtPh) + '</div>' +
    field('Job center job ID', 'h.jobCenterJobId', j.h.jobCenterJobId) +
    '</div></div>' +

    '<div class="card">' +
    '<div class="secTitle"><h2>This job</h2></div>' +
    '<p class="muted">Created ' + esc(new Date(j.createdAt).toLocaleDateString()) + '. Everything is saved on this phone as you type.</p>' +
    '<div class="row wrap" style="margin-top:8px"><button class="ghost small" id="dupJob">Duplicate this job</button></div>' +
    (others.length ? '<div class="row wrap" style="margin-top:8px"><button class="ghost small" id="copyHeader">Copy header from another job</button></div>' : '') +
    '<div class="row wrap" style="margin-top:10px"><button class="ghost small danger" id="delJob">Delete this job</button></div>' +
    '</div>';
}

/* ---------------- operations ---------------- */
function sortedOps(j) {
  return j.ops.slice().sort((a, b) => (a.date + ' ' + (a.time || '')).localeCompare(b.date + ' ' + (b.time || '')));
}
function viewOps(j) {
  const ops = sortedOps(j);
  let html = '<div class="card"><div class="secTitle"><h2>Add an entry</h2></div>' +
    '<label class="field"><textarea id="opText" rows="2" enterkeyhint="done" placeholder="What happened - one line is enough"></textarea></label>' +
    '<div class="stampRow"><span class="chip" id="stampChip">' + esc(stampText()) + '</span>' +
    '<button class="ghost small" id="stampEdit">Change date or time</button></div>' +
    '<div id="stampBox" hidden><div class="grid2"><label class="field"><span>Date</span><input id="opDate" type="date" value=""></label>' +
    '<label class="field"><span>Time</span><input id="opTime" type="time" value=""></label></div></div>' +
    '<button class="primary" id="addOp">Add entry</button>' +
    '<p class="muted">Stamped with the date and time you tap Add. Only change it for an entry you are catching up on.</p>' +
    '</div>';

  if (!ops.length) return html + '<div class="card"><p class="empty">No operations yet. Each entry is stamped with its date and time and prints in that order.</p></div>';
  let cur = '';
  ops.forEach((o) => {
    if (o.date !== cur) { cur = o.date; html += '<div class="dayHead">' + esc(fmtLogDate(o.date)) + ' &middot; ' + esc(weekday(o.date)) + '</div>'; }
    html += '<div class="card flat" style="margin-bottom:6px"><div class="opRow" style="border:0;padding:0">' +
      '<span class="t">' + esc(fmtTime(o.time)) + '</span>' +
      '<div class="txt">' + esc(o.text) + '</div>' +
      '<div class="row" style="gap:4px"><button class="icon" data-opedit="' + o.id + '" aria-label="Edit">&#9998;</button><button class="icon danger" data-opdel="' + o.id + '" aria-label="Delete">&times;</button></div>' +
      '</div></div>';
  });
  return html;
}

function stampText() { return 'Now: ' + fmtLogDate(todayISO()) + ' ' + nowHHMM(); }

function editOp(j, id) {
  const o = j.ops.find((x) => x.id === id);
  if (!o) return;
  const b = modal('<h2>Edit operation</h2><div class="stack">' +
    '<div class="grid2"><label class="field"><span>Date</span><input id="eDate" type="date" value="' + esc(o.date) + '"></label>' +
    '<label class="field"><span>Time</span><input id="eTime" type="time" value="' + esc(o.time) + '"></label></div>' +
    '<label class="field"><span>Operation and remarks</span><textarea id="eText" rows="7">' + esc(o.text) + '</textarea></label>' +
    '<div class="row"><button class="primary grow" id="eSave">Save</button><button class="ghost" id="eCancel">Cancel</button></div></div>');
  $('#eCancel', b).onclick = closeModal;
  $('#eSave', b).onclick = () => {
    o.date = $('#eDate', b).value || o.date;
    o.time = $('#eTime', b).value || o.time;
    o.text = $('#eText', b).value;
    touch(j); closeModal(); render(); toast('Operation updated');
  };
}

/* ---------------- equipment ---------------- */
function viewEq(j) {
  let html = '<div class="row wrap" style="margin-bottom:10px">' +
    '<button class="primary grow" id="addFromList">+ Add from equipment list</button>' +
    '<button class="ghost" id="addNewEq">New item</button></div>' +
    '<div class="row wrap" style="margin-bottom:10px"><button class="ghost grow" id="importList">Import a material list</button></div>';
  if (!j.eq.length) return html + '<div class="card"><p class="empty">Nothing on this job yet. Items you keep sending out live in the equipment list, so a new job is just a few taps.</p></div>';
  j.eq.forEach((e, i) => {
    html += '<details class="card flat" style="margin-bottom:8px"><summary style="cursor:pointer;display:flex;gap:10px;align-items:flex-start">' +
      '<span class="chip grey">' + (i + 1) + '</span>' +
      (e.onTicket === false ? '<span class="chip grey" title="Not printed on the service ticket">off ticket</span>' : '') +
      '<span class="grow"><b style="display:block;font-size:15px;overflow-wrap:anywhere">' + esc(e.description || '(no description)') + '</b>' +
      '<span class="nums"><span>Qty ' + esc(e.qty) + '</span><span>' + esc(e.category || '') + '</span><span>' + esc(e.materialNo || 'no material #') + '</span>' + (e.serials && e.serials.length ? '<span>SN ' + esc(e.serials.join(', ')) + '</span>' : '') + '</span></span>' +
      '</summary><div class="stack" style="margin-top:10px">' +
      area('Description', 'eq.' + e.id + '.description', e.description, 2) +
      '<div class="grid2">' + field('Material / part #', 'eq.' + e.id + '.materialNo', e.materialNo) + catSelect('eq.' + e.id + '.category', e.category) + '</div>' +
      area('Serial numbers (one per line)', 'eq.' + e.id + '.serials', (e.serials || []).join('\n'), 2) +
      '<div class="grid2">' + field('Qty used', 'eq.' + e.id + '.qty', e.qty, 'inputmode="numeric"') + field('Comm / cust #', 'eq.' + e.id + '.commCust', e.commCust) + '</div>' +
      '<div class="grid2">' + field('Assy #', 'eq.' + e.id + '.assyNo', e.assyNo) + field('Basket #', 'eq.' + e.id + '.basketNo', e.basketNo) + '</div>' +
      '<div class="grid3">' + field('Out date', 'eq.' + e.id + '.outDate', e.outDate, 'type="date"') + field('In date', 'eq.' + e.id + '.inDate', e.inDate, 'type="date"') + field('Requested delivery', 'eq.' + e.id + '.requestedDate', e.requestedDate, 'type="date"') + '</div>' +
      field('Remarks', 'eq.' + e.id + '.remarks', e.remarks) +
      '<label class="row" style="gap:10px;min-height:44px;align-items:center"><input type="checkbox" data-onticket="' + e.id + '" ' + (e.onTicket === false ? '' : 'checked') + ' style="width:22px;height:22px"><span class="grow" style="font-size:14px;font-weight:600">Print this line on the service ticket</span></label>' +
      '<div class="row wrap"><button class="ghost small" data-eqsave="' + e.id + '">Save to equipment list</button>' +
      '<button class="ghost small danger" data-eqdel="' + e.id + '">Remove from job</button></div>' +
      '</div></details>';
  });
  return html;
}

function pickFromCatalogue(j) {
  const b = modal('<div class="row between"><h2>Equipment list</h2><button class="ghost small" id="pClose">Close</button></div>' +
    '<input id="pSearch" placeholder="Search description, material or serial" style="width:100%;min-height:44px;border:1px solid var(--line);border-radius:10px;padding:9px 10px;font-size:16px">' +
    '<div class="list" id="pList"></div>' +
    '<button class="primary" id="pNew">+ New item in the list</button>');
  $('#pClose', b).onclick = closeModal;
  const draw = () => {
    const q = $('#pSearch', b).value.trim().toLowerCase();
    const items = state.catalogue.filter((c) => !q || (c.description + ' ' + c.materialNo + ' ' + (c.serials || []).join(' ') + ' ' + c.category).toLowerCase().includes(q));
    $('#pList', b).innerHTML = items.length ? items.map((c) =>
      '<button class="pickRow" data-pick="' + c.id + '"><b>' + esc(c.description) + '</b><small>' + esc([c.materialNo, c.category, (c.serials || []).join(', ')].filter(Boolean).join(' · ')) + '</small></button>').join('')
      : '<p class="empty">' + (state.catalogue.length ? 'Nothing matches that search.' : 'The list is empty. Add the items you take on jobs once, then reuse them here.') + '</p>';
  };
  $('#pSearch', b).addEventListener('input', draw);
  $('#pList', b).addEventListener('click', (e) => {
    const el = e.target.closest('[data-pick]');
    if (!el) return;
    const c = catById(el.dataset.pick);
    if (!c) return;
    j.eq.push({ id: uid(), catId: c.id, category: c.category || '', description: c.description || '', materialNo: c.materialNo || '', serials: (c.serials || []).slice(), qty: c.qty || 1, remarks: '', onTicket: true });
    touch(j); closeModal(); render(); toast('Added to job');
  });
  $('#pNew', b).onclick = () => { closeModal(); newEqForm(j, null); };
  draw();
}

function newEqForm(j, catId) {
  const c = catId ? catById(catId) : null;
  const b = modal('<h2>' + (c ? 'Edit list item' : 'New equipment item') + '</h2><div class="stack">' +
    '<label class="field"><span>Description</span><textarea id="nDesc" rows="2">' + esc(c ? c.description : '') + '</textarea></label>' +
    '<div class="grid2"><label class="field"><span>Material / part #</span><input id="nMat" value="' + esc(c ? c.materialNo : '') + '"></label>' +
    '<label class="field"><span>Category</span><select id="nCat">' + ['Rental', 'Saleable', 'Customer Owned'].map((o) => '<option' + (c && c.category === o ? ' selected' : '') + '>' + o + '</option>').join('') + '</select></label></div>' +
    '<label class="field"><span>Serial numbers (one per line)</span><textarea id="nSer" rows="2">' + esc(c ? (c.serials || []).join('\n') : '') + '</textarea></label>' +
    '<div class="row"><button class="primary grow" id="nSave">Save</button><button class="ghost" id="nCancel">Cancel</button></div>' +
    '<p class="muted">Saved to your equipment list and added to this job.</p></div>');
  $('#nCancel', b).onclick = closeModal;
  $('#nSave', b).onclick = () => {
    const item = c || { id: uid(), qty: 1 };
    item.description = $('#nDesc', b).value.trim();
    item.materialNo = $('#nMat', b).value.trim();
    item.category = $('#nCat', b).value.trim();
    item.serials = $('#nSer', b).value.split('\n').map((x) => x.trim()).filter(Boolean);
    if (!c) state.catalogue.push(item);
    if (!j.eq.some((e) => e.catId === item.id)) {
      j.eq.push({ id: uid(), catId: item.id, category: item.category, description: item.description, materialNo: item.materialNo, serials: item.serials.slice(), qty: item.qty || 1, remarks: '', onTicket: true });
    }
    touch(j); closeModal(); render(); toast(c ? 'List updated' : 'Item added');
  };
}

/* ---------------- personnel ---------------- */
function viewPeople(j) {
  let html = '<div class="card"><p class="muted">Personnel &amp; services charges. One row per service. Type the start and end dates; the days count themselves, both days included.</p></div>';
  j.people.forEach((p) => {
    const n = dayDiffInclusive(p.fromDate, p.toDate);
    p.days = n === '' ? '' : String(n);
    html += '<div class="card flat" style="margin-bottom:8px"><div class="stack">' +
      field('Service', 'p.' + p.id + '.service', p.service) +
      '<div class="grid2">' + field('# of persons', 'p.' + p.id + '.persons', p.persons, 'inputmode="numeric"') + field('Name', 'p.' + p.id + '.name', p.name) + '</div>' +
      '<div class="grid2">' + field('From date', 'p.' + p.id + '.fromDate', p.fromDate, 'type="date"') + field('To date', 'p.' + p.id + '.toDate', p.toDate, 'type="date"') + '</div>' +
      '<label class="field"><span>Days</span><input class="ro" readonly tabindex="-1" value="' + esc(n === '' ? 'set both dates' : n + (n === 1 ? ' day' : ' days')) + '"></label>' +
      '<div class="row"><button class="ghost small danger" data-pdel="' + p.id + '">Remove row</button></div>' +
      '</div></div>';
  });
  html += '<button class="ghost" id="addPerson" style="width:100%">+ Add personnel row</button>';
  return html;
}

/* ---------------- print tab ---------------- */
const FORMS = [['log', 'Job log', 'Operations with date and time, header, signatures'], ['ticket', 'Service tickets', 'One ticket for rental equipment and one for saleable, split automatically'], ['people', 'Personnel & services charges', 'Service, people, from/to, days'], ['move', 'Equipment movement record', 'All items with part numbers and comm/cust numbers']];
function viewPrintTab(j) {
  const has = { log: j.ops.length > 0, ticket: j.eq.length > 0, people: j.people.length > 0, move: j.eq.length > 0 };
  const onT = j.eq.filter((e) => e.onTicket !== false);
  const rental = onT.filter((e) => e.category === 'Rental').length;
  const saleable = onT.filter((e) => e.category === 'Saleable').length;
  return '<div class="card"><div class="secTitle"><h2>Print forms</h2></div><div class="stack">' +
    FORMS.map((f) => '<label class="row" style="gap:10px;align-items:flex-start;min-height:44px"><input type="checkbox" class="pf" value="' + f[0] + '" ' + (has[f[0]] ? 'checked' : '') + ' style="width:22px;height:22px;margin-top:2px"><span class="grow"><b style="font-size:15px">' + f[1] + '</b><span class="muted" style="display:block">' + f[2] + (has[f[0]] ? '' : ' - nothing to print yet') + '</span></span></label>').join('') +
    '<p class="muted">Rental: ' + rental + ' item' + (rental === 1 ? '' : 's') + ' &middot; Saleable: ' + saleable + ' item' + (saleable === 1 ? '' : 's') + '. The ticket is printed separately for each kind, with its own header and list.</p>' +
    '<button class="primary" id="doPrint">Open print view</button>' +
    '<p class="muted">In the print view tap Print and choose "Save as PDF" or your printer. Signatures are signed on the printed page.</p>' +
    '</div></div>';
}

/* ---------------- wiring ---------------- */
function setBind(j, path, value) {
  const s = path.split('.');
  if (s[0] === 'h' || s[0] === 't' || s[0] === 'm') { j[s[0]][s[1]] = value; }
  else if (s[0] === 'op') { const o = j.ops.find((x) => x.id === s[1]); if (o) o[s[2]] = value; }
  else if (s[0] === 'eq') {
    const e = j.eq.find((x) => x.id === s[1]);
    if (e) { if (s[2] === 'serials') e.serials = value.split('\n').map((x) => x.trim()).filter(Boolean); else e[s[2]] = value; }
  } else if (s[0] === 'p') { const p = j.people.find((x) => x.id === s[1]); if (p) p[s[2]] = value; }
}

function afterJobRender(j, tab) {
  curJob = j;
  const app = $('#app');
  const back = $('[data-back]', app);
  if (back) back.onclick = () => go('#/');
  $$('[data-tab]', app).forEach((b) => { b.onclick = () => { if (b.dataset.tab === 'ops') opFocusOnce = true; location.hash = '#/job/' + j.id + '/' + b.dataset.tab; }; });

  if (tab === 'info') {
    const c = $('#copyHeader', app);
    if (c) c.onclick = () => copyHeaderSheet(j);
    const dup = $('#dupJob', app);
    if (dup) dup.onclick = () => duplicateJob(j);
    const d = $('#delJob', app);
    if (d) d.onclick = () => {
      if (!confirm('Delete this job and everything in it? This cannot be undone.')) return;
      state.jobs = state.jobs.filter((x) => x.id !== j.id); save(true); go('#/'); toast('Job deleted');
    };
  }

  if (tab === 'ops') {
    const ta = $('#opText', app);
    const box = $('#stampBox', app);
    const stampBtn = $('#stampEdit', app);
    if (stampBtn) stampBtn.onclick = () => {
      box.hidden = !box.hidden;
      if (!box.hidden) {
        const d = $('#opDate', app), t = $('#opTime', app);
        if (!d.value) d.value = todayISO();
        if (!t.value) t.value = nowHHMM();
      }
    };
    const addOp = () => {
      const text = ta.value.trim();
      if (!text) { toast('Write the entry first'); ta.focus(); return; }
      const date = (box.hidden ? '' : ($('#opDate', app).value || '')) || todayISO();
      const time = (box.hidden ? '' : ($('#opTime', app).value || '')) || nowHHMM();
      j.ops.push({ id: uid(), date, time, text, createdAt: Date.now() });
      touch(j);
      opFocusOnce = true;
      render();
      toast('Added ' + fmtLogDate(date) + ' ' + time);
    };
    if (ta) {
      ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); addOp(); } });
      if (opFocusOnce) { opFocusOnce = false; setTimeout(() => { const n = $('#opText', $('#app')); if (n) n.focus(); }, 60); }
    }
    $('#addOp', app).onclick = addOp;
    $$('[data-opedit]', app).forEach((b) => { b.onclick = () => editOp(j, b.dataset.opedit); });
    $$('[data-opdel]', app).forEach((b) => { b.onclick = () => { j.ops = j.ops.filter((x) => x.id !== b.dataset.opdel); touch(j); render(); }; });
  }

  if (tab === 'eq') {
    $('#addFromList', app).onclick = () => pickFromCatalogue(j);
    const imp = $('#importList', app);
    if (imp) imp.onclick = () => openImport(j);
    $('#addNewEq', app).onclick = () => newEqForm(j, null);
    $$('[data-eqdel]', app).forEach((b) => { b.onclick = () => {
      const e = j.eq.find((x) => x.id === b.dataset.eqdel);
      if (!e) return;
      if (!confirm('Remove "' + (e.description || 'this line').slice(0, 60) + '" from this job?\nIt stays in your equipment list.')) return;
      j.eq = j.eq.filter((x) => x.id !== b.dataset.eqdel); touch(j); render(); toast('Removed from job - still in your equipment list');
    }; });
    $$('[data-onticket]', app).forEach((cb) => { cb.onchange = () => {
      const e = j.eq.find((x) => x.id === cb.dataset.onticket);
      if (!e) return;
      e.onTicket = cb.checked; touch(j); render();
      toast(cb.checked ? 'Line will print on the ticket' : 'Line kept on the job, not printed on the ticket');
    }; });
    $$('[data-eqsave]', app).forEach((b) => { b.onclick = () => {
      const e = j.eq.find((x) => x.id === b.dataset.eqsave);
      if (!e) return;
      let item = e.catId ? catById(e.catId) : null;
      if (!item) { item = { id: uid(), qty: e.qty || 1 }; state.catalogue.push(item); e.catId = item.id; }
      item.description = e.description; item.materialNo = e.materialNo; item.category = e.category; item.serials = (e.serials || []).slice();
      touch(j); toast('Saved to equipment list');
    }; });
  }

  if (tab === 'people') {
    $('#addPerson', app).onclick = () => {
      j.people.push({ id: uid(), service: 'Cased Hole Completion Engineer', persons: '1', name: state.settings.bhRep || '', fromDate: j.t.fromDate || '', toDate: j.t.toDate || '', days: '' });
      touch(j); render();
    };
    $$('[data-pdel]', app).forEach((b) => { b.onclick = () => { j.people = j.people.filter((x) => x.id !== b.dataset.pdel); touch(j); render(); }; });
  }

  if (tab === 'print') {
    $('#doPrint', app).onclick = () => {
      const picked = $$('.pf', app).filter((x) => x.checked).map((x) => x.value);
      if (!picked.length) { toast('Pick at least one form'); return; }
      openPrint(j, picked);
    };
  }
}

function duplicateJob(j) {
  const copy = newJob();
  copy.h = JSON.parse(JSON.stringify(j.h));
  copy.m = JSON.parse(JSON.stringify(j.m));
  copy.t = JSON.parse(JSON.stringify(j.t));
  copy.t.date = todayISO();
  copy.eq = j.eq.map((e) => Object.assign({}, e, { id: uid(), serials: (e.serials || []).slice() }));
  copy.people = j.people.map((p) => Object.assign({}, p, { id: uid() }));
  state.jobs.push(copy);
  save(true);
  go('#/job/' + copy.id + '/info');
  toast('Copied - change the job number, well and dates');
}

function copyHeaderSheet(j) {
  const others = state.jobs.filter((x) => x.id !== j.id);
  const b = modal('<h2>Copy header from</h2><div class="list">' + others.map((o) =>
    '<button class="pickRow" data-copy="' + o.id + '"><b>' + esc([o.h.customer, o.h.well].filter(Boolean).join(' - ') || 'Untitled job') + '</b><small>' + esc([o.h.jobNumber, o.h.rig].filter(Boolean).join(' - ')) + '</small></button>').join('') +
    '</div><button class="ghost" id="cCancel">Cancel</button>');
  $('#cCancel', b).onclick = closeModal;
  $('#cList', b);
  b.addEventListener('click', (e) => {
    const el = e.target.closest('[data-copy]');
    if (!el) return;
    const src = getJob(el.dataset.copy);
    if (!src) return;
    ['customer', 'country', 'lease', 'field', 'sdCoordinator', 'customerRep', 'bhFieldRep', 'section'].forEach((k) => { if (src.h[k]) j.h[k] = src.h[k]; });
    ['project', 'rentalPo', 'salesPo', 'wellMaster'].forEach((k) => { if (src.m[k]) j.m[k] = src.m[k]; });
    touch(j); closeModal(); render(); toast('Header copied - change the job number and well');
  });
}

/* ---------------- catalogue ---------------- */
function viewCatalogue() {
  const items = state.catalogue.slice().sort((a, b) => (a.description || '').localeCompare(b.description || ''));
  return '<div class="pageHead"><span class="eyebrow">Reusable list</span><h1>Equipment</h1>' +
    '<p class="muted">The items you take on jobs: description, material number and serial numbers. Adding one to a job copies it, so editing here never changes a job you already sent.</p></div>' +
    '<div class="row" style="margin:12px 0"><button class="primary grow" id="catNew">+ New item</button></div>' +
    '<label class="field" style="margin-bottom:12px"><span>Search</span><input id="catSearch" placeholder="Description, material or serial"></label>' +
    '<div id="catList">' + catListHTML(items) + '</div>';
}
function catListHTML(items) {
  if (!items.length) return '<div class="card"><p class="empty">Nothing here yet. Add the equipment you send on jobs once and it is one tap to put it on a new job.</p></div>';
  return items.map((c) => '<div class="card flat" style="margin-bottom:8px"><div class="row between" style="align-items:flex-start;gap:10px">' +
    '<div class="grow"><b style="font-size:15px;overflow-wrap:anywhere">' + esc(c.description) + '</b>' +
    '<div class="nums muted" style="font-size:12.5px;margin-top:3px">' + esc([c.materialNo, c.category].filter(Boolean).join(' · ')) + '</div>' +
    ((c.serials || []).length ? '<div class="muted" style="font-size:12.5px">SN ' + esc(c.serials.join(', ')) + '</div>' : '') + '</div>' +
    '<button class="icon" data-catedit="' + c.id + '" aria-label="Edit">&#9998;</button>' +
    '<button class="icon danger" data-catdel="' + c.id + '" aria-label="Delete">&times;</button>' +
    '</div></div>').join('');
}

/* ---------------- settings ---------------- */
function viewSettings() {
  const s = state.settings;
  return '<div class="pageHead"><span class="eyebrow">Defaults and data</span><h1>Settings</h1></div>' +
    '<div class="card"><div class="secTitle"><h2>Default header values</h2></div><div class="stack">' +
    '<p class="muted">New jobs start with these. You can still change any field on the job.</p>' +
    field('Baker field rep', 'set.bhRep', s.bhRep) +
    field('Customer rep', 'set.customerRep', s.customerRep) +
    field('SD coordinator', 'set.sdCoordinator', s.sdCoordinator) +
    field('Country', 'set.country', s.country) +
    field('Section title', 'set.section', s.section) +
    '</div></div>' +
    '<div class="card"><div class="secTitle"><h2>Printed form details</h2></div><div class="stack">' +
    field('Company line on the service ticket', 'set.ticketCompany', s.ticketCompany) +
    field('Address line on the service ticket', 'set.ticketAddress', s.ticketAddress) +
    field('Job log document code', 'set.docCode', s.docCode) +
    field('Job log effective date line', 'set.docDate', s.docDate) +
    '</div></div>' +
    '<div class="card"><div class="secTitle"><h2>Backup</h2></div><div class="stack">' +
    '<p class="muted">Everything lives in this browser on this phone. Clearing Chrome site data or uninstalling the app wipes it, so save a backup file now and then and keep it in Drive or Downloads.</p>' +
    '<button class="primary" id="backupBtn">Save a backup file</button>' +
    '<button class="ghost" id="restoreBtn">Restore from a file</button>' +
    '<input id="restoreFile" type="file" accept="application/json,.json" hidden>' +
    '<p class="muted" id="dataInfo"></p>' +
    '</div></div>' +
    '<div class="card"><div class="secTitle"><h2>About</h2></div>' +
    '<p class="muted">Job Log ' + APP_V + '. Works offline, keeps everything on this device and never sends your job data anywhere. The app code is public; your jobs are not part of it.</p>' +
    '<p class="muted" style="margin-top:6px">Android Chrome: menu &rarr; Install app to put it on the home screen.</p></div>';
}

/* ---------------- print rendering ---------------- */
function openPrint(j, forms) {
  const html = forms.map((f) => {
    if (f === 'log') return renderLog(j);
    if (f === 'people') return renderPeople(j);
    if (f === 'move') return renderMove(j);
    return renderTickets(j);
  }).join('');
  const w = $('#sheet');
  w.innerHTML = '<div class="toolbar"><button class="primary" id="printGo">Print / Save PDF</button><button class="ghost" id="printClose">Close</button>' +
    '<span style="color:#eaf3f1;font-size:12px;align-self:center;max-width:300px">In the print dialog set Margins to Default and turn off Headers and footers.</span></div>' +
    '<div class="paperWrap" id="printView">' + html + '</div>';
  w.hidden = false;
  document.body.style.overflow = 'hidden';
  $('#printGo').onclick = () => window.print();
  $('#printClose').onclick = closePrint;
}
function closePrint() {
  const w = $('#sheet');
  w.hidden = true; w.innerHTML = '';
  document.body.style.overflow = '';
}

const wordmark = '<div class="wordmark">Baker<small>Hughes</small></div>';
const val = (v) => esc(v || '');
const days = (a, b) => dayDiffInclusive(a, b);

function pad(rows, min, cell) {
  let out = rows;
  for (let i = rows ? 0 : 0; out === rows && false; i++) {}
  const have = (rows.match(/<tr>/g) || []).length;
  for (let i = have; i < min; i++) out += cell;
  return out;
}

function signBlock(j) {
  return '<div class="signBlock">' +
    '<div><div class="lbl">Customer Name (Printed):</div><div class="val">' + val(j.h.customerRep) + '</div></div>' +
    '<div><div class="lbl">BH Representative (Printed):</div><div class="val">' + val(j.h.bhFieldRep) + '</div></div>' +
    '<div><div class="sigSpace"></div><div class="lbl">Customer Signature:</div></div>' +
    '<div><div class="sigSpace"></div><div class="lbl">BH Representative Signature:</div></div>' +
    '</div>';
}

function docHead(titleLine) {
  const s = state.settings;
  return '<div class="bhHead docHead">' +
    '<div class="docTitle">' + val(s.docTitle) + '</div>' +
    '<div class="titleBlock"><b>' + val(titleLine) + '</b></div>' +
    '<div class="docCode">' + val(s.docCode) + '<br>' + val(s.docDate) + '</div>' +
    '</div>';
}

function renderLog(j) {
  const ops = sortedOps(j);
  let rows = '';
  let i = 0;
  while (i < ops.length) {
    const d = ops[i].date;
    let n = 0;
    while (i + n < ops.length && ops[i + n].date === d) n++;
    for (let k = 0; k < n; k++) {
      const o = ops[i + k];
      rows += '<tr>' +
        (k === 0 ? '<td class="date" rowspan="' + n + '">' + esc(fmtLogDate(d)) + '</td>' : '') +
        '<td class="time">' + esc(fmtTime(o.time)) + '</td>' +
        '<td class="ops">' + esc(o.text) + '</td></tr>';
    }
    i += n;
  }
  if (!rows) rows = '<tr><td class="date">&nbsp;</td><td class="time"></td><td class="ops">&nbsp;</td></tr>';
  const s = state.settings;
  return '<div class="sheet">' +
    docHead('Job Log') +
    '<div class="hdrGrid">' +
    '<div>' +
    '<div class="fl"><span>Customer:</span><b>' + val(j.h.customer) + '</b></div>' +
    '<div class="fl"><span>Project:</span><b>' + val(j.h.project) + '</b></div>' +
    '<div class="fl"><span>Rig:</span><b>' + val(j.h.rig) + '</b></div>' +
    '<div class="fl"><span>Well:</span><b>' + val(j.h.well) + '</b></div>' +
    '</div>' +
    '<div>' +
    '<div class="fl"><span>SD Coordinator:</span><b>' + val(j.h.sdCoordinator) + '</b></div>' +
    '<div class="fl"><span>District Ph:</span><b>' + val(j.h.districtPh) + '</b></div>' +
    '<div class="fl"><span>Job Number:</span><b>' + val(j.h.jobNumber) + '</b></div>' +
    '</div>' +
    '<div>' +
    '<div class="fl"><span>Customer Rep:</span><b>' + val(j.h.customerRep) + '</b></div>' +
    '<div class="fl"><span>Baker Field Rep:</span><b>' + val(j.h.bhFieldRep) + '</b></div>' +
    '<div class="fl"><span>Job Center Job ID:</span><b>' + val(j.h.jobCenterJobId) + '</b></div>' +
    '<div class="fl"><span>Sales Order :</span><b>' + val(j.h.salesOrder) + '</b></div>' +
    '</div></div>' +
    '<table class="grid logTable"><thead><tr><th style="width:22mm">DATE</th><th style="width:14mm">TIME</th><th>OPERATIONS AND REMARKS</th></tr></thead>' +
    '<tbody>' + rows + '</tbody></table>' +
    signBlock(j) +
    '<div class="foot"><div class="pg">&nbsp;</div>Baker Hughes Confidential</div>' +
    '</div>';
}

function renderTickets(j) {
  const onT = j.eq.filter((e) => e.onTicket !== false);
  const cats = ['Rental', 'Saleable'].filter((c) => onT.some((e) => (e.category || '') === c || (c === 'Saleable' && e.category === 'Customer Owned')));
  const other = onT.filter((e) => ['Rental', 'Saleable', 'Customer Owned'].indexOf(e.category || '') === -1);
  const out = cats.map((c) => renderTicket(j, c));
  if (other.length) out.push(renderTicket(j, ''));
  return out.join('');
}

function renderTicket(j, cat) {
  const s = state.settings;
  const d = (iso) => esc(fmtShortDate(iso));
  const items = (cat === 'Saleable' ? j.eq.filter((e) => e.category === 'Saleable' || e.category === 'Customer Owned')
    : cat ? j.eq.filter((e) => (e.category || '') === cat)
    : j.eq.filter((e) => ['Rental', 'Saleable', 'Customer Owned'].indexOf(e.category || '') === -1)).filter((e) => e.onTicket !== false);
  const salesOrder = (cat === 'Rental' && j.t.rentalSalesOrder) || (cat === 'Saleable' && j.t.saleableSalesOrder) || j.h.salesOrder;
  const eq = items.map((e, i) => '<tr>' +
    '<td class="n">' + (i + 1) + '</td>' +
    '<td class="q">' + val(e.qty) + '</td>' +
    '<td class="m">' + val(e.materialNo) + '</td>' +
    '<td class="s">' + esc((e.serials || []).join('\n')) + '</td>' +
    '<td class="d" style="text-align:left">' + esc(e.description || '') + '</td>' +
    '<td class="r">' + val(e.remarks || (e.category === 'Customer Owned' ? 'COE' : '')) + '</td></tr>').join('');
  const blank = '<tr><td class="n">&nbsp;</td><td class="q"></td><td class="m"></td><td class="s"></td><td class="d"></td><td class="r"></td></tr>';
  const eqRows = pad(eq || blank, 12, blank);
  const totalDays = j.t.totalDays || days(j.t.fromDate, j.t.toDate);
  const perEng = j.t.daysPerEng || totalDays;
  return '<div class="sheet flex">' +
    '<div class="ticketAddr">' + val(s.ticketCompany) + '<br>' + val(s.ticketAddress) + '</div>' +
    '<div class="bhHead" style="margin-bottom:1mm">' +
    '<div style="width:60mm"></div>' +
    '<div class="titleBlock"><b style="font-size:12.5pt">SERVICE TICKET' + (cat ? ' (' + (cat === 'Saleable' ? 'SALABLE' : cat.toUpperCase()) + ')' : '') + '</b></div>' +
    '<div class="bhRight" style="width:40mm">Baker Hughes</div>' +
    '</div>' +
    '<div class="two">' +
    '<table class="ticketTop">' +
    '<tr><td class="k">Customer</td><td class="v">' + val(j.h.customer) + '</td></tr>' +
    '<tr><td class="k">Country</td><td class="v">' + val(j.h.country) + '</td></tr>' +
    '<tr><td class="k">Lease</td><td class="v">' + val(j.h.lease) + '</td></tr>' +
    '<tr><td class="k">Field</td><td class="v">' + val(j.h.field) + '</td></tr>' +
    '<tr><td class="k">Well</td><td class="v">' + val(j.h.well) + '</td></tr>' +
    '<tr><td class="k">Rig</td><td class="v">' + val(j.h.rig) + '</td></tr>' +
    '<tr><td class="k">Transportation</td><td style="padding:0"><table style="width:100%"><tr>' +
    '<td class="k" style="width:13mm;background:#dfe4e3">From</td><td class="v" style="width:36%">' + val(j.h.transportFrom) + '</td>' +
    '<td class="k" style="width:9mm;background:#dfe4e3">To</td><td class="v">' + val(j.h.transportTo) + '</td>' +
    '</tr></table></td></tr>' +
    '<tr><td class="k">Distance in KM</td><td class="v">' + val(j.h.distanceKm) + '</td></tr>' +
    '</table>' +
    '<table class="ticketTop">' +
    '<tr><td class="k">Sales Order #</td><td class="v">' + val(salesOrder) + '</td></tr>' +
    '<tr><td class="k">Date</td><td class="v">' + d(j.t.date) + '</td></tr>' +
    '<tr><td class="k">Customer Representative</td><td class="v">' + val(j.h.customerRep) + '</td></tr>' +
    '<tr><td class="k">BHGE Representative</td><td class="v">' + val(j.h.bhFieldRep) + '</td></tr>' +
    '<tr><td class="k">Date</td><td style="padding:0"><table style="width:100%"><tr>' +
    '<td class="k" style="width:13mm;background:#dfe4e3">From</td><td class="v" style="width:34%">' + d(j.t.fromDate) + '</td>' +
    '<td class="k" style="width:9mm;background:#dfe4e3">To</td><td class="v">' + d(j.t.toDate) + '</td></tr></table></td></tr>' +
    '<tr><td class="k">No.Of Days/Engineer</td><td class="v">' + val(perEng) + '</td></tr>' +
    '<tr><td class="k">Total # Of Days For 1 Engineers</td><td class="v">' + val(totalDays) + '</td></tr>' +
    '<tr><td class="k">Total Operating Hours</td><td class="v">' + val(j.t.totalHours) + '</td></tr>' +
    '<tr><td class="k">Total Amount</td><td class="v">' + val(j.t.totalAmount) + '</td></tr>' +
    '</table></div>' +
    '<div class="opLine"><span>Operation:</span><b>' + esc(j.h.operation || '') + '</b></div>' +
    '<div class="secBar">' + val(j.h.section) + '</div>' +
    '<div class="subBar">Sales Equipment</div>' +
    '<table class="grid ticketTable"><thead><tr><th>#</th><th>QTY Used</th><th>Material #</th><th>Serial #</th><th>Description</th><th>Remarks</th></tr></thead>' +
    '<tbody>' + eqRows + '</tbody></table>' +
    signBlock(j) +
    '<div class="foot"><div class="pg">&nbsp;</div>Baker Hughes Confidential</div>' +
    '</div>';
}

function renderPeople(j) {
  const rows = j.people.map((p, i) => '<tr>' +
    '<td class="n">' + (i + 1) + '</td>' +
    '<td class="sv">' + val(p.service) + '</td>' +
    '<td class="p">' + val(p.persons) + '</td>' +
    '<td class="nm">' + val(p.name) + '</td>' +
    '<td class="dt">' + esc(fmtLongDate(p.fromDate)) + '</td>' +
    '<td class="dt">' + esc(fmtLongDate(p.toDate)) + '</td>' +
    '<td class="dy">' + val(dayDiffInclusive(p.fromDate, p.toDate)) + '</td></tr>').join('');
  const s = state.settings;
  const pcell = '<tr><td class="n">&nbsp;</td><td class="sv"></td><td class="p"></td><td class="nm"></td><td class="dt"></td><td class="dt"></td><td class="dy"></td></tr>';
  const pRows = pad(rows || pcell, 6, pcell);
  return '<div class="sheet landscape flex">' +
    '<div class="ticketAddr">' + val(s.ticketCompany) + '<br>' + val(s.ticketAddress) + '</div>' +
    '<div class="bhHead" style="margin-bottom:1mm">' + wordmark +
    '<div class="titleBlock"><b style="font-size:12pt">Personnel &amp; Services Charges</b></div>' +
    '<div class="bhRight" style="width:40mm">Baker Hughes</div></div>' +
    '<table class="ticketTop" style="width:60%">' +
    '<tr><td class="k">Customer</td><td class="v">' + val(j.h.customer) + '</td></tr>' +
    '<tr><td class="k">Well</td><td class="v">' + val(j.h.well) + '</td></tr>' +
    '<tr><td class="k">Sales Order #</td><td class="v">' + val(j.h.salesOrder) + '</td></tr>' +
    '</table>' +
    '<div class="secBar" style="border-top:.5pt solid #000;margin-top:2mm">' + val(j.h.section) + '</div>' +
    '<table class="grid personTable"><thead><tr><th>#</th><th>Service</th><th># of Persons</th><th>Name</th><th>From Date</th><th>To Date</th><th>Days</th></tr></thead>' +
    '<tbody>' + pRows + '</tbody></table>' +
    signBlock(j) +
    '<div class="foot"><div class="pg">&nbsp;</div>Baker Hughes Confidential</div>' +
    '</div>';
}

function renderMove(j) {
  const blank = '<tr><td class="n">&nbsp;</td><td class="c"></td><td></td><td class="q"></td><td class="cn"></td><td class="sn"></td><td class="an"></td><td class="bn"></td><td class="dt"></td><td class="dt"></td><td class="dt"></td></tr>';
  const rows = j.eq.map((e, i) => '<tr>' +
    '<td class="n">' + (i + 1) + '</td>' +
    '<td class="c">' + val(e.category) + '</td>' +
    '<td style="text-align:left">' + esc(e.description || '') + '</td>' +
    '<td class="q">' + val(e.qty) + '</td>' +
    '<td class="cn">' + val(e.commCust || e.materialNo) + '</td>' +
    '<td class="sn">' + esc((e.serials || []).join('\n')) + '</td>' +
    '<td class="an">' + val(e.assyNo) + '</td>' +
    '<td class="bn">' + val(e.basketNo) + '</td>' +
    '<td class="dt">' + esc(fmtShortDate(e.outDate)) + '</td>' +
    '<td class="dt">' + esc(fmtShortDate(e.inDate)) + '</td>' +
    '<td class="dt">' + esc(fmtShortDate(e.requestedDate)) + '</td></tr>').join('');
  return '<div class="sheet landscape flex">' +
    docHead('Equipment Movement Record') +
    '<div class="moveHead">' +
    '<div>' +
    '<div class="fl"><span>Customer:</span><b>' + val(j.h.customer) + '</b></div>' +
    '<div class="fl"><span>Project:</span><b>' + val(j.m.project) + '</b></div>' +
    '<div class="fl"><span>Rental PO:</span><b>' + val(j.m.rentalPo) + '</b></div>' +
    '<div class="fl"><span>Sales PO:</span><b>' + val(j.m.salesPo) + '</b></div>' +
    '<div class="fl"><span>Well Master #:</span><b>' + val(j.m.wellMaster) + '</b></div>' +
    '</div>' +
    '<div>' +
    '<div class="fl"><span>Job Center Job ID:</span><b>' + val(j.m.jobCenterJobId || j.h.jobCenterJobId) + '</b></div>' +
    '<div class="fl"><span>Job Revision:</span><b>' + val(j.m.jobRevision) + '</b></div>' +
    '<div class="fl"><span>Job/Quote #:</span><b>' + val(j.m.quoteNo) + '</b></div>' +
    '<div class="fl"><span>Sales Order (Rentals) #:</span><b>' + val(j.m.salesOrderRentals) + '</b></div>' +
    '<div class="fl"><span>Sales Order (Sales) #:</span><b>' + val(j.m.salesOrderSales) + '</b></div>' +
    '<div class="fl"><span>Sales Order (Customer Owned) #:</span><b>' + val(j.m.salesOrderCustomerOwned) + '</b></div>' +
    '</div></div>' +
    '<div class="moveMeta"><span>Issue Date: <span class="u">' + esc(fmtLogDate(j.m.issueDate)) + '</span></span>' +
    '<span>Form Type: <span class="u">' + val(j.m.formType) + '</span></span></div>' +
    '<table class="grid moveTable"><thead><tr><th>Item No.</th><th>Category</th><th>Description</th><th>Qty</th><th>Comm No./Cust No.</th><th>Serial No.</th><th>Assy No.</th><th>Basket No.</th><th>Out Date</th><th>In Date</th><th>Requested Delivery Date</th></tr></thead>' +
    '<tbody>' + pad(rows || blank, 20, blank) + '</tbody></table>' +
    '<div class="foot"><div class="pg">&nbsp;</div>Baker Hughes Confidential</div>' +
    '</div>';
}

/* ---------------- backups ---------------- */
function doBackup() {
  const payload = { app: 'joblog', v: 1, exportedAt: new Date().toISOString(), data: state };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'joblog-backup-' + todayISO() + '.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  state.lastBackupAt = Date.now(); save(true);
  toast('Backup file saved to Downloads');
}
function restoreFrom(file) {
  const fr = new FileReader();
  fr.onload = () => {
    let obj;
    try { obj = JSON.parse(String(fr.result)); } catch (e) { toast('That file is not a Job Log backup'); return; }
    const data = obj && obj.data ? obj.data : obj;
    if (!data || !Array.isArray(data.jobs)) { toast('That file is not a Job Log backup'); return; }
    const n = data.jobs.length;
    if (!confirm('Restore ' + n + ' job' + (n === 1 ? '' : 's') + ' from this file? What is on this phone now is replaced.')) return;
    state = fixState(data);
    save(true); render(); toast('Restored ' + n + ' job' + (n === 1 ? '' : 's'));
  };
  fr.readAsText(file);
}

/* ---------------- view binding ---------------- */
function setField(label, key, v) {
  return '<label class="field"><span>' + esc(label) + '</span><input data-set="' + key + '" value="' + esc(v) + '"></label>';
}
function catSelect(path, value) {
  const base = ['Rental', 'Saleable'];
  const opts = base.indexOf(value) === -1 && value ? base.concat([value]) : base;
  return '<label class="field"><span>Category</span><select data-bind="' + path + '">' +
    opts.map((o) => '<option' + (o === value ? ' selected' : '') + '>' + esc(o) + '</option>').join('') + '</select></label>';
}

function bindView(r) {
  const app = $('#app');
  const nj = $('#newJob', app);
  if (nj) nj.onclick = () => {
    const j = newJob();
    state.jobs.push(j); save(true);
    go('#/job/' + j.id + '/info');
  };
  $$('[data-open]', app).forEach((b) => { b.onclick = () => go('#/job/' + b.dataset.open + '/info'); });

  const cn = $('#catNew', app);
  if (cn) cn.onclick = () => catForm(null);
  const cs = $('#catSearch', app);
  if (cs) cs.addEventListener('input', () => {
    const q = cs.value.trim().toLowerCase();
    const items = state.catalogue.filter((c) => !q || (c.description + ' ' + c.materialNo + ' ' + (c.serials || []).join(' ') + ' ' + c.category).toLowerCase().includes(q))
      .sort((a, b) => (a.description || '').localeCompare(b.description || ''));
    $('#catList', app).innerHTML = catListHTML(items);
    wireCatRows();
  });
  wireCatRows();

  const bb = $('#backupBtn', app);
  if (bb) bb.onclick = doBackup;
  const rb = $('#restoreBtn', app);
  if (rb) {
    rb.onclick = () => $('#restoreFile', app).click();
    $('#restoreFile', app).onchange = (e) => { if (e.target.files && e.target.files[0]) restoreFrom(e.target.files[0]); };
  }
  const di = $('#dataInfo', app);
  if (di) {
    di.textContent = state.jobs.length + ' job' + (state.jobs.length === 1 ? '' : 's') + ', ' + state.catalogue.length + ' equipment items. ' +
      (state.lastBackupAt ? 'Last backup file: ' + new Date(state.lastBackupAt).toLocaleString() : 'No backup file saved yet.');
  }
}
function wireCatRows() {
  const app = $('#app');
  $$('[data-catedit]', app).forEach((b) => { b.onclick = () => catForm(catById(b.dataset.catedit)); });
  $$('[data-catdel]', app).forEach((b) => {
    b.onclick = () => {
      const c = catById(b.dataset.catdel);
      if (!c) return;
      if (!confirm('Remove this item from the equipment list? Jobs already using it keep their copy.')) return;
      state.catalogue = state.catalogue.filter((x) => x.id !== c.id); save(true); render();
    };
  });
}
function catForm(c) {
  const b = modal('<h2>' + (c ? 'Edit item' : 'New equipment item') + '</h2><div class="stack">' +
    '<label class="field"><span>Description</span><textarea id="cDesc" rows="3">' + esc(c ? c.description : '') + '</textarea></label>' +
    '<div class="grid2"><label class="field"><span>Material / part #</span><input id="cMat" value="' + esc(c ? c.materialNo : '') + '"></label>' +
    '<label class="field"><span>Category</span><select id="cCat">' + ['Rental', 'Saleable', 'Customer Owned'].map((o) => '<option' + (c && c.category === o ? ' selected' : '') + '>' + o + '</option>').join('') + '</select></label></div>' +
    '<label class="field"><span>Serial numbers (one per line)</span><textarea id="cSer" rows="3">' + esc(c ? (c.serials || []).join('\n') : '') + '</textarea></label>' +
    '<div class="row"><button class="primary grow" id="cSave">Save</button><button class="ghost" id="cCancel">Cancel</button></div></div>');
  $('#cCancel', b).onclick = closeModal;
  $('#cSave', b).onclick = () => {
    const item = c || { id: uid(), qty: 1 };
    item.description = $('#cDesc', b).value.trim();
    item.materialNo = $('#cMat', b).value.trim();
    item.category = $('#cCat', b).value;
    item.serials = $('#cSer', b).value.split('\n').map((x) => x.trim()).filter(Boolean);
    if (!c) state.catalogue.push(item);
    save(true); closeModal(); render(); toast(c ? 'Item updated' : 'Item added');
  };
}

/* ---------------- global events ---------------- */
function onEdit(e) {
  const el = e.target;
  if (el.matches && el.matches('[data-bind]') && curJob) {
    setBind(curJob, el.dataset.bind, el.value);
    curJob.updatedAt = Date.now();
    save();
  }
  const st = el.closest ? el.closest('[data-set]') : null;
  if (st) { state.settings[st.dataset.set] = st.value; save(); }
}
document.addEventListener('input', onEdit);
document.addEventListener('change', onEdit);

window.addEventListener('hashchange', render);
window.addEventListener('pagehide', () => save(true));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(true); });

/* ---------------- boot ---------------- */
render();
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').then((reg) => { reg.update(); }).catch(() => {});
  });
}

/* ---------------- material list import ----------------
   Everything here runs on the device. The parsers are local files in vendor/,
   the file he picks is read with FileReader/arrayBuffer and never leaves the phone. */

let xlsxReady = null, pdfReady = null;
function loadScriptOnce(src) {
  return new Promise((res, rej) => {
    if (document.querySelector('script[data-lib="' + src + '"]')) { res(); return; }
    const s = document.createElement('script');
    s.src = src; s.async = true; s.dataset.lib = src;
    s.onload = () => res();
    s.onerror = () => rej(new Error('Could not open ' + src));
    document.head.appendChild(s);
  });
}
function ensureXLSX() { if (window.XLSX) return Promise.resolve(); if (!xlsxReady) xlsxReady = loadScriptOnce('vendor/xlsx.full.min.js'); return xlsxReady; }
function ensurePDF() {
  if (window.pdfjsLib) return Promise.resolve();
  if (!pdfReady) pdfReady = loadScriptOnce('vendor/pdf.min.js').then(() => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js'; });
  return pdfReady;
}

const HEAD_COLS = [
  ['itemNo', /^(item\s*(no|#|number)|s\.?\s*no|sr\.?\s*no|#)$/i],
  ['category', /categor/i],
  ['description', /descript|\bdesc\b/i],
  ['materialNo', /(material|part\s*(no|#|number)|matl|partno|p\/n)/i],
  ['serial', /(serial|s\/n|^sn$|\bsn\b)/i],
  ['qty', /(qty|quantity)/i],
  ['commCust', /(comm|cust)/i],
  ['remarks', /(remark|comment|note)/i]
];
function headKey(cell) {
  const c = String(cell == null ? '' : cell).trim();
  if (!c) return null;
  for (let i = 0; i < HEAD_COLS.length; i++) { if (HEAD_COLS[i][1].test(c)) return HEAD_COLS[i][0]; }
  return null;
}
function detectHeader(rows) {
  let best = null;
  const lim = Math.min(rows.length, 40);
  for (let i = 0; i < lim; i++) {
    const map = {}; let score = 0;
    (rows[i] || []).forEach((c, idx) => { const k = headKey(c); if (k && map[k] === undefined) { map[k] = idx; score++; } });
    const useful = map.description !== undefined || map.materialNo !== undefined;
    if (useful && (!best || score > best.score)) best = { index: i, map: map, score: score, row: rows[i] };
  }
  return best;
}
function normCat(v) {
  const s = String(v == null ? '' : v);
  if (/rent/i.test(s)) return 'Rental';
  if (/sale|sell/i.test(s)) return 'Saleable';
  return '';
}
function splitSerials(v) {
  return String(v == null ? '' : v).split(/[,;\/]+/).map((x) => x.trim()).filter(Boolean);
}
function itemsFromRows(rows) {
  const hdr = detectHeader(rows);
  if (!hdr) {
    const peek = rows.slice(0, 3).map((r) => (r || []).join(' | ')).filter(Boolean).join('  /  ');
    return { items: [], note: 'No header row found in this file. The first rows read: ' + (peek || 'nothing') };
  }
  const items = [];
  for (let i = hdr.index + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const get = (k) => (hdr.map[k] === undefined ? '' : String(r[hdr.map[k]] == null ? '' : r[hdr.map[k]]).trim());
    const description = get('description'), materialNo = get('materialNo'), qty = get('qty');
    if (!description && !materialNo) continue;
    const joined = r.join(' ');
    if (/^(total|sub ?total|grand total|page)\b/i.test(description) || /^\s*(grand )?total\b/i.test(joined)) continue;
    items.push({
      id: uid(), description: description, materialNo: materialNo, qty: qty || '1',
      serials: splitSerials(get('serial')), commCust: get('commCust'), remarks: get('remarks'),
      category: normCat(get('category'))
    });
  }
  const found = Object.keys(hdr.map).map((k) => k).join(', ');
  return { items: items, note: 'Columns read from row ' + (hdr.index + 1) + ': ' + found };
}

function splitCells(items) {
  const cells = []; let cell = ''; let prevEnd = null;
  items.forEach((it) => {
    const gap = prevEnd === null ? 0 : it.x - prevEnd;
    if (prevEnd !== null && gap > 6) { cells.push(cell.trim()); cell = ''; }
    cell += (cell && gap > 1.2 ? ' ' : '') + it.s;
    prevEnd = it.x + (it.w || 0);
  });
  if (cell.trim()) cells.push(cell.trim());
  return cells;
}
async function rowsFromPDF(buf) {
  await ensurePDF();
  const pdf = await window.pdfjsLib.getDocument({ data: buf, isEvalSupported: false }).promise;
  const pages = Math.min(pdf.numPages, 15);
  const rows = [];
  for (let p = 1; p <= pages; p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    const items = tc.items.filter((i) => i.str && i.str.trim()).map((i) => ({ s: i.str.trim(), x: i.transform[4], y: i.transform[5], w: i.width || 0 }));
    items.sort((a, b) => (b.y - a.y) || (a.x - b.x));
    const lines = []; let cur = null;
    items.forEach((it) => {
      if (!cur || Math.abs(cur.y - it.y) > 3) { cur = { y: it.y, items: [it] }; lines.push(cur); }
      else cur.items.push(it);
    });
    lines.forEach((l) => { l.items.sort((a, b) => a.x - b.x); rows.push(splitCells(l.items)); });
  }
  return rows;
}
async function rowsFromSheet(file, buf) {
  await ensureXLSX();
  const wb = /\.csv$/i.test(file.name) ? window.XLSX.read(await file.text(), { type: 'string', raw: false })
                                       : window.XLSX.read(buf, { type: 'array', raw: false });
  const name = wb.SheetNames[0];
  const ws = wb.Sheets[name];
  return window.XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '', blankrows: false });
}

function openImport(j) {
  const b = modal('<div class="row between"><h2>Import a material list</h2><button class="ghost small" id="iClose">Close</button></div>' +
    '<p class="muted">Pick the file as it was sent: xlsx, csv, or a digital PDF. It is read here on the phone. Nothing is uploaded and nothing leaves the device.</p>' +
    '<input id="iFile" type="file" accept=".xlsx,.xls,.csv,.pdf,application/pdf,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel">' +
    '<div id="iStatus" class="muted" style="margin:10px 0"></div>' +
    '<div id="iReview"></div>' +
    '<div id="iFoot"></div>');
  $('#iClose', b).onclick = closeModal;
  let lines = [];

  const drawReview = () => {
    const rv = $('#iReview', b);
    if (!lines.length) { rv.innerHTML = ''; $('#iFoot', b).innerHTML = ''; return; }
    rv.innerHTML = '<div class="secTitle"><h2>Check the lines</h2></div>' + lines.map((it, i) =>
      '<div class="impRow" data-i="' + i + '">' +
      '<div class="row between"><span class="chip grey">' + (i + 1) + '</span>' +
      '<button class="icon danger" data-idel="' + i + '" aria-label="Remove line">&times;</button></div>' +
      '<label class="field"><span>Description</span><textarea data-if="description" rows="2">' + esc(it.description) + '</textarea></label>' +
      '<div class="grid2"><label class="field"><span>Material / part #</span><input data-if="materialNo" value="' + esc(it.materialNo) + '"></label>' +
      '<label class="field"><span>Qty</span><input data-if="qty" value="' + esc(it.qty) + '" inputmode="numeric"></label></div>' +
      '<div class="grid2"><label class="field"><span>Serial #</span><input data-if="serials" value="' + esc((it.serials || []).join(', ')) + '"></label>' +
      '<label class="field"><span>Comm / cust #</span><input data-if="commCust" value="' + esc(it.commCust) + '"></label></div>' +
      '<label class="field"><span>Category</span><select data-if="category">' +
      ['', 'Rental', 'Saleable', 'Customer Owned'].map((o) => '<option value="' + o + '"' + (it.category === o ? ' selected' : '') + '>' + (o || 'Not set') + '</option>').join('') +
      '</select></label></div>').join('') +
      '<label class="row" style="gap:10px;min-height:44px;align-items:center"><input type="checkbox" id="iCat" checked style="width:22px;height:22px"><span class="grow" style="font-size:14px;font-weight:600">Also save these to my equipment list</span></label>';
    $('#iFoot', b).innerHTML = '<button class="primary" id="iAdd">Add ' + lines.length + ' line' + (lines.length === 1 ? '' : 's') + ' to this job</button>' +
      '<p class="muted">Nothing is saved to the job until you tap this.</p>';
    rv.addEventListener('input', onEdit);
    rv.addEventListener('change', onEdit);
    $('#iAdd', b).onclick = commitImport;
  };
  const onEdit = (e) => {
    const t = e.target.closest('[data-if]');
    if (!t) return;
    const row = t.closest('[data-i]');
    if (!row) return;
    const it = lines[+row.dataset.i];
    if (!it) return;
    const k = t.dataset.if;
    if (k === 'serials') it.serials = splitSerials(t.value);
    else if (k === 'category') it.category = t.value;
    else it[k] = t.value;
  };
  const commitImport = () => {
    const keepCat = $('#iCat', b) ? $('#iCat', b).checked : true;
    const use = lines.filter((x) => x.description || x.materialNo);
    if (!use.length) { toast('Nothing to add'); return; }
    use.forEach((it) => {
      let catId = null;
      if (keepCat) {
        let c = state.catalogue.find((x) => (it.materialNo && x.materialNo && x.materialNo === it.materialNo) || (!it.materialNo && x.description && x.description === it.description));
        if (!c) {
          c = { id: uid(), description: it.description, materialNo: it.materialNo, category: it.category, serials: (it.serials || []).slice(), qty: it.qty || '1' };
          state.catalogue.push(c);
        }
        catId = c.id;
      }
      j.eq.push({ id: uid(), catId: catId, category: it.category, description: it.description, materialNo: it.materialNo, serials: (it.serials || []).slice(), qty: it.qty || '1', remarks: it.remarks || '', commCust: it.commCust || '', onTicket: true });
    });
    touch(j); closeModal(); render();
    toast('Added ' + use.length + ' line' + (use.length === 1 ? '' : 's') + ' to the job');
  };

  $('#iFile', b).addEventListener('change', async (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const st = $('#iStatus', b);
    st.textContent = 'Reading ' + f.name + '...';
    try {
      const buf = await f.arrayBuffer();
      const rows = /\.pdf$/i.test(f.name) ? await rowsFromPDF(buf) : await rowsFromSheet(f, buf);
      const parsed = itemsFromRows(rows);
      lines = parsed.items;
      st.textContent = lines.length ? parsed.note + '. ' + lines.length + ' line' + (lines.length === 1 ? '' : 's') + ' found. Fix anything that came through wrong, then add them to the job.'
                                    : parsed.note;
      drawReview();
      if (!lines.length) st.className = 'banner';
    } catch (err) {
      st.className = 'banner';
      st.textContent = 'Could not read that file: ' + (err && err.message ? err.message : 'unknown error');
    }
  });
}
