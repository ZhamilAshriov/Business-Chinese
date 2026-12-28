# Business-Chinese

A website for my students to review words every day.

Site: https://zhamilashriov.github.io/Business-Chinese/

Everything on the site is in Russian. Each lesson has a content review (phrases, grammar, texts, self-check questions), its words, flashcards with spaced repetition, and a quiz. There is no build step.

## Turn on Firestore

Until this is done, the site works without sign-in and keeps progress only in each student's browser.

1. In the [Firebase console](https://console.firebase.google.com/) create a project (Analytics is not needed).
2. **Authentication → Get started → Email/Password → Enable**. On the **Users** tab add one user for yourself with your real email, and one for each student as `name@class.example`, with the first name in small Latin letters. Students sign in with the first name alone, in Cyrillic or Latin; you sign in with your full email. In **Settings → User actions** untick **Enable create (sign-up)**, so nobody else can register.
3. **Firestore Database → Create database**, production mode. On the **Rules** tab paste `firestore.rules`, replace `TEACHER_EMAIL` with your own sign-in email in lower case, and press **Publish**. Do this in the console only: this repository is public.
4. **Project settings → Your apps → Web (`</>`)**, register an app, and copy the `firebaseConfig` values into `firebase-config.js` in place of `null`. These values are not secret; the rules protect the data.

Signed in with your email you also get the **Ученики** page: each student's progress, the words they forget most, and a form for adding words after new lessons.

## Files

| File | What it holds |
|---|---|
| `data/words.js` | Words by lesson: pinyin, translation, meaning, example |
| `data/review.js` | Content review for each lesson |
| `srs.js` | When a word comes back |
| `store.js` | Saving progress in the browser or Firestore |
| `app.js`, `style.css` | Pages and look |
| `fonts/` | Onest and a subset of LXGW WenKai GB (SIL OFL 1.1) |
| `firestore.rules` | Who can read and write what |
