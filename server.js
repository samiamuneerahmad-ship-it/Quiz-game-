// Buzzer Quiz — zero dependencies. Run with: npm start
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const PORT = Number(process.env.PORT) || 3000;
const HOST_KEY = process.env.HOST_KEY || crypto.randomBytes(12).toString('hex');
const MAX_PLAYERS = Number(process.env.MAX_PLAYERS) || 200; // set MAX_PLAYERS in Render to change
const localIP = Object.values(os.networkInterfaces()).flat().find(x => x && x.family === 'IPv4' && !x.internal)?.address || 'localhost';
// Set PUBLIC_URL (e.g. https://my-quiz.onrender.com) when hosting online so phones on mobile data can join.
const PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/+$/, '');
const joinUrl = PUBLIC_URL ? PUBLIC_URL + '/' : 'http://' + localIP + ':' + PORT + '/';


// UET Lahore logo from Wikipedia (fetched once by the server, then cached in memory)
const LOGO_URLS = [
  'https://en.wikipedia.org/wiki/Special:FilePath/University_of_Engineering_and_Technology_Lahore_logo.svg',
  'https://commons.wikimedia.org/wiki/Special:FilePath/University_of_Engineering_and_Technology_Lahore_logo.svg',
  'https://en.wikipedia.org/wiki/Special:FilePath/UET_Lahore_Logo_II.jpg'
];
let wikiLogo = null, wikiLogoTried = 0;
async function getWikiLogo() {
  if (wikiLogo) return wikiLogo;
  if (typeof fetch !== 'function' || Date.now() - wikiLogoTried < 60000) return null; // retry at most once a minute
  wikiLogoTried = Date.now();
  for (const u of LOGO_URLS) {
    try {
      const r = await fetch(u, { redirect: 'follow', headers: { 'User-Agent': 'UETQuiz/1.0 (class quiz game)' }, signal: AbortSignal.timeout(8000) });
      const type = (r.headers.get('content-type') || '').split(';')[0];
      if (r.ok && type.startsWith('image/')) { wikiLogo = { type, buf: Buffer.from(await r.arrayBuffer()) }; return wikiLogo; }
    } catch {}
  }
  return null;
}

// Preloaded quiz: UET Lahore (15 multiple-choice questions, 10 points each).
// The host panel loads these automatically. Edit this list to change the questions.
const PRESET = [
  {
    "text": "In which year was UET Lahore founded?",
    "points": 10,
    "options": [
      "1913",
      "1921",
      "1947",
      "1961"
    ],
    "correct": 1
  },
  {
    "text": "What was UET's very first name?",
    "points": 10,
    "options": [
      "Maclagan Engineering College",
      "Punjab College of Engineering and Technology",
      "Mughalpura Technical College",
      "Government Engineering College, Lahore"
    ],
    "correct": 2
  },
  {
    "text": "The name \"Maclagan Engineering College\" (1923) honoured which person?",
    "points": 10,
    "options": [
      "The college's first principal",
      "Sir Edward Maclagan, Governor of the Punjab",
      "A British railway engineer",
      "The donor of the campus land"
    ],
    "correct": 1
  },
  {
    "text": "Sir Edward Maclagan laid the foundation stone of which UET building?",
    "points": 10,
    "options": [
      "The National Library",
      "The Main Block",
      "The Sports Complex",
      "The Electrical Engineering Department"
    ],
    "correct": 1
  },
  {
    "text": "Which world leader inaugurated UET's National Library of Engineering Sciences?",
    "points": 10,
    "options": [
      "Shah Mohammad Reza Pahlavi of Iran",
      "President Ayub Khan",
      "King Faisal bin Abdulaziz Al Saud",
      "Prime Minister Zulfikar Ali Bhutto"
    ],
    "correct": 2
  },
  {
    "text": "The National Library of Engineering Sciences stands in front of which chowk?",
    "points": 10,
    "options": [
      "Kalma Chowk",
      "Liberty Chowk",
      "Azadi Chowk",
      "Allah Hu Chowk"
    ],
    "correct": 3
  },
  {
    "text": "UET's main campus is on which famous road?",
    "points": 10,
    "options": [
      "The Mall Road",
      "Grand Trunk (GT) Road",
      "Ferozepur Road",
      "Canal Road"
    ],
    "correct": 1
  },
  {
    "text": "Which Mughal landmark is only a few kilometres from UET?",
    "points": 10,
    "options": [
      "Shalimar Gardens",
      "Badshahi Mosque",
      "Jahangir's Tomb",
      "Lahore Fort"
    ],
    "correct": 0
  },
  {
    "text": "What is UET Lahore's motto?",
    "points": 10,
    "options": [
      "Knowledge is power",
      "Work, work and work",
      "Read in the name of thy Lord who created",
      "Faith, Unity, Discipline"
    ],
    "correct": 2
  },
  {
    "text": "When UET received its university charter in 1962, what was it called?",
    "points": 10,
    "options": [
      "Punjab University of Engineering",
      "Pakistan Engineering University",
      "West Pakistan University of Engineering and Technology",
      "Lahore Institute of Technology"
    ],
    "correct": 2
  },
  {
    "text": "In 1975 UET opened its second campus in which city, before it moved to Taxila in 1978?",
    "points": 10,
    "options": [
      "Multan",
      "Rawalpindi",
      "Faisalabad",
      "Sahiwal"
    ],
    "correct": 3
  },
  {
    "text": "Which famous UETian sang \"Dil Dil Pakistan\" with the Vital Signs?",
    "points": 10,
    "options": [
      "Ali Haider",
      "Abrar-ul-Haq",
      "Junaid Jamshed",
      "Atif Aslam"
    ],
    "correct": 2
  },
  {
    "text": "Which UET alumnus owns the PSL team Lahore Qalandars?",
    "points": 10,
    "options": [
      "Fawad Rana",
      "Javed Afridi",
      "Ali Naqvi",
      "Nadeem Omar"
    ],
    "correct": 0
  },
  {
    "text": "UET's computer science research institute (KICS) is named after which Muslim scholar?",
    "points": 10,
    "options": [
      "Ibn Sina",
      "Al-Biruni",
      "Jabir bin Hayyan",
      "Al-Khwarizmi"
    ],
    "correct": 3
  },
  {
    "text": "At Partition in 1947, part of the college moved to India and became what?",
    "points": 10,
    "options": [
      "Indian Institute of Technology, Delhi",
      "East Punjab College of Engineering",
      "Thapar Engineering College",
      "Roorkee College"
    ],
    "correct": 1
  }
];

