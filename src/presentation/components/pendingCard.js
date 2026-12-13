// @ts-check
// The "new SMS messages" card on the عملية tab. Extracted from index.html's
// `renderPend` unchanged, reading the store instead of `S`/`UI` and taking
// `smsAvailable` as a parameter instead of calling `smsPlugin()` itself
// (presentation never reaches into infrastructure directly).
import { $ } from '../dom.js';
import { fm2, esc } from '../formatters.js';
import { hhmm, dayRel, dayKey } from '../../domain/time.js';
import { PKIND, MSG } from '../../domain/kinds.js';
import { NUM } from '../../domain/numbers.js';
import { liveTxs } from '../../domain/ledger.js';
import { pendingItems, confirmPending, ignorePending, pendScope, ignorePendingMany, unignorePending } from '../../application/smsImport.js';
import { writable } from '../../application/sync.js';
import { entryChk, WARN_SD, WARN_SM } from '../../domain/limits.js';
import { toast } from './toast.js';
import { openSheet, closeSheet } from './sheet.js';

var SHOW_FIRST = 5;

/** @param {number} ts @param {boolean} [withYear] */
function dateLbl(ts, withYear) {
  return new Date(ts).toLocaleDateString('ar-EG-u-nu-latn', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'long' });
}

/** Day separator text: النهارده / إمبارح / date. */
function dayLabel(ts, now) {
  var r = dayRel(ts, now);
  return r === 'today' ? 'النهارده' : r === 'yesterday' ? 'إمبارح' : dateLbl(ts);
}

/** Warning text for an already-happened receive (in / deposit) landing on wallet `wid`. */
function pendWarnText(state, C, kind, a, wid) {
  var x = wid && C.W[wid];
  if (!x || (kind !== 'in' && kind !== 'dep') || !(a > 0)) return '';
  var ec = entryChk(x, state.settings, a);
  return ec.m ? WARN_SM : ec.d ? WARN_SD : '';
}

/** Refreshes one card's limit warning after the wallet choice changes. */
export function updatePendWarn(store, C, card) {
  if (!card) return;
  var el = card.querySelector('[data-pwarn]');
  if (!el) return;
  var t = pendWarnText(store.getState(), C, card.dataset.pk, +card.dataset.pa, card.querySelector('[data-pw]').value);
  el.innerHTML = t ? '<div class="cashwarn soft">' + esc(t) + '</div>' : '';
}

/**
 * @param {ReturnType<typeof import('../store.js').createStore>} store
 * @param {import('../../domain/compute.js').ComputeResult} computeResult
 * @param {boolean} smsAvailable
 */
