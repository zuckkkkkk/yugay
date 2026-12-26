export default function Ranked() {
  return (
    <section id="ranked" className="screen sub-screen hidden">
      <header className="subhead"><a href="#/duel" className="back">‹</a><h2 id="rkTitle">Classificata</h2><span className="hinfo" id="rkLeft"></span></header>
      <div className="rk-body">
        <div className="rk-side">
          <div className="rk-me" id="rkMe"></div>
          <div className="deckpick"><span>Mazzo:</span><select id="rkDeck"></select></div>
          <button className="btn gold big" id="rkPlay">Gioca subito</button>
          <p className="small">Se qualcuno sta aspettando parti contro di lui. Se no apri tu la sfida e la mandi nel gruppo.</p>
        </div>
        <div className="rk-main">
          <div id="rkTable"></div>
          <div className="rk-two"><div><h3>I tuoi testa a testa</h3><div id="rkRivals"></div></div><div><h3>Ultime partite</h3><div id="rkLast"></div></div></div>
        </div>
      </div>
    </section>
  );
}
