# Duelli Teletubbylandia (v1)

Webapp per giocare online tra amici con i mazzi custom, con gli effetti delle carte applicati in automatico.
Si apre dal browser su PC, Android e iPhone e si può "installare" sulla schermata Home (menu del browser → Aggiungi a Home).

## Cosa c'è nella v1
- Login all'ingresso. Niente registrazione: gli account li crei tu (vedi sotto).
- Lobby: "Crea duello singolo" o "Crea match al meglio dei 3" (nel match chi perde un duello sceglie chi inizia il successivo) dà un codice di 4 lettere e un link da mandare all'amico; l'elenco mostra le partite aperte e quelle in cui puoi rientrare.
- "Prova da solo": controlli entrambi i giocatori, utile per provare combo e regole.
- Mazzo: Teletubbylandia contro Teletubbylandia (40 + 15 Extra, la decklist dell'Archivio).
- Regole: Draw/Standby/Main/Battle/Main 2/End, evocazioni Normali, con tributo, Speciali, Fusione, Synchro, Xyz, Link (con zone Extra e frecce), catene con risposte, trigger in SEGOC (prima il giocatore di turno), resa, rivincita.
- Tutte le 35 carte hanno gli effetti programmati secondo il testo e i ruling dell'Archivio.
- Regole del gruppo applicate: Cesco, Screenshot!, Aperitivo Fantasma e Parme vanno nella stessa catena degli effetti su evocazione; dalla mano una sola carta per evento per catena; Cesco annulla l'effetto su evocazione anche se il mostro ha lasciato il Terreno.
- La partita è salvata mossa per mossa: se chiudi il browser o cade la connessione, rientri e riprendi da dove eri.

## Semplificazioni della v1 (da sistemare più avanti se servono)
- Il "perdere il tempismo" degli effetti "Quando … puoi" non è gestito: si possono sempre attivare.
- Battaglia: dopo la dichiarazione d'attacco l'avversario può rispondere, poi si calcolano i danni (niente finestre separate della Damage Step). Se il bersaglio sparisce, l'attacco si interrompe.
- L'avversario può rispondere quando evochi, quando attacchi e quando cambi fase (come in Master Duel); non dopo ogni singola azione.
- Zona Demilitarizzata: quando un tuo mostro Teletubbylandia! viene bersagliato ti chiede se vuoi bandirlo fino all'End Phase (il testo dice "bandiscilo", ma così puoi evitare di farlo con i tuoi effetti).
- Punti "DA DECIDERE" dei ruling applicati come scritto nell'Archivio (es. Parme: niente perdita di LP solo se controlli la Zona Demilitarizzata e riveli Mirco o Fede).

## Pubblicarlo su Cloudflare (gratis)
Serve una volta sola, dal PC:
1. Installa Node.js (versione LTS) da nodejs.org.
2. Apri questa cartella, poi nella barra dell'indirizzo di Esplora file scrivi `cmd` e premi Invio.
3. `npm install`
4. `npx wrangler login` → si apre il browser: entra (o crea) il tuo account Cloudflare gratuito e autorizza.
5. `npm run segreto-online` (crea la chiave che firma i login).
6. Crea gli account (vedi sotto), poi `npm run utenti-online`.
7. `npm run deploy` → alla fine ti dà l'indirizzo, tipo `https://teletubbylandia-duel.TUONOME.workers.dev`. Al primo deploy potrebbe chiederti di scegliere il sottodominio workers.dev.

Per aggiornare l'app dopo una modifica: `npm run deploy`.

## Account
- Aggiungi: `node strumenti/utenti.mjs aggiungi lombu passwordsegreta Lombu` (username, password, nome che si vede in partita)
- Togli: `node strumenti/utenti.mjs rimuovi lombu`
- Elenco: `node strumenti/utenti.mjs elenco`
- Dopo ogni modifica: `npm run utenti-online` (carica gli account su Cloudflare; non serve rifare il deploy).
Le password non sono salvate in chiaro: utenti.json contiene solo un'impronta cifrata.

## Provarlo sul PC senza Cloudflare
`npm run locale` e apri http://localhost:8787 (stessi account di utenti.json). Funziona anche come server alternativo con un tunnel (Cloudflare Tunnel / Tailscale Funnel).

## Per chi sviluppa
- `shared/engine.mjs` motore delle regole (autoritativo, gira sul server; il client riceve solo ciò che può vedere).
- `shared/cards.mjs` effetti delle carte. Un mazzo nuovo = nuove voci qui + dati in `public/carddata.mjs` + immagini in `public/img/`.
- `shared/room.mjs` stanza di gioco; `worker/index.mjs` server Cloudflare (Durable Objects); `local/server.mjs` server Node senza dipendenze.
- `public/` interfaccia (HTML/CSS/JS senza framework).
- Test: `npm test` (prove di regole su situazioni preparate + 200 partite casuali).

## Suoni
- Dalla v1.5 i suoni sono ritagliati dal video dei suoni di Master Duel che ha dato Federico (50 file mp3 in `public/suoni/`). Il pulsante 🔊 in alto li spegne/accende.
- Abbinamenti principali: lancio moneta e inizio duello, pescata, evocazione normale / in difesa / posizionare, evocazione tramite tributo (più grossa se il mostro è di livello 7+), evocazione speciale, Xyz, Fusione, Synchro, Link, posizionare Magie/Trappole, attivare una carta, attivare un effetto, bersaglio, Battle Phase, cambio fase e turno, attacco diverso per Attributo (e più potente con 2500+ ATK), attacco diretto, danni, distruzione in battaglia / con un effetto / 3+ carte insieme, carte bandite o spostate, cercare una carta, scartare, mandare al Cimitero, rimescolare, ATK su o giù, vittoria e sconfitta.
- Per cambiare un suono: sostituisci il file con lo stesso nome in `public/suoni/` (i nomi sono in `public/soundnames.js`), poi `node strumenti/suoni.mjs` e `npm run deploy`.
