(()=>{
'use strict';
const $=id=>document.getElementById(id);
const stage=$('stage'),canvas=$('hall'),video=$('preview');
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(x,b));
const smooth=x=>(x=clamp(x),x*x*(3-2*x));
const rad=Math.PI/180;
const films=[
  ['reel','Showreel',.5,.309,.506,.273,13.7,1.07,[3,5]],
  ['05','SUROR',.50,.593,.207,.185,12.2,1.36,[4]],
  ['01','The Bookwalker',.112,.582,.126,.17,9.1,1.29,[0]],
  ['02','Critical Shift',.233,.594,.116,.151,10.4,1.06,[1]],
  ['03','Bezogia',.342,.602,.1,.132,11.4,1.41,[2]],
  ['04','Critical Shift',.658,.602,.101,.132,11.4,1.87,[6]],
  ['06','NBSPLV',.768,.594,.119,.152,10.4,1.83,[7]],
  ['07','I Am Future',.891,.582,.126,.17,9.1,1.27,[8]]
].map(([id,title,x,y,w,h,z,gain,lamps],i)=>({id,title,label:title,layout:[x,y,w,h,z],gain,fixtures:lamps,i,
  hero:!i,feature:id==='05',hover:0,over:false,key:false}));
const ids=films.map(f=>f.id);
const split=(rate,length,distance,layers,variance)=>({rate,length,distance,layers,variance});
const defaults={
  distance:65,duration:3.5,zoom:100,panX:3.6,panY:2.5,smooth:.33,hover:24,parallax:100,
  noSignal:2.05,signalStep:.16,signalFade:.36,
  signalOrder:['reel','05','03','04','02','06','01','07'],
  signalOffsets:Object.fromEntries(ids.map(id=>[id,0])),
  trailPower:110,trailLength:108,trailWidth:1.1,trailCount:124,
  delay:.25,interval:.20,fade:.75,order:['reel','05','02','06','01','07','03','04'],
  offsets:Object.fromEntries(ids.map(id=>[id,0])),
  fog:92,rays:110,reflections:78,raster:145,brightness:100,angle:29,titleSize:100,
  master:true,masterGain:100,rate:2,length:1.23,spread:32,depth:83,fps:13,
  jump:.30,speed:.5,flicker:4,x:1.4,y:1.9,
  echo:{x:split(2,.38,102,3,33),y:split(1,.32,46,2,27)},
  rgb:{x:split(2.5,.32,37,2,35),y:split(1.5,.24,16,2,31)}
};
const cfg=JSON.parse(JSON.stringify(defaults));
const timing=createTiming(ids);
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let renderer,room,signalImage,dirty=true,playing=!reduced,blocked=false,ready=false,wantFrame=0;
let width,height,ratio,mobile,tablet;
let time=0,camStart=reduced?-600:0,lampStart=reduced?-600:0,last=null;
let moveX=0,moveY=0,targetX=0,targetY=0;
let quality=1,period=0,frames=0;
let signalStart=-Infinity,cues;
const player=makePlayer({onOpen(){blocked=true;targetX=targetY=0;sleep();},
  onClose(){blocked=false;playPreview();wake();}});
function change(key){
  cues=createCues(cfg,signalStart-lampStart);
  if(key==='editing'){
    $('edit').setAttribute('aria-expanded',String(editor.isOpen()));
    $('desk').hidden=editor.shared&&!editor.isOpen();
    targetX=targetY=0;dirty=true;
  }
  if(key==='all'){action('restart');return;}
  if(key==='angle'||key==='titleSize'||key==='zoom')dirty=true;
  wake();
}
function action(kind){
  if(kind==='restart'){
    time=0;camStart=lampStart=0;signalStart=-Infinity;video.pause();films[0].reveal=0;timing.reset();moveX=moveY=targetX=targetY=0;
    if(video.readyState)video.currentTime=0;
  }else if(kind==='camera')camStart=time;
  else if(kind==='projectors'){lampStart=time;signalStart=-Infinity;}
  else if(kind==='signals')signalStart=time;
  else timing.trigger(kind);
  cues=createCues(cfg,signalStart-lampStart);
  setMotion(true);
}
const editor=makeEditor({settings:cfg,defaults,films,onChange:change,action});
cues=createCues(cfg);
$('desk').hidden=editor.shared;
function playPreview(){
  if(playing&&!document.hidden&&!blocked&&video.src&&films[0].reveal>0){
    video.muted=true;
    video.play().catch(()=>{});
  }
}
function sleep(){
  cancelAnimationFrame(wantFrame);wantFrame=0;last=null;video.pause();
}
function setMotion(value){
  playing=value;
  $('motion-icon').setAttribute('d',value?'M8 5v14M16 5v14':'M6 4l13 8-13 8z');
  $('motion').title=(value?'Пауза':'Продолжить')+' (пробел)';
  $('motion').setAttribute('aria-label',value?'Пауза':'Продолжить');
  if(value)playPreview();else video.pause();
  last=null;wake();
}
function full(){
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
  else if(document.fullscreenEnabled)document.documentElement.requestFullscreen().catch(()=>{});
}
$('full').hidden=!document.fullscreenEnabled;
$('full').onclick=full;
$('edit').onclick=()=>editor.toggle();
$('motion').onclick=()=>setMotion(!playing);
$('restart').onclick=$('wordmark').onclick=()=>action('restart');
$('about').onclick=()=>player.about();
$('contact').onclick=()=>player.contact();
document.addEventListener('keydown',e=>{
  if(blocked||e.metaKey||e.ctrlKey||e.altKey||e.repeat||e.target.matches('input,textarea,select'))return;
  if(e.code==='KeyH')editor.toggle();
  else if(e.code==='KeyR')action('restart');
  else if(e.code==='KeyF')full();
  else if(e.code==='KeyG')action('fault');
  else if(e.code==='Space'&&!e.target.matches('button:focus-visible'))setMotion(!playing);
  else if(e.code==='Escape')editor.toggle(false);
  else return;
  e.preventDefault();
});
for(const s of films){
  const b=s.button=document.createElement('button');
  b.dataset.id=s.id;
  b.setAttribute('aria-label','Play '+s.title+({'02':' opening cinematic','04':' announcement trailer','05':' — Metropoliten'}[s.id]||''));
  b.setAttribute('aria-haspopup','dialog');
  const label=document.createElement('span');label.textContent=s.title;b.append(label);
  b.style.setProperty('--art','url('+(s.hero?'reel.jpg':s.id+'.webp')+')');
  $('works').append(b);
  b.onpointerenter=e=>{if(e.pointerType!=='touch')s.over=true;wake();};
  b.onpointerdown=()=>{s.over=true;wake();};
  b.onpointerleave=b.onpointercancel=()=>{s.over=false;wake();};
  b.onfocus=()=>{s.key=b.matches(':focus-visible');wake();};
  b.onblur=()=>{s.key=false;wake();};
  b.onclick=e=>{s.over=false;s.key=false;player.open(s.id,e);};
}
stage.addEventListener('pointermove',e=>{
  if(e.pointerType==='touch'||blocked||e.target.closest('#desk,#mast'))return;
  targetX=clamp(e.clientX/width*2-1,-1,1);
  targetY=clamp(e.clientY/height*2-1,-1,1);
},{passive:true});
stage.onpointerleave=()=>{targetX=targetY=0;};
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)sleep();else{playPreview();wake();}
});
new ResizeObserver(()=>{dirty=true;wake();}).observe(stage);
function resize(){
  width=stage.clientWidth;height=stage.clientHeight;ratio=width/height;
  mobile=ratio<1.04;tablet=mobile&&ratio>.64;
  const dpr=Math.min(devicePixelRatio||1,2.25,Math.sqrt((mobile?1500000:2680000)/(width*height)))*quality;
  renderer?.resize(Math.max(8,Math.round(width*dpr)),Math.max(8,Math.round(height*dpr)));
  const stretch=mobile?(tablet?1.12:1.25):1;
  for(const s of films){
    let [x,y,w,h,z]=s.layout;
    if(mobile){
      if(s.hero){x=.5;y=.267;w=tablet?.8:.96;h=.184;z=13.7;}
      else if(s.feature){x=.5;y=.456;w=tablet?.55:.715;h=.126;z=12;}
      else{
        const col=tablet?3:2,i=s.i-2,row=Math.floor(i/col);
        x=.5+(i%col-(col-1)*.5)*(tablet?.295:.438);
        y=tablet?.629+row*.15:.601+row*.110;w=tablet?.29:.421;h=tablet?.108:.083;
        z=10.6-row*.6;
      }
    }else{
      const k=clamp(1.76/ratio,.83,1.34);
      if(s.hero)w*=k;
      else h*=clamp(ratio/1.53,.81,1.04);
    }
    const a=ratio*w/h,src=s.image.naturalWidth/s.image.naturalHeight;
    const us=Math.min(a/src,1),vs=Math.min(src/a,1);
    const ox=({'07':.408,'04':.554,'03':.56})[s.id]||.5;
    const oy=({'01':.17,'07':.2,'05':.405})[s.id]||.5;
    s.crop=[(1-us)*ox,(1-vs)*oy,us,vs];s.cropDirty=true;
    s.base=[x,y,w,h,z];
    s.lamps=s.fixtures.map(i=>{
      const [x,y,z]=hallPlan.lamps[i];
      return [.5+x*1.1/(z*16/9)*stretch,(.5+y*1.1/z)*(mobile?1.24:1.)];
    });
  }
  dirty=false;
}
function camera(){
  const span=cfg.duration||.00001;
  const pos=cfg.duration?clamp((time-camStart)/span):1;
  const back=cfg.distance*.082*sq(1-pos)*(1+.45*pos);
  const ax=moveX*cfg.panX*rad,ay=moveY*cfg.panY*rad;
  const sx=Math.sin(ax),cx=Math.cos(ax),sy=Math.sin(ay),cy=Math.cos(ay);
  const zoom=cfg.zoom*.01;
  const focal=1.1;
  const a=clamp(ratio,.84,2.45);
  const truck=-sx*10.4*cfg.parallax*.01,dolly=-sy*9.1*cfg.parallax*.01;
  const lens=[a/(16/9)*(mobile?(tablet?1.12:1.25):1),mobile?1.24:1,mobile?.12/focal:0,focal*zoom];
  function project(x,y,z){
    const u=(x-.5)*a*z/focal-truck,v=(y-.5)*z/focal-dolly,d=z+back;
    const hd=d*cx+u*sx;
    const X=(u*cx-d*sx)*focal*zoom/a,Y=(v*cy-hd*sy)*focal*zoom;
    return [2*X,-2*Y,hd*cy+v*sy];
  }
  function stagePoint(x,z){
    const y=.5+(hallPlan.level*lens[1]/z+lens[2])*focal;
    return project(x,y,z);
  }
  return {project,stagePoint,zoom,mobile,lampZ:11.6,a,focal,axis:[sx,cx,sy,cy],eye:[truck,dolly,-back,a],lens};
}
function sq(x){return x*x;}
function layout(s,cam,fx,dt){
  const [x,y,w,h,z]=s.base;
  const want=s.over||s.key?1:0;
  s.hover+= (want-s.hover)*(1-Math.exp(-dt*12.3));
  if(Math.abs(s.hover-want)<.0008||!playing)s.hover=want;
  const scale=1+cfg.hover*.01*s.hover*(s.hero?.56:1);
  s.cx=x+fx.x*w/1600;s.cy=y+fx.y*h/900-.008*s.hover;
  s.w=w*scale;s.h=h*scale;s.z=z;s.fx=fx;
  const age=time-lampStart-cues[s.id].start;
  const delta=time-lampStart-cues[s.id].preview;
  const reveal=cfg.signalFade?smooth(delta/cfg.signalFade):Number(delta>=0);
  const old=s.reveal>0;
  s.reveal=reveal;
  if(s.hero&&old!==(reveal>0)){
    if(reveal>0)playPreview();else video.pause();
  }
  const ignition=smooth(age/cfg.fade);
  s.power=ignition*cfg.brightness*.01*Math.sqrt(fx.ev)*(1+.12*s.hover);
  const dark=s.power<.0001;
  if(s.button.disabled!==dark){
    s.button.disabled=dark;
    if(dark)s.over=s.key=false;
  }
  const tilt=Math.tan((.5-x)*2.1*rad*cfg.angle);
  const plane=(u,v)=>{
    const dx=(u-.5)*s.w, dz=dx*cam.a*tilt/cam.focal;
    const px=s.cx+dx/(1+dz),py=s.cy+(v-.5)*s.h/(1+dz);
    return cam.project(px,py,z*(1+dz));
  };
  s.point=plane;
  const titleH=mobile?(s.hero?.021:s.feature?.017:.0145):(s.hero?.032:s.feature?.021:.018);
  s.labelWidth=(s.hero?(mobile?.66:.51):s.feature?.69:.865)*cfg.titleSize*.01;
  const labelH=titleH*scale*cfg.titleSize*.01*2.03;
  const offset=(mobile?.008:.012)+titleH*.37;
  const titleY=1+offset*scale/s.h;
  s.text=(u,v)=>plane(.5+(u-.5)*s.labelWidth,titleY+(v-.5)*labelH/s.h);
  const shape=[plane(.035,.035),plane(.965,.035),plane(.035,titleY+titleH*.6/s.h),plane(.965,titleY+titleH*.6/s.h)];
  const xs=shape.map(c=>(1+c[0]/c[2])*.5*width),ys=shape.map(c=>(1-c[1]/c[2])*.5*height);
  const left=Math.min(...xs),top=Math.min(...ys);
  const bw=Math.max(...xs)-left,bh=Math.max(...ys)-top;
  const tr='translate3d('+left.toFixed(2)+'px,'+top.toFixed(2)+'px,0) scale('+(bw/100).toFixed(4)+','+(bh/100).toFixed(4)+')';
  if(s.tr!==tr){s.button.style.transform=tr;s.tr=tr;}
  if(s.scale!==scale){
    s.button.dataset.scale=scale.toFixed(4);
    s.button.style.zIndex=String(1+Math.round(s.hover*15));
    s.scale=scale;
  }
  if(!renderer){
    s.button.style.opacity=Math.min(1,s.power);
    s.button.classList.toggle('waiting',s.reveal<.5);
  }
  return Math.abs(want-s.hover)>.001;
}
function wake(){if(ready&&!blocked&&!document.hidden&&!wantFrame)wantFrame=requestAnimationFrame(draw);}
function draw(now){
  wantFrame=0;
  if(blocked||document.hidden)return;
  const step=last===null?0:(now-last)*.001;
  if(playing&&last!==null&&step<.009){wake();return;}
  last=now;
  const dt=clamp(step,0,.1);
  if(playing)time+=dt;
  if(dirty)resize();
  if(playing){
    const ease=1-Math.exp(-dt/cfg.smooth);
    moveX+=(targetX-moveX)*ease;moveY+=(targetY-moveY)*ease;
  }
  const cam=camera(),fx=timing.sample(time,cfg);
  let hover=false;
  for(const s of films)if(layout(s,cam,fx[s.i],dt))hover=true;
  renderer?.render(cam,cfg,time);
  if(playing&&step>.0&&step<.25){
    period+=step;frames++;
    if(period>1.55){
      const fps=frames/period;
      document.body.dataset.fps=Math.round(fps);
      if(fps<38&&quality>.59){quality=Math.max(.59,quality-.15);dirty=true;}
      else if(fps>56&&quality<1){quality=Math.min(1,quality+.045);dirty=true;}
      period=frames=0;
    }
  }
  if(playing||hover)wake();
}
function load(path){
  const img=new Image();
  img.src=path;
  return img.decode().then(()=>img);
}
async function boot(){
  await Promise.all([load('hall.webp').then(a=>room=a),load('no-signal.webp').then(a=>signalImage=a),document.fonts.load('550 61px Inter','SHOWREEL'),
    ...films.map(async s=>s.image=await load(s.hero?'reel.jpg':s.id+'.webp'))]);
  try{
    renderer=makeStage(canvas,films,room,video,signalImage);
    document.body.dataset.engine='gl';
    canvas.hidden=false;
  }catch(e){
    console.warn(e);renderer=null;canvas.hidden=true;
    stage.classList.add('flat');document.body.dataset.engine='flat';
  }
  video.src=(Math.min(innerWidth,innerHeight)<570||navigator.connection?.saveData)?'reel-s.mp4':'reel.mp4';
  video.autoplay=false;video.preload='auto';video.muted=true;
  ready=true;$('loading').hidden=true;
  setMotion(playing);
  document.body.dataset.ready='true';
}
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();ready=false;sleep();});
canvas.addEventListener('webglcontextrestored',()=>{dirty=true;for(const s of films)s.oldPhase=-1;boot();});
boot().catch(err=>{console.error(err);$('notice').hidden=false;$('notice').textContent='Could not load the auditorium. Please reload this page.';});
})();
