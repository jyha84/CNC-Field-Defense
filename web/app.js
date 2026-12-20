// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
const $=id=>document.getElementById(id),{Game,TYPES,ENEMIES}=FieldDefense;
function newSeed(){return crypto.getRandomValues(new Uint32Array(1))[0]}
const themes=TERRAIN.themes;
let terrain=themes.jungle;
const game=new Game(Battlefields.create(newSeed(),terrain)),catalog=Object.fromEntries(ASSETS.units.map(u=>[u.id,u])),images=new Map();
let selectedId=null,buildMode=null,productionTab='units',hover=null,grid=false,sound=false,audioCtx=null,combatAudio=null,lastTime=0,lastUI=0,modalPaused=false,lastFocus=null,endedDismissed=false;
const canvas=$('field'),ctx=canvas.getContext('2d'),radar=$('radar').getContext('2d');
let gridMap,gridTowerCount=-1;
const legalCells=[];
function drawGrid(){
 if(gridMap!==game.map||game.towers.length!==gridTowerCount){
  gridMap=game.map;gridTowerCount=game.towers.length;legalCells.length=0;
  for(let y=84;y<=420;y+=24)for(let x=36;x<=732;x+=24){
   if(!game.validSpot(x,y))legalCells.push({x,y})
  }
 }
 ctx.fillStyle='#ddffacbe';
 for(const {x,y} of legalCells)ctx.fillRect(x-1.4,y-1.4,2.8,2.8)
}
const terrainCanvas=document.createElement('canvas');terrainCanvas.width=768;terrainCanvas.height=480;
// Static passes use the map seed. Never advance simulation randomness during paint.
function groundDetail(c,map){
 const rng=Battlefields.random(map.seed^0x4d31),snow=map.theme==='winter';
 const disk=(x,y,r,color)=>{
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
  c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
 };
 c.save();
 c.fillStyle=snow?'#9eaebb50':'#76893430';c.fillRect(0,0,768,480);
 for(let i=0;i<148;i++){
  const x=rng()*768,y=rng()*480;
  disk(x,y,18+rng()*90,rng()<.48?'#081b1a6e':snow?'#e0f1fb8e':'#a0ae4c70');
 }
 for(let i=0;i<9800;i++){
  const x=rng()*768|0,y=rng()*480|0;
  c.fillStyle=rng()<.6?'#09180e35':snow?'#effcff64':'#cfdf823e';
  c.fillRect(x,y,rng()*3+1,1);
 }
 // Wheel ruts, churned shoulders and distinct tread marks around each bend.
 const path=map.path,len=FieldDefense.pathLength(path);
 c.lineJoin='round';c.lineCap='round';
 function stroke(pts,w,color){
  c.lineWidth=w;c.strokeStyle=color;c.beginPath();
  pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke();
 }
 stroke(path,33,'#15161035');stroke(path,29,'#31271a55');stroke(path,24,snow?'#695f52bf':'#77583bd4');
 stroke(path,19,snow?'#99928782':'#cba36a66');
 for(let side of [-1,1]){
  const rut=path.map(([x,y],i)=>{
   let xx=x,yy=y;
   for(let j of [i-1,i]){
    if(!path[j]||!path[j+1])continue;
    xx-=side*Math.sign(path[j+1][1]-path[j][1])*6;
    yy+=side*Math.sign(path[j+1][0]-path[j][0])*6;
   }
   return [xx,yy];
  });
  stroke(rut,5,'#3427174d');stroke(rut,2,'#2a1e1666');
  c.setLineDash([1,3]);stroke(rut,3,'#d0b18c44');c.setLineDash([]);
 }
 for(let i=0;i<len*8;i++){
  const {x,y,angle}=FieldDefense.pointAt(path,rng()*len),d=(rng()-.5)*36;
  c.fillStyle=rng()<.5?'#21150745':snow?'#e3eaf33b':'#ffd59342';
  c.fillRect(Math.floor(x-d*Math.sin(angle)),Math.floor(y+d*Math.cos(angle)),1+rng()*2,1+rng());
 }
 // Concrete service pads and ramp markings fit inside the reserved base footprints.
 for(const [cx,cy,n] of [[684,90,2],[716,266,2],[710,180,3]]){
  const r=n*14;
  c.fillStyle='#0b1316a0';c.fillRect(cx-r-2,cy-r-2,2*r+6,2*r+7);
  for(let i=-n;i<n;i++)for(let j=-n;j<n;j++){
   const x=cx+i*14,y=cy+j*14;
   c.fillStyle=rng()<.5?'#797b70':'#696f67';c.fillRect(x,y,13.5,13.5);
   c.fillStyle='#ffffff40';c.fillRect(x,y,13,1);c.fillRect(x,y,1,13);
   c.fillStyle='#23282075';c.fillRect(x+11,y+11,1,1);
  }
  for(const s of [-1,1]){
   c.fillStyle='#262823';c.fillRect(cx-r,cy+s*(r-2)-2,2*r,4);
   for(let x=cx-r+2;x<=cx+r-4;x+=8){
    c.fillStyle='#d5ae46';c.fillRect(x,cy+s*(r-2)-2,4,3);
   }
   for(const b of [-1,1]){
    c.fillStyle='#141811';c.fillRect(cx+s*r-2,cy+b*r-3,5,6);
    c.fillStyle='#f9d25d';c.fillRect(cx+s*r-1,cy+b*r-2,3,2);
   }
  }
  disk(cx+4,cy+4,r,'#0a0a09cf');
 }
 // Dense ground cover fades toward usable cells. No new collision shapes.
 for(const o of map.objects){
  const r=o.r;
  disk(o.x,o.y,r*1.6,'#091713ce');
  for(let i=0;i<68;i++){
   const a=rng()*6.283,d=rng()*r*1.34,x=o.x+Math.cos(a)*d,y=o.y+Math.sin(a)*d*.58;
   c.fillStyle=snow?'#d1e6ef64':rng()<.5?'#0e351f88':'#abb74377';
   c.fillRect(x,y,1+rng()*3,1+rng()*2);
  }
 }
 c.restore();
}
function finishTerrain(c,map){
 const snow=map.theme==='winter',rng=Battlefields.random(map.seed+11);
 // Cluster foliage along the two unbuildable margins.
 for(const side of [0,1])for(let x=0;x<790;x+=14+rng()*26){
  const y=side?482+rng()*18:10+rng()*29;
  const art=terrain.objects[rng()<.6?'tc01':'tc02'];
  if(FieldDefense.pathDistance(map.path,x,y)<60)continue;
  c.drawImage(img(art.src),x-art.w/2,y-art.h+12);
 }
 const shade=c.createRadialGradient(380,221,135,380,221,470);
 shade.addColorStop(0,'#09131000');shade.addColorStop(1,'#04090ec0');
 c.fillStyle=shade;c.fillRect(0,0,768,480);
 const light=c.createLinearGradient(0,0,176,480);
 light.addColorStop(0,snow?'#cadeff19':'#ffed9921');light.addColorStop(1,'#051a290d');
 c.fillStyle=light;c.fillRect(0,0,768,480);
}

