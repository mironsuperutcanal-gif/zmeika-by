const {test}=require('node:test'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm'),{WebSocket}=require('ws');
const maps={small:[16,12],medium:[24,18],large:[32,24],huge:[40,30]};
test('all solo sizes: spawn, food, obstacles, wrap and wall collisions',()=>{
 const source=fs.readFileSync(path.join(__dirname,'public/app.js'),'utf8');
 for(const[size,[width,height]]of Object.entries(maps)){
  const nodes={mapSize:{value:size},variant:{value:'obstacles'},speed:{value:'110'}};const board={width,height,label:size};
  const context=vm.createContext({game:null,MAP_SIZES:{[size]:board},$:id=>nodes[id]??(nodes[id]={}),Math,performance:{now:()=>100},timer:null,last:0,clearInterval:()=>{},setInterval:()=>1,sound:()=>{},tick:()=>{},endSolo:()=>{},overlay:()=>{}});
  const create=source.slice(source.indexOf('function createSolo()'),source.indexOf('\nfunction endSolo'));
  vm.runInContext(create+';createSolo()',context);
  assert.equal(context.game.board.width,width);for(const p of [...context.game.body,...context.game.food,...context.game.walls])assert(p.x>=0&&p.x<width&&p.y>=0&&p.y<height);
  assert(!context.game.food.some(f=>[...context.game.body,...context.game.walls].some(p=>p.x===f.x&&p.y===f.y)));
  vm.runInContext(source.slice(source.indexOf('function tick()'),source.indexOf('\nfunction pause()')),context);
  context.game.variant='zen';context.game.body=[{x:width-1,y:0},{x:width-2,y:0},{x:width-3,y:0}];context.game.food=[];context.game.walls=[];vm.runInContext('tick()',context);assert.equal(context.game.body[0].x,0);
  context.game.variant='classic';context.game.body=[{x:width-1,y:0},{x:width-2,y:0},{x:width-3,y:0}];let ended=false;context.endSolo=()=>{ended=true};vm.runInContext('tick()',context);assert(ended);
 }
});
test('each LAN map fits 8 non-overlapping snakes; joiners receive creator size',async()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'snake-maps-'));let child;const sockets=[];
 try{
  child=spawn(process.execPath,[path.join(__dirname,'server.js')],{env:{...process.env,PORT:'3198',DATA_DIR:temp},stdio:['ignore','pipe','pipe']});await new Promise((resolve,reject)=>{child.stdout.once('data',resolve);child.once('error',reject);setTimeout(()=>reject(Error('Server timeout')),5000).unref()});
  async function open(){const ws=new WebSocket('ws://127.0.0.1:3198');sockets.push(ws);ws.messages=[];ws.on('message',raw=>ws.messages.push(JSON.parse(raw)));await new Promise((r,j)=>{ws.once('open',r);ws.once('error',j)});return ws}
  async function until(ws,predicate){const end=Date.now()+3000;while(Date.now()<end){const i=ws.messages.findIndex(predicate);if(i>=0)return ws.messages.splice(i,1)[0];await new Promise(r=>setTimeout(r,10))}throw Error('State timeout')}
  for(const[size,[width,height]]of Object.entries(maps)){
   const group=[];const room='MAP-'+size.toUpperCase();
   for(let i=0;i<8;i++){const ws=await open();group.push(ws);ws.send(JSON.stringify({type:'join',room,mapSize:i?'huge':size}));await until(ws,m=>m.type==='joined')}
   const state=await until(group[0],m=>m.type==='state'&&m.players.length===8);assert.equal(state.board.key,size);assert.equal(state.board.width,width);assert.equal(state.board.height,height);
   const positions=new Set();for(const player of state.players)for(const p of player.body){assert(p.x>=0&&p.x<width&&p.y>=0&&p.y<height);const key=p.x+','+p.y;assert(!positions.has(key));positions.add(key)}
   group[0].send(JSON.stringify({type:'start'}));const active=await until(group[7],m=>m.type==='state'&&m.active);assert.equal(active.board.key,size);for(const f of active.food){assert(f.x>=0&&f.x<width&&f.y>=0&&f.y<height);assert(!positions.has(f.x+','+f.y))}
   group.forEach(ws=>ws.terminate());
  }
 }finally{sockets.forEach(ws=>ws.terminate());if(child){child.kill();await new Promise(r=>child.once('exit',r))}fs.rmSync(temp,{recursive:true,force:true})}
});

