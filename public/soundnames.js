// nomi degli effetti sonori (file in public/suoni/, ritagliati dal video dei suoni di Master Duel)
export const SOUND_NAMES = ['coinflip', 'duelstart', 'draw', 'summon', 'specialsummon', 'set', 'shuffle', 'setst', 'summondef', 'tribute', 'bigtribute', 'button', 'activate', 'carddrop', 'battlephase', 'directattack', 'damage', 'bigdirectattack', 'destroyedbattle', 'attack_terra', 'bigattack_terra', 'attack_acqua', 'bigattack_acqua', 'attack_vento', 'bigattack_vento', 'attack_fuoco', 'bigattack_fuoco', 'attack_luce', 'bigattack_luce', 'attack_oscurita', 'bigattack_oscurita', 'xyzsummon', 'fusionsummon', 'synchrosummon', 'linksummon', 'phase', 'nextturn', 'target', 'destroyed', 'banished', 'fieldwipe', 'gainlp', 'search', 'discard', 'atkup', 'atkdown', 'effect', 'duellose', 'duelwin',
  // apertura delle buste (packmusic = sottofondo che si ripete)
  'packmusic', 'packwarp', 'packaway', 'packok', 'packin', 'packthunder', 'packcut', 'packtear', 'packrise', 'packflip', 'packrattle', 'packsr', 'packur', 'packof',
  // mostro overframe che esce dalla carta (dal video di Federico, 24/12)
  'overcut'];
// suoni senza file proprio: usano quello indicato
export const SOUND_ALIAS = { chain: 'activate', cardpick: 'button', question: 'target', reveal: 'target', flip: 'summondef', flip2: 'summondef', addcounter: 'atkup' };
