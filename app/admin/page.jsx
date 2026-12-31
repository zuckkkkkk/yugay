'use client';
import { useCallback, useEffect, useState } from 'react';
import s from './admin.module.css';

const call = async (path, method = 'GET', body) => {
  const r = await fetch(path, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'Errore'), { status: r.status });
  return j;
};
const CHARS = 'abcdefghjkmnpqrstuvwxyz23456789';
const newPass = () => Array.from(crypto.getRandomValues(new Uint32Array(12)), n => CHARS[n % CHARS.length]).join('');
const when = t => t ? new Date(t).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' }) : 'mai';

export default function Admin() {
  const [me, setMe] = useState(null), [users, setUsers] = useState(null), [denied, setDenied] = useState('');
  const [err, setErr] = useState(''), [share, setShare] = useState(null), [copied, setCopied] = useState(false), [busy, setBusy] = useState(false), [done, setDone] = useState('');
  const [f, setF] = useState({ id: '', name: '', pass: '', admin: false });

  const load = useCallback(async () => {
    try { setMe(await call('/api/me')); setUsers((await call('/api/admin/users')).users); }
    catch (e) { setDenied(e.status === 401 ? 'Prima devi entrare con il tuo account.' : e.message); }
  }, []);
  useEffect(() => { load(); setF(x => ({ ...x, pass: newPass() })); }, [load]);

  const run = async fn => {
    setErr(''); setShare(null); setCopied(false); setBusy(true);
    try { await fn(); await load(); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const access = (id, pass) => `${location.origin}\nNome utente: ${id}\nPassword: ${pass}`;
  const create = e => {
    e.preventDefault();
    run(async () => {
      const { user } = await call('/api/admin/users', 'POST', f);
      setShare(access(user.id, f.pass)); setF({ id: '', name: '', pass: newPass(), admin: false });
    });
  };
  const reset = u => {
    if (!confirm(`Nuova password per ${u.name}? Quella vecchia smette di funzionare subito.`)) return;
    const pass = newPass();
    run(async () => { await call('/api/admin/users/' + encodeURIComponent(u.id), 'PATCH', { pass }); setShare(access(u.id, pass)); });
  };
  const remove = u => {
    if (!confirm(`Eliminare l'account di ${u.name}? Viene scollegato subito.`)) return;
    run(() => call('/api/admin/users/' + encodeURIComponent(u.id), 'DELETE'));
  };
  const importa = async e => {
    const file = e.target.files[0]; e.target.value = ''; if (!file) return;
    if (!confirm('Carico account, mazzi, birre, rarità, profili e replay del vecchio sito? Per chi è nel file, birre e profilo diventano quelli del file.')) return;
    setDone(''); run(async () => {
      let dati; try { dati = JSON.parse(await file.text()); } catch { throw new Error('Il file non è leggibile'); }
      const n = await call('/api/admin/importa', 'POST', dati);
      setDone(`Fatto: ${n.account} account nuovi, ${n.mazzi} mazzi, ${n.birre} birre, ${n.replay} replay.`);
    });
  };
  const copy = async () => { try { await navigator.clipboard.writeText(share); setCopied(true); } catch { setErr('Copia non riuscita: seleziona il testo a mano'); } };

  if (denied) return <main className={s.page}><div className={s.wrap}><h1>Account</h1><p>{denied}</p><p><a className={s.btn} href="/">Vai al gioco</a></p></div></main>;
  return (
    <main className={s.page}>
      <div className={s.wrap}>
        <div className={s.head}><h1>Account</h1><a href="/">Torna al gioco</a></div>

        <section className={s.card}>
          <h2>Nuovo giocatore</h2>
          <form className={s.form} onSubmit={create} autoComplete="off">
            <label>Nome utente<input required value={f.id} autoCapitalize="none" spellCheck={false} maxLength={30} onChange={e => setF({ ...f, id: e.target.value })} /></label>
            <label>Nome in partita<input value={f.name} maxLength={24} onChange={e => setF({ ...f, name: e.target.value })} /></label>
            <label>Password<input required minLength={8} value={f.pass} autoComplete="new-password" autoCapitalize="none" spellCheck={false} onChange={e => setF({ ...f, pass: e.target.value })} /></label>
            <label className={s.check}><input type="checkbox" checked={f.admin} onChange={e => setF({ ...f, admin: e.target.checked })} />Amministratore</label>
            <button className={`${s.btn} ${s.gold}`} disabled={busy}>Crea account</button>
          </form>
          {err && <p className={`${s.msg} ${s.err}`} role="alert">{err}</p>}
          {share && <div role="status"><div className={s.share}>{share}</div><p className={s.msg}><button className={s.btn} onClick={copy}>{copied ? 'Copiato' : 'Copia i dati di accesso'}</button> La password si vede solo adesso.</p></div>}
        </section>

        <section className={s.card}>
          <h2>Giocatori{users ? ` (${users.length})` : ''}</h2>
          {!users && <p>Carico…</p>}
          {users && users.map(u => (
            <div className={s.row} key={u.id}>
              <div className={s.who}><b>{u.name}</b>{u.admin ? ' (amministratore)' : ''}<small>{u.id}, ultimo accesso: {when(u.seen)}</small></div>
              <div className={s.actions}>
                <button className={s.btn} disabled={busy || u.id === me?.id} onClick={() => reset(u)}>Nuova password</button>
                <button className={`${s.btn} ${s.danger}`} disabled={busy || u.id === me?.id} onClick={() => remove(u)}>Elimina</button>
              </div>
            </div>
          ))}
        </section>

        <section className={s.card}>
          <h2>Dati del vecchio sito</h2>
          <p>Carica il file <b>salvataggi-teletubbylandia.json</b>: porta qui account con le stesse password, mazzi, birre, rarità, profili e replay. Fallo prima che si cominci a giocare qui.</p>
          <p><label className={s.btn}>{busy ? 'Un attimo…' : 'Scegli il file'}<input type="file" accept=".json,application/json" hidden disabled={busy} onChange={importa} /></label></p>
          {done && <p className={s.msg} role="status">{done}</p>}
        </section>
      </div>
    </main>
  );
}
