import { LESSONS } from './data/words.js';
import { REVIEW } from './data/review.js';
import * as store from './store.js';
import { answer, dayKey, isDue, isKnown, todayQueue } from './srs.js';

const { state } = store;
const main = document.getElementById('main');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const zh = s => `<span lang="zh-CN">${esc(s)}</span>`;
// Русский текст с иероглифами внутри: иероглифам нужен китайский шрифт и произношение.
const zhIn = s => esc(s).replace(/[\u3400-\u9fff][\u3400-\u9fff，。？！：、…]*/g, m => `<span lang="zh-CN">${m}</span>`);
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function plural(n, one, few, many) {
  const a = n % 10, b = n % 100;
  return `${n} ${a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many}`;
}
const nWords = n => plural(n, 'слово', 'слова', 'слов');

let session = null;
let query = '';
let mode = 'cn';
let showPy = false;
try { mode = localStorage.getItem('bizcn-mode') || 'cn'; showPy = localStorage.getItem('bizcn-pinyin') === '1'; } catch { /* приватный режим */ }
const remember = (k, v) => { try { localStorage.setItem(k, v); } catch { /* приватный режим */ } };

// ---------- слова ----------
function lessons() {
  const list = LESSONS.map(l => ({ ...l, words: [...l.words] }));
  for (const n of Object.keys(REVIEW)) if (!list.some(l => l.n === n)) list.push({ n, title: REVIEW[n].title, words: [] });
  const seen = new Set(list.flatMap(l => l.words.map(w => w.h)));
  for (const w of state.extra) {
    if (!w.h || seen.has(w.h)) continue;
    seen.add(w.h);
    let l = list.find(x => x.n === w.lesson);
    if (!l) list.push(l = { n: w.lesson, title: 'Новые слова', words: [] });
    l.words.push(w);
  }
  return list.sort((a, b) => parseFloat(a.n) - parseFloat(b.n));
}
const allWords = () => lessons().flatMap(l => l.words);

// ---------- звук ----------
function speak(text) {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/…+/g, ' '));
  u.lang = 'zh-CN'; u.rate = 0.85;
  const v = speechSynthesis.getVoices().find(x => /^zh[-_](CN|Hans)/i.test(x.lang));
  if (v) u.voice = v;
  speechSynthesis.speak(u);
}

// ---------- страницы ----------
function modes() {
  return `<h2>Как учить</h2><div class="row" role="group" aria-label="Как учить">
    ${[['cn', 'Китайский → русский'], ['ru', 'Русский → китайский'], ['audio', 'Только звук']].map(([k, t]) => `<button data-mode="${k}" aria-pressed="${mode === k}" class="${mode === k ? 'primary' : ''}">${t}</button>`).join('')}</div>`;
}
const pyToggle = () => `<button data-py aria-pressed="${showPy}">Пиньинь: ${showPy ? 'вкл' : 'выкл'}</button>`;

function home() {
  const words = allWords(), { due, fresh } = todayQueue(words, state.cards);
  const total = due.length + fresh.length, known = words.filter(w => isKnown(state.cards[w.h])).length;
  const parts = [due.length && `${nWords(due.length)} на повторение`, fresh.length && `${plural(fresh.length, 'новое', 'новых', 'новых')}`].filter(Boolean);
  main.innerHTML = `
    <section class="today">
      <h1>${total ? 'Слова на сегодня' : 'На сегодня всё'}</h1>
      <p class="muted">${total ? parts.join(' и ') : 'Можно пройти любой урок ниже или сделать тест.'}</p>
      <div class="row">
        ${total ? '<button class="primary" data-go="today">Начать повторение</button>' : ''}
        <button data-quiz="all">Тест из 10 слов</button>
      </div>
    </section>
    ${modes()}
    <h2>Уроки</h2>
    <p class="muted">Выучено ${known} из ${words.length}. Слово считается выученным, когда вы помните его неделю.</p>
    <ul class="lessons">${lessons().map(l => {
      const k = l.words.filter(w => isKnown(state.cards[w.h])).length, s = l.words.filter(w => state.cards[w.h]).length - k;
      return `<li><div><a class="t" href="#/lesson/${encodeURIComponent(l.n)}">Урок ${esc(l.n)}. ${esc(l.title)}</a>
        ${l.words.length ? `<div class="muted">${nWords(l.words.length)}, выучено ${k}, учу ${s}</div>
        <div class="bar" aria-hidden="true"><i style="width:${100 * k / l.words.length}%"></i><i style="width:${100 * s / l.words.length}%"></i></div>` : '<div class="muted">Повторение без новых слов</div>'}</div>
        <a class="btn" href="#/lesson/${encodeURIComponent(l.n)}" aria-label="Открыть урок ${esc(l.n)}">Открыть</a></li>`;
    }).join('')}</ul>`;
}

