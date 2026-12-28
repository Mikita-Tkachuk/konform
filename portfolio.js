'use strict';
const $ = s => document.querySelector(s);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const loop = $('#loop'), toggle = $('#toggle'), meter = $('.line i');
const works = Array.from(document.querySelectorAll('.work'));
const cinema = $('#cinema'), stage = $('.stage'), screen = $('.screen');
const playButton = $('#play-film'), resume = $('#resume'), expand = $('#expand');
const notice = $('.notice'), scrub = $('.scrub'), volume = $('#volume');
const reel = {title:'Showreel', file:loop.dataset.file, poster:loop.getAttribute('poster'), start:0, duration:'01:27'};
const lineTime = $('.elapsed span');
const pad = n => String(n).padStart(2,'0');
const time = t => pad(Math.floor(t/60)) + ':' + pad(Math.floor(t%60));
const films = works.map((work,i) => ({
  title:work.querySelector('.title').textContent, file:work.dataset.src, id:work.dataset.film,
  type:work.querySelector('.detail span').textContent, poster:work.querySelector('img').getAttribute('src'),
  start:Number(work.dataset.start)||0, duration:work.querySelector('.runtime').textContent, i
}));
function icon(button,id,label){
  button.querySelector('use').setAttribute('href','#'+id);
  button.setAttribute('aria-label',label);
  button.title=label;
}
let auto=true, onscreen=true, meterFrame=0;
function previewTick(){
  meter.style.transform='scaleX('+(loop.duration?loop.currentTime/loop.duration:0)+')';
  if(!loop.paused&&!document.hidden)meterFrame=requestAnimationFrame(previewTick);
}
function previewState(){
  icon(toggle,loop.paused?'play':'pause',loop.paused?'Play preview':'Pause preview');
  cancelAnimationFrame(meterFrame);
  previewTick();
}
function updateLoop(){
  loop.muted=true;
  if(!auto||!onscreen||document.hidden||cinema.open){loop.pause();return;}
  loop.play().catch(previewState);
}

// The preview and full player share the same 1080p assets. There is no low-res rendition.
function mount(video,file,start,onError){
  let instance=null,disposed=false,first=true;
  const playlist=file.endsWith('.m3u8');
  function initialPosition(){
    if(!first||!video.readyState)return;
    first=false;
    if(start>0&&Math.abs(video.currentTime-start)>.15)video.currentTime=start;
  }
  function failed(){if(!disposed&&video.error)onError()}
  video.addEventListener('loadedmetadata',initialPosition);
  video.addEventListener('error',failed);
  if(playlist && window.Hls && Hls.isSupported()){
    instance=new Hls({startPosition:start,enableWorker:false,maxBufferLength:video===loop?9:15,
      maxMaxBufferLength:24,backBufferLength:14,maxBufferSize:20000000});
    instance.on(Hls.Events.ERROR,(_,event)=>{if(!disposed&&event.fatal)onError()});
    instance.loadSource(file);
    instance.attachMedia(video);
  }else if(!playlist||video.canPlayType('application/vnd.apple.mpegurl')){
    video.src=file+(start>0&&!playlist?'#t='+start:'');
  }else queueMicrotask(()=>{if(!disposed)onError()});
  return ()=>{
    disposed=true;
    video.removeEventListener('loadedmetadata',initialPosition);
    video.removeEventListener('error',failed);
    video.pause();
    instance?.destroy();
    video.removeAttribute('src');video.load();
  };
}
let previewBroken=false;
function previewError(){
  previewBroken=true;loop.pause();previewState();
}
let clearPreview=mount(loop,reel.file,16.25,previewError);
loop.addEventListener('timeupdate',()=>{
  if(loop.currentTime>=77.65&&!loop.seeking)loop.currentTime=6.3;
  lineTime.textContent=time(loop.currentTime);
});
loop.addEventListener('ended',()=>{loop.currentTime=6.3;updateLoop()});
loop.addEventListener('playing',()=>{if(!auto||cinema.open||!onscreen)loop.pause();previewState()});
loop.addEventListener('pause',previewState);
toggle.addEventListener('click',()=>{
  auto=loop.paused||previewBroken;
  if(previewBroken){
    clearPreview();previewBroken=false;
    clearPreview=mount(loop,reel.file,16.25,previewError);
  }
  updateLoop();
});
document.addEventListener('visibilitychange',updateLoop);
if('IntersectionObserver' in window)new IntersectionObserver(items=>{
  onscreen=items[0].isIntersecting;updateLoop();
}).observe($('.reel'));
updateLoop();

