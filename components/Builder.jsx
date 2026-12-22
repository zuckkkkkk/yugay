export default function Builder() {
  return (
    <section id="builder" className="screen sub-screen hidden">
      <header className="subhead"><a href="#/mazzi" className="back" id="bBack">‹</a><h2>Deck Edit</h2><div className="hbtns"><button className="btn ghost" id="bDelete">Elimina</button><button className="btn gold" id="bSave">Salva</button></div></header>
      <div className="b-body">
        <aside className="b-info" id="bInfo"><p className="small">Tocca una carta per vederla qui.</p></aside>
        <main className="b-deck">
          <div className="b-name"><span className="dk-ic"></span><input id="bName" maxLength={40} placeholder="Nome del mazzo" /></div>
          <div className="b-sec"><div className="b-h">Main Deck <b id="bMainN">0</b></div><div className="b-cards" id="bMain"></div></div>
          <div className="b-sec"><div className="b-h">Extra Deck <b id="bExtraN">0</b></div><div className="b-cards" id="bExtra"></div></div>
          <div className="b-err" id="bErr"></div>
        </main>
        <aside className="b-list">
          <div className="b-tabs"><b>Lista carte</b></div>
          <div className="b-search"><input id="bSearch" placeholder="Cerca per nome o testo" /><select id="bFilter"><option value="">Tutte</option><option value="monster">Mostri</option><option value="spell">Magie</option><option value="trap">Trappole</option><option value="extra">Extra Deck</option><option value="teletubbylandia">Teletubbylandia</option><option value="staple">Staple</option></select></div>
          <div className="b-pool" id="bPool"></div>
        </aside>
      </div>
    </section>
  );
}
