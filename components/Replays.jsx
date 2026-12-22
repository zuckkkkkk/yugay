export default function Replays() {
  return (
    <section id="replays" className="screen sub-screen hidden">
      <header className="subhead"><a href="#/duel" className="back">‹</a><h2>Replay</h2></header>
      <div className="rooms-body">
        <p className="small">I replay preferiti (★) restano finché non li cancelli. Gli altri spariscono dopo 3 giorni. Con «Condividi» copi il link da mandare agli amici.</p>
        <div id="replayList" className="room-list"></div>
      </div>
    </section>
  );
}
