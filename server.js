// Buzzer Quiz — zero dependencies. Run with: npm start
'use strict';

const http = require('node:http');
const os = require('node:os');
const crypto = require('node:crypto');
const PORT = Number(process.env.PORT) || 3000;
const HOST_KEY = process.env.HOST_KEY || crypto.randomBytes(12).toString('hex');
const localIP = Object.values(os.networkInterfaces()).flat().find(x => x && x.family === 'IPv4' && !x.internal)?.address || 'localhost';

const game = { phase: 'lobby', question: 0, text: '', points: 10, buzzers: [], answers: [], turn: 0 };
const players = new Map();
const streams = new Set();
let broadcastTimer;

function snapshot() {
  return {
    ...game,
    buzzers: game.buzzers.map((id, i) => ({ id, name: players.get(id)?.name || 'Player', result: game.answers[i] || null })),
    players: [...players].map(([id, p]) => ({ id, name: p.name, score: p.score }))
  };
}
function sendState() {
  const packet = `data: ${JSON.stringify(snapshot())}\n\n`;
  for (const stream of streams) {
    try { stream.write(packet); } catch { streams.delete(stream); }
  }
}
function scheduleState() {
  clearTimeout(broadcastTimer);
  broadcastTimer = setTimeout(sendState, 100);
}
function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}
function page(res, html) {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(html);
}
async function readBody(req) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 16_384) throw new Error('Request too large');
  }
  return JSON.parse(raw || '{}');
}

const base = `<meta name="viewport" content="width=device-width, initial-scale=1"><style>
:root{color-scheme:dark;--bg:#0b1020;--card:#151d32;--muted:#a9b5ce;--accent:#7c5cff;--green:#20c997;--red:#ff4d6d}*{box-sizing:border-box}body{margin:0;padding:24px;font-family:system-ui,-apple-system,Segoe UI,sans-serif;background:radial-gradient(ellipse at top,#1a2550,var(--bg) 60%);color:#f7f8ff;min-height:100vh}button,input{font:inherit;border:0;border-radius:12px;padding:12px 16px}button{cursor:pointer;background:#293552;color:white;font-weight:700;transition:transform .12s,filter .12s}button:hover:not(:disabled){filter:brightness(1.15);transform:translateY(-1px)}button:disabled{opacity:.42;cursor:not-allowed}input{background:#0d1426;color:white;border:1px solid #35415c;min-width:0}h1,h2,h3,p{margin-top:0}.muted{color:var(--muted)}.card{background:rgba(21,29,50,.94);border:1px solid #2b3652;border-radius:20px;padding:22px;box-shadow:0 12px 40px #0003}.pill{display:inline-block;padding:6px 11px;border-radius:999px;background:#293552;color:#dce4ff;font-size:.85rem}.primary{background:var(--accent)}.good{background:#168a68}.bad{background:#bd3450}@media(max-width:600px){body{padding:14px}.card{padding:18px}}
</style>`;

const PLAYER = `<!doctype html><html><head><title>Buzzer Quiz</title>${base}<style>
main{max-width:560px;margin:6vh auto;text-align:center}.brand{color:#c4b8ff;letter-spacing:.12em;text-transform:uppercase;font-size:.8rem;font-weight:800}.joinrow{display:flex;gap:8px}.joinrow input{flex:1;width:100%}#buzz{width:min(72vw,310px);height:min(72vw,310px);border-radius:50%;margin:24px auto 16px;background:linear-gradient(145deg,#ff5576,#c91b4d);font-size:clamp(2rem,10vw,3rem);box-shadow:0 12px 35px #d21c4c55}#buzz:disabled{background:#3a4358;box-shadow:none}.status{min-height:2em;font-size:1.15rem;font-weight:700}.score{color:#c4b8ff}
</style></head><body><main><div class="brand">⚡ Buzzer Quiz</div><section id="join" class="card" style="margin-top:18px"><h1>Join the game</h1><p class="muted">Choose a name and get ready to buzz in.</p><form class="joinrow" id="joinForm"><input id="name" maxlength="20" autocomplete="name" placeholder="Your name" required><button class="primary">Join</button></form></section><section id="game" class="card" style="margin-top:18px" hidden><div id="identity" class="score"></div><h2 id="question">Waiting for the host…</h2><div id="round" class="pill">Lobby</div><br><button id="buzz" disabled>BUZZ!</button><div id="status" class="status"></div><p class="muted">Be quick, but only one buzz per round.</p></section></main>
<script>
const $=id=>document.getElementById(id);let id=localStorage.quizPlayerId||(localStorage.quizPlayerId=crypto.randomUUID()),name=localStorage.quizPlayerName||'',state;
const post=(path,data)=>fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}).catch(()=>{});
async function join(){name=$('name').value.trim()||name;if(!name)return;localStorage.quizPlayerName=name;await post('/api/join',{id,name});$('join').hidden=true;$('game').hidden=false}
$('name').value=name;$('joinForm').addEventListener('submit',e=>{e.preventDefault();join()});$('buzz').onclick=()=>post('/api/buzz',{id});
new EventSource('/events').onmessage=e=>{state=JSON.parse(e.data);draw()};
function draw(){if(!state)return;const me=state.players.find(p=>p.id===id);if(!me){if(name)post('/api/join',{id,name});return}if($('game').hidden&&name)join();$('identity').textContent=me.name+' · '+me.score+' points';$('round').textContent=state.phase==='lobby'?'Lobby':'Question '+state.question+' · '+state.phase;$('question').textContent=state.text||({lobby:'Waiting for the host…',open:'Get ready to buzz!',answering:'Answers are being checked',done:'Round complete'}[state.phase]);const pos=state.buzzers.findIndex(x=>x.id===id);$('buzz').disabled=state.phase!=='open'||pos!==-1;$('status').textContent=state.phase==='open'?(pos>=0?'You buzzed — position #'+(pos+1):'Buzz when you know the answer!'):state.phase==='answering'?(pos===state.turn?'Your turn to answer!':pos>=0?'You are #'+(pos+1)+' in the queue':(state.buzzers[state.turn]?.name||'Player')+' is answering…'):state.phase==='done'?(pos>=0?(state.buzzers[pos].result==='correct'?'Correct! +'+state.points+' points':'Not quite — round over'):'Round over'):'The host will start shortly.'}
</script></body></html>`;

