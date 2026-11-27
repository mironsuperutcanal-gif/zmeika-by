const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),os=require('node:os');
const {WebSocketServer,WebSocket}=require('ws');
const ROOT=path.join(__dirname,'public'),DATA=process.env.DATA_DIR||path.join(__dirname,'data');fs.mkdirSync(DATA,{recursive:true});
let users={};try{users=JSON.parse(fs.readFileSync(path.join(DATA,'users.json')))}catch(e){if(e.code!=='ENOENT')throw e}
const sessions=new Map(),rooms=new Map(),attempts=new Map();
const SESSION_FILE=path.join(DATA,'sessions.json');
try{for(const [t,v] of JSON.parse(fs.readFileSync(SESSION_FILE,'utf8')))if(v.expires>Date.now()&&Object.hasOwn(users,v.key))sessions.set(t,v)}catch(e){if(e.code!=='ENOENT')throw e}
function saveSessions(){const temp=path.join(DATA,'sessions.tmp');fs.writeFileSync(temp,JSON.stringify([...sessions]),{mode:0o600});fs.renameSync(temp,SESSION_FILE)}
function save(){const p=path.join(DATA,'users.tmp');fs.writeFileSync(p,JSON.stringify(users));fs.renameSync(p,path.join(DATA,'users.json'))}
const safe=u=>({name:u.name,coins:u.coins,best:u.best,games:u.games,owned:u.owned,skin:u.skin});
function json(res,status,value){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(value))}
function auth(req){const s=sessions.get((req.headers.authorization||'').replace('Bearer ',''));return s&&s.expires>Date.now()?users[s.key]:null}
const MAP_SIZES={small:{width:16,height:12,label:'Маленькая'},medium:{width:24,height:18,label:'Средняя'},large:{width:32,height:24,label:'Большая'},huge:{width:40,height:30,label:'Огромная'}};
const prices={mint:0,cyan:80,rose:120,gold:200,lavender:150,fire:250};
const allowedOrigins=new Set((process.env.PUBLIC_ORIGINS||'https://mironsuperutcanal-gif.github.io').split(',').map(x=>x.trim()).filter(Boolean));
const server=http.createServer(async(req,res)=>{try{
 const origin=req.headers.origin;
 if(origin){const same=origin==='http://'+req.headers.host||origin==='https://'+req.headers.host;if(!same&&!allowedOrigins.has(origin))return json(res,403,{error:'Этот адрес сайта не разрешён сервером'});res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin');res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type');res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS');}
 if(req.method==='OPTIONS'){res.writeHead(204);return res.end()}
 if(req.url.startsWith('/api/')){
 if(req.method==='GET'&&req.url==='/api/health')return json(res,200,{app:'neon-snake',ok:true});
 if(req.method==='GET'&&req.url==='/api/leaderboard')return json(res,200,Object.values(users).sort((a,b)=>b.best-a.best).slice(0,20).map(safe));
 if(req.method==='GET'&&req.url==='/api/network')return json(res,200,{urls:Object.values(os.networkInterfaces()).flat().filter(n=>n.family==='IPv4'&&!n.internal).map(n=>`http://${n.address}:${PORT}`)});
 let body='';for await(const chunk of req){body+=chunk;if(body.length>4096)return json(res,413,{error:'Слишком большой запрос'})}let b={};try{b=JSON.parse(body||'{}')}catch{return json(res,400,{error:'Некорректный JSON'})}
 if(['/api/register','/api/login'].includes(req.url)&&req.method==='POST'){
 const ip=req.socket.remoteAddress;let a=attempts.get(ip);if(!a||a.until<Date.now()){a={count:0,until:Date.now()+60000};attempts.set(ip,a)}if(++a.count>15)return json(res,429,{error:'Слишком много попыток. Подождите минуту.'});
 const name=String(b.name||'').trim(),key=name.toLowerCase(),password=String(b.password||'');if(!/^[\p{L}\p{N}_-]{3,20}$/u.test(name)||password.length<8||password.length>128)return json(res,400,{error:'Ник: 3–20 букв, цифр, _ или -. Пароль: 8–128 символов.'});
 let u=Object.hasOwn(users,key)?users[key]:null;if(req.url==='/api/register'){if(u)return json(res,409,{error:'Этот ник уже занят'});const salt=crypto.randomBytes(16).toString('hex');u=users[key]={name,salt,hash:crypto.scryptSync(password,salt,64).toString('hex'),coins:0,best:0,games:0,owned:['mint'],skin:'mint'};save()}else if(!u||!crypto.timingSafeEqual(Buffer.from(u.hash,'hex'),crypto.scryptSync(password,u.salt,64)))return json(res,401,{error:'Неверный ник или пароль'});
 const token=crypto.randomBytes(32).toString('hex');sessions.set(token,{key,expires:Date.now()+86400000});saveSessions();return json(res,200,{token,user:safe(u)})}
 const u=auth(req);if(!u)return json(res,401,{error:'Войдите в аккаунт'});
 if(req.url==='/api/me')return json(res,200,safe(u));
 if(req.url==='/api/skin'&&req.method==='POST'){if(typeof b.skin!=='string'||!Object.hasOwn(prices,b.skin))return json(res,400,{error:'Нет такого скина'});if(!u.owned.includes(b.skin)){if(u.coins<prices[b.skin])return json(res,400,{error:'Недостаточно монет. Зарабатывайте их в сетевых матчах.'});u.coins-=prices[b.skin];u.owned.push(b.skin)}u.skin=b.skin;save();return json(res,200,safe(u))}
 if(req.url==='/api/logout'){for(const[t,s]of sessions)if(users[s.key]===u)sessions.delete(t);saveSessions();return json(res,200,{ok:true})}return json(res,404,{error:'Не найдено'});
 }
 if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end()}
 const file=path.resolve(ROOT,'.'+decodeURIComponent(req.url.split('?')[0]==='/'?'/index.html':req.url.split('?')[0]));if(!file.startsWith(ROOT+path.sep)){res.writeHead(403);return res.end()}
 fs.readFile(file,(e,data)=>{if(e){res.writeHead(404);return res.end('Not found')}res.writeHead(200,{'Content-Type':({'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript'})[path.extname(file)]||'application/octet-stream','X-Content-Type-Options':'nosniff','Cache-Control':'no-store'});res.end(req.method==='HEAD'?undefined:data)});
 }catch(e){console.error(e);if(!res.headersSent)json(res,500,{error:'Ошибка сервера'})}});
