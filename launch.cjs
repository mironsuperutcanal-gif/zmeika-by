const {spawn}=require('node:child_process');
const port=Number(process.env.PORT)||3000;
if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid PORT');
const url=`http://localhost:${port}`;
function open(){console.log(`Open game: ${url}\nKeep this window open while playing.`);if(process.platform==='win32')spawn('powershell.exe',['-NoProfile','-Command',`Start-Process '${url}'`],{windowsHide:true,stdio:'ignore'}).on('error',()=>{});}
(async()=>{
 try{const r=await fetch(url+'/api/health',{signal:AbortSignal.timeout(1000)});if(r.ok&&(await r.json()).app==='neon-snake'){open();console.log('Server is already running.');return}}catch{}
 const child=spawn(process.execPath,[require('node:path').join(__dirname,'server.js')],{stdio:['inherit','pipe','inherit'],env:{...process.env,PORT:String(port)}});
 let opened=false;child.stdout.on('data',d=>{process.stdout.write(d);if(!opened&&d.toString().includes('NEON SNAKE:')){opened=true;open()}});
 child.on('error',e=>{console.error(e.message);process.exitCode=1});child.on('exit',code=>{process.exitCode=code||0});
 process.on('SIGINT',()=>child.kill());process.on('SIGTERM',()=>child.kill());
})();
