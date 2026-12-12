/* 把 Firebase 包成頁面原本用的 db／user 介面；登入、註冊、等待核准、管理者審核 */
import { firebaseConfig, sdkVersion, sdkBase, ownerUid } from './firebase-config.js';
const base = sdkBase || ('https://www.gstatic.com/firebasejs/' + sdkVersion);
const gate = window.__fbGate;
const $ = (id) => document.getElementById(id);
function fail(msg){ console.error('[fb]', msg); gate.resolve({ db: null, user: null }); }
(async function () {
  try {
    if (!firebaseConfig || !firebaseConfig.apiKey || /YOUR_/.test(firebaseConfig.apiKey)) return fail('firebase-config.js 還沒填');
    const A = await import(base + '/firebase-app.js');
    const AU = await import(base + '/firebase-auth.js');
    const F = await import(base + '/firebase-firestore.js');
    const app = A.initializeApp(firebaseConfig);
    const auth = AU.getAuth(app);
    const fdb = F.getFirestore(app);

    const wrapDoc = (path) => ({
      set: (d) => F.setDoc(F.doc(fdb, path), d),
      delete: () => F.deleteDoc(F.doc(fdb, path)),
      get: async () => { const s = await F.getDoc(F.doc(fdb, path)); return { exists: s.exists(), data: () => s.data(), metadata: { fromCache: s.metadata.fromCache } }; }
    });
    const db = {
      doc: wrapDoc,
      collection: (path) => ({
        doc: (id) => wrapDoc(path + '/' + id),
        onSnapshot: (cb, err) => F.onSnapshot(F.collection(fdb, path), { includeMetadataChanges: true },
          (s) => cb({ empty: s.empty, metadata: { fromCache: s.metadata.fromCache }, docs: s.docs.map((d) => ({ id: d.id, data: () => d.data() })) }), err || function () {})
      })
    };

    /* ---- 登入／註冊畫面 ---- */
    const ov = $('fbLogin'), form = $('fbForm'), em = $('fbEmail'), pw = $('fbPw'),
          msg = $('fbMsg'), btn = $('fbBtn'), reg = $('fbReg');
    const errText = (x, reg) => {
      const c = (x && x.code) || '';
      if (c === 'auth/email-already-in-use') return '這個信箱已經註冊過，請直接登入。';
      if (c === 'auth/weak-password') return '密碼至少要 6 個字元。';
      if (c === 'auth/invalid-email') return '信箱格式不正確。';
      return reg ? '建立帳號失敗，請稍後再試。' : '登入失敗，請確認信箱與密碼。';
    };
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); msg.textContent = ''; btn.disabled = true;
      try { await AU.signInWithEmailAndPassword(auth, em.value.trim(), pw.value); }
      catch (x) { msg.textContent = errText(x, false); }
      btn.disabled = false;
    });
    reg.addEventListener('click', async () => {
      msg.textContent = '';
      if (!em.value.trim() || !pw.value) { msg.textContent = '請先輸入信箱與你要設定的密碼，再按「建立帳號」。'; return; }
      reg.disabled = true;
      try { await AU.createUserWithEmailAndPassword(auth, em.value.trim(), pw.value); }
      catch (x) { msg.textContent = errText(x, true); }
      reg.disabled = false;
    });

    /* ---- 等待核准／被拒絕畫面 ---- */
    const wt = $('fbWait'), wtMsg = $('fbWaitMsg');
    $('fbOut').addEventListener('click', () => AU.signOut(auth).then(() => location.reload()));
    const showWait = (st, email) => {
      wt.hidden = false;
      wtMsg.textContent = st === 'rejected'
        ? '管理者拒絕了這個帳號（' + email + '）。如果是誤會，請聯絡管理者。'
        : '帳號（' + email + '）已建立，正在等管理者核准。核准後這個畫面會自動進入行程。';
    };

    /* ---- 管理者審核區 ---- */
    function startAdmin() {
      const sec = $('fbAdminSec'), list = $('fbAdminList'), cap = $('fbAdminCap'), dot = $('setBtn');
      sec.hidden = false;
      const mk = (txt, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = txt; b.className = 'fbb'; b.addEventListener('click', fn); return b; };
      F.onSnapshot(F.collection(fdb, 'members'), (snap) => {
        const rows = snap.docs.map((d) => ({ uid: d.id, ...d.data() })).filter((m) => m.uid !== ownerUid);
        const rank = { pending: 0, rejected: 1, approved: 2 };
        rows.sort((a, b) => (rank[a.status] - rank[b.status]) || ((b.at || 0) - (a.at || 0)));
        const pend = rows.filter((m) => m.status === 'pending').length;
        cap.textContent = '成員審核' + (pend ? '（' + pend + ' 筆待審）' : '');
        if (dot) dot.classList.toggle('fbdot', pend > 0);
        list.textContent = '';
        if (!rows.length) { const p = document.createElement('div'); p.className = 'fbe'; p.textContent = '目前沒有人申請。'; list.appendChild(p); return; }
        rows.forEach((m) => {
          const row = document.createElement('div'); row.className = 'fbr';
          const t = document.createElement('div'); t.className = 'fbt';
          const a = document.createElement('b'); a.textContent = m.email || m.uid;
          const s = document.createElement('span'); s.textContent = { pending: '待審核', approved: '已核准', rejected: '已拒絕' }[m.status] || m.status;
          t.append(a, s);
          const bs = document.createElement('div'); bs.className = 'fbs';
          const set = (st) => F.setDoc(F.doc(fdb, 'members/' + m.uid), { email: m.email || '', status: st, at: m.at || Date.now() });
          if (m.status !== 'approved') bs.appendChild(mk('核准', () => set('approved')));
          if (m.status === 'pending') bs.appendChild(mk('拒絕', () => set('rejected')));
          if (m.status === 'approved') bs.appendChild(mk('撤銷', () => { if (confirm('撤銷後，這個帳號就不能再進入行程。確定？')) set('rejected'); }));
          row.append(t, bs); list.appendChild(row);
        });
      }, function () {});
    }

    /* ---- 登入狀態 ---- */
    let started = false;
    function start(u, isOwner) {
      if (started) return; started = true;
      wt.hidden = true;
      if (isOwner) startAdmin();
      gate.resolve({ db, user: { id: async () => u.uid, can: () => true } });
    }
    AU.onAuthStateChanged(auth, async (u) => {
      if (!u) { ov.hidden = false; wt.hidden = true; return; }
      ov.hidden = true; pw.value = '';
      if (ownerUid && u.uid === ownerUid) { start(u, true); return; }
      const ref = F.doc(fdb, 'members/' + u.uid);
      try {
        const s0 = await F.getDoc(ref);
        if (!s0.exists()) await F.setDoc(ref, { email: u.email || '', status: 'pending', at: Date.now() });
      } catch (e) { showWait('pending', u.email || ''); return; }
      F.onSnapshot(ref, (s) => {
        const st = s.exists() ? s.data().status : 'pending';
        if (st === 'approved') { if (started) return; start(u, false); }
        else { if (started) { location.reload(); return; } showWait(st, u.email || ''); }
      }, function () {});
    });
    if (!auth.currentUser) ov.hidden = false;
  } catch (e) { fail(e && e.message); }
})();