function status(w) {
  const c = state.cards[w.h];
  return !c ? 'новое' : isKnown(c) ? 'выучено' : isDue(c) ? 'повторить' : 'учу';
}
function table(words, tag = w => status(w)) {
  return `<table class="words"><tbody>${words.map(w => `<tr><td>${zh(w.h)}</td><td><span class="p">${esc(w.p)}</span><br>${esc(w.r)}${w.m ? `<div class="m">${zhIn(w.m)}</div>` : ''}</td><td class="tag">${esc(tag(w))}</td><td><button class="icon" data-say="${esc(w.h)}" aria-label="Послушать ${esc(w.h)}">▶</button></td></tr>`).join('')}</tbody></table>`;
}

function lesson(n) {
  const l = lessons().find(x => x.n === n);
  if (!l) { location.hash = '#/'; return; }
  const r = REVIEW[l.n], has = l.words.length;
  main.innerHTML = `<h1>Урок ${esc(l.n)}. ${esc(l.title)}</h1>${r ? `<p>${zhIn(r.goal)}</p>` : ''}
    ${has ? modes() : ''}<div class="row" style="margin:16px 0 20px">${has ? `<button class="primary" data-go="${esc(l.n)}">Карточки</button>` : ''}
    ${has >= 4 ? `<button data-quiz="${esc(l.n)}">Тест</button>` : ''}
    ${has && r ? '<button data-jump="words">К словам урока</button>' : ''}</div>
    ${r ? review(r) : ''}${has ? `<h2 id="words" tabindex="-1">Слова урока</h2>${table(l.words)}` : ''}`;
}
function review(r) {
  const line = ([h, p, t]) => `<li><div><span lang="zh-CN">${esc(h)}</span><span class="p">${esc(p)}</span><span>${esc(t)}</span></div>
    <button class="icon" data-say="${esc(h)}" aria-label="Послушать ${esc(h)}">▶</button></li>`;
  return r.parts.map(x => `<section class="part${x.text ? ' text' : ''}"><h2>${zhIn(x.t)}</h2>${x.d ? `<p>${zhIn(x.d)}</p>` : ''}
      ${x.ex ? `<ul class="lines">${x.ex.map(line).join('')}</ul>` : ''}</section>`).join('')
    + `<section class="part"><h2>Проверьте себя</h2><p class="muted">Сначала ответьте вслух, потом откройте ответ.</p>
      ${r.check.map(([q, a]) => `<details><summary>${zhIn(q)}</summary><p>${zhIn(a)}</p></details>`).join('')}</section>`;
}

const plain = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f\s']/g, '').toLowerCase();
function dict() {
  main.innerHTML = `<h1>Все слова</h1><label style="margin:12px 0 18px">Поиск по иероглифам, пиньиню или переводу
    <input id="q" type="search" value="${esc(query)}" autocomplete="off"></label><div id="found"></div>`;
  const show = () => {
    query = document.getElementById('q').value;
    const q = plain(query);
    const hits = allWords().filter(w => !q || [w.h, w.p, w.r].some(x => plain(x).includes(q)));
    document.getElementById('found').innerHTML = hits.length ? table(hits) : '<p class="muted">Ничего не нашлось. Попробуйте пиньинь без тонов, например shangpin.</p>';
  };
  document.getElementById('q').addEventListener('input', show);
  show();
}

function login() {
  if (state.user) {
    main.innerHTML = `<h1>Вы вошли</h1><p>${esc(store.toName(state.user.email))}</p><p class="muted">Прогресс сохраняется и доступен на любом устройстве.</p><button data-out>Выйти</button>`;
    return;
  }
  main.innerHTML = `<h1>Вход</h1><p class="muted">Введите своё имя и пароль, который дал учитель. После входа прогресс сохраняется на всех ваших устройствах.</p>
    <form class="stack" id="login"><label>Имя<input name="login" autocomplete="username" autocapitalize="words" spellcheck="false" required></label>
    <label>Пароль<input name="pass" type="password" autocomplete="current-password" required></label>
    <p class="err" role="alert" hidden></p><button class="primary">Войти</button></form>`;
  document.getElementById('login').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target, err = f.querySelector('.err'), b = f.querySelector('button');
    err.hidden = true; b.disabled = true;
    try { await store.signIn(f.login.value, f.pass.value); location.hash = '#/'; }
    catch (x) {
      err.textContent = /network/.test(x.code) ? 'Нет интернета. Попробуйте ещё раз.' : /too-many/.test(x.code) ? 'Слишком много попыток. Подождите несколько минут.' : 'Имя или пароль не подходят. Проверьте их или спросите учителя.';
      err.hidden = false; b.disabled = false;
    }
  });
}

