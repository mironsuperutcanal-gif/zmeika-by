const {test}=require('node:test'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{WebSocket}=require('ws');
test('accounts, persistence, purchases, LAN room, chat and authoritative movement',async()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'snake-test-'));fs.copyFileSync(path.join(__dirname,'server.js'),path.join(temp,'server.cjs'));
 // Resolve the installed dependency without copying real player data.
 let child=spawn(process.execPath,[path.join(temp,'server.cjs')],{env:{...process.env,PORT:'3197',PUBLIC_ORIGINS:'https://player.github.io',NODE_PATH:path.join(__dirname,'node_modules')},stdio:['ignore','pipe','pipe']});
 let a,b;try{
 await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('Server timeout')),5000);child.stdout.once('data',()=>{clearTimeout(t);resolve()});child.once('error',reject)});
 const request=async(url,body,token)=>{const r=await fetch('http://localhost:3197/api/'+url,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(token||'')},body:body?JSON.stringify(body):undefined});return {status:r.status,body:await r.json()}};
 const preflight=await fetch('http://localhost:3197/api/skin',{method:'OPTIONS',headers:{Origin:'https://player.github.io','Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'authorization,content-type'}});assert.equal(preflight.status,204);assert.equal(preflight.headers.get('access-control-allow-origin'),'https://player.github.io');
 assert.equal((await fetch('http://localhost:3197/api/me',{headers:{Origin:'https://other.example'}})).status,403);
 assert.equal((await request('register',{name:'xy',password:'123'})).status,400);
 const reg=await request('register',{name:'TestPlayer',password:'testPassword123'});assert.equal(reg.status,200);const token=reg.body.token;
 assert.equal((await request('register',{name:'TestPlayer',password:'testPassword123'})).status,409);
 assert.equal((await request('login',{name:'TestPlayer',password:'wrongpassword'})).status,401);
 assert.equal((await request('login',{name:'TestPlayer',password:'testPassword123'})).status,200);
 assert.equal((await request('skin',{skin:'gold'},token)).status,400);assert.equal((await request('me',null,token)).body.coins,0);
 const stored=JSON.parse(fs.readFileSync(path.join(temp,'data/users.json')));assert(!JSON.stringify(stored).includes('testPassword123'));assert.equal(stored.testplayer.hash.length,128);
 child.kill();await new Promise(r=>child.once('exit',r));
 child=spawn(process.execPath,[path.join(temp,'server.cjs')],{env:{...process.env,PORT:'3197',PUBLIC_ORIGINS:'https://player.github.io',NODE_PATH:path.join(__dirname,'node_modules')},stdio:['ignore','pipe','pipe']});
 await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('Restart timeout')),5000);child.stdout.once('data',()=>{clearTimeout(t);resolve()});child.once('error',reject)});
 assert.equal((await request('me',null,token)).body.name,'TestPlayer');
 assert.equal((await request('skin',{skin:'mint'},token)).status,200);
 assert.equal((await request('skin',{skin:'cyan'},token)).status,400);
 assert.equal((await request('skin',{skin:'mint'},'expired-token')).status,401);
 const open=()=>new Promise(resolve=>{const w=new WebSocket('ws://localhost:3197');w.messages=[];w.on('message',raw=>w.messages.push(JSON.parse(raw)));w.on('open',()=>resolve(w))});
 const until=async(w,predicate)=>{const deadline=Date.now()+3000;while(Date.now()<deadline){const i=w.messages.findIndex(predicate);if(i>=0)return w.messages.splice(i,1)[0];await new Promise(r=>setTimeout(r,20))}throw Error('WebSocket message timeout')};
 a=await open();b=await open();
 a.send(JSON.stringify({type:'join',room:'MISSING',joinOnly:true}));assert.match((await until(a,m=>m.type==='error')).message,/Комната уже закрыта/);
 a.send(JSON.stringify({type:'join',room:'UNLISTED',public:false}));await until(a,m=>m.type==='joined');const privateList=await until(b,m=>m.type==='rooms'&&m.rooms.every(r=>r.id!=='UNLISTED'));assert(!privateList.rooms.some(r=>r.id==='UNLISTED'));
 a.send(JSON.stringify({type:'join',room:'TEST',token}));const joined=await until(a,m=>m.type==='joined');b.send(JSON.stringify({type:'join',room:'TEST'}));await until(b,m=>m.type==='joined');await until(a,m=>m.type==='state'&&m.players.length===2);
 b.send(JSON.stringify({type:'chat',text:'<script>test</script>'}));assert.equal((await until(a,m=>m.type==='chat')).text,'<script>test</script>');
 b.send(JSON.stringify({type:'start'}));await new Promise(r=>setTimeout(r,150));assert(!a.messages.some(m=>m.type==='state'&&m.active));
 a.send(JSON.stringify({type:'start'}));const active=await until(a,m=>m.type==='state'&&m.active&&m.tick>0);assert.equal(active.players.find(p=>p.id===joined.id).body[0].x,8);
 a.send(JSON.stringify({type:'dir',x:-1,y:0}));const next=await until(a,m=>m.type==='state'&&m.tick>=2);assert(next.players.find(p=>p.id===joined.id).body[0].x>=9);
 assert.equal((await request('logout',{},token)).status,200);assert.equal((await request('me',null,token)).status,401);
 }finally{a?.terminate();b?.terminate();child.kill();await new Promise(r=>child.once('exit',r));fs.rmSync(temp,{recursive:true,force:true})}
});
