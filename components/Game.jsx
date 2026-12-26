// Il campo di gioco viene disegnato da src/client/app.js dentro questi contenitori.
export default function Game() {
  return (
    <section id="game" className="screen hidden">
      <div id="topbar">
        <button className="btn ghost tiny" id="backLobby" title="Torna alla lobby">☰</button>
        <div className="pl opp"><span className="nmx" id="oppNmx"></span><span className="av" id="oppAv"></span><span className="nm" id="oppName"></span><span className="lpw"><i>LP</i><span className="lp" id="oppLP">8000</span></span></div>
        <div id="mid"><div id="phases"></div><div id="score" className="hidden"></div></div>
        <div className="pl me"><span className="nmx" id="myNmx"></span><span className="av" id="myAv"></span><span className="nm" id="myName"></span><span className="lpw"><i>LP</i><span className="lp" id="myLP">8000</span></span></div>
        <button className="btn ghost tiny" id="sndBtn" title="Suoni">🔊</button>
        <button className="btn ghost tiny" id="logBtn" title="Registro">📜</button>
      </div>
      <div id="oppHand" className="hand opp"></div>
      <div id="board"></div>
      <div id="myHand" className="hand me"></div>
      <div id="bottombar">
        <div id="status"></div>
        <div id="phaseBtns"></div>
      </div>
      <div id="chainBox" className="hidden"></div>
      <button id="phaseDisc"><span className="t"></span><span className="p"></span></button>
      <button id="undoBtn" className="hidden" title="Annulla l'azione">✕<span>CANCEL</span></button>
      <div id="phasePop" className="hidden"></div>
      <div id="replayBar" className="hidden"><button className="btn tiny" id="rpStart" title="Inizio">⏮</button><button className="btn tiny" id="rpBack" title="Indietro">◀</button><button className="btn gold tiny" id="rpPlay">▶</button><button className="btn tiny" id="rpFwd" title="Avanti">▶▶</button><span id="rpPos"></span><button className="btn tiny" id="rpSide" title="Cambia punto di vista">⇅</button><button className="btn tiny" id="rpSpeed">1x</button></div>
      <div id="tutGoal" className="hidden"></div>
      <div id="tutBox" className="hidden"></div>
      <div id="tutEnd" className="overlay hidden"></div>
      <div id="waitRoom" className="overlay hidden"><div className="panel center"><h2>In attesa dell'avversario…</h2><p>Codice stanza</p><div className="code" id="waitCode"></div><div className="wait-btns"><a className="btn gold" id="waLink" target="_blank" rel="noopener">Sfida il gruppo su WhatsApp</a><button className="btn" id="copyLink">Copia link</button></div><p className="small" id="copyMsg"></p><button className="btn ghost" id="waitBack">Annulla la stanza</button></div></div>
    </section>
  );
}