function teacher() {
  if (!state.teacher) { main.innerHTML = '<h1>Страница учителя</h1><p class="muted">Она открывается только с аккаунта учителя.</p>'; return; }
  const words = allWords(), byId = Object.fromEntries(words.map(w => [w.h, w]));
  const week = Array.from({ length: 7 }, (_, i) => dayKey(-i));
  main.innerHTML = `<h1>Ученики</h1>${state.students.length ? '' : '<p class="muted">Пока никто не занимался. Ученик появится здесь после первого входа.</p>'}
    ${state.students.map(s => {
      const c = s.cards || {}, days = s.days || {};
      const hard = Object.keys(c).filter(h => byId[h] && c[h].l > 1).sort((a, b) => c[b].l - c[a].l).slice(0, 10);
      const last = Object.keys(days).sort().pop();
      return `<h2>${esc(store.toName(s.email))}</h2><p>Выучено ${words.filter(w => isKnown(c[w.h])).length} из ${words.length}, начато ${Object.keys(c).length}.
        За 7 дней: ${plural(week.reduce((n, d) => n + (days[d] || 0), 0), 'ответ', 'ответа', 'ответов')}, ${plural(week.filter(d => days[d]).length, 'день', 'дня', 'дней')} занятий.${last ? ` Последнее занятие: ${esc(last.split('-').reverse().join('.'))}.` : ''}</p>
        ${hard.length ? `<p class="muted">Чаще всего забывает:</p>${table(hard.map(h => byId[h]), w => `забыто: ${c[w.h].l}`)}` : ''}`;
    }).join('')}
    <h2>Добавить слово</h2>
    <form class="stack" id="add">
      <label>Номер урока<input name="lesson" inputmode="decimal" pattern="[0-9]+([.][0-9]+)?" required></label>
      <label>Иероглифы<input name="h" lang="zh-CN" required></label>
      <label>Пиньинь<input name="p" required></label>
      <label>Перевод<input name="r" required></label>
      <label>Значение или подсказка (не обязательно)<input name="m"></label>
      <label>Пример (не обязательно)<input name="ex" lang="zh-CN"></label>
      <label>Перевод примера (не обязательно)<input name="er"></label>
      <p role="status" class="muted" hidden></p><button class="primary">Добавить</button></form>
    ${state.extra.length ? `<h2>Добавленные слова</h2><table class="words"><tbody>${state.extra.map(w => `<tr><td>${zh(w.h)}</td><td><span class="p">${esc(w.p)}</span><br>${esc(w.r)}</td><td class="tag">урок ${esc(w.lesson)}</td><td><button data-del="${esc(w.id)}">Удалить</button></td></tr>`).join('')}</tbody></table>` : ''}`;
  document.getElementById('add').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target, w = Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, v.trim()]));
    const msg = f.querySelector('[role=status]');
    msg.hidden = false;
    if (byId[w.h] || state.extra.some(x => x.h === w.h)) { msg.textContent = 'Это слово уже есть в списке.'; return; }
    try { keep = { lesson: w.lesson, msg: `Добавлено: ${w.h}` }; await store.addWord(w); }
    catch { keep = null; msg.textContent = 'Не удалось добавить слово. Проверьте интернет.'; }
  });
  if (keep) {
    const f = document.getElementById('add'), m = f.querySelector('[role=status]');
    f.lesson.value = keep.lesson; m.textContent = keep.msg; m.hidden = false;
  }
}
let keep = null;

