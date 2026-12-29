// All dimensions are in metres. The origin of each projector is the outer
// surface of its lens. Keep these coordinates identical to the beam origins.
window.buildFixtures = function buildFixtures(mesh, lamps) {
  'use strict';
  const metal = 20, edge = 21, glass = 22, grille = 23;
  const ceiling = -5.85;

  // Local +z runs into the enclosure. Positive pitch points the lens down.
  function frame([x,y,z], yaw, pitch = 0) {
    const c = Math.cos(yaw), s = Math.sin(yaw), a = Math.cos(pitch), b = Math.sin(pitch);
    return (u,v,w) => {
      const depth = v*b + w*a;
      return [x + u*c + depth*s, y + v*a - w*b, z - u*s + depth*c];
    };
  }
  function band(front, back, material) {
    for (let i=0; i<front.length; i++) {
      const next = (i+1) % front.length;
      mesh.quad(front[i], front[next], back[next], back[i], material);
    }
  }
  function cap(ring, centre, material) {
    for (let i=0; i<ring.length; i++) {
      mesh.tri(centre, ring[(i+1) % ring.length], ring[i], material);
    }
  }
  function box(p, x,y,z, width,height,depth, material = metal) {
    const w=width/2, h=height/2;
    const end = d => [p(x-w,y-h,d),p(x+w,y-h,d),p(x+w,y+h,d),p(x-w,y+h,d)];
    const front = end(z-depth/2), back = end(z+depth/2);
    band(front,back,material);
    mesh.quad(front[3],front[2],front[1],front[0],material);
    mesh.quad(back[0],back[1],back[2],back[3],material);
  }
  // Extruded octagonal outline with separate front and rear bevels. The
  // bevel supplies the narrow reflected edge even at a grazing camera angle.
  function casework(p, width,height, front,back, chamfer,bevel, face,lip) {
    function ring(z, inset) {
      const w=width/2-inset, h=height/2-inset, k=chamfer-.55*inset;
      return [p(-w+k,-h,z),p(w-k,-h,z),p(w,-h+k,z),p(w,h-k,z),
        p(w-k,h,z),p(-w+k,h,z),p(-w,h-k,z),p(-w,-h+k,z)];
    }
    const a=ring(front,bevel), b=ring(front+bevel,0);
    const c=ring(back-bevel,0), d=ring(back,bevel);
    cap(a,p(0,0,front),face);
    band(a,b,lip);
    band(b,c,metal);
    band(c,d,metal);
    cap(d.reverse(),p(0,0,back),metal);
  }
  // Revolve a radius/depth profile. A zero radius is a single pole, never
  // a collapsed quad. The material of each row covers the preceding span.
  function turned(p, steps, profile) {
    let last, pole;
    for (const [radius,depth,material] of profile) {
      if (!radius) {
        pole = p(0,0,depth);
        if (last) cap(last.reverse(),pole,material);
        last = null;
        continue;
      }
      const ring = Array.from({length:steps}, (_,i) => {
        const angle = i*2*Math.PI/steps;
        return p(radius*Math.cos(angle),radius*Math.sin(angle),depth);
      });
      if (last) band(last,ring,material);
      else if (pole) cap(ring,pole,material);
      last = ring;
    }
  }

  function projector(origin) {
    const [x,y,z] = origin;
    // A little toe-in keeps the near side of the end units in view during
    // the dolly. The ceiling stays level regardless of the pitch of the case.
    const yaw = Math.atan2(x,z+3.1);
    const p = frame(origin,yaw,Math.atan2(-y,Math.hypot(x,z)+3.1));
    casework(p,.548,.392,.075,.476,.030,.015,metal,metal);
    casework(p,.556,.402,.048,.095,.028,.009,metal,edge);
    // Optical glass, recessed black annulus, retaining ring, stepped barrel.
    turned(p,24,[
      [0,0], [.065,.003,glass], [.099,.009,glass], [.120,.016,glass],
      [.123,.016,metal], [.123,-.004,metal], [.128,-.009,edge],
      [.141,-.009,metal], [.146,-.004,metal], [.146,.027,metal],
      [.155,.027,edge], [.161,.034,metal], [.161,.052,metal]
    ]);
    for (const side of [-1,1]) {
      // Recessed socket heads on the four corners of the faceplate.
      for (const row of [-1,1]) {
        turned((u,v,w) => p(u+side*.231,v+row*.152,w),6,[
          [0,.043],[.008,.043,metal],[.009,.038,metal],
          [.015,.038,edge],[.018,.042,edge],[.018,.050,metal]
        ]);
      }
      // Louver blades along each rear flank. Short angled returns catch
      // grazing light when the observer passes the side of the projector.
      for (let i=0; i<6; i++) {
        const d=.302+i*.023;
        const vent = (v,w) => p(side*(.274+w*.48),v,d+w);
        mesh.quad(vent(-.104,0),vent(.104,0),vent(.104,.012),vent(-.104,.012),metal);
      }
    }

    // Double suspension, crosshead and tilting yoke. The two legs run all
    // the way up to the ceiling so there is no gap on the opening wide shot.
    const hinge=p(0,0,.224), mount=frame(hinge,yaw), top=ceiling-hinge[1];
    box(mount,0,top+.018,0,.484,.040,.126);
    box(mount,0,-.246,0,.584,.038,.090);
    for (const sign of [-1,1]) {
      box(mount,sign*.285,-.106,0,.020,.275,.078);
      turned((u,v,w) => mount(sign*w,v,u),10,[
        [.032,.270],[.032,.300,metal],[.025,.307,edge],[0,.307,metal]
      ]);
      turned((u,v,w) => mount(sign*.174+u,w,-v),8,[
        [.036,top+.035],[.036,top+.091,metal],[.021,top+.104,metal],
        [.021,-.327,metal],[.030,-.319,edge],[.030,-.259,metal]
      ]);
    }
  }

  function speaker(side) {
    const yaw = side*.39;
    const origin = [side*8.80,-3.30,12.80];
    const rack = frame(origin,yaw);
    // Five individually aimed line-array modules with a slightly increasing
    // downward splay. Thin gaps and rolled lips separate the dark grilles.
    let start = origin;
    for (let i=0; i<5; i++) {
      const height = i === 4 ? .188 : .247;
      const aim = frame(start,yaw,.048+.024*i);
      const p = (u,v,w) => aim(u,v+height/2,w);
      casework(p,.414,height-.004,0,.316,.012,.007,metal,metal);
      casework(p,.382,height-.032,-.015,.009,.009,.005,grille,metal);
      start = aim(0,height,0);
    }
    box(rack,0,-.008,.160,.427,.022,.337);
    box(rack,0,-.008,-.009,.419,.015,.008,edge);
    for (const sign of [-1,1]) {
      box(rack,sign*.210,.578,.236,.014,1.176,.076);
    }
    // Backplate and concealed support behind the grille stack.
    box(rack,0,.566,.328,.196,.968,.152);
    for (const y of [.23,.91]) {
      const joint = rack(0,y,.354);
      const arm = frame(joint,side*.54,.17);
      box(arm,0,0,.734,.068,.084,1.49);
    }
  }

  lamps.forEach(projector);
  speaker(-1);
  speaker(1);
};
