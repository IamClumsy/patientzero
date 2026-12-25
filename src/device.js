// Everything that talks to the Board itself. In a normal browser all of it quietly does nothing, except saving.
import {Board, BoardContactPhase as Phase} from '@board.fun/web-sdk';
const on = Board.isOnDevice, KEY = 'patientzero.game', NAME = 'Game in progress';
export const onBoard = on;

/* pieces: [{id, glyph, x, y, held}] every frame, in table coordinates */
export function onPieces(cb) {
  if (!on) return;
  Board.input.subscribe(cs => cb(cs.filter(c => c.glyphId > 0 && c.phase !== Phase.Ended && c.phase !== Phase.Canceled).map(c => ({id: c.contactId, glyph: c.glyphId, x: c.x, y: c.y, held: c.isTouched}))));
}
export function menu({volume, onVolume, onPause, onResume, onQuit, onMenu}) {
  if (!on) return;
  Board.pause.setContext({gameName: 'Patient Zero Day', offerSaveOption: true, customButtons: [{id: 'menu', title: 'Main menu', icon: 'left_arrow'}], audioTracks: [{id: 'fx', name: 'Sound', value: volume}]});
  Board.application.onPause(onPause); Board.application.onResume(onResume);
  Board.pause.onResult(async r => {
    const v = (r.audioTracks || []).find(t => t.id === 'fx');
    if (v) { onVolume(v.value); Board.pause.updateContext({audioTracks: [{id: 'fx', name: 'Sound', value: v.value}]}); }
    if (r.action === 'quit' || r.action === 'save_and_quit') { onQuit(); await Promise.race([chain, new Promise(ok => setTimeout(ok, 6000))]); Board.application.quit(); }
    else if (r.action === 'custom_button') onMenu();
  });
}
export function switcher(show) { if (on) try { if (show) Board.application.showProfileSwitcher(); else Board.application.hideProfileSwitcher(); } catch (e) { console.error(e); } }

/* one saved game per profile, written to Board's saves; a browser keeps it in localStorage */
let chain = Promise.resolve(), t0 = Date.now();
const ready = async () => { for (let i = 0; i < 40; i++) { if (Board.session.isReady() && Board.session.areServicesReady()) return; await new Promise(r => setTimeout(r, 250)); } throw new Error('Board services are not ready'); };
const mine = async () => { const me = Board.session.getActiveProfile()?.playerId; return (await Board.save.list()).find(s => s.description.startsWith(NAME) && (!s.players.length || s.players.some(p => p.playerId === me))); };
const queue = fn => (chain = chain.then(fn).catch(e => { console.error('save:', e); return null; }));
export function store(data, label) {
  const txt = JSON.stringify(data);
  if (!on) { try { localStorage.setItem(KEY, txt); } catch (e) { /* private window */ } return Promise.resolve(); }
  return queue(async () => { await ready(); const old = await mine(), b = new TextEncoder().encode(txt), d = `${NAME}: ${label}`.slice(0, 100), ms = Date.now() - t0; if (old) await Board.save.update(old.id, d, b, ms, '0.1.0'); else await Board.save.create(d, b, ms, '0.1.0'); });
}
export function fetchSave() {
  if (!on) { try { return Promise.resolve(JSON.parse(localStorage.getItem(KEY))); } catch (e) { return Promise.resolve(null); } }
  return queue(async () => { await ready(); const s = await mine(); return s ? JSON.parse(new TextDecoder().decode(await Board.save.load(s.id))) : null; });
}
export function clearSave() {
  if (!on) { try { localStorage.removeItem(KEY); } catch (e) { /* nothing stored */ } return Promise.resolve(); }
  return queue(async () => { await ready(); const s = await mine(); if (s) await Board.save.removePlayersFromSave(s.id); });
}
