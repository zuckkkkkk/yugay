# Duelli Teletubbylandia (v4.2)

Webapp per giocare online tra amici con i mazzi custom, con gli effetti delle carte applicati in automatico.
Si apre dal browser su PC, Android e iPhone e si può "installare" sulla schermata Home (menu del browser → Aggiungi a Home).

## Novità della v4.2

- **Trasloco sul server di Mattia**: `npm run esporta` scarica in `salvataggi-teletubbylandia.json` account (stesse password), mazzi, birre, rarità, profili e replay. Il file si carica sul nuovo sito, pagina Account. Le partite a metà non si spostano e le birre bloccate in una sfida tornano a chi le ha messe. Il file contiene i dati degli account: non va su GitHub e si cancella dopo.
- **Classificata** di Mattia (`public/classifica.js`): stagioni di un mese, punti, serie, testa a testa, «Gioca subito», sfida e vanto su WhatsApp. Attiva solo sul server di Mattia, qui la casella resta «Coming soon».
- **Correzioni di Mattia al motore** (regole versione 5): dai dati della partita non si può più capire quali sono le carte coperte dell'avversario; Mondox trova tutte le combinazioni anche con il Cimitero pieno; Parola Proibita vale anche per i materiali di Mondello; Temporale su Bologna massimo 2 copie, come dice la carta. I duelli in corso e i replay salvati restano con le regole di prima.

## Novità della v4.1

- **Dettagli della carta a sinistra** (PC, `placeDetail` in `public/app.js`): la catena resta a destra e non copre più il testo. Se la catena è lunga, le attivazioni più vecchie mostrano solo il nome.
- **Riquadro dell'effetto**: con i dettagli aperti restava tagliato sul bordo destro, ora esce del tutto.
- **Deck Edit su PC** con le proporzioni di Master Duel: Main ed Extra Deck sempre interi (`misura` in `public/menus.js`), carta ed elenco più grandi, rarità in un menu a tendina sotto l'effetto.
- **Riepilogo delle buste**: si chiude anche con la ✕, con Esc o toccando lo sfondo.

## Novità della v4.0

Il duello rifatto su Master Duel, misurando fotogramma per fotogramma il video di Federico. Grafica e modelli sono ridisegnati da zero: nessun file viene dal gioco Konami.

- **Campo** (`public/campo.js`, immagini da `strumenti/arena/`): piazza delle Due Torri in 3D con i boccali, due versioni (orizzontale e verticale), inquadratura di Master Duel. Cimitero e carte bandite sono buche nel tavolo.
- **Inizio** (`public/portale.js`, `public/apertura.js`): portale, moneta, mazzi che si accendono, mano a ventaglio, DUEL. **Fine** (`public/finale.js`): carte che esplodono, VICTORY / DEFEAT / FINISHED, pannelli dei giocatori, Rivincita, Replay, Esci.
- **Carte in movimento** (`public/moti.js`, `public/atterra.js`): si alzano, restano sospese e cadono con la loro ombra. L'atterraggio cambia tra Evocazione Normale, Speciale, Link, Synchro, Fusione e Xyz.
- **Scene dell'Extra Deck** (`public/evoca.js`): una per Link, Synchro, Fusione e Xyz.
- **Catena** (`public/scene.js`): numero dell'anello, CHAIN, RESOLVE.
- **Attacchi** (`public/attacco.js`): scatto, colpo, danni, DIRECT ATTACK, Final Blow e colpo letale. Con pochi LP il campo si crepa.
- **Compagni sul campo** (`public/mate.js`): Nibiru il gatto dal tuo lato, un piccione delle Due Torri da quello dell'avversario. Reagiscono se li tocchi, se vinci e se perdi.
- **Menu Replay** (`public/replays.js`): elenco, dettagli, etichette e carte in vista. Il lucchetto sostituisce la ★: un replay col lucchetto non scade. Ogni replay è **privato** finché non lo rendi pubblico; quelli pubblici si vedono nel tuo profilo. Si possono pubblicare solo i duelli giocati da te.
- **Birra del giorno** (`public/premio.js`): 1 birra e 10 EXP al primo accesso di ogni giorno. Il giorno cambia a mezzanotte italiana, una volta per account.
- **Scelte durante un'animazione**: se premi un pulsante mentre l'ultima carta sta ancora atterrando, la scelta non va più persa.

