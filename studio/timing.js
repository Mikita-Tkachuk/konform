// Times are relative to the lamp start. A replay can hold already lit
// projectors on the card without altering the camera or the lighting cues.
window.createCues = function createCues(s, replay = -Infinity) {
  const cues = {};
  s.order.forEach((id, i) => {
    cues[id] = { start:s.delay + s.interval*i + s.offsets[id] };
  });
  let next = -Infinity;
  for (const id of s.signalOrder) {
    const cue = cues[id];
    const ready = Math.max(replay, cue.start) + s.noSignal;
    cue.preview = Math.max(ready, next) + s.signalOffsets[id];
    next = cue.preview + s.signalStep;
  }
  return cues;
};

// All clocks use the caller's playhead, in seconds. No wall clock or browser timers.
window.createTiming = function createTiming(ids) {
  const signed = () => Math.random() * 2 - 1;
  const limit = (v, max = 1) => Math.min(max, Math.max(0, v));
  const vary = amount => 1 + signed() * amount;
  const clock = () => ({start: -Infinity, span: 0, next: Infinity, manual: Infinity});
  const pair = () => ({x:clock(), y:clock()});
  const channel = () => ({
    fault:clock(), echo:pair(), rgb:pair(), jump:clock(), dir:-1,
    kx:signed()*Math.PI, ky:signed()*Math.PI, ke:signed()*Math.PI
  });
  let channels, last, muted;
  const queued = new Set();
  function reset() {
    channels = Array.from(ids, channel);
    queued.clear();
    last = -Infinity;
    muted = false;
  }
  reset();

  function trigger(type = 'all') {
    if (type === 'all') {
      for (const key of ['fault','echo','rgb']) queued.add(key);
    } else if (['fault','echo','rgb'].includes(type)) queued.add(type);
  }
  function dispatch(t) {
    // The first plate responds even on pause. Stagger the rest within 400 ms.
    for (const key of queued) channels.forEach((state, i) => {
      const onset = () => i ? t + .4 * (i - Math.random()) / (channels.length - 1) : t;
      if (key === 'fault') state.fault.manual = onset();
      else {
        state[key].x.manual = onset();
        state[key].y.manual = onset();
      }
    });
    queued.clear();
  }

  function due(c, t, hz, jitter) {
    // Independent initial phases even when variance is zero. Jitter the interval
    // symmetrically to preserve the requested mean number of starts per minute.
    if (c.hz !== hz || c.jitter !== jitter) {
      c.hz = hz;
      c.jitter = jitter;
      c.next = hz > 0 ? t + Math.random()/hz : Infinity;
    }
    const manual = c.manual !== Infinity;
    if (manual ? t < c.manual : t < c.next || t < c.start + c.span) return false;
    const period = hz > 0 ? Math.max(.001, vary(jitter)/hz) : Infinity;
    // A long pause never creates a backlog of bursts.
    c.next = !manual && c.next + period > t ? c.next + period : t + period;
    c.manual = Infinity;
    c.start = t;
    return true;
  }

  // Sample the centre of each held frame. If the entire burst fits into one
  // frame, its first and only sample is the visible middle of the failure.
  function phase(c, t, fps) {
    const frame = Math.floor((t - c.start)*fps + 1e-8);
    const frames = c.span*fps;
    return limit((frame + Math.min(frame + 1, frames)) / (2*frames));
  }

  function copies(t, track, options, fps, gain) {
    const result = [0,0,0,0,0,0];
    for (let i=0; i<2; ++i) {
      const key = i ? 'y' : 'x';
      const c = track[key], p = options[key];
      const variance = limit(p.variance/100);
      if (due(c, t, p.rate/60, variance)) {
        c.span = Math.max(.001, p.length*vary(variance));
        c.sign = Math.random() < .5 ? -1 : 1;
        c.distance = signed();
        c.layers = signed();
      }
      if (t >= c.start+c.span || !p.distance || !p.layers) continue;
      // Retain the random draw as the sliders move, including while paused.
      result[i] = c.sign*p.distance*(1 + c.distance*variance);
      const count = Math.round(p.layers*(1 + c.layers*variance));
      result[2+i*2] = Math.max(1, limit(count,12));
      const envelope = .36 + .20*Math.sin(Math.PI*phase(c,t,fps));
      result[3+i*2] = limit(envelope*gain);
    }
    return result;
  }

  function shake(t, k) {
    return .49*Math.sin(75*t+k) + .28*Math.sin(127*t+3.1*k) + .23*Math.sin(38*t+5.73*k);
  }
  function exposure(t, state, s, gain) {
    const c = state.jump, k = state.ke;
    if (due(c, t, s.speed, .6)) {
      c.span = .05 + Math.random()*.15;
      c.amplitude = (Math.random()<.63 ? -1 : 1)*(.34 + Math.random()*.66);
    }
    const age = t - c.start;
    const jump = s.speed > 0 && age < c.span
      ? c.amplitude*s.jump*Math.exp(-3*Math.max(0,age-.044)/c.span) : 0;
    const flicker = .4*Math.sin(59.7*t+k) + .33*Math.sin(110.67*t+2.7*k) + .27*Math.sin(88.9*t+4.3*k);
    return Math.pow(2, jump*gain)*Math.max(0, 1 + flicker*s.flicker*.01*gain);
  }
  function sample(t, s) {
    if (t < last) reset();
    const gain = s.master ? limit(s.masterGain*.01,2) : 0;
    if (!gain) {
      if (!muted) reset();
      muted = true;
      queued.clear();
      return channels.map(() => ({
        phase:0, dir:0, depth:0, ev:1, x:0, y:0, seed:0, echo:[0,0,0,0,0,0], rgb:[0,0,0,0,0,0]
      }));
    }
    muted = false;
    last = t;
    dispatch(t);
    const fps = Math.max(.1, s.fps);
    return channels.map(state => {
      const c = state.fault;
      if (due(c, t, s.rate/60, .35)) {
        c.span = Math.max(.001, s.length*vary(limit(s.spread/100)));
        state.dir = (state.dir+1)%4;
        c.seed = 1 + Math.random()*98;
      }
      const live = t < c.start+c.span;
      return {
        phase:live ? phase(c,t,fps) : 0,
        dir:Math.max(0,state.dir),
        depth:live ? limit(s.depth*.01*gain) : 0,
        ev:exposure(t,state,s,gain),
        x:shake(t,state.kx)*s.x*gain, y:shake(t,state.ky)*s.y*gain,
        seed:live ? c.seed : 0,
        echo:copies(t,state.echo,s.echo,fps,gain),
        rgb:copies(t,state.rgb,s.rgb,fps,gain)
      };
    });
  }
  return {sample, trigger, reset};
};