const HOST = `<!doctype html><html><head><title>Quiz Host</title>${base}<script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script><style>
main{max-width:1100px;margin:auto}.header{display:flex;align-items:center;justify-content:space-between;gap:20px;flex-wrap:wrap}.grid{display:grid;grid-template-columns:1.2fr 1fr;gap:16px;margin-top:18px}.controls{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.controls input[type=text]{flex:1;min-width:180px}.controls input[type=number]{width:90px}.queue{padding:0;list-style:none}.queue li,.player{padding:11px 13px;background:#0d1426;border-radius:12px;margin:8px 0}.active{border:1px solid var(--accent)}#qr{background:white;padding:8px;border-radius:12px;width:144px;height:144px;display:grid;place-items:center}#qr img{max-width:128px}.winner{color:var(--green)}.wrong{color:var(--red)}@media(max-width:700px){.grid{grid-template-columns:1fr}}
</style></head><body><main><header class="header"><div><div class="brand">⚡ Buzzer Quiz</div><h1>Host control room</h1><div id="summary" class="muted">Connecting…</div></div><div class="card" style="display:flex;gap:16px;align-items:center"><div id="qr"></div><div><strong>Scan to join</strong><p id="joinUrl" class="muted" style="margin:6px 0 0;word-break:break-all"></p></div></div></header>
<div class="grid"><section class="card"><h2>Round controls</h2><div class="controls"><input id="questionInput" type="text" maxlength="200" placeholder="Question (optional)"><label>Points <input id="points" type="number" min="1" max="1000" value="10"></label></div><div class="controls" style="margin-top:12px"><button id="start" class="primary">Start next question</button><button id="close">Close buzzers</button></div><hr style="border-color:#2b3652;margin:22px 0"><h2 id="current">No one is answering</h2><div class="controls"><button id="correct" class="good">✓ Correct</button><button id="incorrect" class="bad">✕ Incorrect</button><button id="reset">Reset scores</button></div><p class="muted" style="margin:12px 0 0">Mark each answer to move to the next player in the buzz queue.</p></section>
<section class="card"><h2>Buzz queue</h2><ol id="queue" class="queue"><li class="muted">No buzzes yet</li></ol></section><section class="card"><h2>Leaderboard</h2><ol id="leaderboard" class="queue"><li class="muted">No players yet</li></ol></section><section class="card"><h2>Players <span id="playerCount" class="pill">0</span></h2><div id="players"></div></section></div></main>
<script>
const $=id=>document.getElementById(id),key=new URLSearchParams(location.search).get('key');
async function act(action,extra={}){const r=await fetch('/api/host',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key,action,...extra})});if(!r.ok)alert('Host action failed. Check your host link.');}
$('start').onclick=()=>act('open',{text:$('questionInput').value,points:$('points').value});$('close').onclick=()=>act('close');$('correct').onclick=()=>act('correct');$('incorrect').onclick=()=>act('incorrect');$('reset').onclick=()=>confirm('Reset every player score?')&&act('reset');
const joinUrl=location.origin+'/';$('joinUrl').textContent=joinUrl;if(window.QRCode)new QRCode($('qr'),{text:joinUrl,width:128,height:128});
new EventSource('/events').onmessage=e=>{const s=JSON.parse(e.data);$('summary').textContent='Question '+s.question+' · '+s.phase+' · '+s.players.length+' player'+(s.players.length===1?'':'s');$('playerCount').textContent=s.players.length;
const current=s.phase==='answering'?s.buzzers[s.turn]:null;$('current').textContent=current?'Answering now: '+current.name:'No one is answering';$('correct').disabled=$('incorrect').disabled=s.phase!=='answering';$('close').disabled=s.phase!=='open';
$('queue').replaceChildren(...(s.buzzers.length?s.buzzers.map((b,i)=>{const li=document.createElement('li');li.textContent='#'+(i+1)+' · '+b.name+(b.result==='correct'?' ✓':b.result==='incorrect'?' ✕':'');if(s.phase==='answering'&&i===s.turn)li.classList.add('active');return li}):[Object.assign(document.createElement('li'),{textContent:'No buzzes yet',className:'muted'})]));
const sorted=[...s.players].sort((a,b)=>b.score-a.score);$('leaderboard').replaceChildren(...(sorted.length?sorted.slice(0,10).map(p=>{const li=document.createElement('li');li.textContent=p.name+' — '+p.score+' pts';return li}):[Object.assign(document.createElement('li'),{textContent:'No players yet',className:'muted'})]));$('players').replaceChildren(...s.players.map(p=>{const d=document.createElement('div');d.className='player';d.textContent=p.name+' · '+p.score+' pts';return d}));};
</script></body></html>`;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (req.method === 'GET') {
    if (url.pathname === '/') return page(res, PLAYER);
    if (url.pathname === '/host') {
      if (url.searchParams.get('key') !== HOST_KEY) { res.writeHead(403, { 'Content-Type': 'text/plain' }); return res.end('Forbidden — use the host URL printed in the server console.'); }
      return page(res, HOST);
    }
    if (url.pathname === '/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive' });
      res.write(`data: ${JSON.stringify(snapshot())}\n\n`); streams.add(res);
      const heartbeat = setInterval(() => { if (!res.writableEnded) res.write(': keep-alive\n\n'); }, 25000);
      req.on('close', () => { clearInterval(heartbeat); streams.delete(res); });
      return;
    }
    return json(res, 404, { error: 'Not found' });
  }
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });
  let body;
  try { body = await readBody(req); } catch { return json(res, 400, { error: 'Invalid or oversized JSON body' }); }
  if (url.pathname === '/api/join') {
    const id = String(body.id || '').slice(0, 64), name = String(body.name || '').trim().slice(0, 20);
    if (!id || !name) return json(res, 400, { error: 'Player id and name are required' });
    players.set(id, { name, score: players.get(id)?.score || 0 }); scheduleState();
    return json(res, 200, { ok: true });
  }
  if (url.pathname === '/api/buzz') {
    if (game.phase === 'open' && players.has(body.id) && !game.buzzers.includes(body.id)) { game.buzzers.push(body.id); sendState(); }
    return json(res, 200, { ok: true });
  }
  if (url.pathname === '/api/host') {
    if (body.key !== HOST_KEY) return json(res, 403, { error: 'Forbidden' });
    if (body.action === 'open') {
      game.question++; game.text = String(body.text || '').trim().slice(0, 200);
      game.points = Math.max(1, Math.min(1000, Number(body.points) || 10));
      game.buzzers = []; game.answers = []; game.turn = 0; game.phase = 'open';
    } else if (body.action === 'close' && game.phase === 'open') {
      game.phase = game.buzzers.length ? 'answering' : 'done';
    } else if ((body.action === 'correct' || body.action === 'incorrect') && game.phase === 'answering' && game.turn < game.buzzers.length) {
      const id = game.buzzers[game.turn]; game.answers[game.turn] = body.action;
      if (body.action === 'correct') { const p = players.get(id); if (p) p.score += game.points; }
      game.turn++; if (game.turn >= game.buzzers.length) game.phase = 'done';
    } else if (body.action === 'reset') {
      for (const p of players.values()) p.score = 0;
    } else return json(res, 400, { error: 'Action is not valid in the current game phase' });
    sendState(); return json(res, 200, { ok: true });
  }
  return json(res, 404, { error: 'Not found' });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\nPlayers join: ${'http://' + localIP + ':' + PORT + '/'}\nHost panel:   ${'http://' + localIP + ':' + PORT + '/host?key=' + HOST_KEY}\n`);
});
