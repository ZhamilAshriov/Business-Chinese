// Прогресс: в Firestore, если сайт настроен и ученик вошёл; иначе в этом браузере.
import { firebaseConfig } from './firebase-config.js';

const CDN = 'https://www.gstatic.com/firebasejs/13.5.1/';
const LOCAL = 'bizcn-progress';
let fb = null, unsub = [], onChange = () => {};

export const state = {
  cloud: !!firebaseConfig, ready: !firebaseConfig, error: '',
  user: null, teacher: false, cards: {}, days: {}, extra: [], students: [],
};

function loadLocal() {
  try { return JSON.parse(localStorage.getItem(LOCAL)) || {}; } catch { return {}; }
}
function useLocal() {
  const s = loadLocal();
  state.cards = s.cards || {}; state.days = s.days || {};
}
function saveLocal() {
  try { localStorage.setItem(LOCAL, JSON.stringify({ cards: state.cards, days: state.days })); } catch { /* приватный режим */ }
}

export async function init(cb) {
  onChange = cb;
  useLocal();
  if (!firebaseConfig) return;
  try {
    const [app, auth, fs] = await Promise.all(['app', 'auth', 'firestore'].map(n => import(`${CDN}firebase-${n}.js`)));
    const a = app.initializeApp(firebaseConfig);
    const db = fs.initializeFirestore(a, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) });
    fb = { ...auth, ...fs, auth: auth.getAuth(a), db };
    fb.onAuthStateChanged(fb.auth, u => {
      connect(u).catch(fail);
    });
  } catch (e) {
    state.ready = true;
    fail(e);
  }
}

function fail(e) {
  console.error(e);
  state.error = 'Нет связи с базой. Проверьте интернет и обновите страницу.';
  onChange();
}

async function connect(user) {
  unsub.forEach(f => f()); unsub = [];
  Object.assign(state, { user: user && { uid: user.uid, email: user.email }, teacher: false, extra: [], students: [], error: '' });
  if (!user) { useLocal(); state.ready = true; onChange(); return; }
  state.cards = {}; state.days = {}; state.ready = false; onChange();

  const mine = fb.doc(fb.db, 'progress', user.uid);
  let first = true;
  unsub.push(fb.onSnapshot(mine, { includeMetadataChanges: true }, snap => {
    const d = snap.data();
    if (!d && first && !snap.metadata.fromCache) adoptLocal(mine, user);
    else if (d) { state.cards = d.cards || {}; state.days = d.days || {}; }
    if (d || !snap.metadata.fromCache) first = false;
    state.ready = true; onChange();
  }, fail));
  unsub.push(fb.onSnapshot(fb.collection(fb.db, 'words'), s => {
    state.extra = s.docs.map(d => ({ id: d.id, ...d.data() })); onChange();
  }, fail));
  // Весь список прогресса правила отдают только учителю, ученику придёт отказ.
  unsub.push(fb.onSnapshot(fb.collection(fb.db, 'progress'), { includeMetadataChanges: true }, s => {
    if (s.metadata.fromCache && !state.teacher) return; // в кэше ученика лежит его собственная запись, это ещё не ответ сервера
    state.teacher = true;
    state.students = s.docs.filter(d => d.id !== user.uid).map(d => ({ id: d.id, ...d.data() }));
    onChange();
  }, () => { state.teacher = false; state.students = []; onChange(); }));
}

// Первый вход: переносим то, что ученик успел выучить без входа.
function adoptLocal(ref, user) {
  const s = loadLocal();
  state.cards = s.cards || {}; state.days = s.days || {};
  fb.setDoc(ref, { email: user.email, cards: state.cards, days: state.days }, { merge: true })
    .then(() => localStorage.removeItem(LOCAL)).catch(fail);
}

export function saveCard(id, card, day) {
  state.cards[id] = card;
  state.days[day] = (state.days[day] || 0) + 1;
  if (!state.user) { saveLocal(); return; }
  fb.setDoc(fb.doc(fb.db, 'progress', state.user.uid),
    { email: state.user.email, cards: { [id]: card }, days: { [day]: fb.increment(1) } }, { merge: true }).catch(fail);
}

// Ученик входит по имени. В Firebase его аккаунт записан как имя латиницей + этот адрес.
// Домен .example зарезервирован: писем на него никто не получит.
const CLASS = '@class.example';
const LAT = { а: 'a', ә: 'a', б: 'b', в: 'v', г: 'g', ғ: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'i', і: 'i', к: 'k', қ: 'k', л: 'l', м: 'm', н: 'n', ң: 'n', о: 'o', ө: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ұ: 'u', ү: 'u', ф: 'f', х: 'h', һ: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
export function toEmail(login) {
  const s = login.trim().toLowerCase();
  if (s.includes('@')) return s;
  return [...s.normalize('NFC')].map(c => LAT[c] ?? c).join('').replace(/[^a-z0-9]/g, '') + CLASS;
}
export function toName(email) {
  const s = String(email || '');
  if (!s.endsWith(CLASS)) return s;
  const n = s.slice(0, -CLASS.length);
  return n.charAt(0).toUpperCase() + n.slice(1);
}
export const signIn = (login, pass) => fb.signInWithEmailAndPassword(fb.auth, toEmail(login), pass);
export const signOut = () => fb.signOut(fb.auth);
export const addWord = w => fb.addDoc(fb.collection(fb.db, 'words'), w);
export const removeWord = id => fb.deleteDoc(fb.doc(fb.db, 'words', id));