let active=null, stamp=0, hideTimer, bufferingTimer, wasFull=false, returning=false;
let seeking=false,resumeSeek=false,failed=false,previousGain=1,clearPlayer=null;
let pending=null,lastGood=0;
const fullscreen=()=>document.fullscreenElement||document.webkitFullscreenElement;
function syncFull(){
  const actual=!!fullscreen();
  icon(expand,actual?'shrink':'full',actual?'Exit fullscreen':'Enter fullscreen');
  if(wasFull&&!actual&&active===reel&&!returning){closeCinema();return}
  wasFull=actual;
}
function reveal(){
  stage.classList.remove('idle');
  clearTimeout(hideTimer);
  if(!screen.paused&&!seeking)hideTimer=setTimeout(()=>{
    if(!screen.paused&&!seeking)stage.classList.add('idle');
  },2400);
}
function requestFull(){
  if(active===reel)cinema.classList.add('fill');
  const enter=stage.requestFullscreen||stage.webkitRequestFullscreen;
  const native=()=>{
    if(!cinema.open)return;
    if(screen.webkitEnterFullscreen&&screen.readyState>0){
      try{screen.webkitEnterFullscreen();return}catch{}
    }
    cinema.classList.add('fill');
    icon(expand,'shrink','Exit fullscreen');
  };
  if(!enter){native();return}
  try{const task=enter.call(stage);if(task)task.catch(native)}catch{native()}
}
function exitFull(){
  const leave=document.exitFullscreen||document.webkitExitFullscreen;
  if(fullscreen()&&leave){try{const p=leave.call(document);if(p)p.catch(()=>{})}catch{}}
  cinema.classList.remove('fill');
  icon(expand,'full','Enter fullscreen');
}
function releaseMedia(){
  ++stamp;clearTimeout(hideTimer);clearTimeout(bufferingTimer);
  if(clearPlayer){clearPlayer();clearPlayer=null}
  stage.classList.remove('idle');
  notice.hidden=resume.hidden=scrub.disabled=true;
  failed=seeking=resumeSeek=false;
  pending=null;
}
function closeCinema(){
  if(!cinema.open||returning)return;
  returning=true;active=null;wasFull=false;
  exitFull();releaseMedia();cinema.close();returning=false;updateLoop();
}
function report(message){notice.textContent=message;notice.hidden=!message}
function mediaError(){
  if(!active||failed)return;
  failed=true;clearTimeout(bufferingTimer);
  screen.pause();scrub.disabled=true;
  resume.hidden=false;report('Playback interrupted. Press play to retry.');
  stage.classList.remove('idle');
}
function playMedia(){
  if(!active)return;
  if(failed){openMovie(active,false,pending??lastGood);return}
  const key=stamp;
  if(screen.ended&&pending===null)screen.currentTime=active.start;
  screen.play().catch(err=>{
    if(key!==stamp||err.name==='AbortError'||!active)return;
    if(err.name==='NotAllowedError'){resume.hidden=false;report('');reveal()}
    else if(screen.error)mediaError();
  });
}
function togglePlay(){if(screen.paused)playMedia();else screen.pause()}
function audioState(){
  const off=screen.muted||screen.volume===0;
  volume.value=off?0:screen.volume;
  volume.style.setProperty('--pos',(Number(volume.value)*100)+'%');
  icon($('#mute'),off?'silent':'sound',off?'Unmute':'Mute');
}
function setVolume(value){
  const level=Math.min(1,Math.max(0,value));
  try{screen.volume=level}catch{}
  if(level>0)previousGain=level;
  screen.muted=level===0;audioState();
}
function fullSound(){screen.defaultMuted=false;screen.muted=false;setVolume(1)}
function drawTime(t){
  scrub.value=t;
  scrub.style.setProperty('--pos',(t/Number(scrub.max)*100)+'%');
  scrub.setAttribute('aria-valuetext',time(t)+' of '+time(screen.duration));
  $('#current').textContent=time(t);
}
function timeline(){
  if(!active||failed||seeking||!screen.readyState||!Number.isFinite(screen.duration)||screen.duration<=0)return;
  scrub.disabled=false;scrub.max=screen.duration;
  $('#end').textContent=time(Math.round(screen.duration));
  if(pending!==null){
    if(screen.seeking||screen.currentTime<pending-.6){drawTime(pending);return}
    pending=null;
  }
  lastGood=screen.currentTime;drawTime(lastGood);
}
function seekTo(t,play){
  if(!active||scrub.disabled)return;
  pending=Math.max(0,Math.min(t,screen.duration-.05));
  drawTime(pending);
  screen.currentTime=pending;
  if(play)playMedia();else resume.hidden=false;
  reveal();
}
function openMovie(movie,full=false,start=movie.start){
  active=null;releaseMedia();active=movie;wasFull=!!fullscreen();
  loop.pause();
  screen.poster=movie.poster;
  $('#film-title').textContent=movie===reel?'KONFORM — Showreel':movie.title+' · '+movie.type;
  $('.role-note').hidden=movie.id!=='02';
  $('#next-film').hidden=movie===reel;$('#reset-film').hidden=!movie.start;
  $('#current').textContent=time(start);$('#end').textContent=movie.duration;
  scrub.value=0;scrub.style.setProperty('--pos','0%');
  if(!cinema.open)cinema.showModal();
  fullSound();
  lastGood=start;
  clearPlayer=mount(screen,movie.file,start,mediaError);
  playMedia();
  if(full)requestFull();
  stage.focus({preventScroll:true});reveal();
}
$('.launch').addEventListener('click',()=>openMovie(reel,true));
works.forEach((card,i)=>card.addEventListener('click',()=>openMovie(films[i])));
$('#close-film').addEventListener('click',closeCinema);
cinema.addEventListener('cancel',e=>{e.preventDefault();closeCinema()});
cinema.addEventListener('click',e=>{if(e.target===cinema)closeCinema()});
$('#next-film').addEventListener('click',()=>{if(active&&active!==reel)openMovie(films[(active.i+1)%films.length])});
$('#reset-film').addEventListener('click',()=>{seekTo(active.start,true)});
$('#mute').addEventListener('click',()=>setVolume(screen.muted||screen.volume===0?previousGain:0));
volume.addEventListener('input',()=>setVolume(Number(volume.value)));
screen.addEventListener('volumechange',audioState);
expand.addEventListener('click',()=>{
  if(fullscreen()||cinema.classList.contains('fill')){
    if(active===reel)closeCinema();else exitFull();
  }else{
    if(active===reel){screen.currentTime=0;fullSound();playMedia()}
    requestFull();
  }
});
['fullscreenchange','webkitfullscreenchange'].forEach(event=>document.addEventListener(event,syncFull));
screen.addEventListener('webkitendfullscreen',()=>{if(active===reel)closeCinema()});
for(const event of ['loadedmetadata','durationchange','timeupdate','seeked','canplay'])screen.addEventListener(event,timeline);
screen.addEventListener('play',()=>{
  icon(playButton,'pause','Pause');resume.hidden=true;reveal();
});
screen.addEventListener('waiting',()=>{
  clearTimeout(bufferingTimer);
  bufferingTimer=setTimeout(()=>{if(active&&!screen.paused&&screen.readyState<3)report('Loading…')},1100);
});
screen.addEventListener('playing',()=>{clearTimeout(bufferingTimer);report('');resume.hidden=true;reveal()});
screen.addEventListener('pause',()=>{
  if(!active)return;
  icon(playButton,'play','Play');if(!failed)report('');
  resume.hidden=seeking;reveal();
});
playButton.addEventListener('click',togglePlay);
resume.addEventListener('click',playMedia);
screen.addEventListener('click',()=>{if(stage.classList.contains('idle'))reveal();else togglePlay()});
stage.addEventListener('pointermove',e=>{if(e.pointerType!=='touch')reveal()});
stage.addEventListener('focusin',reveal);
stage.addEventListener('keydown',e=>{
  reveal();
  if(e.target===volume&&e.key.startsWith('Arrow'))return;
  if(e.target.matches('button')&&['Enter',' '].includes(e.key))return;

  switch(e.key.toLowerCase()){
    case ' ':case 'k':togglePlay();break;
    case 'f':expand.click();break;
    case 'm':$('#mute').click();break;
    case 'arrowright':case 'arrowleft':
      seekTo((pending??screen.currentTime)+(e.key==='ArrowRight'?5:-5),!screen.paused);break;
    case 'arrowup':case 'arrowdown':setVolume(screen.volume+(e.key==='ArrowUp'?.05:-.05));break;
    default:return;
  }
  e.preventDefault();
});