## Novità della v3.0

- **Carte orientate come dal vivo**: quelle sul lato dell'avversario (mostri, Magie/Trappole, coperte, Terreno, pile) sono girate verso di lui; nelle Zone Mostri Extra conta chi controlla il mostro. ATK/DEF e segnalini restano dritti.
- **Evocazione delle overframe** (`public/overin.js`, tempi del video di Federico): dopo la spirale appare la carta nella sua rarità, il mostro esce dalla cornice con linee, fulmini, nome e stelle, poi la carta barcolla sopra la zona e si schianta. Vale per le rarità Overframe e Starlight, da qualsiasi evocazione. Sagome: `strumenti/build_sagome.py`. Suono nuovo: `overcut.mp3`.
- **Trigger dalla mano:** al massimo 1 per giocatore per catena, anche se nascono da eventi diversi (es. Catta e Parme). Regole versione 4: i vecchi replay e le partite già iniziate restano come prima.
- Zona Demilitarizzata: nuova overframe, con le torri dietro al nome e a "Spell Card" e tavolo e sedie che escono dalla cornice.
- **Starlight:** griglia sull'immagine molto più leggera (costante `GRIGLIA` in `public/rarityfx.js`, 0 = senza).

## Novità della v2.9
- **Registro del duello:** su iPhone la ✕ finiva sotto l'orologio e non si chiudeva più. Ora sta sotto la barra di stato, si chiude anche toccando fuori o cambiando schermata. Tolta la fascia vuota in basso nell'app aperta dalla schermata Home.
- **Orizzontale sul telefono:** campo a tutta altezza, mani sui bordi, LP negli angoli e pulsanti ai lati, con le proporzioni di Master Duel mobile.
- **Profilo e album** (`public/profile.js`): toccando il profilo in home si scelgono immagine, sfondo e frase (salvati nell'account; l'immagine si vede anche nei duelli). Un album per archetipo (non per le staple): una carta è completa nella sua rarità più alta.
- **Carte Terreno in 3D** (`public/campo3d.js`, prova con la Zona Demilitarizzata): pezzi dell'illustrazione attorno al campo. Con un solo terreno in gioco vale per tutto il campo, con due ogni metà ha l'estetica del suo giocatore. Ritagli: `strumenti/build_campo.py`.
- **Telefoni:** barra degli LP senza sovrapposizioni, tacca rispettata anche in orizzontale, niente fasce bianche in Safari, icona e schermo intero con «Aggiungi alla schermata Home».
- **Esperienza e livelli** (`public/shared/level.mjs`): 10 EXP per ogni birra guadagnata con tutorial e vittorie (le poste dei Birre Match non contano, spendere non ne toglie). Per passare di livello servono 50, 75, 100, 125… EXP. Al primo accesso ogni account recupera l'esperienza delle birre già guadagnate (`pastBeers` in `server/store.mjs`).
- **Mano dell'avversario** più grande su telefono e PC; sui telefoni in verticale crescono anche le file del campo e le mani lunghe si sovrappongono invece di uscire dallo schermo.

## Novità della v2.8
- **Birre Match**: nuova modalità nel menu Duel. Si sfida un giocatore registrato mettendo una posta in birre; lui accetta mettendone altrettante (o rifiuta) e chi vince prende tutto il piatto. Al meglio di 1. Le birre si bloccano all'accettazione, si pagano una volta sola e tornano a tutti e due se la partita si rompe. Chi si arrende perde la posta; se tocca all'avversario e non gioca per 30 minuti si può reclamare il piatto. Codice: `server/bets.mjs`, stanze in `public/shared/room.mjs`, menu in `public/menus.js`.
- **Audio su iPhone e telefoni** (`public/sound.js`): si sente anche con la levetta su silenzioso, si sblocca quando si alza il dito e riparte dopo una chiamata o il blocco schermo. Con i suoni spenti nel gioco la musica delle altre app continua.

