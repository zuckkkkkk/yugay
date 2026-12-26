export default function DuelMenu() {
  return (
    <section id="duelmenu" className="screen sub-screen hidden">
      <header className="subhead"><a href="#/" className="back">‹</a><h2>Duel Menu</h2></header>
      <div className="dm-body">
        <div className="dm-left">
          <h4>Ranked Duel</h4>
          <a className="tile ranked" href="#/classificata"><div className="t-top"><b>Classificata</b><span id="dmSeason"></span></div><div className="emblem">♛</div><div className="t-bot" id="dmRank">Punti, serie e testa a testa</div></a>
          <h4>Free Duel</h4>
          <a className="tile single" href="#/stanze/single"><div className="t-top"><b>Partita singola</b></div><div className="emblem">⚔</div><div className="t-bot">Al meglio di 1</div></a>
          <div className="tile-row">
            <a className="tile replay" href="#/replay"><div className="t-top"><b>Replay</b></div><div className="emblem">▶</div><div className="t-bot">I tuoi duelli salvati</div></a>
            <a className="tile casual" href="#/stanze/bo3"><div className="t-top"><b>Casual Match</b></div><div className="emblem">◈</div><div className="t-bot">Al meglio di 3</div></a>
          </div>
        </div>
        <div className="dm-right" style={{ backgroundImage: 'url(/ui/duel-art.webp)' }}><h4>In testa adesso</h4><div id="dmTop"></div></div>
      </div>
    </section>
  );
}
