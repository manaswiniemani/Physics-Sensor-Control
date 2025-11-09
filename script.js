/* ---------------------------
   Helper types & math
   --------------------------- */
   class Vec {
    constructor(x=0,y=0){this.x=x;this.y=y;}
    copy(){return new Vec(this.x,this.y);}
    add(v){this.x+=v.x;this.y+=v.y;return this;}
    sub(v){this.x-=v.x;this.y-=v.y;return this;}
    mul(s){this.x*=s;this.y*=s;return this;}
    static add(a,b){return new Vec(a.x+b.x,a.y+b.y);}
    static sub(a,b){return new Vec(a.x-b.x,a.y-b.y);}
    static mul(a,s){return new Vec(a.x*s,a.y*s);}
    length(){return Math.hypot(this.x,this.y);}
    normalize(){const L=this.length()||1;this.x/=L;this.y/=L;return this;}
  }
  
  /* ---------------------------
     Canvas + Resize
     --------------------------- */
  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d', { alpha: false });
  
  function resize(){
    const DPR = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = Math.floor(window.innerWidth * DPR);
    canvas.height = Math.floor(window.innerHeight * DPR);
    canvas.style.width = window.innerWidth + 'px';
    canvas.style.height = window.innerHeight + 'px';
    ctx.setTransform(DPR,0,0,DPR,0,0);
  }
  window.addEventListener('resize', resize);
  resize();
  
  /* ---------------------------
     Bézier sampling & derivative
     --------------------------- */
  function bezierPoint(t,P0,P1,P2,P3){
    const u = 1-t;
    const u3 = u*u*u;
    const u2t = 3*u*u*t;
    const ut2 = 3*u*t*t;
    const t3 = t*t*t;
    return new Vec(
      u3*P0.x + u2t*P1.x + ut2*P2.x + t3*P3.x,
      u3*P0.y + u2t*P1.y + ut2*P2.y + t3*P3.y
    );
  }
  function bezierDerivative(t,P0,P1,P2,P3){
    // B'(t) = 3(1−t)²(P1−P0) + 6(1−t)t(P2−P1) + 3t²(P3−P2)
    const u = 1-t;
    const a = 3*u*u;
    const b = 6*u*t;
    const c = 3*t*t;
    return Vec.add(
      Vec.add(
        Vec.mul(Vec.sub(P1,P0), a),
        Vec.mul(Vec.sub(P2,P1), b)
      ),
      Vec.mul(Vec.sub(P3,P2), c)
    );
  }
  
  /* ---------------------------
     Control point object w/ spring
     --------------------------- */
  class SpringPoint {
    constructor(x,y){
      this.pos = new Vec(x,y);
      this.vel = new Vec(0,0);
      this.target = this.pos.copy();
      this.mass = 1;
      this.k = 40; // stiffness
      this.damping = 8; // damping
    }
    step(dt){
      // acceleration = -k * (pos - target) - damping * vel
      const displacement = Vec.sub(this.pos, this.target); // pos - target
      const spring = Vec.mul(displacement, -this.k / this.mass); // -k * (pos - target) / m
      const damp = Vec.mul(this.vel.copy(), -this.damping / this.mass);
      const acc = Vec.add(spring, damp);
      // explicit Euler integration (stable for small dt)
      this.vel.add(Vec.mul(acc, dt));
      this.pos.add(Vec.mul(this.vel.copy(), dt));
    }
  }
  
  /* ---------------------------
     Setup points (P0 fixed, P3 fixed)
     P1 & P2 dynamic springs
     --------------------------- */
  let W = window.innerWidth;
  let H = window.innerHeight;
  function initPoints(){
    W = window.innerWidth;
    H = window.innerHeight;
    const margin = 100;
    P0 = new Vec(margin, H/2);
    P3 = new Vec(W - margin, H/2);
    // initial control points slightly inside
    springP1 = new SpringPoint(W * 0.33, H*0.3);
    springP2 = new SpringPoint(W * 0.66, H*0.7);
    // quick tuning
    springP1.k = 36; springP1.damping = 7.5;
    springP2.k = 36; springP2.damping = 7.5;
  }
  let P0, P3, springP1, springP2;
  initPoints();
  window.addEventListener('resize', initPoints);
  
  /* ---------------------------
     Interaction
     - drag control points if started near them
     - otherwise mouse position influences targets
     --------------------------- */
  let mouse = new Vec(0,0);
  let isDown = false;
  let dragIndex = null; // 1 or 2
  const DRAG_RADIUS = 18;
  canvas.addEventListener('pointerdown', (e)=>{
    const r = canvas.getBoundingClientRect();
    mouse.x = e.clientX - r.left;
    mouse.y = e.clientY - r.top;
    isDown = true;
    const d1 = Math.hypot(mouse.x - springP1.pos.x, mouse.y - springP1.pos.y);
    const d2 = Math.hypot(mouse.x - springP2.pos.x, mouse.y - springP2.pos.y);
    if (d1 <= DRAG_RADIUS) dragIndex = 1;
    else if (d2 <= DRAG_RADIUS) dragIndex = 2;
    else dragIndex = null;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointerup', (e)=>{
    isDown = false;
    dragIndex = null;
  });
  canvas.addEventListener('pointermove', (e)=>{
    const r = canvas.getBoundingClientRect();
    mouse.x = e.clientX - r.left;
    mouse.y = e.clientY - r.top;
    // if dragging a control point, set its target to pointer immediately (strong spring)
    if (isDown && dragIndex !== null){
      if (dragIndex === 1) springP1.target = new Vec(mouse.x, mouse.y);
      if (dragIndex === 2) springP2.target = new Vec(mouse.x, mouse.y);
    } else {
      // not dragging: update global influence target
      // small offset between P1 and P2 targets so rope looks natural
      springP1.target = Vec.add(new Vec(W*0.33, H*0.25), Vec.mul(Vec.sub(new Vec(mouse.x,mouse.y), new Vec(W/2,H/2)), 0.25));
      springP2.target = Vec.add(new Vec(W*0.66, H*0.75), Vec.mul(Vec.sub(new Vec(mouse.x,mouse.y), new Vec(W/2,H/2)), 0.25));
    }
  });
  // touch fallback uses pointer events above
  
  /* ---------------------------
     Keyboard toggles
     --------------------------- */
  let showTangents = true;
  let showDebug = true;
  window.addEventListener('keydown', (e)=>{
    if (e.code === 'Space'){ showTangents = !showTangents; e.preventDefault(); }
    if (e.key === 'd' || e.key === 'D'){ showDebug = !showDebug; }
  });
  
  /* ---------------------------
     Animation loop
     - integrate springs
     - draw curve samples and tangents
     --------------------------- */
  let lastTs = performance.now();
  function frame(ts){
    const dt = Math.min(0.032, (ts - lastTs)/1000); // clamp dt to avoid explosion
    lastTs = ts;
    stepPhysics(dt);
    render();
    requestAnimationFrame(frame);
  }
  function stepPhysics(dt){
    // small substeps for stability
    const steps = 2;
    const subdt = dt / steps;
    for (let i=0;i<steps;i++){
      springP1.step(subdt);
      springP2.step(subdt);
    }
  }
  
  /* ---------------------------
     Rendering
     --------------------------- */
  function render(){
    ctx.clearRect(0,0,canvas.width,canvas.height);
    // draw curve
    const samples = [];
    const sampleDt = 0.01; // fine sampling
    for (let t=0; t<=1+1e-9; t+=sampleDt){
      samples.push(bezierPoint(t, P0, springP1.pos, springP2.pos, P3));
    }
  
    // path
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(96,165,250,0.95)'; // blue
    ctx.beginPath();
    for (let i=0;i<samples.length;i++){
      const p = samples[i];
      if (i===0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  
    // gradient fill lightly under the rope to give depth
    ctx.lineWidth = 0;
    const grad = ctx.createLinearGradient(0,0,0,canvas.height);
    grad.addColorStop(0, 'rgba(96,165,250,0.06)');
    grad.addColorStop(1, 'rgba(2,6,23,0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    for (let i=0;i<samples.length;i++){
      const p=samples[i];
      if (i===0) ctx.moveTo(p.x,p.y);
      else ctx.lineTo(p.x,p.y);
    }
    ctx.lineTo(P3.x, canvas.height);
    ctx.lineTo(P0.x, canvas.height);
    ctx.closePath();
    ctx.fill();
  
    // draw tangents
    if (showTangents){
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(255,215,134,0.9)';
      const tangentStep = 0.08;
      for (let t=0;t<=1+1e-9;t+=tangentStep){
        const p = bezierPoint(t,P0,springP1.pos,springP2.pos,P3);
        const d = bezierDerivative(t,P0,springP1.pos,springP2.pos,P3);
        d.normalize().mul(28);
        ctx.beginPath();
        ctx.moveTo(p.x - d.x*0.5, p.y - d.y*0.5);
        ctx.lineTo(p.x + d.x*0.5, p.y + d.y*0.5);
        ctx.stroke();
      }
    }
  
    // draw control polygon and control points (debug)
    if (showDebug){
      // lines connecting points
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.beginPath();
      ctx.moveTo(P0.x,P0.y);
      ctx.lineTo(springP1.pos.x,springP1.pos.y);
      ctx.lineTo(springP2.pos.x,springP2.pos.y);
      ctx.lineTo(P3.x,P3.y);
      ctx.stroke();
  
      // control points
      drawControlCircle(P0, '#10b981', false); // fixed green
      drawControlCircle(P3, '#10b981', false); // fixed green
      drawControlCircle(springP1.pos, '#60a5fa', true);
      drawControlCircle(springP2.pos, '#60a5fa', true);
    }
  }
  function drawControlCircle(p, color, dynamic){
    ctx.beginPath();
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.95;
    ctx.arc(p.x, p.y, 8, 0, Math.PI*2);
    ctx.fill();
    if (dynamic){
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  
  /* ---------------------------
     Kick off animation
     --------------------------- */
  requestAnimationFrame((ts)=>{
    lastTs = ts;
    requestAnimationFrame(frame);
  });