function paintTerrain(){
 const c=terrainCanvas.getContext('2d'),map=game.map;c.imageSmoothingEnabled=false;c.clearRect(0,0,768,480);
 map.grass.forEach((tile,i)=>c.drawImage(img(terrain.grass[tile]),i%32*24,Math.floor(i/32)*24));
 for(const p of map.patches)c.drawImage(img(terrain.patches[p.tile]),p.x,p.y);
 for(let i=1;i<map.path.length;i++){const [ax,ay]=map.path[i-1],[bx,by]=map.path[i];if(ay===by){for(let x=Math.min(ax,bx)-12;x<Math.max(ax,bx);x+=12)c.drawImage(img(terrain.roadH),x,ay-12)}else{for(let y=Math.min(ay,by)-12;y<Math.max(ay,by);y+=12)c.drawImage(img(terrain.roadV),ax-12,y)}}
 for(const [x,y] of map.path.slice(1,-1))c.drawImage(img(terrain.bend),x-7,y-7);
 groundDetail(c,map);
 for(const o of map.objects){const art=terrain.objects[o.name];c.drawImage(img(art.src),Math.round(o.x-art.w/2),o.y-art.h+12)}
 finishTerrain(c,map);
 $('sectorId').textContent='SECTOR '+map.seed.toString(16).toUpperCase().padStart(8,'0');
 $('terrainBadge').textContent=map.theme.toUpperCase()+' OUTPOST';
 $('terrainStatus').textContent='현재 전장: '+terrain.label+' · 새 작전 시작 시 적용';
}
function load(src){if(images.has(src))return Promise.resolve(images.get(src));const im=new Image();images.set(src,im);return new Promise((resolve,reject)=>{im.onload=()=>resolve(im);im.onerror=()=>reject(new Error('이미지 데이터를 불러오지 못했습니다.'));im.src=src})}
function img(src){return images.get(src)}
function faceIndex(angle,n){return((Math.round((-angle-Math.PI/2)/(Math.PI*2)*n)%n)+n)%n}
function unitSprite(id,x,y,angle=0,mode='idle',time=0,enemy=false,scale=1,layers=false){const u=catalog[id];if(!u)return;ctx.imageSmoothingEnabled=false;
 if(layers&&u.layers){for(const name of ['idle','turret']){const l=u.layers[name],im=img(l.src),i=faceIndex(name==='idle'?Math.PI:angle,32);if(im)ctx.drawImage(im,i%l.cols*l.w,Math.floor(i/l.cols)*l.h,l.w,l.h,Math.round(x-l.w*scale/2),Math.round(y-l.h*scale/2),l.w*scale,l.h*scale)}return}
 const modes=enemy&&u.enemyModes?u.enemyModes:u.modes,m=modes[mode]||modes[u.defaultMode],im=img(m.src);if(!im)return;const f=faceIndex(angle,m.facings),a=Math.floor(time*1000/m.tick)%m.length,i=f*m.length+a,s=m.size*scale;ctx.drawImage(im,i%m.cols*m.size,Math.floor(i/m.cols)*m.size,m.size,m.size,Math.round(x-s/2),Math.round(y-s/2),s,s)
}
function line(x1,y1,x2,y2,color,width=1){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke()}
function circle(x,y,r,color,fill=false){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);if(fill){ctx.fillStyle=color;ctx.fill()}else{ctx.strokeStyle=color;ctx.stroke()}}
function bracket(x,y,w,color){ctx.strokeStyle=color;ctx.lineWidth=1;for(const [sx,sy] of [[-1,-1],[1,-1],[-1,1],[1,1]]){ctx.beginPath();ctx.moveTo(x+sx*w,y+sy*(w-6));ctx.lineTo(x+sx*w,y+sy*w);ctx.lineTo(x+sx*(w-6),y+sy*w);ctx.stroke()}}
const flashes=document.createElement('canvas');
flashes.width=flashes.height=64;
{
 const c=flashes.getContext('2d'),g=c.createRadialGradient(32,32,0,32,32,32);
 g.addColorStop(0,'#fffed9');g.addColorStop(.19,'#ffcd68dc');g.addColorStop(.48,'#ff711c70');g.addColorStop(1,'#ff661000');
 c.fillStyle=g;c.fillRect(0,0,64,64)
}
function flare(x,y,r,alpha=1){
 ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=alpha;
 ctx.drawImage(flashes,x-r,y-r,r*2,r*2);ctx.restore();
}
function plume(x,y,age,r,n,seed){
 ctx.save();
 for(let i=0;i<n;i++){
  const a=i*2.4+seed,h=(.4+(i%3)*.28)*r;
  ctx.globalAlpha=(1-age)*.52;
  circle(x+Math.cos(a)*h*age+age*r*.6,y+Math.sin(a)*h*age-age*r*1.4,(.12+.36*age)*h,
   i%2?'#272b28':'#58554c',true);
 }
 ctx.restore();
}
function ordnance(p){
 const dx=p.tx-p.x,dy=p.ty-p.y,d=Math.max(.1,Math.hypot(dx,dy));
 const ux=dx/d,uy=dy/d,q=Math.min(1,p.age*p.speed/Math.max(1,Math.hypot(p.tx-p.sx,p.ty-p.sy)));
 const y=p.y-(p.air?9*q:0);
 if(p.kind==='rocket'){
  for(let i=1;i<=9;i++){
   const k=i*3;if(k>p.age*p.speed)break;
   circle(p.x-ux*k,y-uy*k+Math.sin(i*3+p.sx),1+i*.29,'rgba(210,210,201,'+(.54-i*.052)+')',true)
  }
  line(p.x-ux*5,y-uy*5,p.x+ux*2,y+uy*2,'#dddac9',2.5);
  flare(p.x-ux*6,y-uy*6,8);
 }else if(p.kind==='grenade'){
  circle(p.x,p.y,2,'#0008',true);circle(p.x,y-27*Math.sin(Math.PI*q),2.4,'#372c1e',true);
  circle(p.x-.4,y-27*Math.sin(Math.PI*q)-.7,1,'#fee095',true)
 }else{
  const k=p.kind==='bullet'?10:6;
  line(p.x-ux*k,y-uy*k,p.x,y,'#ffad48aa',2.4);
  line(p.x-ux*k*.75,y-uy*k*.75,p.x,y,'#fff9c7',1);
  flare(p.x,y,k===10?3:6)
 }
}
function impactFx(f){
 const q=f.age/f.duration,x=f.x,y=f.y;
 if(f.kind==='laser'){
  line(f.sx,f.sy,f.tx,f.ty,'#ff312a66',8*(1-q));
  line(f.sx,f.sy,f.tx,f.ty,'#ff3c38ee',4*(1-q));
  line(f.sx,f.sy,f.tx,f.ty,'#ffebd2',1);flare(f.tx,f.ty,18,1-q);return
 }
 if(f.kind==='wreck'){plume(x,y,q,f.r,10,x);return}
 const r=f.r*(1-Math.pow(1-q,3));
 if(f.kind!=='spark'){
  circle(x,y,r,'rgba(253,202,128,'+(1-q)*.7+')');
  for(let i=0;i<8;i++){
   const a=i*2.4+x;
   flare(x+Math.cos(a)*r*.46,y+Math.sin(a)*r*.42-q*r*.46,f.r*(1-q)*.93,1-q)
  }
 }
 flare(x,y,f.r*1.65,1-q);
 for(let i=0;i<9;i++){
  const a=i*2.4+y,d=r*(.6+i*.13),px=x+Math.cos(a)*d,py=y+Math.sin(a)*d+q*q*7;
  line(px,py,px+Math.cos(a)*3,py+Math.sin(a)*3,'rgba(255,212,130,'+(1-q)+')',1.25);
 }
}
function contact(a){
 if(a.air)return;
 const infantry=a.friend?catalog[a.type].group==='infantry':a.type==='rifle';
 const r=infantry?5:a.boss?19:13;
 ctx.beginPath();ctx.ellipse(a.x+2,a.y+5,r,r*.49,0,0,Math.PI*2);ctx.fillStyle='#07130c65';ctx.fill();
 if(!a.friend&&!infantry){
  for(let i=1;i<5;i++){
   const d=9+4*i,angle=a.angle;
   circle(a.x-Math.cos(angle)*d,a.y-Math.sin(angle)*d+Math.sin(game.time*12+i)*2,
     1.8+i*.72,'rgba(208,182,139,'+(.3-i*.05)+')',true)
  }
 }
}
function markers(){
 const y=game.map.path[0][1];
 for(let i=0;i<3;i++){
  const x=5+i*7;ctx.lineWidth=2;ctx.strokeStyle='rgba(255,104,65,'+(.65+.32*Math.sin(game.time*4-i))+')';
  ctx.beginPath();ctx.moveTo(x,y-6);ctx.lineTo(x+5,y);ctx.lineTo(x,y+6);ctx.stroke()
 }
 ctx.fillStyle='#180f0ad9';ctx.fillRect(4,y-26,32,14);
 ctx.fillStyle='#ffc399';ctx.font='bold 10px monospace';ctx.fillText('IN',14,y-16);
 for(const [x,y] of [[669,140],[750,220],[744,237]]){
  flare(x,y,8,.5+Math.sin(game.time*4)*.38)
 }
 if(game.lives<12)plume(713,171,(game.time*.43)%1,19,10,0);
}

