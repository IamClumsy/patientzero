// Shows the ID of every piece set on the Board, so we can choose which piece plays which role.
import {Board, BoardContactPhase as Phase} from '@board.fun/web-sdk';
const W = 1920, H = 1080, cv = document.getElementById('c'), g = cv.getContext('2d');
cv.width = W; cv.height = H;
const msg = document.getElementById('msg'), seenEl = document.getElementById('seen');
const seen = new Map();      // id -> most of that piece on the table at once
let now = [], dirty = true;

function onFrame(contacts) {
  now = contacts.filter(c => c.phase !== Phase.Ended && c.phase !== Phase.Canceled);
  const count = new Map();
  for (const c of now) if (c.glyphId > 0) count.set(c.glyphId, (count.get(c.glyphId) || 0) + 1);
  for (const [id, n] of count) if ((seen.get(id) || 0) < n) { seen.set(id, n); console.log(`piece id ${id} (${n} at once)`); }
  dirty = true;
}
function text(t, x, y, size, color, turn) {
  g.save(); g.translate(x, y); if (turn) g.rotate(Math.PI);
  g.font = `700 ${size}px system-ui,Roboto,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(t, 0, 0); g.restore();
}
function draw() {
  requestAnimationFrame(draw);
  if (!dirty) return; dirty = false;
  g.clearRect(0, 0, W, H);
  for (const c of now) {
    if (!c.glyphId) { g.beginPath(); g.arc(c.x, c.y, 34, 0, 7); g.strokeStyle = '#5b6668'; g.lineWidth = 4; g.stroke(); continue; }
    const hue = c.glyphId * 47 % 360, col = `hsl(${hue} 75% 62%)`, a = c.orientation * Math.PI / 180;
    g.beginPath(); g.arc(c.x, c.y, 84, 0, 7); g.lineWidth = c.isTouched ? 14 : 6; g.strokeStyle = col; g.stroke();
    g.beginPath(); g.moveTo(c.x + Math.cos(a) * 84, c.y + Math.sin(a) * 84); g.lineTo(c.x + Math.cos(a) * 116, c.y + Math.sin(a) * 116); g.lineWidth = 8; g.stroke();
    // the piece hides whatever is under it, so the number goes above and below, readable from both sides
    text('ID ' + c.glyphId, c.x, c.y + 142, 50, col, false); text('ID ' + c.glyphId, c.x, c.y - 142, 50, col, true);
    text(`${Math.round(c.orientation)}°${c.isTouched ? '  held' : ''}`, c.x, c.y + 184, 24, '#a9b0a8', false);
  }
  const on = new Set(now.map(c => c.glyphId)), ids = [...seen.keys()].sort((a, b) => a - b);
  seenEl.innerHTML = ids.length ? 'IDs found: ' + ids.map(i => `<b class="${on.has(i) ? 'on' : ''}">${i}${seen.get(i) > 1 ? ` ×${seen.get(i)}` : ''}</b>`).join('') : '';
}
if (Board.isOnDevice) {
  msg.textContent = 'Set your Arcade pieces down one at a time. The number beside each one is its ID.';
  Board.input.subscribe(onFrame);
  Board.pause.setContext({gameName: 'Piece Finder', offerSaveOption: false});
  Board.pause.onResult(r => { if (r.action === 'quit' || r.action === 'save_and_quit') Board.application.quit(); });
} else msg.textContent = 'Open this on a Board: a browser cannot see the pieces.';
draw();
