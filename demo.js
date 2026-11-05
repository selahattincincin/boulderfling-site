// Mini BoulderFling: oyundaki fling mekaniğinin tarayıcı sürümü (aynı sabitler: g 9, en fazla 7.4 m/sn, çekiş 1.2 m).
// Sürükle-bırak ile tırmanıcı fırlar, yörünge üstündeki tutamağa tutunur; bot kendi şeridinde sabit tempoyla tırmanır.
(function () {
  'use strict';
  const canvas = document.getElementById('demo');
  if (!canvas) return;
  const script = document.currentScript;
  const text = (key) => script.dataset[key] || '';
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const G = 9, MAX_PULL = 1.2, MIN_V = 3, MAX_V = 7.4, LANE = 3, HEIGHT = 12;
  const PPM = W / (LANE * 2 + 0.6);
  const COLORS = { jug: '#ffd140', pinch: '#4ade80', crimp: '#ff5fa3', finish: '#ffffff', outline: '#1c1c3b', rock: '#ede6da' };

  // Tohumlu rota (iki şeritte aynı)
  function seeded(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  const rnd = seeded(42);
  const holds = [{ x: -0.3, y: 0.9, kind: 'jug', r: 0.34 }];
  let side = 1;
  while (true) {
    const last = holds[holds.length - 1];
    if (HEIGHT - last.y <= 1.05) { holds.push({ x: 0, y: HEIGHT, kind: 'finish', r: 0.42 }); break; }
    let x = last.x + side * (0.45 + rnd() * 0.45);
    x = Math.max(-1.1, Math.min(1.1, x));
    side = -side;
    const kind = rnd() < 0.25 ? 'pinch' : 'jug';
    holds.push({ x, y: last.y + 0.85 + rnd() * 0.2, kind, r: kind === 'jug' ? 0.34 : 0.24 });
  }

  function climber() { return { hold: 0, x: holds[0].x, y: holds[0].y, vx: 0, vy: 0, phase: 'hang', origin: 0, originY: holds[0].y, t: 0, recover: 0, finish: null }; }
  let you, bot, running = false, time = 0, botWait = 0, last = null, pull = null, start = null, camY = 0, msg = text('hint');
  const barYou = document.getElementById('barYou'), barBot = document.getElementById('barBot');
  const clock = document.getElementById('clock'), msgEl = document.getElementById('demoMsg'), startBtn = document.getElementById('demoStart');

  function reset() { you = climber(); bot = climber(); time = 0; botWait = 0.6; running = true; pull = null; start = null; msg = text('go'); render(); }
  startBtn.addEventListener('click', reset);

  function aim(from, to, margin) {
    const dx = to.x - from.x, dy = to.y - from.y;
    const vMin = Math.sqrt(Math.max(0, G * (dy + Math.hypot(dx, dy))));
    const v = Math.min(MAX_V, Math.max(MIN_V, vMin * (1 + margin)));
    if (Math.abs(dx) < 0.001) return { vx: 0, vy: v };
    const v2 = v * v, disc = v2 * v2 - G * (G * dx * dx + 2 * dy * v2);
    if (disc < 0) return { vx: 0, vy: v };
    let th = Math.atan((v2 + Math.sqrt(disc)) / (G * dx));
    if (dx < 0) th += Math.PI;
    return { vx: Math.cos(th) * v, vy: Math.sin(th) * v };
  }
  function fling(c, v) { c.phase = 'fly'; c.vx = v.vx; c.vy = v.vy; c.origin = c.hold; c.originY = c.y; c.t = 0; }
  function launchFromPull(p) {
    const len = Math.min(Math.hypot(p.x, p.y), MAX_PULL); if (len < 0.14) return null;
    const speed = MIN_V + Math.pow(len / MAX_PULL, 1.1) * (MAX_V - MIN_V);
    return { vx: -p.x / len * speed, vy: -p.y / len * speed };
  }

  function step(c, dt, isBot) {
    if (c.phase === 'fly') {
      c.t += dt; c.vy -= G * dt; c.x += c.vx * dt; c.y += c.vy * dt;
      let best = null;
      holds.forEach((h, i) => {
        if (i === c.origin && c.t < 0.12) return;
        const ratio = Math.hypot(h.x - c.x, h.y - c.y) / h.r;
        if (ratio <= 1 && (!best || ratio < best.ratio)) best = { i, ratio };
      });
      if (best) {
        c.phase = 'hang'; c.hold = best.i; c.x = holds[best.i].x; c.y = holds[best.i].y; c.vx = c.vy = 0;
        if (holds[best.i].kind === 'finish') { c.phase = 'done'; c.finish = time; }
      } else if (c.vy < 0 && c.y < c.originY - 1.2) {
        c.phase = 'fall'; c.recover = 0.8; c.vx *= 0.3; if (!isBot) msg = text('fall');
      }
    } else if (c.phase === 'fall') {
      c.recover -= dt; c.vy -= G * dt; c.vx *= Math.max(0, 1 - 6 * dt); c.vy *= Math.max(0, 1 - 6 * dt); c.x += c.vx * dt; c.y += c.vy * dt;
      if (c.recover <= 0) { c.phase = 'hang'; c.hold = c.origin; c.x = holds[c.origin].x; c.y = holds[c.origin].y; c.vx = c.vy = 0; }
    }
  }

  function tick(now) {
    requestAnimationFrame(tick);
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 1 / 60); last = now;
    if (running) {
      time += dt;
      step(you, dt, false);
      if (bot.phase === 'hang') {
        botWait -= dt;
        if (botWait <= 0) {
          botWait = 0.55 + Math.random() * 0.25;
          const target = holds[bot.hold + 1];
          if (target) { const v = aim(bot, target, 0.04); const e = (Math.random() - 0.5) * 0.12; fling(bot, { vx: v.vx * (1 + e), vy: v.vy * (1 - e * 0.5) }); }
        }
      }
      step(bot, dt, true);
      if (you.phase === 'done') { running = false; msg = text('win').replace('{time}', you.finish.toFixed(2)); }
      else if (bot.phase === 'done') { running = false; msg = text('lose').replace('{time}', bot.finish.toFixed(2)); }
    }
    render();
  }

  function sx(x, lane) { return (x + (lane === 0 ? -LANE / 2 - 0.1 : LANE / 2 + 0.1)) * PPM + W / 2; }
  function sy(y) { return H - (y - camY) * PPM; }

  function drawHold(h, lane) {
    ctx.beginPath();
    const x = sx(h.x, lane), y = sy(h.y), r = h.r * PPM * 0.8;
    if (h.kind === 'finish') {
      ctx.fillStyle = '#fff'; ctx.strokeStyle = COLORS.outline; ctx.lineWidth = 3; ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.fillStyle = '#ff4050'; ctx.arc(x, y, r * 0.55, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = COLORS[h.kind]; ctx.strokeStyle = COLORS.outline; ctx.lineWidth = 3;
      ctx.ellipse(x, y, r * (h.kind === 'pinch' ? 0.8 : 1.1), r * (h.kind === 'pinch' ? 1.1 : 0.9), 0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }
  function drawClimber(c, lane, color) {
    const x = sx(c.x, lane), y = sy(c.y);
    const bodyY = c.phase === 'fly' ? y + 12 : y + 26;
    ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.strokeStyle = COLORS.outline;
    // kollar ve bacaklar
    ctx.beginPath(); ctx.moveTo(x - 6, bodyY - 4); ctx.lineTo(x - 2, y); ctx.moveTo(x + 6, bodyY - 4); ctx.lineTo(x + 4, y + 2); ctx.stroke();
    ctx.strokeStyle = '#ffd1a4'; ctx.lineWidth = 4; ctx.stroke();
    ctx.strokeStyle = COLORS.outline; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(x - 5, bodyY + 14); ctx.lineTo(x - 11, bodyY + 26); ctx.moveTo(x + 5, bodyY + 14); ctx.lineTo(x + 10, bodyY + 27); ctx.stroke();
    ctx.strokeStyle = lane === 0 ? '#4479f2' : '#5a5c73'; ctx.lineWidth = 4; ctx.stroke();
    // gövde ve kafa
    ctx.fillStyle = color; ctx.strokeStyle = COLORS.outline; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.roundRect(x - 8, bodyY - 6, 16, 22, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffd1a4'; ctx.beginPath(); ctx.arc(x, bodyY - 12, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = COLORS.outline; ctx.beginPath(); ctx.arc(x - 3, bodyY - 13, 1.4, 0, Math.PI * 2); ctx.arc(x + 3, bodyY - 13, 1.4, 0, Math.PI * 2); ctx.fill();
  }

  function render() {
    const target = Math.max(-0.9, Math.min(HEIGHT + 1.6 - H / PPM, you.y + 1.2 - H / PPM / 2));
    camY += (target - camY) * 0.12;
    ctx.clearRect(0, 0, W, H);
    // gökyüzü
    const sky = ctx.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#0c173c'); sky.addColorStop(1, '#2d4a8f');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    // şeritler
    [0, 1].forEach((lane) => {
      const left = sx(-LANE / 2, lane), top = sy(HEIGHT + 1.6), bottom = sy(-0.6);
      ctx.fillStyle = COLORS.rock; ctx.strokeStyle = COLORS.outline; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.rect(left, top, LANE * PPM, bottom - top); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(0,0,0,0.1)';
      for (let gy = 0; gy < HEIGHT + 1.6; gy += 0.5) for (let gx = -1.25; gx <= 1.25; gx += 0.5) { ctx.beginPath(); ctx.arc(sx(gx, lane), sy(gy), 1.5, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#ff4050'; ctx.fillRect(left, sy(HEIGHT + 0.5), LANE * PPM, 5);
      ctx.fillStyle = '#262a55'; ctx.beginPath(); ctx.roundRect(left - 4, sy(-0.6), LANE * PPM + 8, 22, 6); ctx.fill(); ctx.stroke();
      holds.forEach((h) => drawHold(h, lane));
    });
    // yörünge
    if (pull && you.phase === 'hang' && running) {
      const v = launchFromPull(pull);
      if (v) {
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        for (let i = 1; i <= 14; i++) { const t = i * 0.055; ctx.beginPath(); ctx.arc(sx(you.x + v.vx * t, 0), sy(you.y + v.vy * t - 0.5 * G * t * t), 3.5 - i * 0.15, 0, Math.PI * 2); ctx.fill(); }
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(sx(you.x, 0), sy(you.y)); ctx.lineTo(sx(you.x + pull.x, 0), sy(you.y + pull.y)); ctx.stroke();
    }
    drawClimber(bot, 1, '#8b5cf6');
    drawClimber(you, 0, '#ff6b3d');
    barYou.style.width = Math.min(100, you.y / HEIGHT * 100) + '%';
    barBot.style.width = Math.min(100, bot.y / HEIGHT * 100) + '%';
    clock.textContent = time.toFixed(2);
    if (msgEl.textContent !== msg) msgEl.textContent = msg;
  }

  // Sürükleme (fare + dokunuş)
  function pos(e) { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height }; }
  canvas.addEventListener('pointerdown', (e) => { if (!running) return; start = pos(e); pull = { x: 0, y: 0 }; canvas.setPointerCapture(e.pointerId); e.preventDefault(); });
  canvas.addEventListener('pointermove', (e) => { if (!start) return; const p = pos(e); pull = { x: (p.x - start.x) / PPM, y: -(p.y - start.y) / PPM }; });
  canvas.addEventListener('pointerup', () => { if (start && pull && you.phase === 'hang' && running) { const v = launchFromPull(pull); if (v) { fling(you, v); msg = ''; } } start = null; pull = null; });
  canvas.addEventListener('pointercancel', () => { start = null; pull = null; });

  you = climber(); bot = climber(); camY = 0;
  requestAnimationFrame(tick);
})();
