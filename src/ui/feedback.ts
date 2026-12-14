import { G } from './app-state.js';
import { $ } from './format.js';

export function toast(text, kind) {
  const box = $('toasts');
  const el = document.createElement('div');
  el.className = 'toast' + (kind ? ' ' + kind : '');
  el.textContent = text;
  box.prepend(el);
  while (box.children.length > 4) box.lastChild.remove();
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .4s'; setTimeout(() => el.remove(), 450); }, 5200);
  $('tickerText').textContent = text;
}
export function addNews(text, kind) {
  const li = document.createElement('li');
  li.className = kind || 'info';
  li.textContent = text;
  const ul = $('newsList');
  ul.prepend(li);
  while (ul.children.length > 30) ul.lastChild.remove();
}
export function processNotices() {
  while (G.game.notices.length > 0) {
    const n = G.game.notices.shift();
    if (!n) break;
    addNews(n.text, n.kind);
    toast(n.text, n.kind);
  }
}