// phase: lobby -> open -> answering -> done -> (next question) ... -> finished
const game = { phase: 'lobby', question: 0, deadline: 0, text: '', points: 10, mode: 'buzz', options: [], buzzers: [], answers: [], turn: 0, winners: [], podium: [] };
const players = new Map(); // secret id -> { pub, name, score, time } (time = total ms taken on correct answers, used as tie-breaker)
const removed = new Set(); // ids removed by the host: they must press Join again (no silent auto-rejoin)
let picks = new Map(); // secret id -> { pick, ok } for multiple-choice questions
const rounds = []; // history of every question, used for each player's final answer review
const secret = { correct: -1 }; // correct option index, only revealed when the question ends
let nextPub = 1;
let sessionId = crypto.randomBytes(6).toString('hex'); // changes on server restart / host reset, so players see the rules again for a new game
const streams = new Set();
let broadcastTimer;

// Each question stays open for this many seconds, then closes automatically.
const QUESTION_SECONDS = Number(process.env.QUESTION_SECONDS) || 30;
let roundTimer;
let openedAt = 0; // when the current question opened (server clock)
const buzzMs = []; // buzzer mode: ms each buzzer took to buzz, parallel to game.buzzers
function closeRound() {
  clearTimeout(roundTimer);
  game.deadline = 0;
  game.phase = game.mode === 'choice' ? 'done' : (game.buzzers.length ? 'answering' : 'done');
}
function startTimer() {
  clearTimeout(roundTimer);
  openedAt = Date.now();
  game.deadline = Date.now() + QUESTION_SECONDS * 1000;
  const q = game.question;
  roundTimer = setTimeout(() => { if (game.phase === 'open' && game.question === q) { closeRound(); sendState(); } }, QUESTION_SECONDS * 1000);
}

