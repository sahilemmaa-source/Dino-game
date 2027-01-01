'use strict';
/* DinoLive: phone side of /api/live, with auto reconnect. JSON messages {t:type,...}. The server side is not written yet. */
(() => {
const NET = window.DinoNet, subs = {};
let ws = null, want = 0, wait = 1000, timer = 0;
const emit = (t, d) => (subs[t] || []).forEach(f => f(d));
const send = (t, d) => { if (!ws || ws.readyState !== 1) return false; ws.send(JSON.stringify({ ...d, t })); return true };
function retry() { if (want) { timer = setTimeout(connect, wait); wait = Math.min(15000, wait * 2) } }
function connect() {
  clearTimeout(timer); if (!want || ws) return;
  try { ws = new WebSocket(NET.wsUrl()) } catch (e) { retry(); return }
  ws.onopen = () => { wait = 1000; send('hello', { id: NET.me.id, name: NET.me.name }); emit('open') };
  ws.onmessage = e => { try { const m = JSON.parse(e.data); emit(m.t, m) } catch (_) { } };
  ws.onclose = () => { ws = null; emit('close'); retry() };
}
window.DinoLive = {
  send, on(t, f) { (subs[t] || (subs[t] = [])).push(f) },
  start() { want = 1; connect() },
  stop() { want = 0; clearTimeout(timer); if (ws) ws.close() }
};
})();
window.DinoNet.init().then(up => { if (up) window.DinoLive.start() });