// ---------- карточки ----------
function start(what) {
  let words;
  if (what === 'today') {
    const { due, fresh } = todayQueue(allWords(), state.cards);
    words = [...shuffle(due), ...fresh];
  } else words = shuffle(lessons().find(l => l.n === what)?.words || []);
  if (!words.length) return;
  session = { kind: 'cards', what, queue: words, total: words.length, done: 0, again: new Set(), open: false };
  location.hash = '#/study';
  render();
}
function boxes(h) {
  const ch = [...h.replace(/…+/g, '…')];
  return `<div class="boxes" lang="zh-CN" style="--n:${Math.min(ch.length, 4)}">${ch.map(c => `<span>${esc(c)}</span>`).join('')}</div>`;
}
function back(w) {
  return `${boxes(w.h)}<div class="py">${esc(w.p)}</div><div class="ru">${esc(w.r)}</div>${w.m ? `<div class="m">${zhIn(w.m)}</div>` : ''}
    <button data-say="${esc(w.h)}">▶ Послушать</button>
    ${w.ex ? `<div class="ex"><p lang="zh-CN">${esc(w.ex)}</p><p class="muted">${esc(w.er)}</p></div>` : ''}`;
}
function when(card, g) {
  if (g === 0) return 'ещё раз сейчас';
  const d = answer(card, g).d, t = Math.round((new Date(d) - new Date(dayKey())) / 864e5);
  return t === 1 ? 'завтра' : `через ${plural(t, 'день', 'дня', 'дней')}`;
}
function study() {
  if (!session) { location.hash = '#/'; return; }
  if (session.kind === 'quiz') { quiz(); return; }
  const s = session, w = s.queue[0];
  if (!w) {
    main.innerHTML = `<div class="study"><h1>Готово</h1><p>Вы прошли ${nWords(s.total)}. ${s.again.size ? `Пришлось повторить: ${s.again.size}.` : 'Все с первого раза.'}</p>
      <div class="row" style="justify-content:center"><a class="btn primary" href="#/">К урокам</a></div></div>`;
    return;
  }
  const front = mode === 'ru' ? `<div class="ru">${esc(w.r)}</div>` : mode === 'audio' ? `<button data-say="${esc(w.h)}">▶ Послушать ещё раз</button>` : `${boxes(w.h)}${showPy ? `<div class="py">${esc(w.p)}</div>` : ''}<button data-say="${esc(w.h)}">▶ Послушать</button>`;
  main.innerHTML = `<div class="study"><div class="top"><a class="btn" href="#/">Закончить</a><span class="muted">${s.done + 1} из ${s.total}</span>${mode === 'cn' ? pyToggle() : ''}</div>
    <div class="face">${s.open ? back(w) : front}</div>
    ${s.open ? `<div class="grades">${['Не помню', 'Трудно', 'Помню'].map((t, g) => `<button class="g${g}" data-grade="${g}">${t}<small>${when(state.cards[w.h], g)}</small></button>`).join('')}</div>`
      : '<button class="primary wide" data-flip>Показать ответ</button>'}</div>`;
  if (!s.open && mode !== 'ru' && s.spoken !== w.h) { s.spoken = w.h; speak(w.h); }
}
function flip() { session.open = true; if (mode === 'ru') speak(session.queue[0].h); study(); }
function grade(g) {
  const s = session, w = s.queue.shift();
  store.saveCard(w.h, answer(state.cards[w.h], g), dayKey());
  if (g === 0) { s.queue.splice(Math.min(4, s.queue.length), 0, w); s.again.add(w.h); } else s.done++;
  s.open = false; s.spoken = null;
  study();
}

