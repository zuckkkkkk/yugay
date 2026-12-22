import './style.css';
import Login from '@/components/Login';
import Home from '@/components/Home';
import DuelMenu from '@/components/DuelMenu';
import Rooms from '@/components/Rooms';
import Decks from '@/components/Decks';
import Builder from '@/components/Builder';
import Tutorial from '@/components/Tutorial';
import Replays from '@/components/Replays';
import Game from '@/components/Game';
import Overlays from '@/components/Overlays';
import GameClient from '@/components/GameClient';

export default function Page() {
  return (
    <>
      <div id="app">
        <Login /><Home /><DuelMenu /><Rooms /><Decks /><Builder /><Tutorial /><Replays /><Game /><Overlays />
      </div>
      <GameClient />
    </>
  );
}