function render(){ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,768,480);ctx.imageSmoothingEnabled=false;ctx.drawImage(terrainCanvas,0,0,768,480);
 // Friendly base and supporting facilities use the same extracted artwork.
 unitSprite('pyle',684,90,0,'idle',game.time);unitSprite('nuke',716,266,0,'idle',game.time);unitSprite('hq',710,180,0,'idle',game.time);
 ctx.fillStyle='#111b0add';ctx.fillRect(680,207,60,6);ctx.fillStyle=game.lives>6?'#83c878':'#e36d49';ctx.fillRect(681,208,58*game.lives/20,4);
 ctx.font='8px "Field Pixel","Field UI",monospace';ctx.fillStyle='#d9e3b2';ctx.fillText('사령부',696,230);
 markers();
 if(grid||buildMode)drawGrid();
 // Direction chevrons stay subtle and make the route readable at all sizes.
 ctx.strokeStyle='#d4b87588';ctx.lineWidth=1.2;for(let d=60;d<FieldDefense.pathLength(game.map.path)-50;d+=130){const {x,y,angle}=FieldDefense.pointAt(game.map.path,d);ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.beginPath();ctx.moveTo(-3,-4);ctx.lineTo(2,0);ctx.lineTo(-3,4);ctx.stroke();ctx.restore()}
 const sel=game.towers.find(t=>t.id===selectedId);if(sel&&!buildMode){const a=game.stats(sel);circle(sel.x,sel.y,a.range,'#adc97620',true);ctx.setLineDash([3,4]);circle(sel.x,sel.y,a.range,'#c6dd8575');ctx.setLineDash([])}
 const actors=[...game.towers.map(t=>({...t,friend:true})),...game.enemies].sort((a,b)=>(a.air?1000:a.y)-(b.air?1000:b.y));
 for(const a of actors){contact(a);if(a.friend){const u=catalog[a.type],mode=u.group==='infantry'?(a.attack>0?(u.modes.shoot?'shoot':u.modes.throw?'throw':'stand'):'stand'):'idle';const recoil= Math.max(0,a.attack-.14)*19;
 unitSprite(a.type,a.x-Math.cos(a.face)*recoil,a.y-Math.sin(a.face)*recoil,a.face,mode,game.time,false,u.group==='infantry'?1.42:1.18,u.group==='vehicles');
 if(recoil>0){
  const d=u.group==='infantry'?9:17;
  flare(a.x+Math.cos(a.face)*d,a.y-4+Math.sin(a.face)*d,u.group==='infantry'?8:15,Math.min(1,recoil*.55))
 }
 if(a.id===selectedId)bracket(a.x,a.y,19,'#e6dc88');ctx.fillStyle='#c5cd72';for(let i=0;i<a.level;i++)ctx.fillRect(a.x-4+i*4,a.y+19,3,2);}
 else{if(a.air){ctx.fillStyle='#0006';ctx.beginPath();ctx.ellipse(a.x+5,a.y+13,12,5,0,0,Math.PI*2);ctx.fill()}unitSprite(a.sprite,a.x,a.y-(a.air?9:0),a.angle,a.type==='rifle'?'run':'idle',game.time,true,a.boss?1.55:a.type==="rifle"?1.36:1.12);if(a.flash>0)bracket(a.x,a.y,14,'#ffddac');const w=a.boss?38:23,y=a.y-(a.air?26:21);ctx.fillStyle='#170c0bcc';ctx.fillRect(a.x-w/2-1,y-1,w+2,4);ctx.fillStyle=a.boss?'#ff975f':'#cc5c45';ctx.fillRect(a.x-w/2,y,w*Math.max(0,a.hp/a.maxHp),2);if(a.boss){ctx.fillStyle='#f5ca85';ctx.font='7px monospace';ctx.fillText('COMMANDER',a.x-22,y-4)}}}
 for(const p of game.projectiles)ordnance(p);
 for(const f of game.effects)impactFx(f);
 if(buildMode&&hover){const a=TYPES[buildMode],error=game.canBuild(buildMode,hover.x,hover.y),color=error?'#ee725b':'#c0e09b';circle(hover.x,hover.y,a.range,error?'#f8775120':'#bfd88720',true);ctx.setLineDash([3,4]);circle(hover.x,hover.y,a.range,color+'99');ctx.setLineDash([]);ctx.globalAlpha=.7;unitSprite(buildMode,hover.x,hover.y,Math.PI,catalog[buildMode].defaultMode,game.time);ctx.globalAlpha=1;bracket(hover.x,hover.y,19,color)}
 renderRadar()
}
function renderRadar(){radar.clearRect(0,0,384,200);radar.fillStyle='#0c1c10';radar.fillRect(0,0,384,200);radar.globalAlpha=.44;radar.drawImage(terrainCanvas,0,0,384,200);radar.globalAlpha=1;radar.fillStyle='#1239225a';radar.fillRect(0,0,384,200);
 radar.fillStyle='#89ea9830';
 for(let i=0;i<384;i+=48)radar.fillRect(i,0,1,200);
 for(let i=0;i<200;i+=40)radar.fillRect(0,i,384,1);
 radar.strokeStyle='#badc88';radar.lineWidth=2;radar.beginPath();game.map.path.forEach(([x,y],i)=>i?radar.lineTo(x/2,y/2.4):radar.moveTo(x/2,y/2.4));radar.stroke();for(const t of game.towers){radar.fillStyle='#aadd7b';radar.fillRect(t.x/2-2,t.y/2.4-2,4,4)}for(const e of game.enemies){radar.fillStyle='#f16b50';radar.fillRect(e.x/2-2,e.y/2.4-2,4,4)}radar.strokeStyle='#c6d99d';radar.strokeRect(349,69,14,14);radar.strokeStyle='#adffa792';radar.beginPath();radar.moveTo(192,100);const a=game.time*.65;radar.lineTo(192+Math.cos(a)*220,100+Math.sin(a)*220);radar.stroke();
 radar.arc(192,100,220,a,a-.39,true);radar.closePath();radar.fillStyle='#9aff8026';radar.fill()}
