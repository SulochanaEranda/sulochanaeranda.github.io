// FRONT END (temporary test page). Safe to replace: it only talks to backend.js.
import * as api from './backend.js';

const $ = id => document.getElementById(id);
const el = (tag, text = '', onclick) => { const e = document.createElement(tag); e.textContent = text; if (onclick) e.onclick = onclick; return e; };
const KEYS = ['mcq', 'q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8', 'q9', 'q10'];
let state, viewing = null, target = null, editing = null, shownName = '';
const run = async task => { try { await task(); } catch (e) { alert('Did not work: ' + (e.code || e.message)); } };

KEYS.forEach(k => { const i = el('input'); i.id = 'm_' + k; i.type = 'number'; i.min = 0; i.placeholder = k; i.ariaLabel = k; $('inputs').append(i); });
['❤️', '😂', '😍', '🔥', '👏', '😢'].forEach(x => $('emojis').append(el('button', x, () => $('text').value += x)));

function askFeedback(paper, field) {
  target = { owner: viewing, paperId: paper.id, field, label: `${paper.name}: ${field}` };
  $('text').focus(); render();
}

function render() {
  const ready = state.status === 'ready';
  $('app').hidden = !ready;
  $('signin').hidden = !['signedOut', 'denied'].includes(state.status);
  $('status').textContent = state.error ? 'Error: ' + state.error
    : { loading: 'Loading…', signedOut: 'Please sign in.', denied: 'This account is not allowed (or the rules are not published yet).', ready: '' }[state.status];
  if (!ready) { viewing = target = editing = null; shownName = ''; return; }

  viewing ||= state.me;
  const mine = viewing === state.me;
  $('otherBtn').disabled = !state.partner;
  $('hello').textContent = `Hi ${api.displayName(state.me)}, which subject today?`;
  $('welcome').textContent = api.welcomeForMe();
  $('face').src = api.picture(viewing);
  if (shownName !== viewing + api.displayName(viewing)) { shownName = viewing + api.displayName(viewing); $('name').value = api.displayName(viewing); }
  if (!$('note').value && document.activeElement !== $('note')) $('note').value = state.users[state.me]?.welcomeForPartner || '';
  $('form').hidden = !mine;

  $('list').replaceChildren(...(state.papers[viewing] || []).map(p => {
    const box = el('div'); box.append(el('hr'), el('b', `${p.name} (${p.date}) `));
    for (const [field, label] of [['paper', 'whole paper'], ['total', 'total'], ...KEYS.filter(k => k in p.marks).map(k => [k, `${k}: ${p.marks[k]}`]), ['notes', 'notes: ' + (p.notes || '–')]]) {
      const count = api.feedbackFor(viewing, p.id, field).length;
      box.append(el('button', `${label} 💬${count || ''}`, () => askFeedback(p, field)));
    }
    if (mine) box.append(el('br'), el('button', 'Edit', () => {
      editing = p.id; $('pname').value = p.name; $('pdate').value = p.date; $('notes').value = p.notes;
      KEYS.forEach(k => $('m_' + k).value = p.marks[k] ?? '');
    }), el('button', 'Delete', () => confirm(`Delete ${p.name}?`) && run(() => api.deletePaper(p.id))));
    return box;
  }));

  $('unread').textContent = api.unreadCount() ? `(${api.unreadCount()} new)` : '';
  $('chat').replaceChildren(...state.messages.map(m => {
    const box = el('p'); box.append(el('b', api.displayName(m.from) + ': '));
    if (m.target) box.append(el('small', `[about ${api.displayName(m.target.owner)}'s ${m.target.label}] `));
    box.append(document.createTextNode(m.text));
    if (/^https:\/\//.test(m.gif)) { const img = el('img'); img.className = 'gif'; img.src = m.gif; img.alt = 'GIF'; box.append(img); }
    box.append(el('small', ' ' + Object.values(m.reactions || {}).join(' ') + ' '));
    ['❤️', '😂', '🔥'].forEach(x => box.append(el('button', x, () => run(() => api.react(m.id, x)))));
    if (m.from === state.me) box.append(el('button', 'Delete', () => run(() => api.deleteMessage(m.id))));
    return box;
  }));

  $('about').hidden = !target;
  if (target) $('about').replaceChildren(`Feedback on ${target.label} `, el('button', 'Cancel', () => { target = null; render(); }));
}

$('signin').onclick = () => run(api.signIn);
$('signout').onclick = () => run(api.signOut);
$('meBtn').onclick = () => { viewing = state.me; target = null; render(); };
$('otherBtn').onclick = () => { viewing = state.partner; target = null; editing = null; $('form').reset(); render(); };
$('saveName').onclick = () => run(() => api.saveProfile(viewing, { name: $('name').value }));
$('pic').onchange = e => e.target.files[0] && run(async () => { await api.saveProfile(viewing, { pic: await api.pictureFromFile(e.target.files[0]) }); e.target.value = ''; });
$('saveNote').onclick = () => run(() => api.setWelcomeForPartner($('note').value));
$('form').onsubmit = e => {
  e.preventDefault();
  run(async () => {
    await api.savePaper({ id: editing, subject: 'chemistry', name: $('pname').value, date: $('pdate').value, notes: $('notes').value,
      marks: Object.fromEntries(KEYS.map(k => [k, $('m_' + k).value])) });
    editing = null; $('form').reset();
  });
};
$('send').onsubmit = e => {
  e.preventDefault();
  const value = $('text').value.trim(); if (!value) return;
  const gif = /^https:\/\/\S+\.gif(\?\S*)?$/i.test(value) ? value : '';
  run(() => api.send({ text: gif ? '' : value, gif, target }));
  $('text').value = ''; target = null; render();
};
$('read').onclick = () => run(async () => api.markRead());
$('backup').onclick = () => api.downloadBackup();
$('import').onchange = e => e.target.files[0] && run(async () => { alert(`Imported ${await api.importBackup(e.target.files[0])} papers`); e.target.value = ''; });

api.start(s => { state = s; render(); });
