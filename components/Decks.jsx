export default function Decks() {
  return (
    <section id="decks" className="screen sub-screen hidden">
      <header className="subhead"><a href="#/" className="back">‹</a><h2>My Deck</h2><div className="hinfo" id="deckCount"></div></header>
      <div id="deckGrid" className="deck-grid"></div>
    </section>
  );
}
