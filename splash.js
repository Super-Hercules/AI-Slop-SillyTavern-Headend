/* 启动页：固定冰原机位，跟踪木星自转与晚星空间站。
   整体包在 IIFE 里——原页有 73 个顶层声明，其中 label / panel / row / width / x
   与 shell.js 撞名，而 shell.js 不是 IIFE，同名 const 会直接 SyntaxError。 */
(() => {
  'use strict';

  const initialRoot = document.getElementById('splash');
  if (!initialRoot) return;
  /* 缓存初始无状态 DOM，供主页「返回启动页」重新挂载使用。 */
  const templateNode = initialRoot.cloneNode(true);
  let activeMount = null;
  /* 跨挂载缓存：木星 46 万像素 UV/光照预计算、刻度尺、星图、冰原与字标离线画布。
     返回启动页时直接复用，避免每次点击都触发 50–60ms 的同步长任务。 */
  const cache = {
    globe: null, texture: null, frame: null, uv: null, light: null,
    ruler: null, word: null, starsKey: '', stars: null, terrainKey: '', terrain: null,
  };

  function mount(root, { returning = false } = {}) {
    if (!root) return null;
    if (activeMount && !activeMount.disposed) {
      if (activeMount.root.isConnected) return activeMount.api;
      activeMount.dispose();
    }

    let disposed = false;
    const ac = new AbortController();
    const timers = new Set();
    const later = (fn, ms) => {
      const id = setTimeout(() => { timers.delete(id); fn(); }, ms);
      timers.add(id);
      return id;
    };

    const $ = (s) => root.querySelector(s);
    const TAU = Math.PI * 2;

    /* 强调色读 token，不写死：壳已把 --yellow 统一成 --ef-signal 的别名（v21），
       启动页原来硬编码 #ffed00，是页面上第二个黄色。 */
    const css = getComputedStyle(document.documentElement);
    const yellow = (css.getPropertyValue('--ef-signal') || '').trim() || '#fffa00';
    const white = '#e8ebef';
    const yellowRgb = yellow.startsWith('#') && yellow.length === 7
      ? [1, 3, 5].map((i) => parseInt(yellow.slice(i, i + 2), 16))
      : [255, 250, 0];
    const yellowA = (a) => `rgba(${yellowRgb[0]},${yellowRgb[1]},${yellowRgb[2]},${a})`;

    const scene = new Image();
    const map = new Image();
    scene.src = './assets/splash-scene.png';
    /* 木星贴图走 data URI：project() 要对贴图做 getImageData，
       file:// 下的本地图片会污染 canvas 抛 SecurityError。 */
    map.src = window.__europaSplashMap || './assets/splash-jupiter-map.png';

    const sky = $('#sp-sky').getContext('2d');
    const ice = $('#sp-ice').getContext('2d');
    const wave = $('#sp-wave').getContext('2d');

    let W, H, R, portrait;
    let elapsed = 0, rate = 1, last = 0;
    let paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let animation = 0;
    let clockTimer = 0;

  const surface = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c.getContext('2d');
  };

  function line(c, points, color, width = 1) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    c.stroke();
  }

  function dot(c, x, y, r, color) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
  }

  function ruler() {
    if (!cache.ruler) {
      const c = surface(1450, 110);
      c.textAlign = 'center';
      c.font = '26px monospace';
      c.fillStyle = white;
      for (let i = -75; i <= 75; i++) {
        const x = 725 + i * 9.4, major = i % 24 === 0;
        if (major) c.fillText(String((360 + 30 * i / 24) % 360).padStart(3, '0') + '°', x, 54);
        line(c, [x, 91, x, major ? 64 : i % 6 === 0 ? 75 : 84], major ? '#ffffffac' : '#ffffff60', major ? 2 : 1);
      }
      line(c, [0, 91, 1450, 91], '#ffffff4d');
      c.fillStyle = yellow;
      c.beginPath();
      c.moveTo(714, 10);
      c.lineTo(736, 10);
      c.lineTo(725, 29);
      c.fill();
      cache.ruler = c.canvas;
    }
    $('#sp-scale').getContext('2d').drawImage(cache.ruler, 0, 0);
  }

  /* 逆正交投影。可见半球纹理、UV 与固定光照跨挂载复用。 */
  const globe = cache.globe || (cache.globe = surface(680, 680));

  function project() {
    if (cache.texture) return;
    const tex = surface(map.width, map.height);
    tex.drawImage(map, 0, 0);
    /* 在经度接缝处交叉淡出一条窄带。 */
    const blend = tex.createLinearGradient(0, 0, 74, 0);
    blend.addColorStop(0, '#fff');
    blend.addColorStop(1, '#fff0');
    const edge = surface(74, map.height);
    edge.drawImage(map, 74 - map.width, 0);
    edge.globalCompositeOperation = 'destination-in';
    edge.fillStyle = blend;
    edge.fillRect(0, 0, 74, map.height);
    tex.drawImage(edge.canvas, 0, 0);
    const texture = tex.getImageData(0, 0, map.width - 74, map.height).data;

    const n = globe.canvas.width, half = n / 2;
    const frame = globe.createImageData(n, n);
    const uv = new Float32Array(n * n);
    const light = new Uint16Array(n * n);
    const tilt = -.165, co = Math.cos(tilt), si = Math.sin(tilt);
    for (let i = 0; i < n * n; i++) {
      const x = (i % n + .5 - half) / half, y = (Math.floor(i / n) + .5 - half) / half;
      const u = x * co + y * si, v = (y * co - x * si) / .95, q = 1 - u * u - v * v;
      if (q <= 0) continue;
      const z = Math.sqrt(q), lat = Math.asin(v), lon = Math.atan2(u, z);
      const row = Math.floor((.60 + .39 * Math.sin(lat * 1.02)) * map.height);
      uv[i] = (row + .497 + lon / TAU) * (map.width - 74);
      const l = Math.max(0, .75 * x - .37 * y + .49 * z);
      light[i] = Math.round((.036 + .97 * Math.pow(l, .87)) * (.67 + .33 * z) * 256);
      frame.data[i * 4 + 3] = Math.round(255 * Math.min(1, q * 135));
    }
    cache.texture = texture;
    cache.frame = frame;
    cache.uv = uv;
    cache.light = light;
  }

  function spin(t) {
    const { texture, frame, uv, light } = cache;
    const p = frame.data, w = map.width - 74, shift = (1 - (t / 101) % 1) * w;
    for (let i = 0; i < uv.length; i++) {
      const gain = light[i];
      if (!gain) continue;
      let pos = uv[i] - shift;
      if (pos < Math.floor(uv[i] / w) * w) pos += w;
      const j = Math.floor(pos) * 4, f = Math.floor((pos % 1) * 256);
      const a = (256 - f) * gain, b = f * gain;
      p[4 * i] = 17 + ((texture[j] * a + texture[j + 4] * b) >> 16);
      p[4 * i + 1] = 19 + ((texture[j + 1] * a + texture[j + 5] * b) >> 16);
      p[4 * i + 2] = 22 + ((texture[j + 2] * a + texture[j + 6] * b) >> 16);
    }
    globe.putImageData(frame, 0, 0);
  }

  function resize() {
    W = innerWidth;
    H = innerHeight;
    portrait = W <= H;
    R = Math.min(.32 * H, (portrait ? .35 : .184) * W);
    const ratio = Math.min(2, devicePixelRatio, 2500 / W);
    for (const c of [ice, sky]) {
      c.canvas.width = Math.round(W * ratio);
      c.canvas.height = Math.round(H * ratio);
      c.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
    /* 星图与冰原只跟视口尺寸/DPR 有关，跨挂载复用，返回启动页不再重跑数千次 fillRect。 */
    const key = `${W}|${H}|${ratio}`;
    if (cache.starsKey !== key) {
      const stars = surface(sky.canvas.width, Math.ceil(.6 * H * ratio));
      stars.scale(ratio, ratio);
      const bg = stars.createRadialGradient(W * .48, H * .4, 0, W * .48, H * .38, W * .9);
      bg.addColorStop(0, '#1a1c1f');
      bg.addColorStop(1, '#0c0e12');
      stars.fillStyle = bg;
      stars.fillRect(0, 0, W, H);
      let seed = 88;
      const rand = () => ((seed = seed * 16807 % 2147483647) / 2147483647);
      for (let i = 0; i < W * H / 400; i++) {
        stars.fillStyle = 'rgba(215,221,232,' + (.07 + rand() ** 4 * .52) + ')';
        const r = rand() ** 4 * 1.05 + .24;
        stars.fillRect(rand() * W, rand() * H * .57, r, r);
      }
      for (const [a, b] of [[.108, .15], [.743, .124], [.856, .44], [.064, .34], [.582, .385]]) {
        const x = W * a, y = H * b;
        line(stars, [x - 7, y, x + 7, y], '#ffffff52');
        line(stars, [x, y - 7, x, y + 7], '#ffffff52');
      }
      cache.starsKey = key;
      cache.stars = stars.canvas;
    }
    if (cache.terrainKey !== key) {
      terrain();
      const copy = surface(ice.canvas.width, ice.canvas.height);
      copy.drawImage(ice.canvas, 0, 0);
      cache.terrainKey = key;
      cache.terrain = copy.canvas;
    } else {
      ice.drawImage(cache.terrain, 0, 0, W, H);
    }
    draw();
  }

  /* 冰原与仪器桅杆保持固定，用原始底图作贴图。 */
  function terrain() {
    const c = ice;
    c.clearRect(0, 0, W, H);
    const sx = Math.max(W / 1774, H / 1130), sy = Math.max(H / 887, sx * .88);
    c.save();
    c.translate(portrait ? -sx * 170 : 0, .548 * H - 486 * sy);
    c.scale(sx, sy);
    c.beginPath();
    c.moveTo(0, 460);
    for (const pt of [[57, 466], [100, 452], [156, 468], [192, 469], [226, 472], [264, 468], [295, 464], [338, 473], [377, 474], [382, 465], [389, 465], [394, 477], [449, 472], [489, 478], [535, 471], [579, 480], [637, 477], [726, 482], [925, 485], [1040, 481], [1114, 475], [1182, 483], [1310, 471], [1356, 476], [1428, 466], [1502, 473], [1551, 451], [1616, 451], [1673, 435], [1711, 432], [1774, 420]]) c.lineTo(...pt);
    c.lineTo(1774, 840);
    c.lineTo(0, 840);
    c.closePath();
    c.clip();
    c.drawImage(scene, 0, 0);
    c.globalCompositeOperation = 'destination-out';
    function fade(x, y, ex, ey, w, h) {
      const grad = c.createLinearGradient(x, y, ex, ey);
      grad.addColorStop(0, '#0000');
      grad.addColorStop(1, '#000');
      c.fillStyle = grad;
      c.fillRect(x, y, w, h);
    }
    fade(0, 770, 0, 839, 1774, 71);
    const grad = c.createLinearGradient(955, 0, 1131, 0);
    grad.addColorStop(0, '#0000');
    grad.addColorStop(1, '#000');
    c.fillStyle = grad;
    for (let i = 0; i < 54; i++) {
      c.globalAlpha = (i + 1) / 54;
      c.fillRect(955, 517 + i, 825, 1.2);
    }
    c.fillRect(955, 571, 825, 280);
    c.restore();
    const under = c.createLinearGradient(0, H * .53, 0, H * .94);
    under.addColorStop(0, '#13151800');
    under.addColorStop(.58, portrait ? '#131518a0' : '#13151842');
    under.addColorStop(1, '#131518');
    c.fillStyle = under;
    c.fillRect(0, .53 * H, W, .48 * H);
    const glow = c.createRadialGradient(W * .51, H * .548, 0, W * .51, H * .548, W * .24);
    glow.addColorStop(0, '#f7fcff33');
    glow.addColorStop(1, '#bcd0e600');
    c.save();
    c.translate(0, H * .548 * .93);
    c.scale(1, .07);
    c.fillStyle = glow;
    c.fillRect(0, -H, W, H * 3);
    c.restore();
  }

  const planetPath = (x) => H * (portrait ? .443 - .18 * x + .04 * x * x : .478 - .31 * x + .092 * x * x);
  const stationPath = (x) => H * (portrait ? .38 - .18 * x + .017 * x * x : .426 - .30 * x + .047 * x * x);

  function path(fn, dashed = false) {
    const a = [];
    for (let j = 0; j <= 100; j++) a.push(W * j / 100, fn(j / 100));
    if (dashed) sky.setLineDash([8, 5, 2, 5]);
    line(sky, a, dashed ? '#f2f4f78a' : '#eceef395', .85);
    sky.setLineDash([]);
    if (!dashed) for (let j = 0; j < 16; j++) {
      const x = j / 16, y = fn(x);
      line(sky, [W * x - 1, y - 5, W * x + 1, y + 5], '#ebedf28c', .9);
    }
  }

  function label(x, y, text, dir = 1, down = false) {
    const size = Math.max(11, Math.min(18, W * .0082)), d = down ? 1 : -1, len = size * 2;
    sky.font = size + 'px monospace';
    sky.letterSpacing = '1.3px';
    const width = sky.measureText(text).width;
    const x2 = x + dir * len, y2 = y + len * d;
    line(sky, [x, y, x2, y2, x2 + dir * (width + 9), y2], '#ebeff6c9', .9);
    sky.textAlign = dir > 0 ? 'left' : 'right';
    sky.shadowColor = 'black';
    sky.shadowBlur = 6;
    sky.fillStyle = white;
    sky.fillText(text, x2 + dir * 6, y2 + (down ? size + 4 : -5));
    sky.shadowBlur = 0;
  }

  function draw() {
    const t = elapsed, c = sky;
    c.clearRect(0, 0, W, H);
    c.drawImage(cache.stars, 0, 0, W, .6 * H);
    const phase = TAU * t / 148, px = (portrait ? .387 : .285) + (portrait ? .046 : .085) * Math.sin(phase);
    const x = W * px, y = planetPath(px);
    spin(t);
    c.drawImage(globe.canvas, x - R, y - R, R * 2, R * 2);
    for (let i = -64; i <= 41; i += 2) {
      const angle = i * Math.PI / 180, dx = Math.cos(angle), dy = Math.sin(angle);
      const near = R * 1.023, far = near + (i % 10 === 0 ? 10 : 4);
      line(c, [x + near * dx, y + near * dy, x + far * dx, y + far * dy], '#ffffff62', .85);
    }
    const haze = c.createLinearGradient(0, H * .39, 0, H * .54);
    haze.addColorStop(0, '#191b1e00');
    haze.addColorStop(1, '#191b1efc');
    c.fillStyle = haze;
    c.fillRect(0, H * .33, W, H * .27);
    path(planetPath);
    path(stationPath, true);
    const f = ((t / (portrait ? 34 : 58) + .651) % 1), sx = W * f, sy = stationPath(f);
    const lx = x + R * .736, ly = y - R * .67;
    if (ly > H * (portrait ? .16 : .109) && !portrait) label(lx, ly, 'JUPITER');
    else label(x + R * .82, y + R * .47, 'JUPITER', 1, true);
    /* 跟踪器在相机视场边缘交接。 */
    c.globalAlpha = Math.min(1, f * 35, (1 - f) * 35);
    const dir = f > .80 || sx + 167 > W ? -1 : 1;
    const down = sy < H * (portrait ? .135 : .125) + 45 || (!portrait && Math.abs(sx - lx) < 175 && sy < ly + 48);
    label(sx, sy, 'VESPER STATION', dir, down);
    const trace = c.createLinearGradient(sx - 65, 0, sx, 0);
    trace.addColorStop(0, yellowA(0));
    trace.addColorStop(1, yellow);
    line(c, [sx - 65, stationPath(f - 65 / W), sx, sy], trace, 1.4);
    dot(c, sx, sy, Math.max(3.3, W * .0024), yellow);
    const ping = t % 2;
    c.strokeStyle = yellowA(.64 * (1 - ping / 2) ** 2);
    c.beginPath();
    c.arc(sx, sy, 5 + 9 * ping, 0, TAU);
    c.stroke();
    c.globalAlpha = 1;
    const a = [];
    for (let i = 0; i < 300; i++) {
      const n = i + 65 * t, beat = n % 261 - 86;
      const amp = 2 + Math.exp(-Math.abs(beat) / 15) * 31;
      a.push(i, 36 + amp * (Math.sin(n * .46) + Math.sin(n * .912) * .6 + Math.sin(n * 1.73) * .34));
    }
    wave.clearRect(0, 0, 300, 72);
    line(wave, a, white, 1.5);
  }

  function restart() {
    cancelAnimationFrame(animation);
    last = 0;
    animation = requestAnimationFrame(tick);
  }

  function tick(now) {
    if (paused || document.hidden) { last = 0; return; }
    if (!last) last = now;
    if (now - last >= 1000 / 30 - 1) {
      elapsed += Math.min(now - last, 120) * rate / 1000;
      last = now;
      draw();
    }
    animation = requestAnimationFrame(tick);
  }

  function update() {
    $('#sp-pause').textContent = paused ? '继续' : '暂停';
    $('#sp-live').textContent = paused ? 'HOLD' : 'LIVE';
    $('.sp-live i').style.animationPlayState = paused ? 'paused' : 'running';
  }

  function toggle() {
    paused = !paused;
    update();
    if (!paused) restart();
  }

  function panel(open) {
    $('#sp-gear').setAttribute('aria-expanded', open);
    $('#sp-panel').hidden = !open;
  }

  /* ---------- 退场与销毁 ---------- */

  let leaving = false;

  function dispose() {
    if (disposed) return;
    disposed = true;
    ac.abort();
    cancelAnimationFrame(animation);
    clearInterval(clockTimer);
    timers.forEach(clearTimeout);
    timers.clear();
    if (audio) {
      try { audio.close(); } catch (_) { /* already closed */ }
      audio = null;
    }
    if (root.isConnected) root.remove();
    document.documentElement.classList.remove('sp-entering', 'sp-returning');
    if (activeMount && activeMount.root === root) activeMount = null;
  }

  function stop() {
    cancelAnimationFrame(animation);
    clearInterval(clockTimer);
    if (audio) {
      if (!muted) gain.gain.setTargetAtTime(0, audio.currentTime, .12);
      later(() => {
        if (audio) {
          try { audio.close(); } catch (_) { /* already closed */ }
          audio = null;
        }
      }, 600);
    }
  }

  function leave() {
    if (leaving) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    /* 退回过渡还没结束就点了「进入酒馆」：立即取消返回收尾定时器并落到基准样式，
       从当前画面平滑转入推入，不再拦截这次点击。 */
    if (root.classList.contains('is-returning')) {
      root.classList.remove('is-returning');
      document.documentElement.classList.remove('sp-returning');
    }
    leaving = true;
    stop();
    ac.abort();
    if (reduced) {
      dispose();
      return;
    }
    // Freeze the two canvas layers at device resolution. The sky canvas belongs
    // to this mount only, so returning still gets the clean cached terrain.
    if (W && H) {
      sky.resetTransform();
      sky.drawImage(ice.canvas, 0, 0);
      ice.canvas.hidden = true;
    }
    root.classList.add('is-leaving');
    document.documentElement.classList.add('sp-entering');
    // The last corner marks finish at 1.4 s.
    later(dispose, 1500);
  }

  /* ---------- 事件（全部挂到 AbortSignal，dispose 时一次解绑，不留孤儿监听） ---------- */

  $('#sp-gear').onclick = () => panel($('#sp-panel').hidden);
  document.addEventListener('click', (e) => {
    if (leaving || e.target.closest('#sp-gear,#sp-panel')) return;
    panel(false);
  }, { signal: ac.signal });
  $('#sp-pause').onclick = toggle;
  root.querySelectorAll('[data-speed]').forEach((b) => {
    b.onclick = () => {
      rate = Number(b.dataset.speed);
      root.querySelectorAll('[data-speed]').forEach((a) => a.setAttribute('aria-pressed', a === b));
      if (paused) toggle();
    };
  });
  $('#sp-enter').addEventListener('click', (e) => {
    e.preventDefault();
    leave();
  });
  document.addEventListener('keydown', (e) => {
    if (leaving || e.repeat || e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.key === 'Escape') { panel(false); $('#sp-gear').blur(); }
    if (e.target.closest('a,button')) return;
    if (e.key === 'Enter') $('#sp-enter').click();
    if (e.code === 'Space') { e.preventDefault(); toggle(); }
  }, { signal: ac.signal });

  let audio, gain, muted = true;
  $('#sp-sound').onclick = () => {
    if (!audio) {
      audio = new AudioContext();
      gain = audio.createGain();
      gain.gain.value = 0;
      gain.connect(audio.destination);
      for (const f of [55, 82.4, 110.2, 164.7]) {
        const osc = audio.createOscillator();
        osc.frequency.value = f;
        osc.connect(gain);
        osc.start();
      }
    }
    muted = !muted;
    audio.resume();
    gain.gain.setTargetAtTime(muted ? 0 : .022, audio.currentTime, .22);
    $('#sp-sound').setAttribute('aria-pressed', !muted);
  };

  function utc() {
    $('#sp-time').textContent = 'UTC  ' + new Date().toISOString().slice(11, 19);
  }

  const ctrl = {
    root,
    get disposed() { return disposed; },
    get leaving() { return leaving; },
    dispose,
    api: { leave, dispose },
  };
  activeMount = ctrl;

  if (returning) {
    root.classList.add('is-returning');
    document.documentElement.classList.add('sp-returning');
    later(() => {
      if (disposed || leaving) return;
      root.classList.remove('is-returning');
      document.documentElement.classList.remove('sp-returning');
      $('#sp-enter')?.focus({ preventScroll: true });
    }, 1520);
  }

  utc();
  clockTimer = setInterval(utc, 1000);
  ruler();
  update();

  const ready = () => {
    if (disposed || leaving) return;
    if (!cache.word) {
      const c = surface(575, 83);
      c.drawImage(scene, 1132, 606, 575, 83, 0, 0, 575, 83);
      cache.word = c.canvas;
    }
    $('#sp-word').getContext('2d').drawImage(cache.word, 0, 0);
    project();
    resize();
    window.addEventListener('resize', resize, { signal: ac.signal });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) restart();
      if (audio && !muted) document.hidden ? audio.suspend() : audio.resume();
    }, { signal: ac.signal });
    if (returning) {
      /* 拉回过渡期间保留一帧静态观测画面，等 HUD 复位后再恢复 30fps 自转，
         避免 1.5s 内反复跑 46 万像素 spin() 与全屏重绘。 */
      later(() => { if (!disposed && !leaving && !paused) restart(); }, 1520);
    } else {
      restart();
    }
  };
  /* 图片已解码时同步出图，避免返回过渡首帧出现空白 canvas。 */
  if (scene.complete && map.complete && scene.naturalWidth && map.naturalWidth) ready();
  else Promise.all([scene.decode(), map.decode()]).then(ready, () => {});

  return ctrl.api;
  }

  /* ?splash=0 跳过启动页：直接摘节点，不跑动画也不起 canvas 循环。
     调试、截图、自动化验证都用这个参数。手动点「返回启动页」不受它限制。 */
  if (/[?&]splash=0\b/.test(location.search)) {
    initialRoot.remove();
  } else {
    mount(initialRoot);
  }

  /* 供主页「关闭 / 返回启动页」按钮调用。过渡曲线定义在 splash.css：
     html.sp-returning（主页退场）+ .splash.is-returning（镜头拉回 + HUD 复位）。
     过渡期间根节点正常吃鼠标（不穿透到主页按钮），「进入酒馆」随时可点打断。 */
  window.EuropaSplash = {
    isActive: () => Boolean(activeMount && !activeMount.disposed && !activeMount.leaving && activeMount.root.isConnected),
    enter({ returning = false } = {}) {
      document.documentElement.classList.remove('sp-entering', 'sp-returning');
      if (activeMount && !activeMount.disposed) activeMount.dispose();
      activeMount = null;
      document.querySelectorAll('#splash').forEach((el) => el.remove());

      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const root = templateNode.cloneNode(true);
      document.body.prepend(root);
      return mount(root, { returning: returning && !reduced });
    },
  };
})();
