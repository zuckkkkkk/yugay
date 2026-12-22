export default function Overlays() {
  return (
    <>
    <div id="sheet" className="overlay hidden"><div className="panel" id="sheetPanel"></div></div>
    <div id="prompt" className="overlay hidden"><div className="panel" id="promptPanel"></div></div>
    <button id="promptPeek" className="btn gold hidden">Torna alla scelta</button>
    <div id="logPanel" className="hidden"><div className="loghead">Registro del duello <button className="btn ghost tiny" id="logClose">✕</button></div><div id="logList"></div></div>
    <div id="detail" className="hidden"></div>
    <div id="actbar" className="hidden"></div>
    <div id="topMsg" className="hidden"></div>
    <div id="fx"></div>
    <div id="toast" className="hidden"></div>
    <div id="reveal" className="hidden"></div>
    </>
  );
}
