// Metres, +Y down. The local origin of each chair is the crown of the backrest.
window.buildSeats = function buildSeats(mesh) {
  const leather = 10, steel = 11, welt = 12, arm = 13, lamp = 14;
  const aisle = 1.65, bank = 13, armWidth = .09;
  const pitch = (10.5 - aisle/2 - armWidth) / bank;

  function join(a, b, material) {
    for (let i=0, j=a.length-1; i<a.length; j=i++) {
      mesh.quad(a[j], a[i], b[i], b[j], material);
    }
  }

  // Extrude a convex side profile across the width of the fitting.
  function prism(x, y, z, width, profile, material) {
    const side = sign => profile.map(([h,d]) => [x+sign*width/2, y+h, z+d]);
    const l=side(-1), r=side(1);
    join(l, r, material);
    for (let i=2; i<l.length; ++i) {
      mesh.tri(l[0],l[i],l[i-1],material);
      mesh.tri(r[0],r[i-1],r[i],material);
    }
  }

  // The rear shell narrows at the hinge. Its wings curve towards the screen.
  // Five cross sections roll the padded crown over a fine welt on the back.
  function profile(inset, depth) {
    const i=inset;
    const half=[
      [0, i], [.225, .003+i], [.272-.18*i, .009+.98*i],
      [.302-.59*i, .024+.81*i], [.319-.93*i, .05+.37*i],
      [.324-i, .09], [.301-i, .598], [.268-.52*i, .635-.88*i],
      [0, .646-i]
    ];
    const outline=half.concat(half.slice(1,-1).reverse().map(([u,v])=>[-u,v]));
    return outline.map(([u,v]) => [u,v,depth + .155*v + .021*(u/.324)**4]);
  }
  const sections=[profile(.024,-.056), profile(.018,-.054),
                  profile(.004,-.036), profile(0,-.013), profile(.008,.066)];
  function closeBack(ring, front) {
    // Split each half along the shoulder, so the main panel stays broad and smooth.
    for (const sign of [-1,1]) {
      const p=i=>ring[(16+sign*i)%16];
      const face=(...indices)=>{
        if ((sign>0)!==front) indices.reverse();
        if (indices.length===4) mesh.quad(...indices.map(p),leather);
        else mesh.tri(...indices.map(p),leather);
      };
      face(0,1,7,8);
      face(1,2,7);
      face(7,2,6);
      face(6,2,5);
      face(5,2,4);
      face(4,2,3);
    }
  }
  const pad=[[.475,.147],[.444,.517],[.464,.575],[.545,.556],[.59,.147]];
  function chair(x, y, z) {
    const rings=sections.map(section=>section.map(([u,v,w])=>[x+u,y+v,z+w]));
    closeBack(rings[0],false);
    join(rings[0],rings[1],welt);
    join(rings[1],rings[2],steel);
    join(rings[2],rings[3],leather);
    join(rings[3],rings[4],leather);
    closeBack(rings[4],true);
    prism(x,y,z,.61,pad,leather);
  }

  // A shared riser between adjacent chairs, with a swept leg and padded arm cap.
  const leg=[[.389,.079],[.389,.516],[.469,.516],[1.02,.315],[1.02,.128]];
  const cap=[[.351,.036],[.34,.51],[.35,.55],[.389,.543],[.398,.036]];
  const shoe=[[.99,.066],[.99,.373],[1.02,.373],[1.02,.066]];
  const rail=[[.519,.105],[.519,.233],[.573,.233],[.573,.105]];
  function riser(x,y,z,aisleSide) {
    prism(x,y,z,.068,leg,steel);
    prism(x,y,z,armWidth,cap,arm);
    if (!aisleSide) return;
    prism(x,y,z,armWidth,shoe,steel);
    // Flush circular pivot and a recessed, aisle-facing guide light.
    const side = x - Math.sign(x)*.035;
    const point=(h,d)=>[side,y+h,z+d];
    const pivot=point(.537,.224);
    const rim=a=>point(.537+.035*Math.sin(a),.224+.035*Math.cos(a));
    for(let i=0;i<10;++i) mesh.tri(pivot,rim(i*Math.PI/5),rim((i+1)*Math.PI/5),welt);
    mesh.quad(point(.839,.164),point(.839,.246),point(.878,.246),point(.878,.164),welt);
    const lens=(h,d)=>[side-Math.sign(x)*.001,y+h,z+d];
    mesh.quad(lens(.851,.175),lens(.851,.235),lens(.864,.235),lens(.864,.175),lamp);
  }

  for (let row=0; row<11; ++row) {
    const z=9.35-.87*row, y=2.76+(z-9.35)*.12;
    for (const side of [-1,1]) {
      prism(side*(aisle/2+10.5)/2,y,z,bank*pitch,rail,steel);
      for (let i=0; i<=bank; ++i) {
        const x=side*(aisle/2 + armWidth/2 + i*pitch);
        riser(x,y,z,i===0);
        if (i<bank) chair(x+side*pitch/2,y,z);
      }
    }
  }
};