export function renderPend(store, computeResult, smsAvailable) {
  var state = store.getState();
  var box = $('#pendBox');
  var items = pendingItems(state.wallets, state.inbox, liveTxs(state.ledger), computeResult);
  var key = items.map(function (i) { return i.id + ':' + (i.sug || '') + ':' + (i.bal == null ? '' : i.bal) + ':' + (i.drift || ''); }).join('|') +
    '|' + state.wallets.map(function (w) { return w.id + w.name; }).join(',') + '|' + (smsAvailable ? 1 : 0) + '|' + (state.ui.pendAll ? 1 : 0) + (state.ui.pendOpen ? 1 : 0) + '|' + dayKey(Date.now());
  $('#smsInfo').textContent = smsAvailable
    ? 'التطبيق بيقرا رسائل فودافون كاش على الموبايل ده ويعرضها كعمليات مقترحة تأكدها بضغطة.'
    : 'قراءة الرسائل بتشتغل في تطبيق الأندرويد (APK) بس. العمليات المقترحة من أي موبايل بتظهر هنا برضه.';
  $('#smsScan').style.display = smsAvailable ? '' : 'none';
  if (key === state.ui.pendKey) return;
  var ae = document.activeElement;
  if (ae && box.contains(ae) && ae.tagName === 'INPUT') return;
  store.patchUI({ pendKey: key });
  if (!items.length && !smsAvailable) { box.innerHTML = ''; return; }
  if (items.length && !state.ui.pendOpen) {
    box.innerHTML = '<button class="pendstrip" id="pendToggle"><span class="pendcount num">' + items.length + '</span><span><b>رسائل جديدة</b><span class="small">اضغط عشان تراجعها وتسجّل</span></span></button>';
    return;
  }
  var ws = state.wallets.filter(function (w) { return w.active !== false && w.type !== 'insta'; });
  var h = '<div class="card"><div class="row" style="justify-content:space-between"><b>رسائل جديدة (' + items.length + ')</b>' + (smsAvailable ? '<button class="btn-ghost" id="smsScan2" style="flex:0 0 auto">فحص</button>' : '') + '</div>';
  if (!items.length) h += '<div class="small">مفيش رسائل جديدة.</div>';
  if (items.length) h += '<div class="row"><button class="btn-ghost" id="pendToggle">إخفاء</button>' + (items.length > 1 ? '<button class="btn-ghost pend-ign" id="pendIgn">تجاهل القديم…</button>' : '') + '</div>';
  var now = Date.now(), shown = state.ui.pendAll ? items.length : Math.min(SHOW_FIRST, items.length), lastDay = '';
  items.slice().reverse().slice(0, shown).forEach(function (it) {
    var dk = dayKey(it.ts);
    if (dk !== lastDay) { lastDay = dk; h += '<div class="pday">' + dayLabel(it.ts, now) + '</div>'; }
    var isF = it.k !== 'dep', lbl = it.k === 'cashout' ? 'خسارة السحب' : 'عمولتك';
    var defF = it.k === 'in' || it.k === 'out' ? Math.round(it.a * state.settings.feePct / 100) : it.k === 'cashout' ? Math.round(it.a * state.settings.feePctC / 100) : 0;
    var pw0 = pendWarnText(state, computeResult, it.k, it.a, it.sug), canDef = it.k === 'in' || it.k === 'out';
    var dn = it.k === 'out' || it.k === 'cashout' || it.k === 'pay';
    h += '<div class="sp ' + (dn ? 'dn' : 'up') + '" data-pid="' + esc(it.id) + '" data-pk="' + esc(it.k) + '" data-pa="' + it.a + '"><div class="l1"><span><b>' + PKIND[it.k] + '</b> <span class="small num">' + hhmm(it.ts) + '</span></span><b class="amt num">' + (dn ? '−' : '+') + fm2(it.a) + ' ج</b></div>' +
      '<div class="small num">' + (it.p ? '<bdi>' + esc(it.p) + '</bdi> · ' : '') + (it.c ? 'رسوم المحفظة ' + fm2(it.c) + ' · ' : '') + (it.bal != null ? 'الرصيد بعدها ' + fm2(it.bal) : '') + '</div>' +
      '<label class="small" for="pw_' + esc(it.id) + '">المحفظة</label><select data-pw id="pw_' + esc(it.id) + '"><option value="">اختار المحفظة</option>' + ws.map(function (w) { return '<option value="' + esc(w.id) + '"' + (w.id === it.sug ? ' selected' : '') + '>' + esc(w.name) + (w.phone ? ' · ' + esc(w.phone) : '') + '</option>'; }).join('') + '</select>' +
      (isF ? '<label class="feerow"><span class="small">' + lbl + ' (ج)</span><input data-pf inputmode="decimal" autocomplete="off" value="' + defF + '"></label>' : '') +
      (it.drift ? '<div class="cashwarn soft">الرصيد بعد العملية في الرسالة ' + fm2(it.bal) + ' والتطبيق هيبقى ' + fm2(it.driftTo) + ' (فرق ' + fm2(Math.abs(it.drift)) + '). فيه عملية ناقصة أو غلط.</div>' : '') +
      '<div data-pwarn="1">' + (pw0 ? '<div class="cashwarn soft">' + esc(pw0) + '</div>' : '') + '</div>' +
      (canDef ? '<details class="xtra" data-perm="credit"><summary>خيارات إضافية</summary><div class="xtra-body"><label class="check"><input type="checkbox" data-pdl="1"> آجل (الكاش هيتسلّم بعدين)</label><input data-pcn="1" autocomplete="off" list="custList" placeholder="اسم العميل"></div></details>' : '') +
      '<div class="row"><button class="btn-ghost" data-pig="1">تجاهل</button><button class="btn-primary" data-pok="1">تسجيل</button></div></div>';
  });
  if (items.length > SHOW_FIRST) h += '<button class="btn-ghost" id="pendMore">' + (state.ui.pendAll ? 'إخفاء الباقي' : 'عرض الباقي (' + (items.length - SHOW_FIRST) + ')') + '</button>';
  box.innerHTML = h + '</div>';
}

/** Open / collapse the pending messages list. */
export function togglePendOpen(store) {
  store.patchUI({ pendOpen: !store.getState().ui.pendOpen, pendKey: '' });
}

/** Toggle "show all pending cards". */
export function togglePendAll(store) {
  store.patchUI({ pendAll: !store.getState().ui.pendAll, pendKey: '' });
}

/**
 * Sheet to ignore many old pending messages at once (hides only; undo from the toast).
 * @param {ReturnType<typeof import('../store.js').createStore>} store
 * @param {object} ctx
 * @param {import('../../domain/compute.js').ComputeResult} C
 */