function buildReview(id) {
  return rounds.map(r => {
    let result = 'missed', your = null;
    if (r.mode === 'choice') {
      const p = r.picks.get(id);
      if (p) { result = p.ok ? 'correct' : 'incorrect'; your = r.options[p.pick]; }
    } else {
      const i = r.buzzers.indexOf(id);
      if (i >= 0 && r.answers[i]) result = r.answers[i];
    }
    return { n: r.n, text: r.text, result, your, answer: r.mode === 'choice' ? r.options[r.correct] : null, points: r.points };
  });
}
function snapshot(forId, isHost = false) {
  const mine = forId ? picks.get(String(forId)) : null;
  const finished = game.phase === 'finished';
  // Players only learn correct/incorrect and scores after the game is finished. The host sees everything.
  const reveal = game.mode === 'choice' && (finished || (isHost && game.phase === 'done'));
  return {
    ...game,
    now: Date.now(),
    correct: reveal ? secret.correct : null,
    review: game.phase === 'finished' && forId && players.has(String(forId)) ? buildReview(String(forId)) : null,
    answered: picks.size,
    me: mine ? { pick: mine.pick } : null,
    buzzers: game.buzzers.map((id, i) => ({ id: players.get(id)?.pub, name: players.get(id)?.name || 'Player', result: isHost ? (game.answers[i] || null) : null })),
    players: [...players.values()].map(p => ({ id: p.pub, name: p.name, ready: !!p.ready, score: (isHost || finished) ? p.score : null }))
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
  const data = JSON.parse(raw || '{}');
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Bad body');
  return data;
}
function keyOk(k) {
  const a = Buffer.from(String(k || '')), b = Buffer.from(HOST_KEY);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const base = `<meta name="viewport" content="width=device-width, initial-scale=1"><style>
:root{color-scheme:dark;--bg:#0b1020;--card:#151d32;--muted:#a9b5ce;--accent:#7c5cff;--green:#20c997;--red:#ff4d6d}*{box-sizing:border-box}body{margin:0;padding:24px;font-family:system-ui,-apple-system,Segoe UI,sans-serif;background:radial-gradient(ellipse at top,#1a2550,var(--bg) 60%);color:#f7f8ff;min-height:100vh}button,input{font:inherit;border:0;border-radius:12px;padding:12px 16px}button{cursor:pointer;background:#293552;color:white;font-weight:700;transition:transform .12s,filter .12s}button:hover:not(:disabled){filter:brightness(1.15);transform:translateY(-1px)}button:disabled{opacity:.42;cursor:not-allowed}input{background:#0d1426;color:white;border:1px solid #35415c;min-width:0}h1,h2,h3,p{margin-top:0}.muted{color:var(--muted)}.card{background:rgba(21,29,50,.94);border:1px solid #2b3652;border-radius:20px;padding:22px;box-shadow:0 12px 40px #0003}.pill{display:inline-block;padding:6px 11px;border-radius:999px;background:#293552;color:#dce4ff;font-size:.85rem}.primary{background:var(--accent)}.good{background:#168a68}.bad{background:#bd3450}@media(max-width:600px){body{padding:14px}.card{padding:18px}}
</style>`;

const PLAYER = `<!doctype html><html><head><title>UET QUIZ</title>${base}<style>
main{max-width:560px;margin:6vh auto;text-align:center}.logo{display:block;width:min(46vw,190px);height:min(46vw,190px);object-fit:contain;border-radius:50%;background:#fff;padding:6px;margin:0 auto 14px;box-shadow:0 8px 30px #0006}.brand{font-size:1.5rem!important;margin-bottom:6px}#buzz{display:none!important}.brand{color:#c4b8ff;letter-spacing:.12em;text-transform:uppercase;font-size:.8rem;font-weight:800}.joinrow{display:flex;gap:8px}.joinrow input{flex:1;width:100%}#buzz{width:min(72vw,310px);height:min(72vw,310px);border-radius:50%;margin:24px auto 16px;background:linear-gradient(145deg,#ff5576,#c91b4d);font-size:clamp(2rem,10vw,3rem);box-shadow:0 12px 35px #d21c4c55}#buzz:disabled{background:#3a4358;box-shadow:none}.status{white-space:pre-line;min-height:2em;font-size:1.15rem;font-weight:700}.score{color:#c4b8ff}#choices{display:grid;gap:10px;margin:18px 0}#choices[hidden]{display:none}#choices button{text-align:left;padding:14px 16px}#choices button:disabled.good,#choices button:disabled.bad,#choices button:disabled.primary{opacity:1}.rv{display:grid;gap:8px;margin:12px 0;text-align:left}.rv div{padding:10px 12px;border-radius:12px;background:#0d1426;border-left:4px solid #35415c}.rv .c{border-color:var(--green)}.rv .x{border-color:var(--red)}.rv small{display:block;color:var(--muted);margin-top:4px}#timer{font-size:2.4rem;font-weight:800;margin:12px 0 0;color:#c4b8ff}#timer.low{color:var(--red)}#timer[hidden]{display:none}.intro{text-align:left}.intro[hidden]{display:none}.intro h1{text-align:center}.intro ul{padding-left:20px;line-height:1.55;margin:14px 0}.intro li{margin:9px 0}.agree{display:flex;gap:12px;align-items:flex-start;margin:18px 0;font-weight:700;cursor:pointer}.agree input{width:24px;height:24px;padding:0;flex:none;accent-color:#20c997}
</style></head><body><main><img class="logo" src="/logo" alt="UET Lahore" onerror="this.onerror=null;this.src='data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22%3E%3Ccircle cx=%2250%22 cy=%2250%22 r=%2248%22 fill=%22%23123a7a%22 stroke=%22%23fff%22 stroke-width=%223%22/%3E%3Ctext x=%2250%22 y=%2262%22 font-family=%22Arial%22 font-weight=%22800%22 font-size=%2234%22 fill=%22%23fff%22 text-anchor=%22middle%22%3EUET%3C/text%3E%3C/svg%3E'"><div class="brand">UET QUIZ</div><section id="join" class="card" style="margin-top:18px"><h1>Join the game</h1><p class="muted">Enter your name to join the quiz.</p><form class="joinrow" id="joinForm"><input id="name" maxlength="20" autocomplete="name" placeholder="Your name" required><button class="primary">Join</button></form></section><section id="intro" class="card intro" style="margin-top:18px" hidden><h1>🎓 Welcome to the UET Quiz</h1><p class="muted" style="text-align:center">Please read these instructions carefully before you start.</p><ul>
<li>📚 This quiz is about the <b>history and general information of UET Lahore</b>.</li>
<li>📝 Every question is multiple choice. Choose <b>one answer</b>. You cannot change it after you choose.</li>
<li>⏱ Each question has a <b>maximum of ${QUESTION_SECONDS} seconds</b>. When the time is over, the question disappears from your screen.</li>
<li>🏆 <b>Speed matters.</b> The player with the highest score wins. If players have the same score, the player who answered correctly in less total time ranks higher.</li>
<li>🙈 You will <b>not</b> see if an answer is right or wrong during the game. Your score, the top 3 winners and a review of your answers are shown at the end.</li>
<li>🚫 <b>Do not refresh, close or leave this page</b> while playing, or you may miss a question. Keep your screen on and stay connected to the internet.</li>
<li>⏳ The host starts each question. Stay on this page and wait for the next one.</li>
<li>🤝 Play fairly: answer on your own, without searching or asking others.</li></ul>
<label class="agree"><input type="checkbox" id="agree"><span>I have read and understood the instructions above.</span></label>
<button id="readyBtn" class="primary" style="width:100%" disabled>✅ I am ready, let's play</button></section><section id="game" class="card" style="margin-top:18px" hidden><div id="identity" class="score"></div><h2 id="question">Waiting for the host…</h2><div id="round" class="pill">Lobby</div><div id="timer" hidden></div><br><div id="choices" hidden></div><button id="buzz" disabled hidden style="display:none"></button><div id="status" class="status"></div><div id="review"></div><p class="muted">⚡ Answer quickly, speed counts. Please do not refresh or leave this page.</p></section></main>
<script>
const $=id=>document.getElementById(id);
function newId(){return Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')}
let id=localStorage.quizPlayerId||(localStorage.quizPlayerId=newId()),name=localStorage.quizPlayerName||'',pub=null,state;
const post=(path,data)=>fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}).then(r=>r.json()).catch(()=>null);
let lastSig='';
function renderChoices(){const m=state.me,sig=[state.question,state.phase,m?m.pick:'-',state.correct].join('|');if(sig===lastSig)return;lastSig=sig;
$('choices').replaceChildren(...state.options.map((o,i)=>{const b=document.createElement('button');b.textContent=String.fromCharCode(65+i)+'. '+o;b.disabled=state.phase!=='open'||!!m;
if(m&&m.pick===i)b.className='primary';b.onclick=()=>pick(i);return b}))}
async function pick(i){await post('/api/answer',{id,choice:i});poll()}
let joining=false;
async function join(){if(joining)return;joining=true;try{await doJoin()}finally{joining=false}}
let auto=false,declined=false;
function showJoin(){declined=true;pub=null;$('game').hidden=true;$('intro').hidden=true;$('join').hidden=false}
let sessionId='';
function showIntro(){$('game').hidden=true;$('intro').hidden=false;$('agree').checked=false;$('readyBtn').disabled=true}
function showGame(){$('intro').hidden=true;$('game').hidden=false;draw()}
async function doJoin(){name=$('name').value.trim()||name;if(!name)return;localStorage.quizPlayerName=name;const wasAuto=auto;auto=false;const r=await post('/api/join',{id,name,auto:wasAuto});if(r&&r.pub){pub=r.pub;sessionId=r.session||'';$('join').hidden=true;if(!wasAuto)localStorage.quizReady='';if(localStorage.quizReady&&localStorage.quizReady===sessionId){post('/api/ready',{id});showGame()}else showIntro()}else if(r&&r.removed){showJoin()}else if(!wasAuto)alert('Could not join. The game may be full.')}
$('name').value=name;$('joinForm').addEventListener('submit',e=>{e.preventDefault();auto=false;declined=false;join()});$('buzz').onclick=async()=>{await post('/api/buzz',{id});poll()};
$('agree').onchange=()=>{$('readyBtn').disabled=!$('agree').checked};
$('readyBtn').onclick=async()=>{if(!$('agree').checked)return;$('readyBtn').disabled=true;await post('/api/ready',{id});localStorage.quizReady=sessionId;showGame()};
let off=0;
function tick(){const t=$('timer');if(!state||state.phase!=='open'||!state.deadline||(state.mode==='choice'&&state.me)){t.hidden=true;return}const left=Math.max(0,Math.ceil((state.deadline-(Date.now()+off))/1000));t.hidden=false;t.textContent='⏱ '+left+'s';t.classList.toggle('low',left<=10);if(left===0)document.querySelectorAll('#choices button').forEach(b=>b.disabled=true)}
setInterval(tick,250);
function onState(s){off=s.now-Date.now();state=s;if(!pub&&name&&!declined){auto=true;join();return}draw();tick()}
async function poll(){try{const r=await fetch('/state?id='+encodeURIComponent(id),{cache:'no-store'});onState(await r.json())}catch{}}
poll();setInterval(poll,1000);
function renderReview(){const rv=state.review||[],box=$('review');if(!rv.length){box.replaceChildren();return}
const ok=rv.filter(x=>x.result==='correct').length;
const head=document.createElement('h3');head.textContent='Your answers: '+ok+' / '+rv.length+' correct';
const wrap=document.createElement('div');wrap.className='rv';
rv.forEach(x=>{const d=document.createElement('div');d.className=x.result==='correct'?'c':x.result==='incorrect'?'x':'';
d.textContent='Q'+x.n+'. '+x.text+' — '+(x.result==='correct'?'✅ Correct':x.result==='incorrect'?'❌ Incorrect':'⏭ No answer');
if(x.result!=='correct'&&x.answer){const s=document.createElement('small');s.textContent=(x.your?'You chose: '+x.your+' · ':'')+'Correct answer: '+x.answer;d.append(s)}
wrap.append(d)});box.replaceChildren(head,wrap)}
function draw(){if(!state||!pub)return;const me=state.players.find(p=>p.id===pub);if(!me){auto=true;join();return}
$('identity').textContent=me.name+(state.phase==='finished'?' · '+me.score+' points':'');
if(state.phase==='finished'){$('round').textContent='Game over';$('question').textContent='🏆 Final results';$('buzz').hidden=true;$('choices').hidden=true;$('status').textContent=(state.podium.length?state.podium.map(x=>['🥇','🥈','🥉'][x.rank-1]+' '+x.name+' — '+x.score+' pts'+(x.tie?' · ⏱ '+(x.time/1000).toFixed(1)+'s':'')).join('\\n'):'No winners this time')+'\\n\\nYour score: '+me.score;renderReview();return}
$('review').replaceChildren();$('round').textContent=state.phase==='lobby'?'Lobby':'Question '+state.question+' · '+state.phase;
$('question').textContent=(state.mode==='choice'&&state.phase==='done')?'⏱ Time is up!':state.text||({lobby:'Waiting for the host to start…',open:'Get ready to buzz!',answering:'Answers are being checked',done:'Round complete'}[state.phase]);
if(state.mode==='choice'){$('buzz').hidden=true;const m=state.me;
if(m&&state.phase==='open'){$('round').textContent='Lobby';$('question').textContent='Waiting for the next question…';$('choices').hidden=true;$('timer').hidden=true;$('status').textContent='Answer submitted ✓\\nWait for the next question…';return}
$('choices').hidden=state.phase==='done';renderChoices();const ca=state.options[state.correct];
$('status').textContent=state.phase==='open'?(m?'Answer submitted ✓':'Choose your answer'):state.phase==='done'?(m?'Answer submitted ✓ · ':'You did not answer · ')+'wait for the next question':'Wait for the next question…';return}
$('buzz').hidden=false;$('choices').hidden=true;
const pos=state.buzzers.findIndex(x=>x.id===pub);
$('buzz').disabled=state.phase!=='open'||pos!==-1;
$('status').textContent=state.phase==='lobby'?'You are ready ✓ — waiting for the host to start the game…':state.phase==='open'?(pos>=0?'You buzzed — position #'+(pos+1):'Buzz when you know the answer!'):state.phase==='answering'?(pos===state.turn?'Your turn to answer!':pos>=0?'You are #'+(pos+1)+' in the queue':(state.buzzers[state.turn]?.name||'Player')+' is answering…'):state.phase==='done'?'Round over':'Wait for the next question…'}
</script></body></html>`;

const HOST = `<!doctype html><html><head><title>Quiz Host</title>${base}<script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script><style>
main{max-width:1100px;margin:auto}.brand{color:#c4b8ff;letter-spacing:.12em;text-transform:uppercase;font-size:.8rem;font-weight:800}.header{display:flex;align-items:center;justify-content:space-between;gap:20px;flex-wrap:wrap}.grid{display:grid;grid-template-columns:1.2fr 1fr;gap:16px;margin-top:18px}.controls{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.controls input[type=text]{flex:1;min-width:180px}.controls input[type=number]{width:90px}.queue{padding:0;list-style:none}.queue li,.player{padding:11px 13px;background:#0d1426;border-radius:12px;margin:8px 0}.active{border:1px solid var(--accent)}#qr{background:white;padding:8px;border-radius:12px;width:144px;height:144px;display:grid;place-items:center}#qr img{max-width:128px}.winner{color:var(--green)}.wrong{color:var(--red)}.opt{display:flex;gap:8px;align-items:center;margin-top:8px}.opt input[type=text]{flex:1}input[type=radio]{padding:0;width:18px;height:18px;accent-color:#20c997}@media(max-width:700px){.grid{grid-template-columns:1fr}}
#podium{position:fixed;inset:0;z-index:50;background:radial-gradient(ellipse at top,#2a1f6b,#0b1020 70%);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:3vh 3vw;text-align:center}#podium[hidden]{display:none}
#podium h1{font-size:clamp(2.2rem,6vw,5.5rem);margin:0 0 2vh}.pbtns{position:fixed;top:16px;right:16px;display:flex;gap:8px}
.stage{display:flex;align-items:flex-end;justify-content:center;gap:2vw;width:100%;height:72vh}
.col{flex:1;max-width:30vw;display:flex;flex-direction:column;justify-content:flex-end;animation:rise .9s ease-out both}
.medal{font-size:clamp(3rem,9vw,8rem);line-height:1}.names{font-size:clamp(1.5rem,4.2vw,3.8rem);font-weight:800;word-break:break-word}.pts{font-size:clamp(1.2rem,2.8vw,2.4rem);color:#c4b8ff;margin:.5vh 0 1vh}
.bar{border-radius:18px 18px 0 0}.r1 .bar{height:30vh;background:linear-gradient(#ffd54a,#c99700)}.r2 .bar{height:21vh;background:linear-gradient(#e3e8f2,#8e99ad)}.r3 .bar{height:14vh;background:linear-gradient(#e5a46b,#9c5a22)}
.r3{animation-delay:.2s}.r2{animation-delay:1s}.r1{animation-delay:1.8s}
@keyframes rise{from{opacity:0;transform:translateY(60px)}to{opacity:1;transform:none}}
</style></head><body><main><header class="header"><div><div class="brand">⚡ Buzzer Quiz</div><h1>Host control room</h1><div id="summary" class="muted">Connecting…</div></div><div class="card" style="display:flex;gap:16px;align-items:center"><div id="qr"></div><div><strong>Scan to join</strong><p id="joinUrl" class="muted" style="margin:6px 0 0;word-break:break-all"></p></div></div></header>
<div class="grid">
<section class="card"><h2>1. Your questions</h2><div class="controls"><input id="questionInput" type="text" maxlength="200" placeholder="Type a question"><label>Points <input id="points" type="number" min="1" max="1000" value="10"></label></div><div class="opt"><input id="o0" type="text" maxlength="80" placeholder="Option A"><label><input type="radio" name="correct" value="0" checked> correct</label></div><div class="opt"><input id="o1" type="text" maxlength="80" placeholder="Option B"><label><input type="radio" name="correct" value="1"> correct</label></div><div class="opt"><input id="o2" type="text" maxlength="80" placeholder="Option C"><label><input type="radio" name="correct" value="2"> correct</label></div><div class="opt"><input id="o3" type="text" maxlength="80" placeholder="Option D"><label><input type="radio" name="correct" value="3"> correct</label></div><div class="controls" style="margin-top:12px"><button id="add" class="primary">Add question</button></div><p class="muted" style="margin:10px 0 0">Fill 2 to 4 options and tick the correct one. Leave all options empty for a buzzer question.</p><ol id="list" class="queue"></ol></section>
<section class="card"><h2>2. Run the game</h2><div class="controls"><button id="start" class="primary">Start question</button><button id="close">Close question</button></div><hr style="border-color:#2b3652;margin:22px 0"><h2 id="current">No one is answering</h2><div class="controls"><button id="correct" class="good">✓ Correct</button><button id="incorrect" class="bad">✕ Incorrect</button></div><p class="muted" style="margin:12px 0 0">Questions with options are answered on the phones and scored automatically. For buzzer questions: a correct answer ends the round, an incorrect one passes to the next person.</p><hr style="border-color:#2b3652;margin:22px 0"><div class="controls"><button id="finish" class="good">🏆 Finish game &amp; show winner</button><button id="winners">📺 Winners screen</button><button id="reset">New game (reset)</button><button id="removeAll" class="bad">Remove all participants</button></div></section>
<section class="card"><h2>Buzz queue</h2><ol id="queue" class="queue"><li class="muted">No buzzes yet</li></ol></section><section class="card"><h2>Leaderboard</h2><ol id="leaderboard" class="queue"><li class="muted">No players yet</li></ol></section><section class="card"><h2>Players <span id="playerCount" class="pill">0</span></h2><div id="players"></div></section></div></main>
<div id="podium" hidden><div class="pbtns"><button id="fs">⛶ Full screen</button><button id="pclose">✕ Close</button></div><h1>🏆 Top 3 Winners</h1><div id="stage" class="stage"></div></div>
<script>
const $=id=>document.getElementById(id),key=new URLSearchParams(location.search).get('key');
const joinUrl=(/^(localhost|[0-9.]+)$/.test(location.hostname))?__JOIN_URL__:location.origin+'/';$('joinUrl').textContent=joinUrl;if(window.QRCode)new QRCode($('qr'),{text:joinUrl,width:128,height:128});
let list=[],idx=0;try{list=JSON.parse(localStorage.quizList||'[]');idx=Number(localStorage.quizIdx||0)}catch{}
function save(){localStorage.quizList=JSON.stringify(list);localStorage.quizIdx=idx}
const PRESET=__PRESET__;if(localStorage.quizPreset!=='uet-v3'){list=PRESET.map(q=>({...q}));idx=0;localStorage.quizPreset='uet-v3';save()}
async function act(action,extra={}){const r=await fetch('/api/host',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key,action,...extra})}).catch(()=>null);if(!r||!r.ok){alert('Host action failed. Check your host link.');return false}poll();return true}
function empty(t){return Object.assign(document.createElement('li'),{textContent:t,className:'muted'})}
function drawList(){$('list').replaceChildren(...(list.length?list.map((q,i)=>{const li=document.createElement('li');li.textContent=q.text+' ('+q.points+' pts, '+(q.options?q.options.length+' options':'buzzer')+')';if(i<idx)li.style.opacity=.45;const x=document.createElement('button');x.textContent='✕';x.style.cssText='margin-left:8px;padding:2px 8px';x.onclick=()=>{list.splice(i,1);if(i<idx)idx--;save();drawList()};li.append(x);return li}):[empty('No questions yet. Add your first one above.')]));$('start').textContent=idx<list.length?'Start question '+(idx+1):'No more questions'}
$('add').onclick=()=>{const text=$('questionInput').value.trim();if(!text)return;
const sel=Number((document.querySelector('input[name=correct]:checked')||{}).value);const options=[];let correct=-1;
for(let i=0;i<4;i++){const v=$('o'+i).value.trim();if(!v)continue;if(i===sel)correct=options.length;options.push(v)}
if(options.length===1){alert('Add at least 2 options, or leave all options empty for a buzzer question.');return}
if(options.length&&correct<0){alert('The option marked correct is empty. Mark a filled option as correct.');return}
const q={text,points:Math.max(1,Math.min(1000,Number($('points').value)||10))};if(options.length){q.options=options;q.correct=correct}
list.push(q);$('questionInput').value='';for(let i=0;i<4;i++)$('o'+i).value='';save();drawList()};
$('questionInput').addEventListener('keydown',e=>{if(e.key==='Enter')$('add').click()});
$('start').onclick=async()=>{if(idx>=list.length){alert('Add a question first.');return}if(await act('open',list[idx])){idx++;save();drawList()}};
$('close').onclick=()=>act('close');$('correct').onclick=()=>act('correct');$('incorrect').onclick=()=>act('incorrect');
$('finish').onclick=async()=>{if(confirm('Finish the game and show the winners?')&&await act('finish')){dismissed=false;$('podium').hidden=false;try{await $('podium').requestFullscreen()}catch{}}};
$('winners').onclick=()=>{dismissed=false;lastPod='';poll()};
$('pclose').onclick=()=>{dismissed=true;$('podium').hidden=true;if(document.fullscreenElement)document.exitFullscreen()};
$('fs').onclick=()=>{try{$('podium').requestFullscreen()}catch{}};
$('removeAll').onclick=async()=>{if(confirm('Remove ALL participants? They will go back to the join screen.'))await act('removeAll')};
$('reset').onclick=async()=>{if(confirm('Reset all scores and start a new game?')&&await act('reset')){idx=0;save();drawList()}};
drawList();
function render(s){$('summary').textContent='Question '+s.question+' · '+s.phase+' · '+s.players.length+' player'+(s.players.length===1?'':'s')+' · ✅ '+s.players.filter(p=>p.ready).length+' ready';$('playerCount').textContent=s.players.length;
const current=s.phase==='answering'?s.buzzers[s.turn]:null;$('current').textContent=s.phase==='finished'?(s.podium.length?'🏆 '+s.podium.map(x=>['🥇','🥈','🥉'][x.rank-1]+' '+x.name+' ('+x.score+')').join('   '):'Game over'):s.mode==='choice'&&s.phase==='open'?'Answers in: '+s.answered+' / '+s.players.length+' · ⏱ '+Math.max(0,Math.ceil((s.deadline-s.now)/1000))+'s left':s.mode==='choice'&&s.phase==='done'?'Correct answer: '+(s.options[s.correct]||''):current?'Answering now: '+current.name:(s.text?'Question: '+s.text:'No one is answering');
$('correct').disabled=$('incorrect').disabled=s.phase!=='answering';$('close').disabled=s.phase!=='open';$('start').disabled=!(s.phase==='lobby'||s.phase==='done');$('finish').disabled=s.phase==='finished';
$('queue').replaceChildren(...(s.buzzers.length?s.buzzers.map((b,i)=>{const li=document.createElement('li');li.textContent='#'+(i+1)+' · '+b.name+(b.result==='correct'?' ✓':b.result==='incorrect'?' ✕':'');if(s.phase==='answering'&&i===s.turn)li.classList.add('active');return li}):[empty('No buzzes yet')]));
const sorted=[...s.players].sort((a,b)=>b.score-a.score);$('leaderboard').replaceChildren(...(sorted.length?sorted.slice(0,10).map(p=>{const li=document.createElement('li');li.textContent=p.name+' — '+p.score+' pts';return li}):[empty('No players yet')]));$('players').replaceChildren(...s.players.map(p=>{const d=document.createElement('div');d.className='player';d.textContent=(p.ready?'✅ ':'⏳ ')+p.name+' · '+p.score+' pts';const x=document.createElement('button');x.textContent='Remove';x.style.cssText='margin-left:10px;padding:3px 10px;font-size:.8rem';x.onclick=()=>{if(confirm('Remove '+p.name+'?'))act('kick',{pub:p.id})};d.append(x);return d}));showPodium(s)}
let dismissed=false,lastPod='';
function showPodium(s){const p=$('podium');if(s.phase!=='finished'){dismissed=false;p.hidden=true;lastPod='';return}
if(dismissed){p.hidden=true;return}p.hidden=false;
const sig=JSON.stringify(s.podium);if(sig===lastPod)return;lastPod=sig;const st=$('stage');
if(!s.podium.length){const d=document.createElement('div');d.className='names';d.textContent='No winners this time';st.replaceChildren(d);return}
const cols=[2,1,3].map(r=>({r,items:s.podium.filter(x=>x.rank===r)})).filter(c=>c.items.length);
st.replaceChildren(...cols.map(c=>{const d=document.createElement('div');d.className='col r'+c.r;
const m=document.createElement('div');m.className='medal';m.textContent=['🥇','🥈','🥉'][c.r-1];d.append(m);
c.items.forEach(x=>{const n=document.createElement('div');n.className='names';n.textContent=x.name;d.append(n)});
const pt=document.createElement('div');pt.className='pts';pt.textContent=c.items[0].score+' pts'+(c.items[0].tie?' · ⏱ '+(c.items[0].time/1000).toFixed(1)+'s':'');
const b=document.createElement('div');b.className='bar';d.append(pt,b);return d}))}
async function poll(){try{const r=await fetch('/state?key='+encodeURIComponent(key),{cache:'no-store'});render(await r.json())}catch{}}
poll();setInterval(poll,1000);
</script></body></html>`;

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'GET') {
      if (url.pathname === '/logo') {
        // 1) your own file next to server.js (uet-logo.png/.jpg/.svg/.webp) wins; 2) otherwise the logo from Wikipedia
        const types = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
        for (const ext of Object.keys(types)) {
          const f = path.join(__dirname, 'uet-logo' + ext);
          if (fs.existsSync(f)) { res.writeHead(200, { 'Content-Type': types[ext], 'Cache-Control': 'public, max-age=3600' }); return res.end(fs.readFileSync(f)); }
        }
        const w = await getWikiLogo();
        if (w) { res.writeHead(200, { 'Content-Type': w.type, 'Cache-Control': 'public, max-age=86400' }); return res.end(w.buf); }
        res.writeHead(404); return res.end();
      }
      if (url.pathname === '/') return page(res, PLAYER);
      if (url.pathname === '/host') {
        if (!keyOk(url.searchParams.get('key'))) { res.writeHead(403, { 'Content-Type': 'text/plain' }); return res.end('Forbidden — use the host URL printed in the server console.'); }
        return page(res, HOST.replace('__JOIN_URL__', () => JSON.stringify(joinUrl)).replace('__PRESET__', () => JSON.stringify(PRESET).replace(/</g, '\\u003c')));
      }
      if (url.pathname === '/state') return json(res, 200, snapshot(url.searchParams.get('id'), keyOk(url.searchParams.get('key'))));
      if (url.pathname === '/events') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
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
      if (body.auto && removed.has(id)) return json(res, 200, { ok: false, removed: true });
      removed.delete(id);
      const existing = players.get(id);
      if (!existing && players.size >= MAX_PLAYERS) return json(res, 400, { error: 'Game is full' });
      const p = existing || { pub: String(nextPub++), name, score: 0, time: 0, ready: false };
      p.name = name; players.set(id, p); scheduleState();
      return json(res, 200, { ok: true, pub: p.pub, session: sessionId });
    }
    if (url.pathname === '/api/ready') {
      const p = players.get(String(body.id || ''));
      if (p) { p.ready = true; scheduleState(); }
      return json(res, 200, { ok: !!p });
    }
    if (url.pathname === '/api/buzz') {
      const id = String(body.id || '');
      if (game.phase === 'open' && game.mode === 'buzz' && players.has(id) && !game.buzzers.includes(id)) { game.buzzers.push(id); buzzMs.push(Date.now() - openedAt); sendState(); }
      return json(res, 200, { ok: true });
    }
    if (url.pathname === '/api/answer') {
      const id = String(body.id || ''), c = Number(body.choice), p = players.get(id);
      if (game.phase === 'open' && game.mode === 'choice' && Date.now() <= game.deadline + 1000 && p && !picks.has(id) && Number.isInteger(c) && c >= 0 && c < game.options.length) {
        const ok = c === secret.correct;
        picks.set(id, { pick: c, ok });
        if (ok) { p.score += game.points; p.time = (p.time || 0) + Math.min(Date.now() - openedAt, QUESTION_SECONDS * 1000 + 1000); }
        scheduleState();
        return json(res, 200, { ok: true });
      }
      return json(res, 200, { ok: false });
    }
    if (url.pathname === '/api/host') {
      if (!keyOk(body.key)) return json(res, 403, { error: 'Forbidden' });
      const action = body.action;
      if (action === 'open' && game.phase !== 'finished' && game.phase !== 'open' && game.phase !== 'answering') {
        game.question++; game.text = String(body.text || '').trim().slice(0, 200);
        game.points = Math.max(1, Math.min(1000, Number(body.points) || 10));
        buzzMs.length = 0; game.buzzers = []; game.answers = []; game.turn = 0; game.phase = 'open'; startTimer();
        const opts = Array.isArray(body.options) ? body.options.map(o => String(o || '').trim().slice(0, 80)).filter(Boolean).slice(0, 6) : [];
        const c = Number(body.correct);
        picks = new Map();
        if (opts.length >= 2 && Number.isInteger(c) && c >= 0 && c < opts.length) { game.mode = 'choice'; game.options = opts; secret.correct = c; }
        else { game.mode = 'buzz'; game.options = []; secret.correct = -1; }
        rounds.push({ n: game.question, text: game.text, mode: game.mode, options: game.options, correct: secret.correct, points: game.points, picks, buzzers: game.buzzers, answers: game.answers });
      } else if (action === 'close' && game.phase === 'open') {
        closeRound();
      } else if ((action === 'correct' || action === 'incorrect') && game.phase === 'answering' && game.turn < game.buzzers.length) {
        const id = game.buzzers[game.turn]; game.answers[game.turn] = action;
        if (action === 'correct') {
          const p = players.get(id); if (p) { p.score += game.points; p.time = (p.time || 0) + (buzzMs[game.turn] || 0); }
          game.phase = 'done'; // correct answer ends the round
        } else {
          game.turn++; if (game.turn >= game.buzzers.length) game.phase = 'done';
        }
      } else if (action === 'finish' && game.phase !== 'finished') {
        // Top 3 places. Higher score wins; players with the same score are ranked by total time taken on their
        // correct answers (less time = better rank). Only an exact tie in both share a rank.
        const t = p => p.time || 0;
        const ranked = [...players.values()].filter(p => p.score > 0).sort((a, b) => b.score - a.score || t(a) - t(b));
        const better = (q, p) => q.score > p.score || (q.score === p.score && t(q) < t(p));
        game.podium = ranked.map(p => ({ name: p.name, score: p.score, time: t(p), tie: ranked.some(q => q !== p && q.score === p.score), rank: 1 + ranked.filter(q => better(q, p)).length })).filter(x => x.rank <= 3);
        game.winners = game.podium.filter(x => x.rank === 1).map(x => x.name);
        clearTimeout(roundTimer); game.deadline = 0; game.phase = 'finished';
      } else if (action === 'removeAll') {
        // Remove every participant (they return to the join screen); questions/game phase stay as they are
        for (const id of players.keys()) removed.add(id);
        players.clear(); picks = new Map(); buzzMs.length = 0;
        for (const r of rounds) r.picks = new Map();
        game.buzzers = []; game.answers = []; game.turn = 0;
      } else if (action === 'kick') {
        const target = [...players.entries()].find(([, p]) => p.pub === String(body.pub));
        if (!target) return json(res, 400, { error: 'Player not found' });
        removed.add(target[0]); players.delete(target[0]); picks.delete(target[0]);
        const bi = game.buzzers.indexOf(target[0]);
        if (bi >= 0) { game.buzzers.splice(bi, 1); game.answers.splice(bi, 1); buzzMs.splice(bi, 1); if (game.turn > bi) game.turn--; }
      } else if (action === 'reset') {
        clearTimeout(roundTimer); buzzMs.length = 0; for (const p of players.values()) { p.score = 0; p.time = 0; }
        Object.assign(game, { phase: 'lobby', question: 0, deadline: 0, text: '', mode: 'buzz', options: [], buzzers: [], answers: [], turn: 0, winners: [], podium: [] });
        picks = new Map(); rounds.length = 0; secret.correct = -1; sessionId = crypto.randomBytes(6).toString('hex');
      } else return json(res, 400, { error: 'Action is not valid in the current game phase' });
      sendState(); return json(res, 200, { ok: true });
    }
    return json(res, 404, { error: 'Not found' });
  } catch (err) {
    console.error(err);
    if (!res.headersSent) json(res, 500, { error: 'Server error' });
  }
});

getWikiLogo();
server.listen(PORT, '0.0.0.0', () => {
  console.log(`\nPlayers join: ${joinUrl}\nHost panel:   ${joinUrl}host?key=${HOST_KEY}\n`);
});