// Keep the thumb under the pointer. Commit only one seek on release, so a
// delayed segment cannot replace the user's target while dragging.
scrub.addEventListener('pointerdown',e=>{
  if(scrub.disabled||!e.isPrimary||e.button!==0)return;
  seeking=true;resumeSeek=!screen.paused;
  screen.pause();resume.hidden=true;reveal();
});
scrub.addEventListener('input',()=>{
  if(seeking)drawTime(Number(scrub.value));
  else seekTo(Number(scrub.value),!screen.paused);
});
function finishSeek(){
  if(!seeking)return;
  seeking=false;
  seekTo(Number(scrub.value),resumeSeek);
  resumeSeek=false;
}
window.addEventListener('pointerup',finishSeek);
window.addEventListener('pointercancel',finishSeek);
window.addEventListener('blur',finishSeek);
scrub.addEventListener('change',finishSeek);
works.forEach(work=>{
  const art=work.querySelector('.art');
  let stills=[],timer=0,frame=0;
  function showNext(){
    const which=frame++%3;
    if(!stills[which]){
      const still=new Image();
      still.className='still';still.alt='';still.decoding='async';
      still.src='assets/stills/'+work.dataset.film+'-'+(which+1)+'.webp';
      art.appendChild(still);stills[which]=still;
    }
    const selected=stills[which];
    selected.decode().then(()=>{
      if(!timer||frame%3!==(which+1)%3)return;
      stills.forEach(img=>img.classList.toggle('visible',img===selected));
    }).catch(()=>{});
    timer=setTimeout(showNext,1250);
  }
  function start(){
    if(!timer&&!cinema.open&&!reduced.matches){frame=0;timer=setTimeout(showNext,160)}
  }
  function stop(){
    clearTimeout(timer);timer=0;
    stills.forEach(img=>img.classList.remove('visible'));
  }
  work.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')start()});
  work.addEventListener('pointerleave',stop);
  work.addEventListener('focus',()=>{if(work.matches(':focus-visible'))start()});
  work.addEventListener('blur',stop);
  work.addEventListener('click',stop);
  work.addEventListener('pointermove',e=>{
    if(reduced.matches||e.pointerType!=='mouse')return;
    const rect=art.getBoundingClientRect();
    art.style.setProperty('--x',(e.clientX-rect.x)+'px');
    art.style.setProperty('--y',(e.clientY-rect.y)+'px');
  });
});
if(!reduced.matches&&'IntersectionObserver' in window){
  const entryObserver=new IntersectionObserver(items=>{
    for(const entry of items)if(entry.isIntersecting){
      const el=entry.target;
      const delay=(works.indexOf(el)%5)*52;
      setTimeout(()=>el.classList.remove('entering'),delay);
      entryObserver.unobserve(el);
    }
  },{rootMargin:'60px'});
  works.forEach(el=>{el.classList.add('entering');entryObserver.observe(el)});
}


