export default function Home() {
  return (
    <section id="home" className="screen menu-screen hidden">
      <div className="bg-art" style={{ backgroundImage: 'url(/ui/menu-art.webp)' }}></div>
      <div className="profile" id="profile"><div className="avatar" id="avatar"></div><div><div className="pname" id="pname"></div><div className="plv">Lv. <b id="plv">1</b><span className="xp"><i></i></span></div></div></div>
      <nav className="main-nav">
        <a href="#/duel" className="mn big">DUEL</a>
        <a href="#/classificata" className="mn">CLASSIFICATA</a>
        <a href="#/mazzi" className="mn">DECK</a>
        <a href="#/tutorial" className="mn">TUTORIAL</a>
      </nav>
      <div className="home-tools"><button className="tbtn" id="home3d"><span>🧊</span>3D sì</button><button className="tbtn" id="homeSnd"><span>🔊</span>Suoni</button><a className="tbtn hidden" id="homeAdmin" style={{ textDecoration: 'none' }} href="/admin"><span>👥</span>Account</a><button className="tbtn" id="logout"><span>⏻</span>Esci</button></div>
      <div className="logo small corner">Duelli <span>Teletubbylandia</span></div>
    </section>
  );
}