function message(text,bad=false){$('message').textContent=text;$('message').style.color=bad?'#eda18b':'#c1ccad'}
function soundFx(kind,x=384){if(!sound||!audioCtx)return;if(AUDIO[kind]){combatAudio?.play(kind,x);return}const now=audioCtx.currentTime;const o=audioCtx.createOscillator(),g=audioCtx.createGain();o.connect(g);g.connect(audioCtx.destination);o.type=kind==='shot'?'triangle':'sine';const f=kind==='shot'?130:kind==='wave'?460:710;o.frequency.setValueAtTime(f,now);o.frequency.exponentialRampToValueAtTime(kind==='shot'?38:f*.68,now+.1);g.gain.setValueAtTime(kind==='shot'?.018:.05,now);g.gain.exponentialRampToValueAtTime(.001,now+.12);o.start(now);o.stop(now+.14)}
function processEvents(){while(game.events.length){const e=game.events.shift();if(e.type==='build')gridTowerCount=-1;if(e.type==='shot')soundFx(e.kind,e.x);else if(e.type==='impact')soundFx('impact',e.x);else if(e.type==='kill')soundFx(e.enemyType==='rifle'?'impact':'destroy',e.x);else if(e.text){message(e.text,e.type==='error'||e.type==='leak');if(e.type!=='status')$('log').textContent=e.text;if(['wave','clear','build'].includes(e.type))soundFx(e.type)}if(e.type==='clear'){buildProduction();if(game.phase!=='won')message(e.text+' · 재편성 후 다음 웨이브를 시작하세요.')}if(e.type==='end')showEnd()}}
function chooseBuild(type){const a=TYPES[type];if(buildMode===type){cancelBuild();return}if(!a||game.cleared<a.unlock){message(`${a?.unlock||0}차 방어 후 해금됩니다.`,true);return}if(['lost','won'].includes(game.phase))return;const tab=['gtwr','atwr','obli'].includes(type)?'defense':'units';
 if(tab!==productionTab){
  productionTab=tab;$('unitTab').classList.toggle('active',tab==='units');
  $('defenseTab').classList.toggle('active',tab==='defense');buildProduction()
 }
 buildMode=type;selectedId=null;hover=null;message(a.name+' 선택 · 위치를 잡고 손을 떼면 배치됩니다.');soundFx('click');updateUI();
 if(window.matchMedia?.('(max-width: 700px) and (orientation:portrait)').matches){
  canvas.scrollIntoView({block:'center',behavior:'instant'})
 }
}
function cancelBuild(){if(buildMode)message('배치를 취소했습니다.');buildMode=null;hover=null;press=null;updateUI()}
function buildProduction(){const keys=Object.keys(TYPES).filter(k=>productionTab==='defense'?['gtwr','atwr','obli'].includes(k):!['gtwr','atwr','obli'].includes(k));$('production').replaceChildren();for(const key of keys){const a=TYPES[key],locked=game.cleared<a.unlock,b=document.createElement('button');b.className='buildcard';b.dataset.unit=key;b.title=a.desc;b.setAttribute('aria-label',`${a.name} 생산 $${a.cost}${locked?' · '+a.unlock+'차 방어 후 해금':''}`);b.innerHTML=`<span class="unitart"><img src="${catalog[key].thumb}" alt=""></span><span class="caption"><span>${a.name}</span><span class="price">$${a.cost}</span></span><span class="typehint">${locked?'▣ '+a.unlock+'차 방어 후 해금':a.air?'대공 가능 · 전력 '+a.power:'지상 공격 · 전력 '+a.power}</span>`;b.onclick=()=>chooseBuild(key);$('production').append(b)}}
function updateSelection(){const t=game.towers.find(t=>t.id===selectedId),key=buildMode||(t&&t.type),a=key?(t?game.stats(t):TYPES[key]):null;$('selectedPortrait').src=catalog[key||'hq'].thumb;$('upgradeBtn').disabled=!t||t.level>=3||game.credits<game.upgradeCost(t)||['won','lost'].includes(game.phase);$('sellBtn').disabled=!t||['won','lost'].includes(game.phase);
 if(a){$('selectedTitle').textContent=a.name+(buildMode?' · 배치 준비':' · Lv.'+t.level);$('selectedDesc').textContent=a.desc;$('selectedStats').textContent=`공격 ${a.damage} / 사거리 ${a.range} / 전력 ${a.power}${a.air?' / 지상·공중':' / 지상'}`;$('upgradeBtn').textContent=t?(t.level>=3?'최대 강화 Lv.3':`강화 $${game.upgradeCost(t)}`):`배치 비용 $${a.cost}`;$('sellBtn').textContent=t?`철수 +$${Math.floor(t.spent*.7)}`:'잔디를 눌러 배치'}else{$('selectedTitle').textContent='사령부 · 전진기지';$('selectedDesc').textContent='유닛을 선택하면 사거리와 강화 정보를 봅니다.';$('selectedStats').textContent=`${game.kills} 격파 / ${game.towers.length}기 배치 / ${game.cleared}차 방어 성공`;$('upgradeBtn').textContent='유닛을 선택하세요';$('sellBtn').textContent='철수 / 70% 회수'}
 $('cancelBuild').hidden=!buildMode;$('mapHint').textContent=buildMode?TYPES[buildMode].name+' · 밝은 점에 배치':t?'격파 '+t.kills+' · 사거리 '+a.range+' · 초당 공격 '+(1/a.interval).toFixed(1)+'회':'유닛 선택 → 잔디에 배치 → 웨이브 시작';}
