const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'server.js'),'utf8');
function fixture(limit=0){
 let now=1000,step;const messages=[];
 const player=(id,x,y)=>({id,name:id,alive:true,body:[{x,y},{x:x-1,y},{x:x-2,y}],dir:{x:1,y:0},queue:[],score:0,survivalTick:0,user:{games:0,best:0,coins:0}});
 const host=player('host',39,4),guest=player('guest',10,20),players=new Map([['host',host],['guest',guest]]);
 const room={active:true,id:'TEST',board:{width:40,height:30},mapSize:'huge',players,roster:new Map(players),tick:0,elapsedMs:0,lastStepAt:now,countdownUntil:0,timeLimit:limit,food:[]};
 const context=vm.createContext({rooms:new Map([['TEST',room]]),Date:{now:()=>now},Math,save:()=>{},safe:u=>u,send:()=>{},broadcast:(r,m)=>messages.push(m),list:()=>{},state:r=>({type:'state',active:r.active,results:r.results}),food:()=>null,setInterval:fn=>{step=fn}});
 vm.runInContext(source.slice(source.indexOf('function finish('),source.indexOf('\nfunction leave')),context);
 const start=source.indexOf('setInterval(()=>{for(const r of rooms.values())');vm.runInContext(source.slice(start,source.indexOf('}},110);',start)+8),context);
 return {room,host,guest,messages,context,advance(ms){now+=ms;step()}};
}
test('host death and one remaining player do not end round; all dead creates final standings once',()=>{
 const f=fixture();f.advance(110);assert.equal(f.host.alive,false);assert.equal(f.guest.alive,true);assert.equal(f.room.active,true);assert.equal(f.room.results,undefined);
 f.guest.score=30;f.guest.body=[{x:39,y:20},{x:38,y:20},{x:37,y:20}];f.advance(110);assert.equal(f.room.active,false);assert.equal(f.room.results[0].id,'guest');assert.equal(f.room.results[0].score,30);assert.equal(f.room.results[1].id,'host');assert.equal(f.guest.user.coins,3);assert.equal(f.guest.user.games,1);
 vm.runInContext("finish(rooms.get('TEST'))",f.context);assert.equal(f.guest.user.games,1);assert.equal(f.messages.filter(m=>m.type==='finished').length,1);
});
test('optional timer ends round with living players; snapshots retain results',()=>{
 const f=fixture(30);f.host.body=[{x:8,y:4},{x:7,y:4},{x:6,y:4}];f.host.score=10;f.guest.score=50;f.advance(30001);assert.equal(f.room.active,false);assert.equal(f.room.endReason,'timer');assert(f.room.results.every(p=>p.alive));assert.equal(f.room.results[0].id,'guest');assert.equal(f.room.results.length,2);
});
test('timer excludes countdown and connection recovery; departed participants stay in results',()=>{
 const f=fixture(30);f.room.countdownUntil=9000;f.advance(1000);assert.equal(f.room.elapsedMs,0);f.guest.disconnected=true;f.advance(20000);assert.equal(f.room.elapsedMs,0);f.guest.disconnected=false;f.room.players.delete('host');f.advance(30001);assert.equal(f.room.endReason,'timer');assert.equal(f.room.results.find(p=>p.id==='host').left,true);assert.equal(f.room.results.length,2);
});

