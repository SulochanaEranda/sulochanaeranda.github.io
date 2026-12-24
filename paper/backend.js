// BACKEND: sign-in and data. Front-end files only use the functions exported here.
import { firebaseConfig } from './config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut as fbSignOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import { getFirestore, doc, collection, setDoc, addDoc, updateDoc, deleteDoc, deleteField, onSnapshot, query, orderBy, limitToLast, serverTimestamp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';

const app = initializeApp(firebaseConfig), auth = getAuth(app), db = getFirestore(app);

const empty = () => ({ status: 'loading', error: '', me: null, partner: null, users: {}, papers: {}, messages: [] });
let state = empty(), listener = () => {}, stops = [], session = 0, denied = false;
const emit = () => listener(state);
const fail = e => { state.error = e.code || e.message; emit(); };

/* ---------- start and sign-in ---------- */
export function start(onChange) {
  listener = onChange;
  onAuthStateChanged(auth, async user => {
    const mine = ++session;
    stops.forEach(stop => stop()); stops = []; state = empty();
    if (!user) { state.status = denied ? 'denied' : 'signedOut'; return emit(); }
    denied = false;
    try {
      // Only the two emails in firestore.rules are allowed to do this
      await setDoc(doc(db, 'users', user.uid), { googleName: user.displayName || '', photo: user.photoURL || '' }, { merge: true });
    } catch (e) {
      if (e.code !== 'permission-denied') return fail(e);
      denied = true;
      return fbSignOut(auth);
    }
    if (mine !== session) return;
    state.me = user.uid;
    listen();
  });
}
export function signIn() {
  const google = new GoogleAuthProvider();
  google.setCustomParameters({ prompt: 'select_account' });
  return signInWithPopup(auth, google);
}
export const signOut = () => fbSignOut(auth);

function listen() {
  const watched = new Set();
  stops.push(onSnapshot(collection(db, 'users'), snap => {
    snap.docs.forEach(d => {
      state.users[d.id] = d.data();
      if (d.id !== state.me) state.partner = d.id;
      if (!watched.has(d.id)) {
        watched.add(d.id);
        stops.push(onSnapshot(collection(db, 'users', d.id, 'papers'), papers => {
          state.papers[d.id] = papers.docs.map(p => ({ ...p.data(), id: p.id }))
            .sort((a, b) => (a.date + a.created).localeCompare(b.date + b.created));
          emit();
        }, fail));
      }
    });
    state.status = 'ready'; emit();
  }, fail));
  stops.push(onSnapshot(query(collection(db, 'messages'), orderBy('at'), limitToLast(500)), snap => {
    state.messages = snap.docs.map(d => {
      const m = d.data({ serverTimestamps: 'estimate' });
      return { ...m, id: d.id, at: m.at?.toMillis() || Date.now() };
    });
    emit();
  }, fail));
}

/* ---------- profiles and welcome notes ---------- */
export const displayName = uid => state.users[uid]?.name || state.users[uid]?.googleName?.split(' ')[0] || 'Partner';
export function picture(uid) {
  const url = state.users[uid]?.pic || state.users[uid]?.photo || '';
  return /^(https:|data:image\/)/.test(url) ? url : '';
}
// uid can be yours or your partner's: name and picture only
export function saveProfile(uid, { name, pic }) {
  const changes = {};
  if (name !== undefined) changes.name = String(name).trim().slice(0, 30);
  if (pic !== undefined) changes.pic = pic;
  return updateDoc(doc(db, 'users', uid), changes);
}
// Turns a chosen image file into a small square picture that fits in the database
export async function pictureFromFile(file) {
  const img = await createImageBitmap(file), side = Math.min(img.width, img.height);
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 192;
  canvas.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 192, 192);
  return canvas.toDataURL('image/jpeg', 0.85);
}
// The line YOU write, shown under your partner's greeting
export const setWelcomeForPartner = text =>
  updateDoc(doc(db, 'users', state.me), { welcomeForPartner: String(text).trim().slice(0, 200) });
export const welcomeForMe = () => state.users[state.partner]?.welcomeForPartner || '';

/* ---------- papers (only your own can be changed) ---------- */
// paper = { id?, subject, name, date, marks: { mcq: 35, q1: 70 }, notes }
export async function savePaper(paper) {
  const ref = paper.id ? doc(db, 'users', state.me, 'papers', paper.id) : doc(collection(db, 'users', state.me, 'papers'));
  const marks = {};
  for (const [key, value] of Object.entries(paper.marks || {}))
    if (value !== '' && value !== null && Number.isFinite(Number(value))) marks[key] = Number(value);
  const old = (state.papers[state.me] || []).find(p => p.id === paper.id);
  await setDoc(ref, {
    subject: paper.subject || 'chemistry',
    name: String(paper.name || '').trim().slice(0, 60),
    date: paper.date || new Date().toLocaleDateString('en-CA'),
    marks,
    notes: String(paper.notes || '').slice(0, 5000),
    created: old?.created || paper.created || new Date().toISOString(),
  });
  return ref.id;
}
export const deletePaper = id => deleteDoc(doc(db, 'users', state.me, 'papers', id));

/* ---------- chat, reactions, feedback ---------- */
// target (for feedback) = { owner, paperId, field, label }
// field can be anything: 'total', 'mcq', 'q3', 'notes', 'paper'...
export const send = ({ text = '', gif = '', target = null }) =>
  addDoc(collection(db, 'messages'), {
    from: state.me, text: text.slice(0, 1000), gif: gif.slice(0, 500), target, reactions: {}, at: serverTimestamp(),
  });
// Same emoji again removes your reaction
export function react(messageId, emoji) {
  const message = state.messages.find(m => m.id === messageId);
  return updateDoc(doc(db, 'messages', messageId), {
    ['reactions.' + state.me]: message?.reactions?.[state.me] === emoji ? deleteField() : emoji,
  });
}
export const deleteMessage = id => deleteDoc(doc(db, 'messages', id)); // your own only
export const feedbackFor = (owner, paperId, field) => state.messages.filter(m =>
  m.target?.owner === owner && m.target.paperId === paperId && (!field || m.target.field === field));
export const unreadCount = () =>
  state.messages.filter(m => m.from !== state.me && m.at > (state.users[state.me]?.readAt || 0)).length;
export function markRead() {
  const last = state.messages.at(-1)?.at;
  if (last && unreadCount()) return updateDoc(doc(db, 'users', state.me), { readAt: last });
}

/* ---------- backup ---------- */
export function downloadBackup() {
  const me = state.users[state.me] || {};
  const data = {
    app: 'al-marks', version: 2, savedAt: new Date().toISOString(),
    profile: { name: me.name || '', pic: me.pic || '', welcomeForPartner: me.welcomeForPartner || '' },
    papers: state.papers[state.me] || [],
    messages: state.messages,
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url; link.download = `marks-backup-${new Date().toLocaleDateString('en-CA')}.json`; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
// Restores your papers. Also reads backups from the earlier tracker.
export async function importBackup(file) {
  const data = JSON.parse(await file.text());
  if (data.app !== 'al-marks' || !Array.isArray(data.papers)) throw new Error('Not a marks backup file');
  let count = 0;
  for (const p of data.papers) {
    if (!p?.name) continue;
    const marks = p.marks || {
      ...(p.mcq != null && { mcq: p.mcq }),
      ...Object.fromEntries(Object.entries(p.q || {}).map(([n, v]) => ['q' + n, v])),
    };
    const id = /^[A-Za-z0-9]{6,40}$/.test(p.id) ? p.id : undefined;
    await savePaper({ ...p, id, marks });
    count++;
  }
  return count;
}
