# Duelli Teletubbylandia

Duelli online tra amici con i mazzi custom: gli effetti delle carte sono applicati in automatico dal server. Si apre dal browser su PC, Android e iPhone.

Next.js con un server Node unico (`server.mjs`): pagine, API e WebSocket delle partite stanno sulla stessa porta. Account, mazzi, stanze e replay sono in un file SQLite.

## Deploy su EasyPanel

1. Nuovo servizio **App**, sorgente GitHub `Mamimuopash/yugay`, branch `main`, build **Dockerfile**.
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

Per portare gli account della versione Cloudflare, metti il contenuto del vecchio `utenti.json` nella variabile `USERS`: quelli che mancano vengono importati all'avvio, con le stesse password.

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
- L'esperienza e il livello salgono con tutte le partite a due, anche libere.
- Regole in `src/server/ranked.mjs`, attesa in `CLAIM_MS` (`src/game/room.mjs`).

## Backup

Tutto sta in `/data`: `yugay.db` (con i file `-wal` e `-shm`) e `secret.txt`, la chiave delle sessioni. Copia l'intera cartella a container fermo.

## Sviluppo

```
npm install
ADMIN_USER=mattia ADMIN_PASSWORD=password-prova npm run dev    # http://localhost:3000, dati in ./data
npm test                                                        # la parte server vuole prima npm run build
```

- `src/game/` motore delle regole, effetti delle carte, stanze, mazzi. Gira sul server; il client riceve solo quello che può vedere.
- `src/client/` interfaccia della partita e dei menu (JavaScript che disegna il DOM, avviato da `components/GameClient.jsx`).
- `components/`, `app/` schermate, pagina account e API.
- `src/server/` account, sessioni, archivio, connessioni.
- `src/tutorial/` lezioni.
- `public/` immagini e suoni.

Un mazzo nuovo: effetti in `src/game/cards.mjs`, dati in `src/game/carddata.mjs` (rigenerati da `strumenti/build_carte.py`), immagini in `public/img/`. Regole applicate, semplificazioni e novità delle versioni: [docs/regole-e-novita.md](docs/regole-e-novita.md).