const enemyNames={rifle:'보병',buggy:'버기',bike:'바이크',tank:'경전차',heavy:'중전차',air:'공습'};
function updateUI(){
 const active=game.phase==='wave',lost=game.phase==='lost',finished=lost||game.phase==='won';
 const count=active?Math.max(0,9+2*game.wave-game.enemies.length-game.queue.length):0;
 const percent=active?count/(9+2*game.wave):game.phase==='won'?1:0;
 $('waveFill').style.width=(100*percent)+'%';
 $('operation').textContent=(game.paused?'HOLD':active?'ENGAGED':lost?'OFFLINE':'STANDBY')+'  /  '+String(game.kills).padStart(3,'0')+' KILLS';
 $('repairBtn').firstElementChild.textContent='+'+Math.min(4,game.maxLives-game.lives)+' 내구도 · $220';
 $('pauseFlag').hidden=!game.paused||finished;
 $('radarLabel').textContent=finished?'● END':game.paused?'● HOLD':active?'● LIVE':'● ONLINE';
 $('powerFill').classList.toggle('low',game.capacity-game.power<3);
 const end=finished;$('credits').textContent='$'+game.credits.toLocaleString();$('health').textContent=game.lives+' / 20';$('health').style.color=game.lives<=6?'#e88466':'#89c68c';$('powerText').textContent=game.power+' / '+game.capacity;$('powerFill').style.width=Math.min(100,game.power/game.capacity*100)+'%';$('waveTitle').textContent='WAVE '+String(game.phase==='ready'||game.phase==='intermission'?Math.min(12,game.wave+1):game.wave).padStart(2,'0')+' / 12';$('enemyCount').textContent=game.phase==='wave'?(game.enemies.length+game.queue.length)+' HOSTILES':end?(lost?'LOST':'COMPLETE'):'READY';$('waveBrief').textContent=game.phase==='wave'?`남은 적 ${game.enemies.length} · 추가 진입 ${game.queue.length}`:end?(game.phase==='won'?'작전 성공 · 사령부 방어 완료':'사령부 함락 · 재도전 가능'):'다음: '+game.preview().map(k=>enemyNames[k]).join(' / ');$('waveBtn').disabled=game.phase==='wave'||end||game.paused;$('waveBtn').textContent=end?(game.phase==='won'?'작전 성공':'작전 종료'):game.paused?'일시정지 중':game.phase==='wave'?'● 교전 중':`▶ ${game.wave+1}차 웨이브 시작`;$('pauseBtn').textContent=game.paused?'계속하기':'일시정지';$('pauseBtn').disabled=end;$('speedBtn').textContent='속도 '+game.speed+'×';$('missionState').textContent=game.paused?'작전 일시정지':game.phase==='wave'?`${game.wave}차 교전 중 · 목표: 사령부 방어`:end?'작전 종료':'배치 대기 · 좌측에서 적 진입';$('footerStats').textContent=game.kills+' KILLS · '+game.towers.length+' UNITS';$('powerBtn').disabled=game.credits<250||end;$('repairBtn').disabled=game.credits<220||game.lives>=game.maxLives||end;for(const b of $('production').children){const a=TYPES[b.dataset.unit];b.classList.toggle('locked',game.cleared<a.unlock);b.classList.toggle('poor',game.credits<a.cost||game.power+a.power>game.capacity);b.disabled=end;b.classList.toggle('active',buildMode===b.dataset.unit);b.setAttribute('aria-pressed',String(buildMode===b.dataset.unit))}updateSelection()}
