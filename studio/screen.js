// The scene is projected through a single virtual lens. Film, titles, reflections,
// the auditorium and overhead fixtures use the same camera and clock.
window.makeStage = function makeStage(canvas, group, roomImage, video, signalImage) {
  'use strict';
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:devicePixelRatio<1.5,depth:true,stencil:false,
    preserveDrawingBuffer:false,premultipliedAlpha:false,powerPreference:'high-performance'});
  if(!gl)throw Error('WebGL 2 unavailable');
  const T=gl.TEXTURE_2D, B=gl.ARRAY_BUFFER;
  const vertex=`#version 300 es
    layout(location=0) in vec3 position;
    layout(location=1) in vec2 uv;
    out vec2 p;
    void main(){p=uv;gl_Position=vec4(position.xy,0.,position.z);}`;
  const base=`#version 300 es
    precision highp float;
    in vec2 p;
    out vec4 pixel;
    uniform sampler2D tex,air,missing;
    uniform vec4 trails;
    uniform vec2 reveal;
    uniform vec4 view,params,optics,fault,effect,rgb,vertical,windowUV;
    #define time view.x
    #define exposure params.x
    #define hover params.y
    #define strength params.z
    #define seed params.w
    #define mist optics.x
    #define lines optics.y
    #define lights optics.z
    #define mirror optics.w
    float sq(float x){return x*x;}
    float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
    float sat(float x){return clamp(x,0.,1.);}
    float noise(vec2 q){return textureLod(air,(q+.5)/256.,0.).r;}
    float hash(float x){return fract(sin(mod(x,401.)*23.89)*5741.79);}
    float grain(){return fract(52.982*fract(dot(gl_FragCoord.xy+floor(time*24.)*vec2(.72,.53),vec2(.06711056,.00583715))))-.5;}
    float smoothNoise(vec2 q){
      vec2 f=fract(q);
      return noise(floor(q)+f*f*(3.-2.*f));
    }
    float vapor(vec2 q){
      q+=vec2(-.106,.084)*time;
      vec2 w=vec2(smoothNoise(q),smoothNoise(q*1.38+time*.042));
      q+=w*1.45;
      mat2 m=mat2(1.63,1.3,-1.3,1.63);
      float n=.5*smoothNoise(q);
      q=m*q;
      n+=.27*smoothNoise(q-time*.046);
      q=m*q;
      n+=.15*smoothNoise(q+time*.072);
      return .13+2.9*sq(n+.08*noise(m*q));
    }
    vec3 plate(vec2 q,float l){return textureLod(tex,clamp(q,0.,1.),l).rgb;}
    float bell(float v){return exp(-v*v);}
    float stripe(float v,float w){return 1.-smoothstep(.0,w,abs(v));}
    vec3 raster(vec3 c){
      float y=lum(c);
      float a=cos(6.2831853*gl_FragCoord.y/(3.374*max(.84,view.z)));
      return c+mix(vec3(1.),c/max(.02,y),.6)*a*min(y*.31,.0205*lines*(1.-exp(-y*12.)));
    }
  `;
  // Regenerate the light texture only when a source frame or a held phase changes.
  const source=`
    void main(){
      vec2 v=p;
      float t=fault.x;
      float dir=fault.y;
      float axis=dir<.5?p.y:dir<1.5?p.x:dir<2.5?1.-p.x:1.-p.y;
      float frame=floor(t*42.)+fault.w;
      vec2 original=windowUV.xy+v*windowUV.zw;
      vec3 c=textureLod(tex,original,.0).rgb;
      float y=lum(c);
      vec3 base=max(vec3(.0),c-.026)*strength;
      base=mix(base,vec3(y),.052)+.19*pow(y,4.);
      if(fault.z>.001){
        vec3 soft=textureLod(tex,original,3.8).rgb;
        float contrast=abs(y-lum(soft));
        float subject=smoothstep(.01,.17,contrast)+.32*smoothstep(.12,.45,y);
        float band=floor(axis*78.);
        float slip=hash(band+frame*81.);
        float split=(bell((t-.1)*18.)+.8*bell((t-.72)*25.))*step(.77,slip)*subject;
        vec2 shift=dir<.5||dir>2.5?vec2(1.,0.):vec2(0.,1.);
        vec3 offset=textureLod(tex,original+.025*(slip-.91)*7.*shift,0.).rgb;
        float index=floor(y*4.)+step(y,lum(soft))+.5*floor(v.x*4.);
        float progress=axis-(t-.16)/.59+.006*index;
        float contact=(stripe(progress,.061)+.83*stripe(progress-.079,.011)+
          .6*stripe(axis-(t-.48)*2.5,.015))*sat(subject*1.42);
        float stay=hash(index*16.+frame);
        float retry=step(.81,stay)*.5+.23*step(.85,hash(frame+5.));
        float reload=smoothstep(.65,.94,t-.056*hash(index+fault.w));
        float visible=max(max(retry,reload),1.-smoothstep(0.,.09,t));
        vec3 dark=soft*(.07+.23*smoothstep(-.061,.014,y-lum(soft)))+base*(.09+.39*smoothstep(.72,.97,y));
        vec3 scanning=mix(dark,base,sat(visible+contact));
        scanning+=contact*(soft*.76+base*.45+vec3(contrast*.9));
        scanning=mix(scanning,offset,sat(split));
        base=mix(base,scanning,fault.z);
      }
      if(reveal.x<1.){
        // Keep the square reference undistorted at every cover aspect.
        float fit=clamp(.65+.24*reveal.y,.92,1.58);
        vec2 st=(p-.5)*fit/vec2(1.,reveal.y)+vec2(.51,.482);
        st.x=.5+.5*sign(st.x-.5)*(1.-abs(1.-2.*abs(st.x-.5)));
        vec3 card=textureLod(missing,st,1.).rgb;
        float gate=reveal.x;
        if(gate>0.){
          float line=noise(vec2(9.+seed,floor(v.y*78.)+floor(time*17.)));
          gate=smoothstep(.22,.77,gate+.33*(line-.5));
        }
        base=mix(card*vec3(.99,.97,1.),base,gate);
      }
      vec2 e=min(v,1.-v);
      float fuzz=noise(vec2(v.x*179.,seed))-.5;
      float vignette=1.-.94*smoothstep(.49,.69,length(v-.5));
      float edge=smoothstep(.0,.143+fuzz*.024,e.x)*smoothstep(.0,.161+fuzz*.074,e.y);
      pixel=vec4(base*edge*vignette*.68,1.);
    }`;
  // Copy separation and RGB ghosts share their offsets with the reflection.
  const ghost=`
    vec3 copies(vec3 c,vec2 q,float mip,vec2 offset,float count,float amount){
      if(count>.5){
        vec3 sum=vec3(0.);
        for(int i=1;i<=12;i++){
          if(float(i)>count)break;
          float d=float(i)/count;
          sum+=plate(q-offset*d,mip+.36*d)*(1.26-.6*d);
        }
        c=c*(1.-amount*.32)+sum*amount/sqrt(count);
      }
      return c;
    }
    vec3 chromatic(vec3 c,vec2 q,float mip,vec2 offset,float count,float amount){
      if(count>.5){
        vec3 split=vec3(0.);
        for(int i=1;i<=12;i++){
          if(float(i)>count)break;
          float d=float(i)/count;
          vec2 off=offset*d;
          split+=vec3(plate(q-off,mip).r,plate(q+off*.18,mip).g,plate(q+off,mip).b);
        }
        c=mix(c,split/count,min(.91,amount*1.34));
      }
      return c;
    }
    vec3 layers(vec2 q,float mip){
      vec3 c=plate(q,mip);
      c=copies(c,q,mip,vec2(effect.x,0.),effect.z,effect.w);
      c=copies(c,q,mip,vec2(0.,effect.y),vertical.x,vertical.y);
      c=chromatic(c,q,mip,vec2(rgb.x,0.),rgb.z,rgb.w);
      return chromatic(c,q,mip,vec2(0.,rgb.y),vertical.z,vertical.w);
    }`;
  const film=ghost+`
    void main(){
      vec2 q=p;
      float grit=grain();
      float e=min(q.y,1.-q.y), side=min(q.x,1.-q.x);
      float lane=q.x*trails.w;
      float rnd=noise(vec2(floor(lane)+seed,.12*time));
      float dist=abs(fract(lane)-.5);
      float wing=.18*trails.z;
      float fiber=(1.-smoothstep(.0,wing+fwidth(lane)*.4,dist))*(.2+.8*rnd);
      float flow=smoothNoise(vec2(q.x*22.+seed+time*.23,q.y*1.94-.43*time));
      vec3 raw=layers(q,view.w);
      vec3 blurred=plate(q,3.5);
      vec3 fine=max(vec3(0.),raw+(raw-blurred)*.16);
      vec3 spill=plate(vec2(clamp(q.x,.11,.89),clamp(q.y,.2,.8)),4.1);
      spill=mix(spill,plate(vec2(q.x,.5),4.8),.25);
      float ext=1.-smoothstep(-.025,.23,e);
      float reach=trails.y*(.075+.27*sq(rnd));
      float threads=(.1+sq(fiber)*.89)*(.25+.96*flow);
      float fade=exp(2.2*min(.0,e)/max(.001,reach))*(1.-smoothstep(.55,1.,-e/max(.001,reach)));
      vec3 glow=spill*threads*1.14*ext*fade*smoothstep(-.025,.14,side)*trails.x*min(1.,trails.y*8.);
      glow+=blurred*.056;
      vec3 c=(fine*(1.+grit*.064)+glow)*exposure;
      c=min(c,vec3(.78))+.22*(1.-exp(-4.54*max(vec3(0.),c-.78)));
      pixel=vec4(raster(c),0.);
    }`;
  const label=`
    void main(){
      vec2 v=p;
      float t=fault.x;
      float a=mix(1.,max(.14+.8*step(.69,hash(floor(p.x*17.)+floor(t*19.)+fault.w)),
        smoothstep(.62,.95,t)),fault.z);
      float ink=plate(v,view.w).r;
      float blur=plate(v,4.).r;
      vec3 c=vec3(1.,.865,.689)*(ink*1.1+blur*.42)*exposure*a;
      pixel=vec4(raster(c),0.);
    }`;
  const reflection=ghost+`
    void main(){
      float dist=p.y;
      float wave=noise(vec2(p.x*7.+seed,dist*93.));
      float band=noise(vec2(p.x*1.5+seed,dist*152.));
      float x=(p.x-.5)/(1.+dist*.24)+.5+(wave-.5)*(.058+.22*dist);
      float y=1.-dist+.18*(band-.5);
      vec3 c=layers(vec2(x,y),2.6+dist*1.8);
      float shine=(.21+.86*band)*(.42+.88*wave);
      float falloff=smoothstep(.0,.16,dist)*(1.-smoothstep(.2,1.,dist));
      c+=plate(vec2(x,.64),4.3)*.52;
      pixel=vec4(c*mirror*exposure*shine*falloff,0.);
   }`;
  const haze=`
    void main(){
      vec2 pos=p-.5;
      vec2 q=pos*vec2(4.2,2.7)+seed;
      float density=vapor(q);
      vec3 tint=plate(clamp(.5+pos*.4,.26,.74),5.4);
      float d=dot(pos,pos*vec2(2.6,2.45));
      vec3 c=tint*exp(-d)*(.025+.34*density*mist);
      pixel=vec4(c*exposure,0.);
    }`;
  // Rays fan out from a real lens. For each point integrate only the visible
  // image further down that ray, in linear RGB. windowUV describes its slope.
  const cone=`
    void main(){
      float along=p.y;
      float h=max(.001,along);
      float slope=(p.x-.5)/(h+.018);
      float start=windowUV.x,finish=windowUV.y;
      float width=windowUV.z;
      float offset=windowUV.w;
      float mid=(start+finish)*.5;
      float u=.5+offset+width*slope*mid;
      vec3 average=plate(vec2(.5,.46),7.);
      vec3 rays=vec3(0.);
      float begin=max(start,h);
      if(h<finish && h>.0){
        float span=finish-begin;
        for(int i=0;i<12;i++){
          float r=begin+span*(float(i)+.5)/12.;
          vec2 source=vec2(.5+offset+width*slope*r,(r-start)/(finish-start));
          vec3 a=plate(source,2.2);
          rays+=a*a*(.47+lum(a));
        }
        rays=sqrt(rays*span/(12.*(finish-start)));
      }
      float core=exp(-abs(u-.5)*5.);
      float threads=.56+.57*noise(vec2(u*68.,seed))+.53*sq(noise(vec2(u*176.,seed+4.)));
      float density=vapor(vec2(p.x*3.48,p.y*5.6)+seed);
      float falloff=.32/(.25+h);
      float strengthAir=.85+mist*(density*.91-.41);
      vec3 c=rays*threads*strengthAir*falloff*.71;
      c+=average*(core*.16+.055*bell((u-.5)*2.))*mist*density;
      float d=length(vec2((p.x-.5)*width*view.w,p.y));
      float lens=exp(-d*24.)+1.86*exp(-d*102.);
      c*=smoothstep(0.,.015,along)*(1.-smoothstep(.76,1.,h));
      c+=average*lens*1.47*smoothstep(-.074,-.005,along);
      c*=smoothstep(.0,.075,min(p.x,1.-p.x));
      pixel=vec4(c*lights*exposure,0.);
    }`;
  function compile(kind,src) {
    const shader=gl.createShader(kind);
    gl.shaderSource(shader,src);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    return shader;
  }
  const vert=compile(gl.VERTEX_SHADER,vertex);
  function program(code){
    const handle=gl.createProgram(),frag=compile(gl.FRAGMENT_SHADER,base+code);
    gl.attachShader(handle,vert);gl.attachShader(handle,frag);gl.linkProgram(handle);
    if(!gl.getProgramParameter(handle,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(handle));
    gl.deleteShader(frag);
    gl.useProgram(handle);
    const u={};
    for(const k of ['tex','air','missing','reveal','trails','view','params','optics','fault','effect','rgb','vertical','windowUV'])
      u[k]=gl.getUniformLocation(handle,k);
    gl.uniform1i(u.tex,0);gl.uniform1i(u.air,1);gl.uniform1i(u.missing,4);
    return {handle,u};
  }
  const pass={};
  for(const [key,code] of Object.entries({source,film,label,reflection,cone,haze}))pass[key]=program(code);
  gl.deleteShader(vert);
  const buffer=gl.createBuffer();
  gl.bindBuffer(B,buffer);
  gl.enableVertexAttribArray(0);gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(0,3,gl.FLOAT,false,20,0);
  gl.vertexAttribPointer(1,2,gl.FLOAT,false,20,12);
  gl.disable(gl.DITHER);gl.disable(gl.DEPTH_TEST);
  gl.blendFunc(gl.ONE,gl.ONE);
  gl.clearColor(0,0,0,1);
  function texture(mips=true,wrap=false){
    const tex=gl.createTexture();gl.bindTexture(T,tex);
    gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,mips?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
    gl.texParameteri(T,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    for(const v of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(T,v,wrap?gl.REPEAT:gl.CLAMP_TO_EDGE);
    return tex;
  }
  gl.activeTexture(gl.TEXTURE1);
  texture(false,true);
  const bytes=new Uint8Array(256*256);
  for(let i=0;i<bytes.length;i++)bytes[i]=Math.random()*256;
  gl.texImage2D(T,0,gl.R8,256,256,0,gl.RED,gl.UNSIGNED_BYTE,bytes);
  gl.activeTexture(gl.TEXTURE0);
  function upload(img,tex=texture()){
    gl.bindTexture(T,tex);
    gl.texImage2D(T,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
    gl.generateMipmap(T);
    return tex;
  }
  function target(w,h,mips){
    const tex=texture(mips),fb=gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    gl.texImage2D(T,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,T,tex,0);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Missing framebuffer');
    return {tex,fb,w,h};
  }
  function to(dest){
    gl.bindFramebuffer(gl.FRAMEBUFFER,dest?.fb||null);
    gl.viewport(0,0,dest?.w||canvas.width,dest?.h||canvas.height);
  }
  const backdrop=upload(roomImage);
  gl.activeTexture(gl.TEXTURE4);upload(signalImage);gl.activeTexture(gl.TEXTURE0);
  const drawRoom=buildAuditorium(gl,backdrop);
  gl.bindBuffer(B,buffer);
  function title(s){
    const cv=document.createElement('canvas'),text=s.label.toUpperCase();
    cv.width=1024;cv.height=160;
    const c=cv.getContext('2d',{alpha:false});
    c.fillStyle='#fff';c.textBaseline='middle';
    c.font='570 '+(s.hero?47:s.feature?77:71)+'px Inter, Arial, sans-serif';
    const widths=Array.from(text,l=>c.measureText(l).width);
    const actual=widths.reduce((a,b)=>a+b,0);
    const fit=s.hero?680:s.feature?800:958;
    const step=Math.max(9,(fit-actual)/(text.length-1));
    const stretch=Math.min(1,fit/(actual+step*(text.length-1)));
    c.setTransform(stretch,0,0,1,(1024-fit)/2,0);
    let x=0;
    for(let i=0;i<text.length;i++){c.fillText(text[i],x,80);x+=widths[i]+step;}
    return upload(cv);
  }
  for(const s of group){
    s.tex=upload(s.image);s.title=title(s);
    s.plate=target(s.hero?960:s.feature?640:384,s.hero?448:288,true);
  }
  let light,reflections,prevVideo=-1;
  function resize(w,h){
    canvas.width=w;canvas.height=h;
    for(const f of [light,reflections])if(f){gl.deleteTexture(f.tex);gl.deleteFramebuffer(f.fb);}
    light=target(Math.round(w*.52),Math.round(h*.52),true);
    reflections=target(Math.round(w*.61),Math.round(h*.53),false);
  }
  let cam,opt,t;
  const full=[-1,-1,1,0,0, 1,-1,1,1,0, -1,1,1,0,1, 1,1,1,1,1];
  function mesh(arr,mode=gl.TRIANGLE_STRIP){
    gl.bufferData(B,new Float32Array(arr),gl.STREAM_DRAW);
    gl.drawArrays(mode,0,arr.length/5);
  }
  function quad(pt,xa=0,ya=0,xb=1,yb=1){
    const a=pt(xa,ya),b=pt(xb,ya),c=pt(xa,yb),d=pt(xb,yb);
    mesh([...a,xa,ya,...b,xb,ya,...c,xa,yb,...d,xb,yb]);
  }
  function use(shader,tex,s,power,mip=0){
    const {handle,u}=shader;
    gl.useProgram(handle);
    gl.bindTexture(T,tex);
    gl.uniform4f(u.view,t,canvas.width,canvas.height/1080,mip);
    gl.uniform4f(u.optics,opt.fog*.01,opt.raster*.01,opt.rays*.01,opt.reflections*.01);
    if(s){
      const f=s.fx;
      if(u.reveal)gl.uniform2f(u.reveal,s.reveal,canvas.width*s.w/(canvas.height*s.h));
      if(u.trails)gl.uniform4f(u.trails,opt.trailPower*.01,opt.trailLength*.01,opt.trailWidth,opt.trailCount);
      gl.uniform4f(u.params,power,s.hover,s.gain,2.1+s.i*9.);
      gl.uniform4f(u.fault,f.phase,f.dir,f.depth,f.seed);
      if(u.effect)gl.uniform4f(u.effect,f.echo[0]/1600,f.echo[1]/900,f.echo[2],f.echo[3]);
      if(u.rgb)gl.uniform4f(u.rgb,f.rgb[0]/1600,f.rgb[1]/900,f.rgb[2],f.rgb[3]);
      if(u.vertical)gl.uniform4f(u.vertical,f.echo[4],f.echo[5],f.rgb[4],f.rgb[5]);
    }
    return u;
  }
  function update(s,frame){
    const f=s.fx,srcframe=s.hero?frame:-1;
    if(s.reveal===s.oldReveal&&f.seed===s.oldSeed&&f.phase===s.oldPhase&&f.depth===s.oldDepth&&s.oldFrame===srcframe&&!s.cropDirty)return;
    if(s.hero&&frame!==prevVideo&&frame>=0){
      upload(video,s.tex);prevVideo=frame;
    }
    s.oldReveal=s.reveal;s.oldSeed=f.seed;s.oldPhase=f.phase;s.oldDepth=f.depth;s.oldFrame=srcframe;s.cropDirty=false;
    to(s.plate);
    const u=use(pass.source,s.tex,s,1.);
    gl.uniform4fv(u.windowUV,s.crop);
    mesh(full);
    gl.bindTexture(T,s.plate.tex);gl.generateMipmap(T);
  }
  function beam(s,lamp){
    // Lamp and target in one projective coordinate system. Adjust width
    // for oblique rays before parameterising them from top to bottom.
    const x=lamp[0],y=lamp[1],dist=s.cy-y;
    if(dist<=0)return;
    const h=dist+s.h*.5, w=(s.w+Math.abs(x-s.cx)*s.h/dist)*1.32*h/dist;
    const u=use(pass.cone,s.plate.tex,s,s.power*(s.hero?.71:1.08),cam.a*s.w/h);
    gl.uniform4f(u.windowUV,(dist-s.h*.5)/h,1.,w/s.w,0.);
    quad((a,b)=>{
      const z=cam.lampZ+(s.z-cam.lampZ)*Math.max(0,Math.min(1,b*h/dist));
      return cam.project(x+(s.cx-x)*b*h/dist+(a-.5)*w,y+b*h,z).map(q=>q/z);
    },0,-.075,1,1);
  }
  function render(camera,settings,age){
    cam=camera;opt=settings;t=age;
    gl.activeTexture(gl.TEXTURE0);
    gl.disable(gl.BLEND);
    const frame=video.readyState>=2?Math.floor(video.currentTime*24.00001):-1;
    for(const s of group)if(s.power>.0001)update(s,frame);
    to(light);gl.clear(gl.COLOR_BUFFER_BIT);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
    for(const s of group){
      if(s.power<.0001)continue;
      if(opt.rays)for(const l of s.lamps)beam(s,l);
      use(pass.haze,s.plate.tex,s,s.power*(s.hero?.86:1.15));
      quad((x,y)=>s.point(x,y),-1.,-1.,2.,2.);
    }
    gl.activeTexture(gl.TEXTURE2);gl.bindTexture(T,light.tex);gl.generateMipmap(T);
    gl.activeTexture(gl.TEXTURE0);
    to(reflections);gl.clear(gl.COLOR_BUFFER_BIT);
    if(opt.reflections)for(const s of group){
      if(s.power<.0001)continue;
      use(pass.reflection,s.plate.tex,s,s.power*(s.hero?.38:1.28)*(cam.mobile?.65:1));
      quad((x,y)=>{
        const z=14.16-y*3.1*(1+s.hover*.34);
        return cam.stagePoint(.5+(s.cx-.5)*(1.+y*.05)+(x-.5)*s.w*1.12,z);
      },-.25,0,1.25,1);
    }
    to(null);gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE3);gl.bindTexture(T,reflections.tex);
    drawRoom(cam);
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_COLOR);
    for(const s of group){
      if(s.power<.0001)continue;
      const size=Math.max(1,s.w*canvas.width*cam.zoom);
      const mip=Math.max(.0,Math.log2(s.plate.w/size)-.32);
      use(pass.film,s.plate.tex,s,s.power*(s.hero?1.18:1.42),mip);
      const ex=Math.max(.16,Math.abs(s.fx.echo[0])/1600,Math.abs(s.fx.rgb[0])/1600);
      const ey=Math.max(.35*opt.trailLength*.01,.05,Math.abs(s.fx.echo[1])/900,Math.abs(s.fx.rgb[1])/900);
      quad(s.point,-ex,-ey,1+ex,1+ey);
      use(pass.label,s.title,s,s.power*.97,Math.max(0,Math.log2(1024/(size*s.labelWidth))-.22));
      quad(s.text);
    }
  }
  return {resize,render};
};