export function openPendIgnoreSheet(store, ctx, C) {
  var state = store.getState(), now = Date.now();
  var items = pendingItems(state.wallets, state.inbox, liveTxs(state.ledger), C);
  var defs = [['old7', 'أقدم من 7 أيام', 'ابقي على آخر 7 أيام'], ['before', 'قبل النهارده', 'ابقي على رسائل النهارده بس'], ['all', 'كل الرسائل', 'هتتجاهل كل حاجة']];
  var opts = [], prev = 0;
  defs.forEach(function (d) {
    var sc = pendScope(items, now, d[0]);
    if (sc.ids.length > prev) { opts.push({ key: d[0], title: d[1], sub: d[2], sc: sc }); prev = sc.ids.length; }
  });
  var h = '<div class="sheet" role="dialog" aria-label="تجاهل الرسائل القديمة"><b>تجاهل الرسائل القديمة</b>' +
    '<p class="small">التجاهل بيخفي الرسائل بس. مش بيسجّل عمليات ومش بيمسح حاجة، وتقدر تتراجع بعدها.</p>';
  if (!opts.length) h += '<div class="small">مفيش رسائل قديمة تتجاهل.</div>';
  opts.forEach(function (o, i) {
    var cls = o.key === 'all' ? 'btn-danger' : i === 0 ? 'btn-primary' : 'btn-ghost';
    h += '<button class="' + cls + ' pigopt" data-ig="' + o.key + '"><b>' + o.title + ' (' + o.sc.ids.length + ')</b><span class="small">' +
      dateLbl(o.sc.oldest) + (dateLbl(o.sc.oldest) !== dateLbl(o.sc.newest) ? ' ← ' + dateLbl(o.sc.newest) : '') + ' · ' + o.sub + '</span></button>';
  });
  h += '<button class="btn-ghost" id="igCancel">إلغاء</button></div>';
  openSheet(h, function () {
    document.getElementById('igCancel').onclick = closeSheet;
    Array.prototype.forEach.call(document.querySelectorAll('[data-ig]'), function (b) {
      b.onclick = function () {
        if (b.dataset.ig === 'all' && !b.classList.contains('armed')) { b.classList.add('armed'); b.firstChild.textContent = 'اضغط تاني للتأكيد: تجاهل الكل'; return; }
        ignoreScopeAction(store, ctx, C, b.dataset.ig);
      };
    });
  });
}

async function ignoreScopeAction(store, ctx, C, scope) {
  var state = store.getState();
  if (!writable(state)) { toast('استنى لحد ما البيانات تتحمّل', true); return; }
  var items = pendingItems(state.wallets, state.inbox, liveTxs(state.ledger), C);
  var ids = pendScope(items, Date.now(), scope).ids;
  closeSheet();
  store.patchUI({ pendKey: '' });
  var added = await ignorePendingMany(ctx.db, ctx.queue, ctx.deviceId, state.inbox, ids);
  store.patchUI({ pendKey: '' });
  if (!added.length) return;
  toast('اتجاهلت ' + added.length + ' رسالة', false, {
    label: 'تراجع',
    run: async function () {
      store.patchUI({ pendKey: '' });
      await unignorePending(ctx.db, ctx.queue, ctx.deviceId, store.getState().inbox, added);
      store.patchUI({ pendKey: '' });
      toast('رجّعت ' + added.length + ' رسالة');
    },
  });
}

/**
 * Confirm/ignore one pending-SMS card. Extracted from index.html's `pendAction`.
 * @param {ReturnType<typeof import('../store.js').createStore>} store
 * @param {object} ctx
 * @param {HTMLElement} card the `.sp[data-pid]` card the click happened in
 * @param {boolean} ok true = confirm (data-pok), false = ignore (data-pig)
 * @param {import('../../domain/compute.js').ComputeResult} computeResult
 */
export async function pendActionFromCard(store, ctx, card, ok, computeResult) {
  var state = store.getState();
  var id = card.dataset.pid;
  var items = pendingItems(state.wallets, state.inbox, liveTxs(state.ledger), computeResult);
  var it = items.filter(function (x) { return x.id === id; })[0];
  if (!it) return;
  if (!writable(state)) { toast('استنى لحد ما البيانات تتحمّل', true); return; }
  if (!ok) {
    store.patchUI({ pendKey: '' });
    await ignorePending(ctx.db, ctx.queue, ctx.deviceId, state.inbox, id);
    toast('اتجاهلت الرسالة');
    return;
  }
  var wid = card.querySelector('[data-pw]').value;
  if (!wid) { toast('اختار المحفظة الأول', true); return; }
  var fi = card.querySelector('[data-pf]'), F = fi ? Math.max(0, NUM(fi.value)) : 0;
  var dlEl = card.querySelector('[data-pdl]'), dl = !!(dlEl && dlEl.checked), cnEl = card.querySelector('[data-pcn]'), cn = cnEl ? cnEl.value.trim() : '';
  if (dl && !cn) { toast('اكتب اسم العميل', true); return; }
  var warn = pendWarnText(state, computeResult, it.k, it.a, wid);
  store.patchUI({ pendKey: '' });
  var res = await confirmPending(ctx.db, ctx.queue, ctx.deviceId, state.ledger, it, wid, F, computeResult, state.settings, { deferred: dl, customer: cn });
  if (!res.ok) {
    if (res.error === 'need-name') { toast('اكتب اسم العميل', true); return; } toast(MSG + ' (راجع رصيد المحفظة أو اختار محفظة تانية)', true); return; }
  toast('اتسجّلت: ' + (dl ? 'آجل · ' : '') + PKIND[it.k] + ' ' + fm2(it.a) + (warn ? ' — ' + warn : ''));
}