function togglePause(){if(['won','lost'].includes(game.phase))return;game.paused=!game.paused;message(game.paused?'작전 일시정지 · 계속하기로 재개하세요.':'작전을 재개합니다.');updateUI()}
function showEnd(){cancelBuild();if(endedDismissed)return;$('announce').hidden=false;$('announceTitle').textContent=game.phase==='won'?'MISSION ACCOMPLISHED':'MISSION FAILED';$('announceText').textContent=`${game.wave}차 웨이브 · ${game.kills} 격파 · 사령부 ${game.lives}/20`;$('announceAction').textContent='새 작전 시작';$('announceAction').onclick=resetGame;$('reviewBtn').hidden=false}
function resetGame(){press=null;const choice=$('terrainChoice').value,ids=Object.keys(themes);terrain=themes[choice==='random'?ids[newSeed()%ids.length]:choice]||themes.jungle;const previous=JSON.stringify(game.map.path);let next;do{next=Battlefields.create(newSeed(),terrain)}while(JSON.stringify(next.path)===previous);game.map=next;game.reset();paintTerrain();selectedId=null;buildMode=null;hover=null;endedDismissed=false;$('announce').hidden=true;buildProduction();processEvents();updateUI()}
function requestNewOperation(){if(confirm('현재 진행과 배치를 초기화하고 선택한 전장의 새 지형에서 시작할까요?'))resetGame()}
$('terrainStartBtn').onclick=requestNewOperation;
$('terrainChoice').onchange=()=>{const choice=$('terrainChoice').value;$('terrainStatus').textContent='현재 전장: '+terrain.label+' · 다음: '+(choice==='random'?'무작위':themes[choice].label);message('전장을 선택했습니다. 새 작전 시작을 누르면 적용됩니다.')};
function openModal(id){press=null;hover=null;lastFocus=document.activeElement;modalPaused=game.paused;game.paused=true;$(id).hidden=false;$(id).querySelector('button').focus();updateUI()}
function closeModal(id){$(id).hidden=true;game.paused=modalPaused;lastFocus?.focus();updateUI()}
function world(e){const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)*768/r.width,y:(e.clientY-r.top)*480/r.height}}
function cell(e){
 const p=world(e);
 return {x:Math.floor(p.x/24)*24+12,y:Math.floor(p.y/24)*24+12}
}
let press=null;
canvas.addEventListener('pointermove',e=>{
 if(e.isPrimary===false)return;
 hover=cell(e);
 if(press&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>9)press.drag=true
});
canvas.addEventListener('pointerleave',()=>{if(!press)hover=null});
canvas.addEventListener('pointerdown',e=>{
 if(e.isPrimary===false||e.button!==0||['won','lost'].includes(game.phase))return;
 e.preventDefault();canvas.focus({preventScroll:true});
 press={id:e.pointerId,x:e.clientX,y:e.clientY,build:buildMode};
 canvas.setPointerCapture?.(e.pointerId);hover=cell(e)
});
function abortPointer(e){
 if(press&&e.pointerId===press.id){press=null;hover=null}
}
canvas.addEventListener('pointercancel',abortPointer);
canvas.addEventListener('lostpointercapture',abortPointer);
canvas.addEventListener('pointerup',e=>{
 if(!press||press.id!==e.pointerId||e.button!==0)return;
 const start=press;press=null;hover=null;
 if(start.build!==buildMode||['won','lost'].includes(game.phase))return;
 const p=world(e);
 if(p.x<0||p.y<0||p.x>=768||p.y>=480)return;
 if(buildMode){
  const {x,y}=cell(e),r=game.addTower(buildMode,x,y);
  if(r.ok){selectedId=r.tower.id;buildMode=null;processEvents()}
  else{message(r.error,true);soundFx('click');hover={x,y}}
 }else if(!start.drag){
  let best=22;selectedId=null;
  for(const t of game.towers){
   const d=Math.hypot(p.x-t.x,p.y-t.y);
   if(d<best){best=d;selectedId=t.id}
  }
  if(selectedId)soundFx('click')
 }
 updateUI()
});
canvas.addEventListener('contextmenu',e=>{e.preventDefault();cancelBuild()});
$('unitTab').onclick=()=>{cancelBuild();productionTab='units';$('unitTab').classList.add('active');$('defenseTab').classList.remove('active');buildProduction();updateUI()};$('defenseTab').onclick=()=>{cancelBuild();productionTab='defense';$('defenseTab').classList.add('active');$('unitTab').classList.remove('active');buildProduction();updateUI()};$('cancelBuild').onclick=cancelBuild;$('waveBtn').onclick=()=>{if(game.startWave()&&window.matchMedia?.('(max-width: 700px) and (orientation:portrait)').matches)canvas.scrollIntoView({block:'center'});
 processEvents();updateUI()};$('pauseBtn').onclick=togglePause;$('speedBtn').onclick=()=>{game.speed=game.speed===1?2:1;updateUI()};$('gridBtn').onclick=()=>{grid=!grid;$('gridBtn').setAttribute('aria-pressed',String(grid))};$('upgradeBtn').onclick=()=>{game.upgrade(selectedId);processEvents();updateUI()};$('sellBtn').onclick=()=>{game.sell(selectedId);selectedId=null;processEvents();updateUI()};$('powerBtn').onclick=()=>{game.addPower();processEvents();updateUI()};$('repairBtn').onclick=()=>{game.repair();processEvents();updateUI()};$('helpBtn').onclick=()=>openModal('helpModal');$('atlasBtn').onclick=()=>openModal('atlasModal');for(const el of document.querySelectorAll('[data-close]'))el.onclick=()=>closeModal(el.dataset.close);$('reviewBtn').onclick=()=>{endedDismissed=true;$('announce').hidden=true};$('restartBtn').onclick=requestNewOperation;$('fullBtn').onclick=()=>{const p=document.fullscreenElement?document.exitFullscreen?.():document.documentElement.requestFullscreen?.();p?.catch(()=>message('이 브라우저에서는 전체 화면을 지원하지 않습니다.'))};$('soundBtn').onclick=async()=>{
 const button=$('soundBtn');button.disabled=true;
 try{if(sound){sound=false;combatAudio?.setEnabled(false)}else{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw new Error('이 브라우저에서는 음향을 지원하지 않습니다.');audioCtx??=new AC();await audioCtx.resume();if(!combatAudio){const next=new CombatAudio(audioCtx,AUDIO);await next.load();combatAudio=next}sound=true;combatAudio.setEnabled(true);soundFx('click')}}
 catch(error){sound=false;combatAudio?.setEnabled(false);message('효과음을 켜지 못했습니다. 다시 눌러 주세요.',true)}
 finally{button.disabled=false;button.textContent='음향 '+(sound?'ON':'OFF');button.setAttribute('aria-pressed',String(sound))}
};
const music=$('musicAudio');music.volume=.25;let musicUrl=null;
function musicUI(){ $('musicToggle').textContent=music.paused?'재생':'일시정지';$('musicToggle').disabled=!musicUrl; }
$('musicFileBtn').onclick=()=>$('musicFile').click();
$('musicFile').onchange=async()=>{const file=$('musicFile').files[0];if(!file)return;music.pause();if(musicUrl)URL.revokeObjectURL(musicUrl);musicUrl=URL.createObjectURL(file);music.src=musicUrl;$('musicStatus').textContent=file.name+' · 반복 재생';musicUI();try{await music.play()}catch(error){message('선택한 음악을 재생할 수 없습니다. MP3·OGG·WAV 파일을 확인해 주세요.',true)}musicUI()};
$('musicToggle').onclick=async()=>{if(music.paused){try{await music.play()}catch(error){message('음악 재생을 시작하지 못했습니다.',true)}}else music.pause();musicUI()};
$('musicVolume').oninput=()=>{music.volume=Number($('musicVolume').value)/100};music.onplay=musicUI;music.onpause=musicUI;
music.onerror=()=>{message('이 음악 파일을 읽을 수 없습니다. 다른 파일을 선택해 주세요.',true);musicUI()};
document.addEventListener('visibilitychange',()=>{if(document.hidden)music.pause()});
for(const u of ASSETS.units){const el=document.createElement('div');el.className='atlascard';el.innerHTML=`<img src="${u.thumb}" alt="${u.ko}"><b>${u.ko}</b><small>${u.name}</small><small>${TYPES[u.id]?'작전 편성 가능':'후속 확장 후보'}</small>`;if(TYPES[u.id]){const b=document.createElement('button');b.textContent='생산 선택';b.onclick=()=>{closeModal('atlasModal');chooseBuild(u.id)};el.append(b)}$('atlasGrid').append(el)}
document.addEventListener('keydown',e=>{const modal=['helpModal','atlasModal'].find(id=>!$(id).hidden);if(modal){if(e.key==='Escape')closeModal(modal);if(e.key==='Tab'){const focusable=[...$(modal).querySelectorAll('button')];if(e.shiftKey&&document.activeElement===focusable[0]){e.preventDefault();focusable.at(-1).focus()}else if(!e.shiftKey&&document.activeElement===focusable.at(-1)){e.preventDefault();focusable[0].focus()}}return}if(e.key==='Escape'){cancelBuild();return}
 if(e.target.matches('input,select,textarea')||e.repeat)return;
 if(e.code==='Space'&&e.target.matches('button'))return;if(e.code==='Space'){e.preventDefault();if(['ready','intermission'].includes(game.phase)&&!game.paused)game.startWave();else togglePause();processEvents();updateUI()}if(e.key.toLowerCase()==='g')$('gridBtn').click()});
