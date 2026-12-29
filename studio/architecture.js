// Metres, Y down, Z towards the stage. Positions remain in world space;
// the virtual camera, projector lenses and floor use the same lens transform.
window.hallPlan = {
  lamps:[228,382,527,673,838,1008,1161,1297,1445].map(x=>
    [(x/1672-.5)*11.6*(16/9)/1.1,-3.825,11.6]),
  level:2.876
};
window.buildAuditorium = function buildAuditorium(gl,backdrop){
  const vertices=[];
  function tri(a,b,c,material){
    const u=b[0]-a[0],v=b[1]-a[1],w=b[2]-a[2];
    const x=c[0]-a[0],y=c[1]-a[1],z=c[2]-a[2];
    const i=v*z-w*y,j=w*x-u*z,k=u*y-v*x;
    const d=Math.hypot(i,j,k)||1;
    for(const p of [a,b,c])vertices.push(p[0],p[1],p[2],i/d,j/d,k/d,material);
  }
  function quad(a,b,c,d,mat){tri(a,b,c,mat);tri(c,d,a,mat);}
  function box(x0,y0,z0,x1,y1,z1,m){
    const a=[x0,y0,z0],b=[x1,y0,z0],c=[x1,y1,z0],d=[x0,y1,z0];
    const e=[x0,y0,z1],f=[x1,y0,z1],g=[x1,y1,z1],h=[x0,y1,z1];
    quad(a,b,c,d,m);quad(e,f,g,h,m);quad(a,b,f,e,m);
    quad(c,d,h,g,m);quad(d,a,e,h,m);quad(b,c,g,f,m);
  }
  const mesh={tri,quad,box};
  const level=hallPlan.level, half=11.4;
  // Actual corrugated curtain, with a sinusoidal variation in gathering.
  function curtainZ(x){
    return 14.06-.065*Math.sin(24*x+.75*Math.sin(x*5.2))-.035*Math.sin(x*4.52);
  }
  for(let i=0;i<1368;i++){
    const a=i/60-half,b=(i+1)/60-half;
    quad([a,-6.8,curtainZ(a)],[b,-6.8,curtainZ(b)],
      [b,level,curtainZ(b)],[a,level,curtainZ(a)],1);
  }
  for(const s of [-1,1]){
    const x=s*half;
    quad([x,-6.3,-10],[x,-6.3,14.4],[x,4.7,14.4],[x,4.7,-10],2);
    for(let i=-6;i<15;i+=.28)box(x-s*.053,-5.88,i,x,4,i+.041,2);
    for(let z=1;z<13;z+=3.1)box(x-s*.19,-6,z,x,4,z+.18,3);
  }
  // Ceiling coffers, acoustic ribs and trusses. The housing hangs below.
  quad([-12,-5.86,-10],[12,-5.86,-10],[12,-5.86,14.3],[-12,-5.86,14.3],2);
  for(let i=-7;i<=7;i++)box(i*1.6-.115,-5.88,-9,i*1.6+.115,-5.52,14.2,3);
  for(let z=-6;z<14;z+=3.5)box(-11.5,-5.88,z,11.5,-5.59,z+.21,3);
  box(-11.5,-5.64,13.4,11.5,-5.25,14.4,3);
  // Raised apron, step nosings and sloping central aisle.
  quad([-12,level,14.4],[12,level,14.4],[12,level,11.23],[-12,level,11.23],4);
  for(let i=0;i<5;i++){
    const z=11.24-i*.276,y=level+i*.184;
    box(-11.6,y,z-.016,11.6,y+.192,z+.026,5);
    box(-11.6,y-.011,z-.033,11.6,y+.024,z+.04,6);
    box(-11.6,y+.184,z-.296,11.6,y+.235,z,4);
  }
  const aisle=z=>3.76+(z-9.35)*.12;
  quad([-11.5,aisle(-10),-10],[11.5,aisle(-10),-10],[11.5,aisle(10.4),10.4],[-11.5,aisle(10.4),10.4],7);
  for(const x of [-.815,.815]){
    quad([x-.01,aisle(-8)-.003,-8],[x+.01,aisle(-8)-.003,-8],
      [x+.01,aisle(10)-.003,10],[x-.01,aisle(10)-.003,10],6);
  }
  buildFixtures(mesh,hallPlan.lamps);
  buildSeats(mesh);
  const vao=gl.createVertexArray();gl.bindVertexArray(vao);
  const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);
  const count=vertices.length/7;
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
  vertices.length=0;
  [3,3,1].forEach((size,i)=>{
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i,size,gl.FLOAT,false,28,i*12);
  });
  gl.bindVertexArray(null);
  const vert=`#version 300 es
    precision highp float;
    layout(location=0) in vec3 point;
    layout(location=1) in vec3 normal;
    layout(location=2) in float kind;
    uniform vec4 lens,axis,eye;
    out vec3 world,n;
    flat out float mat;
    void main(){
      world=point;
      n=normal;
      mat=kind;
      float u=point.x*lens.x-eye.x;
      float v=point.y*lens.y+point.z*lens.z-eye.y;
      float z=point.z-eye.z;
      float hd=z*axis.y+u*axis.x;
      float d=hd*axis.w+v*axis.z;
      vec2 xy=vec2((u*axis.y-z*axis.x)/eye.w,v*axis.w-hd*axis.z);
      gl_Position=vec4(xy*vec2(2.,-2.)*lens.w,d*1.002-.1001,d);
    }`;
  const frag=`#version 300 es
    precision highp float;
    in vec3 world,n;
    flat in float mat;
    uniform sampler2D ref,air,scattering,reflected;
    uniform vec4 screen,viewer;
    out vec4 pixel;
    float noise(vec2 p){return textureLod(air,(p+.5)/256.,0.).r;}
    float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
    float sat(float x){return clamp(x,0.,1.);}
    float pow2(float x){return x*x;}
    float grain(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))))-.5;}
    float line(float x,float edge){
      float a=abs(fract(x-.5)-.5);
      return 1.-smoothstep(edge,edge+max(.001,fwidth(x)),a);
    }
    void main(){
      vec2 uv=gl_FragCoord.xy/screen.xy;
      vec3 fog=texture(scattering,uv).rgb;
      vec3 incident=textureLod(scattering,vec2(.15+.7*uv.x,.51),6.).rgb;
      vec3 reflectedLight=texture(reflected,uv).rgb;
      vec3 V=normalize(viewer.xyz-world);
      vec3 N=normalize(n);if(dot(N,V)<0.)N=-N;
      float X=world.x,Y=world.y,Z=world.z;
      float edge=pow(1.-sat(dot(V,N)),3.);
      vec3 L=normalize(vec3(-X,-3.4-Y,13.1-Z));
      float diffuse=max(0.,dot(N,L));
      float spec=pow(max(0.,dot(N,normalize(L+V))),28.);
      float dust=grain(gl_FragCoord.xy);
      vec3 ivory=vec3(1.,.945,.862);
      vec3 c=vec3(0.);
      if(mat<1.5){
        // Use the unlit central fabric patch of Hall as a neutral value map.
        vec2 st=vec2(.5+X*.032,.21+clamp((Y+4.7)*.064,0.,.505));
        float folds=lum(texture(ref,st).rgb);
        float fill=.023+.31*folds+.014*abs(N.x);
        fill*=.46+.54*sat(1.-abs(X)*.07)*smoothstep(-5.4,-2.,Y);
        c=ivory*fill+incident*.062;
      }else if(mat<3.5){
        float mottling=noise(world.xz*4.2+world.y*16.);
        float fill=.021+.019*diffuse+.016*edge+.008*mottling;
        c=ivory*fill*(mat>2.5?.6:1.)+incident*.025;
      }else if(mat<7.5){
        bool aisle=mat>6.5;
        float seams=line(Z*2.7,.007)+line(X*.65+floor(Z*2.7)*.632,.0012);
        float sheen=.64+.36*noise(vec2(X*1.6,Z*55.));
        float glint=exp(-abs(X)*.47);
        float f=.032+sheen*(.014+.058*glint)+.012*noise(world.xz*vec2(13.,83.))-.012*seams;
        if(mat==5.)f*=.32;
        if(mat==6.)f*=1.33;
        if(aisle)f*=.57;
        c=ivory*f+reflectedLight*(aisle?.16:1.)+incident*sheen*(.32+.54*glint);
        if(aisle)c*=.26+.65*(1.-smoothstep(.75,1.,abs(X)));
        fog*=aisle?.016:.42;
      }else if(mat<15.){
        // Leather, piping, highlights on armrests. A soft rim outlines the
        // top of each row. Colours below come from the live light buffer.
        float rim=sat(-N.y*.78+edge*.27);
        float side=.6+.4*sat(1.-abs(X)*.14);
        float gloss=mat==11.?1.36:mat==12.?.96:mat==13.?.21:.63;
        float texel=noise(world.xy*112.+world.z*21.);
        float f=.019+.015*diffuse+.007*texel+.046*rim+.016*edge;
        float band=pow(sat(dot(N,normalize(vec3(0.,-1.,-.12)))),8.);
        float highlight=side*(.21*band+.31*spec+.06*pow(edge,2.))*gloss;
        c=ivory*(f+highlight)*(.76+.24*sat((Z-4.)/5.));
        c+=incident*(.078+highlight*1.52+rim*.31);
        if(mat==14.)c+=ivory*.135;
        fog*=.012;
      }else{
        float f=.026+.031*diffuse+.019*edge+.23*spec;
        if(mat==21.)f+=.065+.18*edge;
        if(mat==22.)f+=.021+.085*edge;
        if(mat==23.)f*=.72;
        c=ivory*f+incident*.04;
      }
      c+=fog;
      c*=1.-.33*smoothstep(.35,.76,length(uv-.5));
      c+=dust*(.006+.012*sat(lum(c)*3.));
      pixel=vec4(max(c,vec3(0.)),1.);
    }`;
  const prog=gl.createProgram();
  for(const [type,src] of [[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,frag]]){
    const s=gl.createShader(type);
    gl.shaderSource(s,src);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(prog,s);gl.deleteShader(s);
  }
  gl.linkProgram(prog);
  if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  const loc=k=>gl.getUniformLocation(prog,k);
  ['ref','air','scattering','reflected'].forEach((name,i)=>gl.uniform1i(loc(name),i));
  const eye=loc('eye'),axis=loc('axis'),screen=loc('screen'),lens=loc('lens'),viewer=loc('viewer');
  gl.canvas.dataset.triangles=String(count/3);
  return function room(cam){
    gl.useProgram(prog);gl.bindVertexArray(vao);gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,backdrop);
    gl.uniform4fv(eye,cam.eye);gl.uniform4fv(lens,cam.lens);gl.uniform4fv(axis,cam.axis);
    gl.uniform4f(viewer,cam.eye[0]/cam.lens[0],cam.eye[1],cam.eye[2],0);
    gl.uniform4f(screen,gl.canvas.width,gl.canvas.height,0,0);
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LESS);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES,0,count);
    gl.disable(gl.DEPTH_TEST);gl.bindVertexArray(null);
  };
};
