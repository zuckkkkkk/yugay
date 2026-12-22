export default function Login() {
  return (
    <section id="login" className="screen hidden">
      <div className="login-box">
        <div className="logo">Duelli<br /><span>Teletubbylandia</span></div>
        <form id="loginForm">
          <label>Nome utente<input id="lu" autoComplete="username" autoCapitalize="none" required /></label>
          <label>Password<input id="lp" type="password" autoComplete="current-password" required /></label>
          <button className="btn gold" type="submit">Entra</button>
          <p id="loginErr" className="err"></p>
        </form>
        <p className="small">Gli account li crea l'amministratore: niente registrazione.</p>
      </div>
    </section>
  );
}