window.pauseGame=()=>{if(!['won','lost'].includes(game.phase)){
  press=null;hover=null;modalPaused=true;game.paused=true;updateUI()
 }};document.addEventListener('visibilitychange',()=>{if(document.hidden)window.pauseGame()});
function loop(now){const dt=lastTime?Math.min(.05,(now-lastTime)/1000):0;lastTime=now;game.update(dt);processEvents();render();if(now-lastUI>120){updateUI();lastUI=now}requestAnimationFrame(loop)}
const sources=new Set(Object.values(themes).flatMap(pack=>[...pack.grass,...pack.patches,pack.roadV,pack.roadH,pack.bend,...Object.values(pack.objects).map(o=>o.src)]));for(const u of ASSETS.units){for(const m of Object.values(u.modes))sources.add(m.src);if(u.enemyModes)for(const m of Object.values(u.enemyModes))sources.add(m.src);if(u.layers)for(const m of Object.values(u.layers))sources.add(m.src)}
Promise.all([...sources].map(load)).then(()=>{paintTerrain();buildProduction();processEvents();updateUI();$('loading').hidden=true;requestAnimationFrame(loop);window.__fieldReady=true}).catch(err=>{$('loading').textContent=err.message+' 새로고침해 주세요.'});
// Read-only state access for automated verification; gameplay mutations stay in Game methods.
window.FieldDefenseDebug={game,render,updateUI,chooseBuild};