const wss=new WebSocketServer({server,maxPayload:4096});
// Ping frames keep internet connections alive and remove disconnected players.
const heartbeat=setInterval(()=>{for(const ws of wss.clients){if(ws.isAlive===false){ws.terminate();continue}ws.isAlive=false;ws.ping()}},30000);heartbeat.unref();wss.on('close',()=>clearInterval(heartbeat));
function send(ws,msg){if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify(msg))}
function broadcast(r,msg){for(const p of r.players.values())send(p.ws,msg)}
function list(){const data=[...rooms.values()].filter(r=>r.public).map(r=>({id:r.id,count:r.players.size,active:r.active,mapSize:r.mapSize}));for(const ws of wss.clients)send(ws,{type:'rooms',rooms:data})}
function food(r){for(let i=0;i<2000;i++){const f={x:Math.floor(Math.random()*r.board.width),y:Math.floor(Math.random()*r.board.height)};if(![...r.players.values()].some(p=>p.body.some(s=>s.x===f.x&&s.y===f.y))&&!r.food.some(s=>s.x===f.x&&s.y===f.y))return f}return null}
function spawn(r,p){const index=[...r.players.keys()].indexOf(p.id),x=Math.floor(r.board.width*.175)+(index%4)*Math.floor(r.board.width*.2),y=Math.floor(r.board.height/6)+Math.floor(index/4)*Math.floor(r.board.height*.55);p.body=[{x,y},{x:x-1,y},{x:x-2,y}];p.dir={x:1,y:0};p.next=p.dir;p.alive=true;p.score=0}
function state(r){return {type:'state',board:{key:r.mapSize,...r.board},active:r.active,tick:r.tick,food:r.food,players:[...r.players.values()].map(({id,name,body,alive,score,skin})=>({id,name,body,alive,score,skin}))}}
function finish(r){r.active=false;for(const p of r.players.values()){if(p.user){p.user.games++;p.user.best=Math.max(p.user.best,p.score);p.user.coins+=Math.floor(p.score/10);send(p.ws,{type:'profile',user:safe(p.user)})}}save();broadcast(r,{type:'finished'});list()}
function leave(ws){const r=rooms.get(ws.room);if(!r)return;r.players.delete(ws.pid);if(!r.players.size)rooms.delete(r.id);else{if(r.active&&![...r.players.values()].some(p=>p.alive))finish(r);broadcast(r,state(r))}ws.room=null;list()}
wss.on('connection',(ws,req)=>{ws.isAlive=true;ws.on('pong',()=>{ws.isAlive=true});ws.pid=crypto.randomUUID();ws.lastChat=0;ws.rate={at:Date.now(),n:0};list();ws.on('message',raw=>{try{if(Date.now()-ws.rate.at>1000)ws.rate={at:Date.now(),n:0};if(++ws.rate.n>35)return;const m=JSON.parse(raw);if(m.type==='join'){if(m.token){const login=sessions.get(m.token);if(!login||login.expires<=Date.now())return send(ws,{type:'sessionExpired',message:'Сессия завершена. Войдите в аккаунт снова.'})}
 const id=String(m.room||'').trim().toUpperCase();if(!/^[A-Z0-9-]{3,18}$/.test(id))return send(ws,{type:'error',message:'Код комнаты: 3–18 латинских букв или цифр'});
 let r=rooms.get(id);if(!r&&m.joinOnly)return send(ws,{type:'error',message:'Комната уже закрыта. Выберите открытую комнату или создайте свою.'});if(r&&(r.active||r.players.size>=8))return send(ws,{type:'error',message:'Комната занята: дождитесь конца матча или создайте другую'});if(ws.room===id)return send(ws,{type:"error",message:"Вы уже в этой комнате"});leave(ws);r=rooms.get(id);if(!r){const mapSize=typeof m.mapSize==='string'&&Object.hasOwn(MAP_SIZES,m.mapSize)?m.mapSize:'huge';r={id,mapSize,board:MAP_SIZES[mapSize],public:m.public!==false,players:new Map(),food:[],active:false,tick:0};rooms.set(id,r)}const session=sessions.get(m.token),u=session&&session.expires>Date.now()?users[session.key]:null;
 if(u&&[...r.players.values()].some(p=>p.user===u))return send(ws,{type:'error',message:'Аккаунт уже в этой комнате'});
 const p={ws,id:ws.pid,user:u,name:u?u.name:'Гость '+ws.pid.slice(0,4),skin:u?u.skin:'cyan',body:[],alive:false,score:0};r.players.set(p.id,p);ws.room=id;spawn(r,p);send(ws,{type:'joined',id:p.id,room:id});broadcast(r,state(r));list();
 }else{const r=rooms.get(ws.room),p=r?.players.get(ws.pid);if(!p)return;if(m.type==='leave')return leave(ws);
 if(m.type==='start'&&!r.active&&r.players.keys().next().value===p.id){r.food=[];r.tick=0;for(const q of r.players.values())spawn(r,q);for(let i=0;i<8;i++){const f=food(r);if(f)r.food.push(f)}r.active=true;list();broadcast(r,state(r))}
 if(m.type==='dir'&&r.active&&p.alive&&Math.abs(m.x)+Math.abs(m.y)===1&&Number.isInteger(m.x)&&Number.isInteger(m.y)&&!(m.x===-p.dir.x&&m.y===-p.dir.y))p.next={x:m.x,y:m.y};
 if(m.type==='chat'&&Date.now()-ws.lastChat>800){const text=String(m.text||'').trim().slice(0,240);if(text){ws.lastChat=Date.now();broadcast(r,{type:'chat',name:p.name,text})}}
 }}catch{send(ws,{type:'error',message:'Некорректная команда'})}});ws.on('close',()=>leave(ws));ws.on('error',()=>leave(ws))});
