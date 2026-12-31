# Duelli Teletubbylandia

Duelli online tra amici con i mazzi custom: gli effetti delle carte sono applicati in automatico dal server. Si apre dal browser su PC, Android e iPhone.

Un server Node unico (`server.mjs`): gioco, API e WebSocket delle partite stanno sulla stessa porta. Account, mazzi, birre, stanze e replay sono in un file SQLite. Il gioco è una pagina statica in `public/`; Next.js serve quella, la pagina Account e le API.

## Deploy su EasyPanel

1. Nuovo servizio **App**, sorgente GitHub `zuckkkkkk/yugay`, branch `simulatore-v4`, build **Dockerfile**.
   Se il servizio esiste già con la versione 3, basta cambiare sorgente e branch: volume, variabili e dominio restano. Prima copia `/data`: al primo avvio i vecchi duelli e replay vengono segnati con le regole giuste e la versione 3 poi non li leggerebbe più bene.
2. **Environment**:
   ```
   ADMIN_USER=mattia
   ADMIN_PASSWORD=una-password-lunga
   ```
3. **Mounts**: aggiungi un **Volume** con percorso `/data`. Senza questo, a ogni deploy si perdono account e partite.
4. **Domains**: porta del container `3000`, HTTPS attivo.
5. Deploy. Una sola replica: le partite in corso vivono in un unico processo.

Al primo avvio viene creato l'amministratore: se la password ha meno di 8 caratteri il container non parte. La password in `ADMIN_PASSWORD` vale solo in quel momento: cambiarla dopo non cambia l'account.

## Dare l'accesso agli altri

Entra, premi **Account** in alto a destra (oppure vai su `/admin`), crea il giocatore e manda i dati con "Copia i dati di accesso". Eliminare un account o rifare la password scollega subito chi lo stava usando. Non c'è registrazione libera.

## Portare qui i dati del sito su Cloudflare

1. Sul PC da cui si pubblicava il vecchio sito, con la versione 4.2: `npm run deploy` e poi `npm run esporta`. Crea `salvataggi-teletubbylandia.json`.
2. Qui, pagina **Account**, in fondo: **Dati del vecchio sito**, scegli il file.

Arrivano account con le stesse password, mazzi, birre, rarità, profili e replay. Va fatto prima che si cominci a giocare: birre e profilo di chi è nel file diventano quelli del file, mentre mazzi e replay si uniscono. Chi ha già un account qui tiene la password di qui. Le partite a metà non si spostano. Il file contiene i dati degli account: **mai su GitHub**, e si cancella dopo averlo caricato.

Dalla console del container:

```
node strumenti/utenti.mjs elenco
node strumenti/utenti.mjs aggiungi lombu unapassword Lombu
node strumenti/utenti.mjs password mattia nuovapassword
```

## Classificata

Menu, poi **Classificata**, poi **Gioca subito**: se qualcuno sta aspettando si parte contro di lui, se no si apre una sfida da mandare su WhatsApp.

- Stagione di un mese, ora italiana. Si parte da 1000 punti; battere chi sta sopra vale di più (Elo, K 40).
- Oltre tre partite al giorno tra le stesse due persone i punti non si muovono.
- Chi non fa una mossa per 15 minuti può perdere: all'altro compare «È sparito: prendi la vittoria».
- L'esperienza e il livello salgono con le birre guadagnate, come nel resto del gioco.
- Regole in `src/server/ranked.mjs`, attesa in `CLAIM_MINUTES` (`public/shared/rarity.mjs`).

## Backup

Tutto sta in `/data`: `yugay.db` (con i file `-wal` e `-shm`) e `secret.txt`, la chiave delle sessioni. Copia l'intera cartella a container fermo.

## Sviluppo

```
npm install
ADMIN_USER=mattia ADMIN_PASSWORD=password-prova npm run dev    # http://localhost:3000, dati in ./data
npm test                                                        # la parte server vuole prima npm run build
```

- `public/` tutto il gioco: pagina, moduli, immagini e suoni.
- `public/shared/` motore delle regole, effetti delle carte, stanze, mazzi, rarità. Gira anche sul server; il client riceve solo quello che può vedere.
- `public/tutorial/` lezioni.
- `src/server/` account, sessioni, archivio, connessioni, Birre Match, Classificata, importazione.
- `app/` pagina Account e API.

Un mazzo nuovo: effetti in `public/shared/cards.mjs`, dati in `public/carddata.mjs` (rigenerati da `strumenti/build_carte.py`), immagini in `public/img/`. Regole applicate, semplificazioni e novità delle versioni: [docs/regole-e-novita.md](docs/regole-e-novita.md).
