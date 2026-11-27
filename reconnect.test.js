const {test}=require('node:test'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{WebSocket}=require('ws');
test('online turns keep their order; disconnect pauses and resumes same snake; late guests wait',async()=>{
 const data=fs.mkdtempSync(path.join(os.tmpdir(),'snake-reconnect-')),sockets=[];
 const child=spawn(process.execPath,[path.join(__dirname,'server.js')],{env:{...process.env,PORT:'3199',DATA_DIR:data},stdio:['ignore','pipe','pipe']});
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 async function until(w,p){const end=Date.now()+6000;while(Date.now()<end){const i=w.messages.findIndex(p);if(i>=0)return w.messages.splice(i,1)[0];await wait(10)}throw Error('Message timeout')}
 async function open(){const w=new WebSocket('ws://127.0.0.1:3199');sockets.push(w);w.messages=[];w.on('message',r=>w.messages.push(JSON.parse(r)));await new Promise((r,j)=>{w.once('open',r);w.once('error',j)});return w}
 const send=(w,m)=>w.send(JSON.stringify(m));
 try{
  await new Promise((r,j)=>{child.stdout.once('data',r);child.once('error',j);setTimeout(()=>j(Error('Server timeout')),5000).unref()});
  const a=await open(),b=await open();send(a,{type:'join',room:'RECONNECT'});const joined=await until(a,m=>m.type==='joined');send(b,{type:'join',room:'RECONNECT'});await until(b,m=>m.type==='joined');
  send(a,{type:'ping',at:123});assert.equal((await until(a,m=>m.type==='pong')).at,123);
  send(a,{type:'start'});const start=await until(a,m=>m.type==='state'&&m.countdown>0);assert.equal(start.tick,0);
  // Two turns delivered in one network burst must occupy two successive ticks.
  send(a,{type:'dir',x:0,y:-1});send(a,{type:'dir',x:-1,y:0});
  const one=await until(b,m=>m.type==='state'&&m.tick===1),two=await until(b,m=>m.type==='state'&&m.tick===2);
  const first=one.players.find(p=>p.id===joined.id),second=two.players.find(p=>p.id===joined.id);assert.equal(first.body[0].x,7);assert.equal(first.body[0].y,4);assert.equal(second.body[0].x,6);assert.equal(second.body[0].y,4);
  a.terminate();const frozen=await until(b,m=>m.type==='state'&&m.reconnecting);const tick=frozen.tick;await wait(250);const again=await until(b,m=>m.type==='state'&&m.reconnecting);assert.equal(again.tick,tick);
  const resumed=await open();send(resumed,{type:'resume',ticket:joined.ticket});const rejoined=await until(resumed,m=>m.type==='joined');assert.equal(rejoined.id,joined.id);assert.equal(rejoined.resumed,true);
  const restored=await until(resumed,m=>m.type==='state'&&!m.reconnecting);assert.equal(restored.tick,tick);assert.equal(restored.players.length,2);assert(restored.countdown>0);
  const moving=await until(b,m=>m.type==='state'&&m.tick>tick);assert.equal(moving.players.filter(p=>p.id===joined.id).length,1);
  const c=await open();send(c,{type:'join',room:'RECONNECT'});const late=await until(c,m=>m.type==='joined');const lateState=await until(c,m=>m.type==='state');assert.equal(lateState.players.find(p=>p.id===late.id).alive,false);
  send(resumed,{type:'leave'});const after=await until(b,m=>m.type==='state'&&m.players.length===2);assert(!after.reconnecting);
  const rejected=await open();send(rejected,{type:'resume',ticket:'invalid'});await until(rejected,m=>m.type==='resumeFailed');
 }finally{sockets.forEach(w=>w.terminate());child.kill();await new Promise(r=>child.once('exit',r));fs.rmSync(data,{recursive:true,force:true})}
});