(function atmosphere(){
  const canvas=$('#atmosphere'),ctx=canvas.getContext('2d',{alpha:true});
  if(!ctx)return;
  let seed=1057;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  // Cache irregular flecks at different distances from the focal plane.
  const sprites=Array.from({length:16},(_,i)=>{
    const el=document.createElement('canvas'),s=el.width=el.height=90;
    const pen=el.getContext('2d');
    pen.fillStyle=i%8===0?'#d69867':['#ede7d4','#9d917e','#d1c5af','#bab6aa'][i%4];
    pen.translate(45,45);pen.rotate(rand()*Math.PI);
    pen.filter='blur('+[.1,2.7,6,11][Math.floor(i/4)]+'px)';
    pen.beginPath();
    for(let n=0;n<7;n++){
      const a=n*Math.PI*2/7,r=11+rand()*18;
      pen.lineTo(Math.cos(a)*r,Math.sin(a)*r*.57);
    }
    pen.closePath();pen.fill();return el;
  });
  const dust=Array.from({length:390},(_,i)=>{
    const x=rand(),type=i%23===0?3:i%8===0?2:i%3===0?1:0;
    return {type,sprite:sprites[type*4+Math.floor(rand()*4)],side:i%2,x:x*x,y:rand(),phase:rand()*Math.PI*2,
      speed:rand()*.65+.55,size:[2.3,4.2,9,23][type]*(.4+rand()*.96),strength:[.83,.62,.47,.29][type]*(.35+rand()*.64)};
  });
  let w,h,scale,request,prev=0,y=scrollY,clock=0;
  function fit(){
    w=innerWidth;h=innerHeight;scale=Math.min(devicePixelRatio||1,2);
    canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
    ctx.setTransform(scale,0,0,scale,0,0);draw();
  }
  function draw(){
    ctx.clearRect(0,0,w,h);
    const len=w<760?148:dust.length,period=h+120;
    for(let i=0;i<len;i++){
      const p=dust[i],k=p.type;
      const distance=p.x*Math.min(270,w*.17)+Math.sin(clock*p.speed*.22+p.phase)*(12+k*7);
      const px=p.side?w-distance:distance;
      const py=((p.y*period-y*(.095+.118*k)*p.speed+clock*p.speed*(3+k*2.7))%period+period)%period-60;
      const r=p.size*(w<=620?.73:1);
      ctx.globalAlpha=p.strength*(.78+.22*Math.sin(p.phase+clock*p.speed))*(1-p.x*.9);
      ctx.drawImage(p.sprite,px-r,py-r,r*2,r*2);
    }
  }
  function tick(now){
    if(now-prev>30){clock+=Math.min(.08,(now-prev)/1000);prev=now;y+=(scrollY-y)*.25;draw()}
    request=requestAnimationFrame(tick);
  }
  function refresh(){
    cancelAnimationFrame(request);
    if(!document.hidden&&!cinema.open&&!reduced.matches)request=requestAnimationFrame(tick);
    else draw();
  }
  window.addEventListener('resize',fit);
  document.addEventListener('visibilitychange',refresh);
  reduced.addEventListener('change',refresh);
  new MutationObserver(refresh).observe(cinema,{attributes:true,attributeFilter:['open']});
  fit();refresh();
})();
