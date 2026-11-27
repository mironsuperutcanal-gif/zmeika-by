const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const port=Number(process.env.PORT)||3000;
if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid PORT');
let server,tunnel;const url=`http://127.0.0.1:${port}`;
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function healthy(){try{const r=await fetch(url+'/api/health',{signal:AbortSignal.timeout(1000)});return r.ok&&(await r.json()).app==='neon-snake'}catch{return false}}
function stop(){tunnel?.kill();server?.kill()}
process.on('SIGINT',()=>{stop();process.exit()});process.on('SIGTERM',()=>{stop();process.exit()});process.on('exit',stop);
(async()=>{
 if(process.platform!=='win32'||process.arch!=='x64')throw Error('This launcher supports Windows x64. Other systems: install cloudflared and run cloudflared tunnel --url '+url);
 if(!await healthy()){
  server=spawn(process.execPath,[path.join(__dirname,'server.js')],{env:{...process.env,PORT:String(port)},stdio:['ignore','inherit','inherit']});
  server.on('error',e=>{console.error(e.message);stop();process.exit(1)});
  let ready=false;for(let i=0;i<30;i++){if(await healthy()){ready=true;break}await pause(300)}if(!ready)throw Error('Game server did not start. Check whether PORT is occupied.');
 }
 const dir=path.join(__dirname,'tools'),binary=path.join(dir,'cloudflared.exe');fs.mkdirSync(dir,{recursive:true});
 if(!fs.existsSync(binary)){
  console.log('Downloading official Cloudflare connector (first launch only)...');
  const r=await fetch('https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe',{signal:AbortSignal.timeout(180000)});
  if(!r.ok)throw Error('Download failed: '+r.status);const temp=binary+'.tmp';
  const {Readable}=require('node:stream'),{pipeline}=require('node:stream/promises');await pipeline(Readable.fromWeb(r.body),fs.createWriteStream(temp));fs.renameSync(temp,binary);
 }
 console.log('Starting internet access. Keep this window and the game server running.');
 tunnel=spawn(binary,['tunnel','--url',url,'--no-autoupdate','--protocol','http2'],{windowsHide:true,stdio:['ignore','pipe','pipe']});
 let link='';function output(data){const text=data.toString();process.stdout.write(text);const found=text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);if(found&&!link){link=found[0];const gameLink='https://mironsuperutcanal-gif.github.io/zmeika-by/?server='+encodeURIComponent(link);console.log('\nSEND THIS ADDRESS TO FRIENDS: '+gameLink+'\nIn the game, join the same room or share an invitation.\nThe address changes next time. Ctrl+C stops internet access.\n');fs.writeFileSync(path.join(__dirname,'ONLINE-URL.txt'),gameLink+'\nTemporary link. Works only while the tunnel and server are running.\n');spawn('powershell.exe',['-NoProfile','-Command',`Start-Process '${gameLink}'`],{windowsHide:true,stdio:'ignore'}).on('error',()=>{})}}
 tunnel.stdout.on('data',output);tunnel.stderr.on('data',output);tunnel.on('error',e=>{console.error(e.message);stop();process.exitCode=1});tunnel.on('exit',code=>{console.log('Internet access stopped.');server?.kill();process.exitCode=code||0});
})().catch(e=>{console.error(e.message);stop();process.exitCode=1});