setInterval(()=>{for(const r of rooms.values()){if(!r.active)continue;r.tick++;const moves=new Map();for(const p of r.players.values())if(p.alive){p.dir=p.next;moves.set(p.id,{x:p.body[0].x+p.dir.x,y:p.body[0].y+p.dir.y})}
 const dead=new Set();for(const p of r.players.values()){if(!p.alive)continue;const h=moves.get(p.id);if(h.x<0||h.y<0||h.x>=r.board.width||h.y>=r.board.height)dead.add(p.id);for(const q of r.players.values()){if(!q.alive)continue;const n=moves.get(q.id);const grow=r.food.some(f=>f.x===n.x&&f.y===n.y);if(q.body.slice(0,grow?undefined:-1).some(s=>s.x===h.x&&s.y===h.y))dead.add(p.id);if(q.id!==p.id&&n.x===h.x&&n.y===h.y)dead.add(p.id)}}
 for(const p of r.players.values()){if(!p.alive)continue;if(dead.has(p.id)){p.alive=false;continue}const h=moves.get(p.id);p.body.unshift(h);const i=r.food.findIndex(f=>f.x===h.x&&f.y===h.y);if(i>=0){p.score+=10;r.food.splice(i,1);const f=food(r);if(f)r.food.push(f)}else p.body.pop()}
 if(![...r.players.values()].some(p=>p.alive)||r.tick>=1800)finish(r);broadcast(r,state(r));}},110);
setInterval(()=>{const now=Date.now();for(const[t,s]of sessions)if(s.expires<now)sessions.delete(t);for(const[k,a]of attempts)if(a.until<now)attempts.delete(k)},60000).unref();
server.on('error',e=>{console.error(e.code==='EADDRINUSE'?'Port is occupied. Close the other server or choose another PORT.':e.message);process.exit(1)});
const PORT=Number(process.env.PORT)||3000;server.listen(PORT,'0.0.0.0',()=>console.log(`NEON SNAKE: http://localhost:${PORT}`));
