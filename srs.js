// Интервальное повторение: чем лучше помнишь слово, тем реже оно приходит.
export const NEW_PER_DAY = 15;
export const KNOWN_FROM = 7; // интервал в днях, с которого слово считается выученным

export function dayKey(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  const p = x => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Состояние карточки: i интервал в днях, d дата повтора, l сколько раз забыто, t дата последнего ответа, f дата знакомства.
export const isDue = c => !!c && c.d <= dayKey();
export const isKnown = c => !!c && c.i >= KNOWN_FROM;

// grade: 0 не помню, 1 трудно, 2 помню
export function answer(card, grade) {
  const today = dayKey();
  const c = card || { i: 0, l: 0, f: today };
  if (card && grade > 0 && !isDue(card)) return { ...c, t: today }; // повтор раньше срока не меняет расписание
  let i;
  if (grade === 0) i = 0;
  else if (grade === 1) i = Math.max(1, Math.round(c.i * 1.2));
  else i = c.i === 0 ? 1 : c.i === 1 ? 3 : Math.round(c.i * 2.3);
  i = Math.min(i, 180);
  return { ...c, i, l: c.l + (grade === 0 ? 1 : 0), d: dayKey(i), t: today };
}

export function todayQueue(words, cards) {
  const due = words.filter(w => isDue(cards[w.h]));
  const startedToday = Object.values(cards).filter(c => c.f === dayKey()).length;
  const fresh = words.filter(w => !cards[w.h]).slice(0, Math.max(0, NEW_PER_DAY - startedToday));
  return { due, fresh };
}
