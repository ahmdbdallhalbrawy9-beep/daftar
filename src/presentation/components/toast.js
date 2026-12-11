// @ts-check
// A short-lived status message at the bottom of the screen. Extracted from
// index.html's `toast` unchanged.
import { $ } from '../dom.js';
import { esc } from '../formatters.js';

var toastT;

/**
 * @param {string} msg @param {boolean} [bad]
 * @param {{label: string, run: () => void}} [action] optional button (e.g. "تراجع"); keeps the toast up longer
 */
export function toast(msg, bad, action) {
  var b = $('#toastBox');
  b.innerHTML = '<div class="toast' + (bad ? ' bad' : '') + (action ? ' act' : '') + '" role="status"><span>' + esc(msg) + '</span>' +
    (action ? '<button type="button" class="toast-act">' + esc(action.label) + '</button>' : '') + '</div>';
  if (action) {
    b.querySelector('.toast-act').onclick = function () { b.innerHTML = ''; clearTimeout(toastT); action.run(); };
  }
  clearTimeout(toastT);
  toastT = setTimeout(function () { b.innerHTML = ''; }, action ? 9000 : msg.length > 70 ? 6000 : 2800);
}