// ---------- тест ----------
// Слова с общим переводом («муж» и «муж (разг.)») в одном вопросе путают: верны оба.
const senses = w => w.r.replace(/\(.*?\)/g, '').split(/[,;]/).map(x => x.trim());
const alike = (a, b) => senses(a).some(x => senses(b).includes(x));
function startQuiz(what) {
  const all = allWords(), base = what === 'all' ? all.filter(w => state.cards[w.h]) : lessons().find(l => l.n === what).words;
  const from = base.length >= 4 ? base : all;
  const qs = shuffle(from).slice(0, 10).map(w => {
    const wrong = [];
    for (const x of [...shuffle(from), ...shuffle(all)]) {
      if (wrong.length === 3) break;
      if (x.h !== w.h && !alike(x, w) && !wrong.some(y => alike(x, y))) wrong.push(x);
    }
    return { w, opts: shuffle([w, ...wrong]) };
  });
  session = { kind: 'quiz', qs, at: 0, right: 0, miss: [], picked: null, spoken: -1 };
  location.hash = '#/study';
  render();
}
function quiz() {
  const s = session, q = s.qs[s.at];
  if (!q) {
    main.innerHTML = `<div class="study"><h1>Правильно ${s.right} из ${s.qs.length}</h1>
      ${s.miss.length ? '<p class="muted">Эти слова вернутся в повторение сегодня:</p>' : '<p class="muted">Без ошибок.</p>'}</div>
      ${s.miss.length ? table(s.miss) : ''}<div class="row" style="justify-content:center;margin-top:20px"><a class="btn primary" href="#/">К урокам</a></div>`;
    return;
  }
  const done = s.picked !== null, ru = mode === 'ru', py = showPy || done;
  const face = ru ? `<div class="ru">${esc(q.w.r)}</div>` : mode === 'audio' && !done ? `<button data-say="${esc(q.w.h)}">▶ Послушать ещё раз</button>` : `${boxes(q.w.h)}${py ? `<div class="py">${esc(q.w.p)}</div>` : ''}`;
  const opt = o => ru ? `<span class="zh" lang="zh-CN">${esc(o.h)}</span>${py ? `<span class="p">${esc(o.p)}</span>` : ''}` : esc(o.r);
  main.innerHTML = `<div class="study"><div class="top"><a class="btn" href="#/">Закончить</a><span class="muted">${s.at + 1} из ${s.qs.length}</span>${mode === 'audio' ? '' : pyToggle()}</div>
    <div class="face" style="min-height:220px">${face}</div>
    <div class="opts">${q.opts.map((o, i) => `<button data-pick="${i}" ${done ? 'disabled' : ''} class="${done ? (o === q.w ? 'ok' : i === s.picked ? 'no' : '') : ''}">${opt(o)}${done && o === q.w ? ' ✓' : done && i === s.picked ? ' ✗' : ''}</button>`).join('')}</div>
    ${done ? '<button class="primary wide" data-next>Дальше</button>' : ''}</div>`;
  if (!ru && s.spoken !== s.at) { s.spoken = s.at; speak(q.w.h); }
}
function pick(i) {
  const s = session, q = s.qs[s.at];
  s.picked = i; if (mode === 'ru') speak(q.w.h);
  if (q.opts[i] === q.w) s.right++;
  else { s.miss.push(q.w); store.saveCard(q.w.h, answer(state.cards[q.w.h], 0), dayKey()); }
  quiz();
}

// ---------- навигация ----------
function render() {
  const [, page = '', arg] = location.hash.split('/');
  const links = [['', 'Уроки'], ['words', 'Все слова']];
  if (state.teacher) links.push(['teacher', 'Ученики']);
  if (state.cloud) links.push(['login', state.user ? 'Профиль' : 'Войти']);
  document.getElementById('nav').innerHTML = links.map(([p, t]) => `<a href="#/${p}" ${p === page ? 'aria-current="page"' : ''}>${t}</a>`).join('');
  const n = document.getElementById('notice');
  n.textContent = state.error || (state.cloud && state.ready && !state.user && page !== 'login' ? 'Вы не вошли, поэтому прогресс хранится только в этом браузере.' : '');
  n.hidden = !n.textContent;
  if (!state.ready) { main.innerHTML = '<p class="muted">Загрузка…</p>'; return; }
  if (page !== 'study') session = null;
  ({ '': home, words: dict, lesson: () => lesson(decodeURIComponent(arg || '')), login, teacher, study }[page] || home)();
}

document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.go) start(d.go);
  else if (d.quiz) startQuiz(d.quiz);
  else if (d.mode) { mode = d.mode; remember('bizcn-mode', mode); render(); document.querySelector(`[data-mode=${mode}]`).focus(); }
  else if ('py' in d) { showPy = !showPy; remember('bizcn-pinyin', showPy ? '1' : '0'); study(); document.querySelector('[data-py]').focus(); }
  else if (d.jump) { const t = document.getElementById(d.jump); t.scrollIntoView(); t.focus({ preventScroll: true }); }
  else if (d.say) speak(d.say);
  else if ('flip' in d) flip();
  else if (d.grade) grade(+d.grade);
  else if (d.pick) pick(+d.pick);
  else if ('next' in d) { session.at++; session.picked = null; quiz(); }
  else if ('out' in d) store.signOut();
  else if (d.del) { b.disabled = true; store.removeWord(d.del); }
});
document.addEventListener('keydown', e => {
  if (!session || session.kind !== 'cards' || !session.queue.length || e.target.closest('button, a, input, summary')) return;
  if (!session.open && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); flip(); }
  else if (session.open && '123'.includes(e.key)) grade(+e.key - 1);
});
window.addEventListener('hashchange', () => { keep = null; render(); window.scrollTo(0, 0); });

// Данные из базы приходят в любой момент: не сбиваем карточку, поиск и ввод в форме.
let wasReady = state.ready;
store.init(() => {
  const page = location.hash.split('/')[1] || '';
  const busy = wasReady && state.ready && (session || page === 'words' || (page === 'login' && !state.user)
    || (page === 'teacher' && document.activeElement?.closest('#add') && !keep));
  wasReady = state.ready;
  if (!busy) render();
});
render();
