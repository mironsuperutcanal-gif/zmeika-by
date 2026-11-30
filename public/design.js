(()=>{
 const $=id=>document.getElementById(id),reduced=matchMedia('(prefers-reduced-motion: reduce)');let particles=[];
 $('effects').checked=localStorage.getItem('snakeEffects')!=='off'&&!reduced.matches;
 $('effects').onchange=()=>{localStorage.setItem('snakeEffects',$('effects').checked?'on':'off');if(!$('effects').checked)particles=[]};
 window.SnakeVisual={spark(point,color){if(!$('effects').checked||reduced.matches)return;for(let i=0;i<10;i++){const a=Math.random()*Math.PI*2;particles.push({x:point.x*25+12.5,y:point.y*25+12.5,vx:Math.cos(a)*22,vy:Math.sin(a)*22,born:performance.now(),color})}particles=particles.slice(-80)},draw(ctx,now,enabled){particles=particles.filter(p=>now-p.born<450);if(!enabled)return;for(const p of particles){const age=(now-p.born)/450;ctx.globalAlpha=(1-age)*.8;ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x+p.vx*age,p.y+p.vy*age,2.3*(1-age)+.4,0,Math.PI*2);ctx.fill()}ctx.globalAlpha=1}};
 const presets={relax:{map:'small',rule:'zen',speed:'145',name:'Разминка'},classic:{map:'medium',rule:'classic',speed:'110',name:'Классика'},challenge:{map:'large',rule:'obstacles',speed:'75',name:'Вызов'}};
 for(const button of document.querySelectorAll('[data-preset]'))button.onclick=()=>{const p=presets[button.dataset.preset];if(room)return toast('Сначала выйди из сетевой комнаты');setMode('solo');$('mapSize').value=p.map;$('variant').value=p.rule;$('speed').value=p.speed;$('mapSize').dispatchEvent(new Event('change'));$('variant').dispatchEvent(new Event('change'));document.activeElement?.blur();createSolo();toast(p.name+' · новая попытка');};
 document.addEventListener('keydown',event=>{if(event.code!=='KeyR'||event.repeat||event.ctrlKey||event.altKey||event.metaKey||document.querySelector('dialog[open]')||/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)||$('arena').hidden||mode!=='solo'||game?.running&&!game.paused)return;event.preventDefault();createSolo()});
})();