## Novità della v2.7
- **Overframe rifatte**: aggiornate le immagini di 11 carte (09, 11, 13, 15, 16, 22, 23, 25, 27, 28, 31). `public/sw.js` svuota la memoria delle immagini vecchie nei browser.
- **Draw, Standby ed End Phase**: prima chi ha il turno e poi l'avversario possono attivare Magie Rapide, Trappole ed effetti rapidi (prima chi aveva il turno non riceveva la domanda). La finestra compare solo se c'è qualcosa da attivare. Regole versione 3 (`phaseWindow` in `public/shared/engine.mjs`): i duelli in corso e i replay salvati restano con le regole con cui sono iniziati.

## Novità della v2.6
- **Birre 🍺**: la valuta del gioco. 5 per ogni tutorial completato (una volta sola, valgono anche quelli già segnati), 3 per ogni partita 1 contro 1 vinta (singola, oppure match intero al meglio di 3) che dura almeno 5 minuti da quando inizia. Le partite da solo non danno niente. Le assegna il server, salvate sull'account.
- **Shop** (nuova voce nel menu): due buste separate, Teletubbylandia e Brutte Balotte (le staple), 1 birra l'una, 8 carte tutte foil. Probabilità per carta come da tabella, con la quota delle Comuni passata alle Rare; Overframe garantita entro 50 buste e Starlight entro 100 (solo busta Teletubbylandia: nessuna staple ha l'overframe, lì la loro quota va alla Platinum).
- **Apertura delle buste** come in Master Duel (`public/packfx.js`, suoni in `public/sound.js`): tunnel di luce, busta sul palco con la cornice oro o arcobaleno se è fortunata, fulmini, strappo, pioggia di luce (blu, oro o arcobaleno), carte coperte. GIRA scopre prima le normali e per ultime le rare; SALTA va subito al risultato. Retro oro = Ultra, Shatterfoil, Starfoil; blu = da Segreta a Platinum; arcobaleno = Overframe e Starlight, che hanno anche il primo piano prima dello strappo. Ogni tanto (15%) una rara si nasconde dietro un retro normale.
- **Inventario**: massimo 3 copie della stessa carta nella stessa rarità; ogni copia in più dà 20 frammenti di quella rarità, 100 frammenti = 1 ticket = una copia a scelta in quella rarità.
- **Rarità**: 13 oltre alla Comune, dalla Rara alla Starlight. Nel costruttore si scelgono copia per copia, si comprano direttamente con le birre o si prendono con un ticket. La Ultra ha le fasce della Super, la cornice d'argento della Rara e il nome d'oro. Overframe (ex Anniversary) e Starlight (ex Collector's) esistono solo per le 17 carte con la versione overframe.
  - Gli effetti sono animati come su Dueling Nexus (stessi tempi, colori e trame, ma disegni rifatti da zero) e si vedono ovunque: costruttore, mano, campo, dettagli, scene di evocazione e di catena. Cambiano anche nome, stelle e attributo; la Ghost trasforma l'immagine in un rilievo.
  - L'avversario vede le rarità delle carte man mano che compaiono.
  - Su un computer lento gli effetti scendono da soli a 15 o 10 fotogrammi al secondo; se il sistema chiede meno animazioni restano fermi.
  - Codice: `public/shared/rarity.mjs` (elenco, prezzi, probabilità, regole di buste e frammenti), `public/shop.js` (shop e apertura), `strumenti/build_over.py` (immagini overframe), `public/rarityfx.js` (effetti animati, uno shader per rarità), `public/rarbase.js` (carte ricolorate), `public/rarity.js` (birre e collegamento), API `/api/wallet` in `server/store.mjs`.
- Tutorial: opzione "Sono quell'andicappato di Mondini" (video di Temple Run in un angolo durante le lezioni).
- **Tutorial guidato**: ogni lezione indica la mossa da fare e accetta solo quella, così non si resta bloccati (l'esame resta libero). Le lezioni completate sono salvate sull'account, quindi valgono su ogni dispositivo.
- **Attacchi**: la carta parte verso il bersaglio, con freccia e riquadro "chi attacca chi". L'attacco diretto va verso le carte in mano del giocatore attaccato.
- Suoni di evocazioni dall'Extra Deck, lancio della moneta e inizio duello a tempo con le animazioni; suoni delle buste nuovi.
- Corrette le zone cliccabili del campo.

## Novità della v2.5
- **Tutorial**: nuova voce TUTORIAL nella home. 21 lezioni in 3 livelli (Base, Intermedio, Avanzato) + Rituale "coming soon". Ogni lezione è una partita guidata contro il Fantoccio (mosse fisse), con spiegazioni e obiettivi a schermo; le lezioni completate hanno la spunta (salvata nel browser) e si possono rifare. Tutto gira nel browser, il server non serve. Lezioni in `public/tutorial/lessons.mjs`, motore in `public/tutorial/runner.mjs`, prova automatica `node strumenti/tutorial-test.mjs` (dentro `npm test`).
- Costruttore mazzi: foto della carta a tutta larghezza, statistiche ed effetto sotto, pulsanti fissi in basso.
- Simboli dei posti blu/rossi anche nei titoli dei gruppi e nei menu delle pile.

## Novità della v2.4
- Corretto il bug della carta che continuava a "saltare" sul campo (succedeva a un mostro appena evocato che aveva un effetto attivabile).
- CANCEL non rimostra più la scritta DUEL e il banner della fase.
- Magie e Trappole: scegli tu la zona dove attivarle o posizionarle.
- Extra Deck: toccandolo compaiono due pulsanti, "Evoca" (solo i mostri che puoi evocare adesso) e "Guarda" (tutto l'Extra Deck). Nel menu ogni carta ha "Evoca" e "Dettagli": i dettagli si leggono dentro al menu, senza chiuderlo.
- Materiali e tributi: li scegli sempre tu, anche quando c'è una sola possibilità.
- Bersagli più chiari: mirino rosso sulla carta bersagliata col numero dell'anello di catena, freccia dalla carta che attiva al bersaglio (blu le tue, rosse dell'avversario) e nome del bersaglio nel riepilogo della catena.
- Nuova staple: "Parola Proibita".

## Novità della v2.3
- Fusione: scegli sempre tu il mostro e poi i materiali (spunti e togli finché non premi "Conferma"). Lo stesso vale per i materiali Synchro/Xyz/Link e per i tributi quando ci sono più scelte.
- Evocazioni dall'Extra Deck rifatte sui tempi di Master Duel (vortice Fusione, portale Link, anelli Synchro, scintille Xyz), con la carta intera che poi vola nella sua zona.
- Pulsante tondo CANCEL: annulla un'azione non ancora completata (scelta della zona, dei materiali, dei tributi, dei bersagli).
- Clic su una carta: i dettagli compaiono a destra.
- Catena: animazione al centro e riepilogo fisso a destra finché non si risolve.
- Selezioni: carte tue in blu, dell'avversario in rosso; simboli dei posti (lapide = Cimitero, lapide barrata = carte bandite, mano, campo, Deck, Extra Deck).
- Screenshot! ora sceglie come bersaglio il mostro (le partite e i replay vecchi restano con le regole di prima).
- Le partite da solo si possono cancellare dall'elenco delle stanze (pulsante "Cancella").
- Corretto: carte in cima al Cimitero che "saltavano"; finestre di gioco rimaste aperte tornando ai menu.

## Novità della v2.2 (menu in partita copiati dalla stream di Master Duel)
- Tocchi una carta: sopra compaiono i pulsanti tondi blu (Evoca, Posiziona, Attiva, Dettagli...).
- Finestre di risposta in stile Master Duel: carte in fila con l'icona della zona, "Annulla" / "Attiva effetto" (doppio clic attiva subito).
- Scelta delle carte: griglia divisa per zona, contatore, pulsante "Seleziona"; tieni premuto o tasto destro per i dettagli.
- Scelta della zona: messaggio in alto con i nomi in oro e zone libere evidenziate in giallo.
- Scelte tra opzioni (moneta, posizione, effetti) con i pulsanti allungati di Master Duel.
- Pannello dettagli carta rifatto: barra del nome colorata per tipo, attributo, livello/ATK/DEF con icone, tipo tra parentesi quadre.
- La freccia ⌄ in alto a destra della finestra la abbassa per guardare il campo.

## Novità della v2.1 (copiate dalle partite di Master Duel registrate da Federico)
- Catene: scritta CHAIN con le carte incatenate e numerate; quando si risolvono scritta RESOLVE e ogni anello si illumina prima del suo effetto.
- Fasi: nastri inclinati (blu i tuoi, rossi dell'avversario) con DRAW PHASE, MAIN PHASE 1, TURN CHANGE…; DUEL all'inizio.
- Evocazioni Fusione / Synchro / Xyz / Link: materiali al centro, vortice / anelli / galassia / portale con le frecce, lampo, poi l'art del mostro a tutto schermo con nome, stelle e ATK/DEF; la carta cala sul campo. Stessa art a tutto schermo per i mostri di Livello 7+.
- Attacchi: DIRECT ATTACK, nastri gialli "Final Blow" quando l'attacco può chiudere il duello, danni in rosso con l'esplosione sui LP.
- Le scene si saltano toccandole.
- Interfaccia: targhette dei giocatori con LP grandi agli angoli, pulsante rotondo delle fasi (toccalo per Battle Phase / Main Phase 2 / End Turn), pulsanti tondi.
- Suono: l'effetto attivato di un mostro usa lo stesso suono dell'attivazione di una carta, come in Master Duel.

## Novità della v2
- Menu principale stile Master Duel (profilo con livello, DUEL, DECK). Sfondo: Mondello Furioso.
- DUEL: Ranked (coming soon), Partita singola (al meglio di 1), Casual Match (al meglio di 3), Replay, Event Duel (coming soon). Nella pagina delle stanze scegli con quale mazzo giocare.
- DECK: crea, guarda, salva, cancella mazzi. Costruttore con ricerca e filtri, Main 40-60, Extra max 15, max 3 copie (meno se la carta lo dice o se è nella lista proibite/limitate/semi-limitate in `public/banlist.mjs`, per ora vuota). Il mazzo base Teletubbylandia c'è sempre.
- Le 15 staple di Teletubbylandia sono nel costruttore con gli effetti automatici.
- Resa: tocca il TUO mazzo durante il duello → "Arrenditi" (su tutti i dispositivi).
- Replay: ogni duello finito viene salvato. Sezione Replay dal menu DUEL: guarda (avanti/indietro, velocità, lato), ★ preferito (resta finché non lo cancelli), condividi link, cancella. I non preferiti si cancellano dopo 3 giorni.
- Stanze: a duello finito (non a metà di un match al meglio dei 3), quando tutti sono usciti con "Esci" la stanza si cancella.
- Catene: ogni anello si risolve con una pausa, come in Master Duel.
- Vista 3D del campo in prospettiva, carte con spessore e ombre, evocazioni che calano dall'alto (solo nello zip "3D"). Si spegne dal menu principale col pulsante 🧊.
- Animazioni: distruzione (esplosione e frammenti verso il Cimitero), mandare al Cimitero, bandire (vortice viola), evocazione Normale/Speciale/posizionare, scene speciali per Fusione/Synchro/Xyz/Link, attivazioni, attacchi, danni.

## Cosa c'era già nella v1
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

Aggiornare dalla v3.0 alla v4.0: estrai lo zip sopra la cartella (Sostituisci tutto), poi `npm run deploy`. Account, mazzi, birre e replay restano. `public/fx.js` e `public/mdfx.js` non servono più: puoi cancellarli.

Aggiornare dalla v1.x alla v2: estrai lo zip sopra la cartella (Sostituisci tutto), poi `npm run deploy`. La vecchia cartella `shared/` (nella cartella principale, non quella dentro `public`) non serve più: puoi cancellarli. Le stanze aperte con la versione vecchia vanno ricreate.

## Account
- Aggiungi: `node strumenti/utenti.mjs aggiungi lombu passwordsegreta Lombu` (username, password, nome che si vede in partita)
- Togli: `node strumenti/utenti.mjs rimuovi lombu`
- Elenco: `node strumenti/utenti.mjs elenco`
- Dopo ogni modifica: `npm run utenti-online` (carica gli account su Cloudflare; non serve rifare il deploy).
Le password non sono salvate in chiaro: utenti.json contiene solo un'impronta cifrata.

## Provarlo sul PC senza Cloudflare
`npm run locale` e apri http://localhost:8787 (stessi account di utenti.json). Funziona anche come server alternativo con un tunnel (Cloudflare Tunnel / Tailscale Funnel).

## Per chi sviluppa
- `public/shared/engine.mjs` motore delle regole (autoritativo, gira sul server; il client riceve solo ciò che può vedere).
- `public/shared/cards.mjs` effetti (staple: codici S01-S15) delle carte. Un mazzo nuovo = nuove voci qui + dati in `public/carddata.mjs` (rigenerato da `strumenti/build_carte.py` dall'Archivio carte) + immagini in `public/img/`.
- `public/shared/room.mjs` stanza di gioco e replay; `public/shared/decks.mjs` regole dei mazzi; `server/store.mjs` mazzi e replay salvati; `worker/index.mjs` server Cloudflare (Durable Objects); `local/server.mjs` server Node senza dipendenze.
- `public/` interfaccia (HTML/CSS/JS senza framework).
- Test: `npm test` (prove di regole su situazioni preparate + 200 partite casuali).

## Suoni
- Dalla v1.5 i suoni sono ritagliati dal video dei suoni di Master Duel che ha dato Federico (50 file mp3 in `public/suoni/`). Il pulsante 🔊 in alto li spegne/accende.
- Abbinamenti principali: lancio moneta e inizio duello, pescata, evocazione normale / in difesa / posizionare, evocazione tramite tributo (più grossa se il mostro è di livello 7+), evocazione speciale, Xyz, Fusione, Synchro, Link, posizionare Magie/Trappole, attivare una carta, attivare un effetto, bersaglio, Battle Phase, cambio fase e turno, attacco diverso per Attributo (e più potente con 2500+ ATK), attacco diretto, danni, distruzione in battaglia / con un effetto / 3+ carte insieme, carte bandite o spostate, cercare una carta, scartare, mandare al Cimitero, rimescolare, ATK su o giù, vittoria e sconfitta.
- Dalla v4.0 i suoni nuovi del duello (numero dell'anello, CHAIN, RESOLVE, carta che parte dalla mano, mirino, Cimitero, esplosioni) non sono file: li crea `public/sound.js` (oggetto `SYN`).
- Apertura buste (`pack*.mp3`): ritagliati dal video fornito da Federico; ogni suono è la media di tutte le volte che compare nel video, così la musica sotto sparisce. `packmusic.mp3` è il sottofondo che si ripete.
- I tempi dentro ai file (inizio della scena e atterraggio delle evocazioni Extra, colpo degli attacchi, moneta, DUEL) sono in `public/app.js`: `EXTRA_SND`, `HIT`, `COIN_FROM`, `START_HIT`. Se cambi uno di quei file, rimisurali.
- Per cambiare un suono: sostituisci il file con lo stesso nome in `public/suoni/` (i nomi sono in `public/soundnames.js`), poi `node strumenti/suoni.mjs` e `npm run deploy`.
