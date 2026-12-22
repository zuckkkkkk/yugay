export default function Rooms() {
  return (
    <section id="rooms" className="screen sub-screen hidden">
      <header className="subhead"><a href="#/duel" className="back">‹</a><h2 id="roomsTitle">Partita singola</h2></header>
      <div className="rooms-body">
        <div className="deckpick"><span>Mazzo:</span><select id="deckSel"></select><a href="#/mazzi" className="small">Gestisci mazzi</a></div>
        <div className="newgame"><button className="btn gold big" id="newRoom">Crea stanza</button>
          <div className="join"><input id="joinCode" maxLength={4} placeholder="CODICE" autoCapitalize="characters" /><button className="btn" id="joinBtn">Entra</button></div></div>
        <h3>Stanze aperte</h3>
        <div id="roomList" className="room-list"></div>
        <button className="btn ghost" id="soloRoom">Prova da solo (controlli entrambi i giocatori)</button>
      </div>
    </section>
  );
}
