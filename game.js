/* =====================================================================
 *  Office Survivor: Paid to Chill — game.js
 *  游戏主逻辑：状态机 / 老板巡逻与突袭 / 行动结算 / AI / 面试 / 随机事件
 *  / 17:59 最终挑战 / 多结局 / 成就 / 今日打工报告
 * ===================================================================== */
(function () {
  'use strict';

  const GD = window.GD, CFG = GD.CFG;
  const $ = function (id) { return document.getElementById(id); };
  const clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  const pad2 = function (n) { return (n < 10 ? '0' : '') + n; };
  const sgn = function (n) { return (n > 0 ? '+' : '') + Math.round(n); };

  let S = null;

  const stageEl = $('stage'), canvasEl = $('game'), modalRoot = $('modal-root'), modalWin = $('modal-window');
  window.Render.init(canvasEl);

  /* =====================================================================
   *  存档
   * ===================================================================== */
  const DEFAULT_SAVE = { achievements: [], endings: [], plays: 0, settings: { music: true, sfx: true } };
  let save = loadSave();

  function loadSave() {
    try {
      const raw = localStorage.getItem(CFG.saveKey);
      if (raw) {
        const s = JSON.parse(raw) || {};
        const base = JSON.parse(JSON.stringify(DEFAULT_SAVE));
        base.achievements = Array.isArray(s.achievements) ? s.achievements : [];
        base.endings = Array.isArray(s.endings) ? s.endings : [];
        base.plays = s.plays || 0;
        base.settings = Object.assign(base.settings, s.settings || {});
        return base;
      }
    } catch (e) {}
    return JSON.parse(JSON.stringify(DEFAULT_SAVE));
  }
  function persist() {
    try { localStorage.setItem(CFG.saveKey, JSON.stringify(save)); } catch (e) {}
  }

  /* =====================================================================
   *  工具
   * ===================================================================== */
  function clockText(minutes) {
    const total = 9 * 60 + Math.floor(minutes + 0.0001);
    return pad2(Math.floor(total / 60) % 24) + ':' + pad2(total % 60);
  }
  function fmtDur(min) {
    min = Math.round(min);
    if (min >= 60) return Math.floor(min / 60) + ' 小时 ' + (min % 60) + ' 分钟';
    return min + ' 分钟';
  }
  function phaseAt(minutes) {
    for (let i = 0; i < GD.PHASES.length; i++) {
      const p = GD.PHASES[i];
      if (minutes >= p.from && minutes < p.to) return p;
    }
    return GD.PHASES[GD.PHASES.length - 1];
  }
  function zoneAt(x, y) {
    const keys = Object.keys(GD.ZONES);
    for (let i = 0; i < keys.length; i++) {
      const z = GD.ZONES[keys[i]];
      if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) return keys[i];
    }
    return 'corridor';
  }
  function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function deltaKind(d) {
    const pos = (d.happy > 0 ? 1 : 0) + (d.prod > 0 ? 1 : 0) + (d.susp < 0 ? 1 : 0) + (d.affinity > 0 ? 1 : 0);
    const neg = (d.happy < 0 ? 1 : 0) + (d.prod < 0 ? 1 : 0) + (d.susp > 0 ? 1 : 0) + (d.affinity < 0 ? 1 : 0);
    if (neg > pos) return 'warn';
    if (pos > 0) return 'good';
    return 'info';
  }

  /* =====================================================================
   *  提示条 / 浮动文字
   * ===================================================================== */
  function toast(text, kind) {
    if (!text) return;
    const layer = $('toasts');
    if (!layer) return;
    const el = document.createElement('div');
    el.className = 'toast ' + (kind || '');
    el.textContent = text;
    layer.appendChild(el);
    while (layer.children.length > 4) layer.removeChild(layer.firstChild);
    const life = kind === 'epic' ? 3000 : 2100;
    setTimeout(function () {
      el.classList.add('out');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 340);
    }, life);
  }

  function fxToast(title, d, notes, kind) {
    const parts = [];
    if (d && d.happy) parts.push('😊 ' + sgn(d.happy));
    if (d && d.prod) parts.push('💻 ' + sgn(d.prod) + '%');
    if (d && d.susp) parts.push('👀 ' + sgn(d.susp));
    if (d && d.affinity) parts.push('🤝 ' + sgn(d.affinity));
    toast(title + (parts.length ? ' · ' + parts.join(' ') : ''), kind || (d ? deltaKind(d) : 'info'));
    if (notes && notes.length) toast(notes.join('；'), 'info');
  }

  function fxChips(d) {
    if (!d) return '';
    const arr = [];
    const chip = function (txt, cls) { return '<span class="fx-chip ' + cls + '">' + txt + '</span>'; };
    if (d.happy) arr.push(chip('😊 快乐 ' + sgn(d.happy), d.happy > 0 ? 'up' : 'down'));
    if (d.prod) arr.push(chip('💻 进度 ' + sgn(d.prod) + '%', d.prod > 0 ? 'up' : 'down'));
    if (d.susp) arr.push(chip('👀 怀疑 ' + sgn(d.susp), d.susp > 0 ? 'down' : 'up'));
    if (d.affinity) arr.push(chip('🤝 好感 ' + sgn(d.affinity), d.affinity > 0 ? 'up' : 'down'));
    return arr.join('');
  }

  /* =====================================================================
   *  存档设置
   * ===================================================================== */
  function applyAudioSettings() {
    window.Audio8.setMusicEnabled(!!save.settings.music);
    window.Audio8.setSfxEnabled(!!save.settings.sfx);
    updateSoundBtn();
  }
  function updateSoundBtn() {
    const b = $('btn-sound');
    if (!b) return;
    const on = save.settings.music || save.settings.sfx;
    b.querySelector('span').textContent = on ? (save.settings.music ? '🔊' : '🔈') : '🔇';
    b.classList.toggle('off', !on);
  }

  /* =====================================================================
   *  弹窗系统
   * ===================================================================== */
  const modalState = { open: false, opts: null, token: 0 };

  function openModal(opts) {
    modalState.open = true;
    modalState.token++;
    modalState.opts = opts;
    for (const k in keys) keys[k] = false;

    modalWin.className = 'modal-window' + (opts.size ? ' ' + opts.size : '');
    const bar =
      '<div class="mw-bar">' +
        '<div class="mw-dots"><i></i><i></i><i></i></div>' +
        '<div class="mw-title">' + (opts.icon ? '<span class="t-emoji">' + opts.icon + '</span>' : '') + '<span>' + (opts.title || '') + '</span></div>' +
        (opts.closable === false ? '' : '<button class="mw-x" title="关闭 (ESC)" onclick="Game.closeModal()">✕</button>') +
      '</div>';
    modalWin.innerHTML = bar + '<div class="mw-body">' + (opts.html || '') + '</div>';
    if (opts.foot && opts.foot.length) {
      const footEl = document.createElement('div');
      footEl.className = 'mw-foot';
      opts.foot.forEach(function (b) {
        const btn = document.createElement('button');
        btn.className = 'btn ' + (b.cls || '');
        btn.textContent = b.label;
        if (b.disabled) btn.disabled = true;
        btn.addEventListener('click', function () { if (b.onClick) b.onClick(); });
        footEl.appendChild(btn);
      });
      modalWin.appendChild(footEl);
    }
    modalRoot.classList.add('show');
    if (S && S.screen === 'playing') { S.modalOpen = true; hidePrompt(); }
    if (opts.onMount) opts.onMount(modalWin, modalState.token);
  }

  function closeModal() {
    if (!modalState.open) return;
    const opts = modalState.opts;
    modalState.open = false;
    modalState.token++;
    modalState.opts = null;
    modalRoot.classList.remove('show');
    modalWin.innerHTML = '';
    if (S) S.modalOpen = false;
    if (opts && opts.onClose) opts.onClose();
  }

  /* =====================================================================
   *  游戏状态
   * ===================================================================== */
  function newState() {
    const B0 = GD.BOSS_PATH[0];
    const st = {
      screen: 'playing',
      minutes: 0,
      happy: CFG.startHappy, prod: CFG.startProd, susp: CFG.startSusp, money: CFG.startMoney,
      player: { x: CFG.playerStart.x, y: CFG.playerStart.y, moving: false, emoji: null, emojiUntil: 0 },
      mode: 'idle',            // 'idle' | 'slack'
      slack: null,
      alert: null,
      alertCooldown: 0,
      boss: { x: B0.x, y: B0.y, visible: true, moving: false, pause: 1.2, node: 0, nextIdx: 1, path: GD.BOSS_PATH, bubble: null, notice: null },
      // 同事 / 物品
      affinity: 0, coverUsed: false, immunityUsed: false,
      bossCoffeeUsed: false, parcelUsed: false, plantUses: {}, catUses: 0, catAwake: 0,
      // 状态
      coffeeCharges: 0, workStreak: 0, slackStreak: 0, lastEnt: null, entRepeat: 0,
      toiletCount: 0, toiletMin: 0, toiletPenaltyDone: false,
      sleepMin: 0, milkTea: 0, aiUses: 0, aiProgress: 0, aiMin: 0,
      workMin: 0, slackMin: 0,
      dodgeStreak: 0, dodgeTotal: 0, pretendCount: 0, caughtCount: 0,
      resumeAttempts: 0, positiveReplies: 0, offer: false, freeResume: false,
      interviewPending: false, askedInterviewIds: [],
      // 事件（只在 17:30–18:00 之间触发；数量在进入窗口时视情况决定）
      eventPool: [], eventQueue: [], eventsPlanned: false, eventCount: 0, eventsFired: 0, lastEventAt: 0,
      requestsTotal: 0, requestsIgnored: 0, requestsAccepted: 0,
      freeUntil: 0, freeExpired: true,
      // 结局
      overtime: false, reason: null, ended: false,
      phaseId: null, countdownNext: 495, finalShown: false, finalDone: false,
      modalOpen: false,
      achSet: {}, newAchievements: [], endingId: null
    };

    // 事件池：7 大随机事件（「同事求助」会在 Kevin 甩锅 / Kevin 跑腿 / Lisa 的小请求中随机一种），
    // 洗牌后 7 种全部都有可能发生；具体数量等 17:30 进入事件窗口时再定
    const groups = ['kevin|kevin2|lisaAsk', 'milktea', 'wifi', 'pie', 'freeMilkTea', 'salary', 'bossTrip'];
    for (let i = groups.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = groups[i]; groups[i] = groups[j]; groups[j] = t;
    }
    st.eventPool = groups.map(function (g) {
      const arr = g.split('|');
      return arr[Math.floor(Math.random() * arr.length)];
    });
    st.eventQueue = [];
    return st;
  }

  /* =====================================================================
   *  HUD / 提示更新
   * ===================================================================== */
  const lastVals = { happy: null, prod: null, susp: null };
  let lastEnergy = null;

  function setTxt(id, text) {
    const el = $(id);
    if (!el) return;
    if (el.__txt !== text) { el.__txt = text; el.textContent = text; }
  }
  function setBar(id, pct) {
    const el = $(id);
    if (!el) return;
    const v = clamp(Math.round(pct), 0, 100);
    if (el.__w !== v) { el.__w = v; el.style.width = v + '%'; }
  }
  function flashPill(id, gain) {
    const el = $(id);
    if (!el) return;
    el.classList.remove('flash-gain', 'flash-loss');
    void el.offsetWidth;
    el.classList.add(gain ? 'flash-gain' : 'flash-loss');
    clearTimeout(el.__ft);
    el.__ft = setTimeout(function () { el.classList.remove('flash-gain', 'flash-loss'); }, 420);
  }

  function updateHUD() {
    if (!S) return;

    setTxt('val-happy', String(Math.round(S.happy)));
    setTxt('val-prod', Math.round(S.prod) + '%');
    setTxt('val-susp', String(Math.round(S.susp)));
    setTxt('val-money', '¥' + Math.round(S.money));
    setTxt('val-time', clockText(S.minutes));
    setBar('bar-happy', S.happy);
    setBar('bar-prod', S.prod);
    setBar('bar-susp', S.susp);

    $('pill-susp').classList.toggle('danger', S.susp >= 80);
    $('pill-happy').classList.toggle('danger', S.happy <= 19);
    stageEl.classList.toggle('gloom', S.happy <= 19);

    const rh = Math.round(S.happy), rp = Math.round(S.prod), rs = Math.round(S.susp);
    if (lastVals.happy !== null && rh !== lastVals.happy) flashPill('pill-happy', rh > lastVals.happy);
    if (lastVals.prod !== null && rp !== lastVals.prod) flashPill('pill-prod', rp > lastVals.prod);
    if (lastVals.susp !== null && rs !== lastVals.susp) flashPill('pill-susp', rs < lastVals.susp);
    lastVals.happy = rh; lastVals.prod = rp; lastVals.susp = rs;

    // 区域
    const z = zoneAt(S.player.x, S.player.y);
    const ztext = z === 'corridor' ? '走廊' : (GD.ZONES[z].emoji + ' ' + GD.ZONES[z].name);
    setTxt('zone-chip', '📍 ' + ztext);

    // FREE TIME 横幅
    const free = S.freeUntil > S.minutes;
    $('boss-banner').classList.toggle('hidden', !free);

    // 摸鱼读条（突袭时让位给老板警报条）
    if (S.mode === 'slack' && S.slack && !S.alert) {
      $('slack-status').classList.remove('hidden');
      $('slack-bar').style.transform = 'scaleX(' + Math.max(0, S.slack.remain / S.slack.total).toFixed(3) + ')';
    } else {
      $('slack-status').classList.add('hidden');
    }

    // 音乐节奏
    const pid = phaseAt(S.minutes).id;
    const energy = free || pid === 'patrol' || pid === 'countdown' || pid === 'rush';
    if (energy !== lastEnergy) { lastEnergy = energy; window.Audio8.setEnergetic(energy); }
  }

  /* =====================================================================
   *  站点 / 交互提示
   * ===================================================================== */
  let promptKey = '';

  function hidePrompt() {
    const el = $('prompt');
    if (el && !el.classList.contains('hidden')) el.classList.add('hidden');
    promptKey = '';
  }

  function nearestStation() {
    if (!S) return null;
    const px = S.player.x, py = S.player.y;
    let best = null, bd = 1e9;
    for (let i = 0; i < GD.STATIONS.length; i++) {
      const st = GD.STATIONS[i];
      const d = Math.hypot(px - st.x, py - st.y);
      if (d <= (st.r || 56) && d < bd) { bd = d; best = st; }
    }
    return best;
  }

  function promptLabel(st) {
    if (st.menu) return st.emoji + ' ' + st.name + ' · 查看行动';
    const id = st.actions[0], act = GD.ACTIONS[id];
    const ov = st.overrides && st.overrides[id];
    const name = ov ? ov.name : act.name;
    const emoji = ov ? ov.emoji : act.emoji;
    const av = actionAvailability(id, st);
    let meta = '';
    if (act.min) meta = ' · ⏱ ' + act.min + ' 分钟';
    if (act.cost) meta += ' · ¥' + act.cost;
    return emoji + ' ' + name + meta + (av.ok ? '' : '（' + av.reason + '）');
  }

  function updatePrompt() {
    if (!S || S.ended || S.alert || S.modalOpen || S.mode === 'slack') { hidePrompt(); return; }
    const st = nearestStation();
    if (!st) { hidePrompt(); return; }
    const label = promptLabel(st);
    const key = st.id + '|' + label;
    if (promptKey !== key) {
      promptKey = key;
      $('prompt-text').textContent = label;
    }
    $('prompt').classList.remove('hidden');
  }

  /* =====================================================================
   *  键盘输入
   * ===================================================================== */
  const keys = {};

  window.addEventListener('keydown', function (e) {
    const k = e.key;
    const isSpace = k === ' ' || k === 'Spacebar' || e.code === 'Space';
    if (isSpace || k === 'ArrowUp' || k === 'ArrowDown' || k === 'ArrowLeft' || k === 'ArrowRight') e.preventDefault();

    if (modalState.open) {
      if (k === 'Escape') {
        if (modalState.opts && modalState.opts.closable !== false) closeModal();
        return;
      }
      if (/^[1-9]$/.test(k)) {
        const opts = modalWin.querySelectorAll('[data-hot]:not([disabled])');
        const target = opts[parseInt(k, 10) - 1];
        if (target) target.click();
      }
      return;
    }

    if (!S || S.screen !== 'playing' || S.ended) return;

    if (S.alert) {
      // 突袭预警：必须按住空格才能进入「假装工作」状态
      if (isSpace) keys[' '] = true;
      return;
    }

    const lk = (k || '').toLowerCase();
    if (lk === 'escape') { openPauseMenu(); return; }
    if (lk === 'm') { openPhone(); return; }
    if (lk === 'e') { tryInteract(); return; }
    keys[lk] = true;
    if (isSpace) keys[' '] = true;
  });

  window.addEventListener('keyup', function (e) {
    const k = e.key;
    if (k === ' ' || k === 'Spacebar' || e.code === 'Space') keys[' '] = false;
    keys[(k || '').toLowerCase()] = false;
  });
  window.addEventListener('blur', function () {
    for (const k in keys) keys[k] = false;
  });

  /* =====================================================================
   *  主循环
   * ===================================================================== */
  let lastT = performance.now();
  let animT = 0;

  function loop(now) {
    let dt = (now - lastT) / 1000;
    lastT = now;
    if (dt > 0.06) dt = 0.06;
    animT += dt;

    if (S && S.screen === 'playing') {
      if (!S.ended) updateGame(dt);
      if (S) updateHUD();
      window.Render.draw({ S: S }, animT);
    } else {
      window.Render.draw(null, animT);
    }
    requestAnimationFrame(loop);
  }

  function updateGame(dt) {
    if (!S || S.ended) return;

    // 1) 警报倒计时（暂停时钟与巡逻）
    if (S.alert) { updateAlert(dt); return; }

    // 2) 弹窗暂停
    if (S.modalOpen) return;

    // 3) 玩家移动
    updatePlayer(dt);

    // 4) 老板巡逻
    updateBoss(dt);

    // 5) 冷却
    if (S.alertCooldown > 0) S.alertCooldown = Math.max(0, S.alertCooldown - dt);

    // 6) 摸鱼读条
    if (S.mode === 'slack' && S.slack) {
      const sl = S.slack;
      sl.remain -= dt;
      if (canAlertNow()) {
        const d = Math.hypot(S.boss.x - S.player.x, S.boss.y - S.player.y);
        if (d < sl.radius) {
          // 每次摸鱼只掷一次骰：就算老板走近，也未必会盯上你（降低突袭频率）
          if (sl.alertRoll === undefined) sl.alertRoll = Math.random() < sl.alertChance;
          if (sl.alertRoll) { startAlert(); return; }
        }
      }
      if (sl.remain <= 0) {
        finishSlack();
        if (S.ended) return;
      }
    }

    // 7) 时钟推进
    if (!S.finalShown) {
      let rate = CFG.clockRate;
      // 17:30–18:00 事件窗口：还有排队事件时时钟放慢并封顶到 17:57:30，保证事件都发生在下班前
      if (S.eventsPlanned && S.eventsFired < S.eventCount) {
        rate = CFG.eventSlowRate;
        if (S.minutes >= CFG.eventWindowEnd - 1.5) rate = 0;
      }
      S.minutes = Math.min(CFG.finalAt, S.minutes + dt * rate);
      handleClockMilestones();
      if (S.ended || S.finalShown) return;
    }

    // 8) 面试 / 随机事件（随机事件只在 17:30–18:00 之间触发）
    if (!S.modalOpen && !S.alert && S.mode === 'idle') {
      if (S.interviewPending) {
        S.interviewPending = false;
        openInterview();
        return;
      }
      updateEvents();
    }

    // 9) 清理定时展示
    const now = performance.now();
    if (S.player.emoji && now > S.player.emojiUntil) S.player.emoji = null;
    if (S.boss.bubble && now > S.boss.bubble.until) S.boss.bubble = null;
    if (S.boss.notice && now > S.boss.notice.until) S.boss.notice = null;
    if (S.catAwake && now > S.catAwake) S.catAwake = 0;
  }

  /* =====================================================================
   *  玩家移动与碰撞
   * ===================================================================== */
  function collides(x, y) {
    if (x < 16 || x > 945 || y < 63 || y > 534) return true;
    for (let i = 0; i < GD.OBSTACLES.length; i++) {
      const o = GD.OBSTACLES[i];
      if (x > o.x - 10 && x < o.x + o.w + 10 && y > o.y - 8 && y < o.y + o.h + 9) return true;
    }
    return false;
  }
  function moveWithCollision(p, dx, dy) {
    if (!collides(p.x + dx, p.y)) p.x += dx;
    if (!collides(p.x, p.y + dy)) p.y += dy;
  }
  function updatePlayer(dt) {
    const p = S.player;
    let dx = 0, dy = 0;
    if (S.mode !== 'slack') {
      if (keys['a'] || keys['arrowleft']) dx -= 1;
      if (keys['d'] || keys['arrowright']) dx += 1;
      if (keys['w'] || keys['arrowup']) dy -= 1;
      if (keys['s'] || keys['arrowdown']) dy += 1;
    }
    p.moving = !!(dx || dy);
    if (p.moving) {
      const len = Math.hypot(dx, dy);
      const sp = CFG.playerSpeed;
      moveWithCollision(p, dx / len * sp * dt, dy / len * sp * dt);
    }
    updatePrompt();
  }

  /* =====================================================================
   *  老板巡逻
   * ===================================================================== */
  function bossSpeed(phaseId) {
    if (phaseId === 'warmup') return 46;
    if (phaseId === 'patrol') return 92;
    if (phaseId === 'countdown') return 84;
    if (phaseId === 'drowsy') return 68;
    return 66;
  }
  function bossPause(phaseId, node) {
    let base;
    if (phaseId === 'warmup') base = 2.6;
    else if (phaseId === 'patrol') base = 0.85;
    else if (phaseId === 'countdown') base = 1.3;
    else if (phaseId === 'drowsy') base = 1.5;
    else base = 1.65;
    if (node === 0) base += 1.3;
    if (node === 4) base += 0.75;
    return base;
  }
  function updateBoss(dt) {
    const B = S.boss;
    const phase = phaseAt(S.minutes);

    if (S.freeUntil > S.minutes) { B.visible = false; B.moving = false; return; }
    B.visible = true;

    if (phase.id === 'lunch') {
      const home = GD.BOSS_PATH[0];
      const dx = home.x - B.x, dy = home.y - B.y, dist = Math.hypot(dx, dy);
      if (dist > 3) {
        const step = Math.min(dist, 200 * dt);
        B.x += dx / dist * step; B.y += dy / dist * step;
        B.moving = true;
      } else {
        B.x = home.x; B.y = home.y; B.moving = false;
        B.node = 0; B.nextIdx = 1; B.pause = 0.5;
      }
      return;
    }

    if (B.pause > 0) { B.pause -= dt; B.moving = false; return; }

    const target = GD.BOSS_PATH[B.nextIdx % GD.BOSS_PATH.length];
    const dx = target.x - B.x, dy = target.y - B.y, dist = Math.hypot(dx, dy);
    const sp = bossSpeed(phase.id);
    if (dist <= sp * dt + 0.6) {
      B.x = target.x; B.y = target.y;
      B.node = B.nextIdx; B.nextIdx = (B.nextIdx + 1) % GD.BOSS_PATH.length;
      B.pause = bossPause(phase.id, B.node);
      B.moving = false;
    } else {
      B.x += dx / dist * sp * dt;
      B.y += dy / dist * sp * dt;
      B.moving = true;
    }
  }
  function canAlertNow() {
    if (!S || S.ended || S.alert) return false;
    if (S.alertCooldown > 0) return false;
    if (S.freeUntil > S.minutes) return false;
    const pid = phaseAt(S.minutes).id;
    if (pid === 'lunch' || pid === 'final') return false;
    return S.boss.visible;
  }

  /* =====================================================================
   *  老板突袭（不弹窗：老板头顶闪烁大「！」+ 屏幕边缘泛红）
   *  - 预警→抓包时间加长：怀疑度 0–29 → 6 秒 / 30–59 → 5.2 秒 / 60–79 → 4.6 秒 / 80–99 → 4 秒
   *  - 玩家需要「按住空格」才进入假装工作状态；每次状态最多持续 2.6 秒
   *  - 松开空格立即退出；一直按住会在 0.3 秒后自动重新进入下一段 pretending
   *  - 倒计时结束时，累计假装时间 ≥ 总时长 × 55% 即蒙混过关
   * ===================================================================== */
  function startAlert() {
    if (!S || S.alert) return;
    const base = S.susp <= 29 ? CFG.alertBase[0] : S.susp <= 59 ? CFG.alertBase[1] : S.susp <= 79 ? CFG.alertBase[2] : CFG.alertBase[3];
    const bonus = S.affinity >= 40 ? CFG.affinityAlertBonus : 0;
    const total = Math.round((base + bonus) * 10) / 10;
    S.alert = { total: total, remain: total, pretendUntil: 0, pretendTime: 0, nextHoldAt: 0 };

    window.Audio8.play('alarm');
    window.Audio8.play('heartbeat');

    S.boss.notice = null;
    S.boss.bubble = null;
    stageEl.classList.add('boss-alert', 'shake');
    setTimeout(function () { stageEl.classList.remove('shake'); }, 460);
    $('alert-hud').classList.remove('hidden');
    $('alert-bar').style.width = '100%';
    $('alert-pretend-bar').style.width = '0%';
    setAlertState('off', '⚠️ 快按住空格假装工作！');
    hidePrompt();
  }

  function setAlertState(cls, text) {
    const el = $('alert-pretend');
    if (!el) return;
    if (el.__cls !== cls) { el.className = 'ah-state ' + cls; el.__cls = cls; }
    if (el.__text !== text) { el.textContent = text; el.__text = text; }
  }

  function hideAlertHud() {
    stageEl.classList.remove('boss-alert');
    $('alert-hud').classList.add('hidden');
  }

  function updateAlert(dt) {
    const a = S.alert;
    if (!a) return;
    const now = performance.now();
    a.remain -= dt;

    // —— 按住空格：进入「假装工作」状态，每次最多持续 pretendHoldMs ——
    const held = !!keys[' '];
    if (!held) {
      a.pretendUntil = 0;             // 松开立即退出假装状态
      a.nextHoldAt = 0;               // 再次按住时可以立刻重新进入
    } else if (now < a.pretendUntil) {
      a.pretendTime += dt;            // 正在假装：累计有效时间
    } else if (now >= a.nextHoldAt) {
      // 首次按住 / 状态到期后仍按住：进入（或重新进入）一段新的假装状态
      a.pretendUntil = now + CFG.pretendHoldMs;
      a.nextHoldAt = a.pretendUntil + CFG.pretendGapMs;
      a.pretendTime += dt;
      window.Audio8.play('heartbeat');
    }
    const active = held && now < a.pretendUntil;

    // —— HUD：老板耐心条 / 假装进度条 / 当前状态 ——
    $('alert-bar').style.width = (Math.max(0, a.remain / a.total) * 100).toFixed(1) + '%';
    $('alert-pretend-bar').style.width = (Math.min(1, a.pretendTime / a.total) * 100).toFixed(1) + '%';
    if (active) setAlertState('on', '⌨️ 假装工作中… 状态还剩 ' + Math.max(0, (a.pretendUntil - now) / 1000).toFixed(1) + ' 秒');
    else if (held) setAlertState('gap', '😮 手忙脚乱…继续按住空格！');
    else setAlertState('off', '⚠️ 快按住空格假装工作！');

    if (a.remain <= 0) {
      const ok = a.pretendTime >= a.total * CFG.pretendRatio;
      resolveAlert(ok);
    }
  }

  function resolveAlert(success) {
    if (!S || !S.alert) return;
    S.alert = null;
    hideAlertHud();
    S.boss.pause = 0.9;

    const sl = S.slack;
    const tag = sl ? (sl.act.emoji + ' ' + sl.actName) : '本次行动';
    const clearSlack = function () { S.mode = 'idle'; S.slack = null; hideSlackHud(); };

    if (success) {
      S.dodgeStreak++; S.dodgeTotal++; S.pretendCount++;
      S.alertCooldown = CFG.alertCooldownSec;
      window.Audio8.play('dodge');
      window.Audio8.play('good');
      S.boss.bubble = { text: '不错，年轻人就是有干劲。', until: performance.now() + 2500 };
      if (sl) {
        const d = applyFx({ happy: sl.pending.happy, prod: sl.pending.prod, susp: sl.pending.susp - 5, affinity: sl.pending.affinity });
        if (sl.notes && sl.notes.length) toast(sl.notes.join('；'), 'info');
        clearSlack();
        fxToast('😎 假装工作成功！' + tag + ' 成功摸完 · 怀疑度额外 −5', d, null, deltaKind(d));
        if (sl.act.resume) onResumeResolved();
      } else {
        const d = applyFx({ susp: -5 });
        fxToast('😎 假装工作成功！怀疑度 −5', d, null, 'good');
        clearSlack();
      }
      toast('👏 老板：不错，年轻人就是有干劲。', 'good');
    } else if (S.affinity >= 60 && !S.coverUsed) {
      // 同事好感 ≥60：一次性掩护
      S.coverUsed = true;
      S.dodgeStreak = 1; S.pretendCount++;
      S.alertCooldown = CFG.alertCooldownSec;
      window.Audio8.play('good');
      S.boss.bubble = { text: '……算了，看着挺忙的。', until: performance.now() + 2500 };
      if (sl) {
        const d = applyFx(sl.pending);
        if (sl.notes && sl.notes.length) toast(sl.notes.join('；'), 'info');
        clearSlack();
        fxToast('😇 同事及时帮你打了掩护！（好感 ≥60 的一次性掩护已用掉）', d, null, deltaKind(d));
        if (sl.act.resume) onResumeResolved();
      } else {
        clearSlack();
        toast('😇 同事帮你打了掩护！', 'epic');
      }
    } else {
      S.dodgeStreak = 0; S.caughtCount++;
      S.alertCooldown = CFG.alertCooldownSec;
      window.Audio8.play('bad');
      S.boss.bubble = { text: '你看起来好像很闲啊？', until: performance.now() + 2900 };
      const extra = (sl && sl.act.resume) ? 50 : 30;
      const d = applyFx({ susp: extra, happy: -15 });
      clearSlack();
      toast('💥 被老板抓包了！「你看起来好像很闲啊？」', 'bad');
      fxToast('🚫 本次摸鱼收益取消（' + tag + '）', d, null, 'bad');
      if (sl && sl.act.resume) toast('📄 投简历被当场抓获：怀疑度额外 +50！', 'bad');
      if (Math.random() < 0.25) {
        advanceClock(30);
        toast('📋 老板又额外安排了一项工作：时间 −30 分钟', 'warn');
      }
    }

    if (S.ended) return;
    checkVitals();
    if (!S.ended) checkAchievements();
  }

  function hideSlackHud() { $('slack-status').classList.add('hidden'); }

  function showSlackHud(act) {
    const el = $('slack-status');
    el.classList.remove('hidden');
    el.classList.toggle('risky', (act.risk || 0) >= 50);
    $('slack-text').textContent = act.emoji + ' ' + act.name + '中… 小心老板！';
    $('slack-bar').style.transform = 'scaleX(1)';
  }

  function finishSlack() {
    const sl = S.slack;
    if (!sl) { S.mode = 'idle'; return; }
    S.mode = 'idle';
    S.slack = null;
    hideSlackHud();
    const d = applyFx(sl.pending);
    fxToast(sl.act.emoji + ' ' + sl.actName, d, sl.notes, deltaKind(d));
    if (sl.act.resume) onResumeResolved();
    checkVitals();
    if (!S.ended) checkAchievements();
  }

  function onResumeResolved() {
    if (Math.random() < 0.4) {
      S.positiveReplies = Math.min(3, S.positiveReplies + 1);
      window.Audio8.play('good');
      toast('📨 招聘 APP：HR 回复「很感兴趣，方便聊聊吗？」（积极回复 ' + S.positiveReplies + '/3）', 'good');
      if (S.positiveReplies >= 3 && !S.offer) S.interviewPending = true;
    } else {
      toast('📭 简历石沉大海…（积极回复 ' + S.positiveReplies + '/3）', 'info');
    }
  }

  function advanceClock(minutes) {
    if (!minutes) return;
    if (S.ended || S.finalShown) return;
    let cap = CFG.finalAt;
    // 事件窗口内还有排队事件：时间最多推到 17:57:30，避免事件没发生完就进入 17:59 最终挑战
    if (S.eventsPlanned && S.eventsFired < S.eventCount) cap = Math.min(cap, CFG.eventWindowEnd - 1.5);
    S.minutes = Math.min(cap, S.minutes + minutes);
  }

  /* =====================================================================
   *  里程碑（阶段切换 / 下班倒计时 / FREE TIME 结束 / 17:59）
   * ===================================================================== */
  function handleClockMilestones() {
    const phase = phaseAt(S.minutes);

    if (S.phaseId !== phase.id) {
      S.phaseId = phase.id;
      const chip = $('phase-chip');
      chip.className = phase.id;
      chip.classList.remove('hidden');
      $('phase-emoji').textContent = phase.emoji;
      $('phase-name').textContent = phase.name;
      $('phase-tip').textContent = '· ' + phase.tip;
      if (S.minutes > 1) {
        const msgs = {
          morning: '☀️ 10:00 上午工作期开始：正常上班，摸鱼需谨慎',
          lunch: '🍱 12:00 午休黄金期：娱乐行为不会被老板处罚！',
          drowsy: '😪 13:00 午后犯困期：认真工作额外消耗 5 点快乐',
          patrol: '👀 14:00 老板巡查期：巡逻频率提高 50%！',
          tea: '🧋 16:00 下午茶时间：奶茶和零食快乐收益 +50%！',
          countdown: '⏳ 17:00 下班倒计时：老板开始检查工作进度…',
          rush: '📨 17:30 临下班事件期：随机事件高发，老板随时可能注意到你！'
        };
        if (msgs[phase.id]) toast(msgs[phase.id], (phase.id === 'patrol' || phase.id === 'rush') ? 'warn' : 'info');
      }
    }

    // 17:00 后每 15 分钟老板检查进度
    while (S.countdownNext < CFG.finalAt && S.minutes >= S.countdownNext) {
      if (S.prod < 60) {
        applyFx({ susp: 3 });
        toast('👀 老板路过看了一眼你的屏幕：进度不太行啊…（怀疑度 +3）', 'warn');
      } else {
        toast('👀 老板路过看了一眼你的屏幕：嗯，还行。', 'info');
      }
      S.countdownNext += 15;
      if (S.ended) return;
    }

    // FREE TIME 结束
    if (S.freeUntil && !S.freeExpired && S.minutes >= S.freeUntil) {
      S.freeExpired = true;
      const B = S.boss, home = GD.BOSS_PATH[0];
      B.x = home.x; B.y = home.y; B.node = 0; B.nextIdx = 1; B.pause = 0.9; B.visible = true; B.moving = false;
      toast('🚪 老板回来了！继续小心摸鱼…', 'warn');
    }

    // 17:59 最终挑战
    if (S.minutes >= CFG.finalAt && !S.finalShown) {
      S.minutes = CFG.finalAt;
      triggerFinal();
    }
    // 17:15 / 17:30 / 17:45 检查点之后若怀疑度破百
    if (!S.ended && S.susp >= 100) checkVitals();
  }

  /* =====================================================================
   *  数值与成就
   * ===================================================================== */
  function applyFx(fx) {
    const d = { happy: 0, prod: 0, susp: 0, affinity: 0 };
    if (!S || !fx) return d;
    if (fx.happy) { const nh = clamp(S.happy + fx.happy, 0, 100); d.happy = nh - S.happy; S.happy = nh; }
    if (fx.prod) { const np = clamp(S.prod + fx.prod, 0, 100); d.prod = np - S.prod; S.prod = np; }
    if (fx.susp) { const ns = clamp(S.susp + fx.susp, 0, 100); d.susp = ns - S.susp; S.susp = ns; }
    if (fx.affinity) { const na = clamp(S.affinity + fx.affinity, 0, 100); d.affinity = na - S.affinity; S.affinity = na; }
    return d;
  }

  function addMoney(delta) {
    if (!S) return 0;
    const nm = Math.max(0, S.money + delta);
    const d = nm - S.money;
    S.money = nm;
    return d;
  }

  function checkVitals() {
    if (!S || S.ended) return;
    if (S.happy <= 0) { endGame('burnout'); return; }
    if (S.susp >= 100) {
      if (S.affinity >= 100 && !S.immunityUsed) {
        S.immunityUsed = true;
        S.susp = 55;
        toast('🛡️ 同事们联名保了你一次：这次免于被辞退（怀疑度回到 55）', 'epic');
        window.Audio8.play('unlock');
      } else {
        endGame('fired');
        return;
      }
    }
  }

  /* 成就改为「概率掉落」：每局结算时，每个尚未获得的成就各有 0.1% 概率随机获得。
     不再按行为条件解锁——checkAchievements 保留为空壳（各处调用不受影响）。 */
  function unlockAchievement(id, silent) {
    if (!S) return false;
    const a = GD.ACHIEVEMENTS.find(function (x) { return x.id === id; });
    if (!a || save.achievements.indexOf(id) !== -1) return false;
    save.achievements.push(id);
    if (S.newAchievements.indexOf(id) === -1) S.newAchievements.push(id);
    persist();
    if (!silent) { toast('🏆 获得成就：' + a.emoji + ' ' + a.name, 'epic'); window.Audio8.play('unlock'); }
    return true;
  }

  function rollAchievements() {
    if (!S) return;
    for (let i = 0; i < GD.ACHIEVEMENTS.length; i++) {
      const a = GD.ACHIEVEMENTS[i];
      if (save.achievements.indexOf(a.id) !== -1) continue;
      if (Math.random() < CFG.achChance) unlockAchievement(a.id, true);
    }
  }

  function checkAchievements() { /* 成就已改为结算时 0.1% 概率随机掉落，不再按条件解锁 */ }

  /* =====================================================================
   *  行动可用性 & 执行
   * ===================================================================== */
  function actionAvailability(id, st) {
    const act = GD.ACTIONS[id];
    if (!act) return { ok: false, reason: '未知行动' };
    // 工作进度已满：继续工作 / 汇报 / 假装开会 / AI 都属于「无效操作」（会先弹确认框）
    if ((act.work || id === 'ai') && S.prod >= 100) return { ok: false, reason: '工作进度已经 100% 了' };
    if (id === 'bossCoffee' && S.bossCoffeeUsed) return { ok: false, reason: '今天已经请过了' };
    if (id === 'parcel' && S.parcelUsed) return { ok: false, reason: '已经拆完了' };
    if (id === 'cat' && S.catUses >= 3) return { ok: false, reason: '猫咪拒绝营业了（今日 3/3）' };
    if (id === 'plant') {
      const key = st ? st.id : 'plant';
      const max = (st && st.maxUses) || 2;
      const used = S.plantUses[key] || 0;
      if (used >= max) return { ok: false, reason: '今天看够了（' + used + '/' + max + '）' };
    }
    if (id === 'resume' && S.offer) return { ok: false, reason: '已经有 Offer 了' };
    if (act.cost && S.money < act.cost) return { ok: false, reason: '余额不足，需要 ¥' + act.cost };
    return { ok: true };
  }

  function tryInteract() {
    if (!S || S.screen !== 'playing' || S.ended || S.alert || S.modalOpen) return;
    if (S.mode === 'slack') { toast('正在摸鱼中…先专心一点！', 'info'); return; }
    const st = nearestStation();
    if (!st) return;
    window.Audio8.play('click');
    if (st.menu) openStationMenu(st);
    else performAction(st.actions[0], st.id);
  }

  /* 老板头顶冒出「？」/「？！」：表示这个摸鱼动作被老板注意到了（只是提示，不代表已经被抓） */
  function noteBossNotice(sym) {
    if (!S || !S.boss || !S.boss.visible) return;
    S.boss.notice = { sym: sym, until: performance.now() + 2300 };
  }

  /* 无效操作：不直接消耗时间，先弹确认框「确定要浪费 XXX 分钟做这个吗？」 */
  function openInvalidConfirm(id, stationId) {
    if (!S || S.ended || S.alert || S.modalOpen) return;
    const act = GD.ACTIONS[id];
    if (!act) return;
    const st = stationId ? GD.STATIONS.find(function (s) { return s.id === stationId; }) : null;
    const av = actionAvailability(id, st);
    if (av.ok) { performAction(id, stationId); return; }
    const ov = st && st.overrides && st.overrides[id];
    const name = ov ? ov.name : act.name;
    const emoji = ov ? ov.emoji : act.emoji;
    let minutes = act.min || 0;
    if (id === 'resume' && S.freeResume) minutes = 0;
    if (minutes <= 0) { toast(emoji + ' ' + name + '：' + (av.reason || '现在不能这样做'), 'warn'); return; }

    window.Audio8.play('ok');
    openModal({
      type: 'invalidConfirm', kind: 'game', icon: '⚠️', title: '无效操作确认', size: 'narrow',
      html: '<div class="result-banner meh" style="align-items:flex-start">' +
          '<span class="rb-emoji">' + emoji + '</span>' +
          '<div><div class="rb-name">' + name + '</div>' +
          '<div class="rb-text">现在做这个没有任何效果：' + (av.reason || '条件不满足') + '。</div></div></div>' +
        '<p style="margin:0 0 8px;font-size:13.5px;font-weight:800">确定要浪费 <b>' + fmtDur(minutes) + '</b> 做这个吗？</p>' +
        '<p style="margin:0;font-size:12px;color:var(--ink2);font-weight:700">点击「确定」才会消耗游戏时间（纯浪费，没有任何收益）；点击「取消」不消耗时间。</p>',
      foot: [
        { label: '取消（不消耗时间）', cls: 'ghost', onClick: function () { closeModal(); toast('已取消，不消耗时间', 'info'); } },
        { label: '确定（浪费 ' + fmtDur(minutes) + '）', cls: 'red', onClick: function () {
            closeModal();
            wasteTime(id, minutes);
          } }
      ]
    });
  }

  function wasteTime(id, minutes) {
    if (!S || S.ended || S.finalShown) return;
    advanceClock(minutes);
    S.player.emoji = '😐'; S.player.emojiUntil = performance.now() + 1900;
    window.Audio8.play('bad');
    toast('😐 你浪费了 ' + fmtDur(minutes) + '……什么也没发生', 'warn');
    handleClockMilestones();
  }

  function performAction(id, stationId) {
    if (!S || S.ended || S.alert || S.modalOpen) return;
    const act = GD.ACTIONS[id];
    if (!act) return;
    const st = stationId ? GD.STATIONS.find(function (s) { return s.id === stationId; }) : null;
    const av = actionAvailability(id, st);
    if (!av.ok) { openInvalidConfirm(id, stationId); return; }
    if (id === 'ai') { openAIModal(); return; }

    // 开始摸鱼类行动：老板头顶冒出「？」（高风险 ≥40 为「？！），作为被注意到的提示
    if (act.slack) noteBossNotice((act.risk || 10) >= 40 ? '？！' : '？');

    const phase = phaseAt(S.minutes);
    let minutes = act.min || 0;
    let freeUsed = false;
    if (id === 'resume' && S.freeResume) { S.freeResume = false; minutes = 0; freeUsed = true; }

    // 花费 / 次数标记
    if (act.cost) S.money = Math.max(0, S.money - act.cost);
    if (act.once === 'bossCoffee') S.bossCoffeeUsed = true;
    if (act.once === 'parcel') S.parcelUsed = true;
    if (id === 'plant') { const key = st ? st.id : 'plant'; S.plantUses[key] = (S.plantUses[key] || 0) + 1; }
    if (id === 'cat') { S.catUses++; S.catAwake = performance.now() + 2600; }
    if (act.toilet) S.toiletCount++;
    if (act.resume) S.resumeAttempts++;
    if (act.pretend) S.pretendCount++;

    // 连续认真工作
    if (id === 'work') S.workStreak++; else S.workStreak = 0;

    // 连续摸鱼
    let slackPenalty = 0;
    if (act.slackStreak) {
      S.slackStreak++;
      if (S.slackStreak > 0 && S.slackStreak % 3 === 0) slackPenalty = 15;
    } else if (act.workish) {
      S.slackStreak = 0;
    }

    // 带薪上厕所超过 3 次
    let toiletPenalty = 0;
    if (act.toilet && S.toiletCount > 3 && !S.toiletPenaltyDone) {
      S.toiletPenaltyDone = true;
      toiletPenalty = 15;
    }

    // 同一种娱乐行为连续使用递减
    let entMult = 1;
    if (act.ent) {
      if (S.lastEnt === id) {
        S.entRepeat = Math.min(3, S.entRepeat + 1);
        entMult = S.entRepeat === 2 ? 0.7 : 0.4;
      } else {
        S.lastEnt = id;
        S.entRepeat = 1;
      }
    } else {
      S.lastEnt = null;
      S.entRepeat = 0;
    }

    // —— 计算效果 ——
    const notes = [];
    let happy = act.happy || 0, prod = act.prod || 0, susp = act.susp || 0, aff = act.affinity || 0;

    if (act.ent && entMult < 1) {
      happy = Math.round(happy * entMult);
      notes.push('同一种摸鱼连续使用：快乐收益 ×' + entMult);
    }
    if (act.ent && S.freeUntil > S.minutes) {
      happy = Math.round(happy * 1.5);
      notes.push('FREE TIME：快乐收益 +50%');
    }
    if (id === 'work') {
      let eff = 1;
      if (S.happy >= 80) eff = 1.25;
      else if (S.happy < 50) eff = 0.8;
      if (eff !== 1) {
        prod = Math.round(prod * eff);
        notes.push(eff > 1 ? '精神饱满：工作进度 +25%' : '身心疲惫：工作进度 −20%');
      }
      if (phase.id === 'drowsy') { happy -= 5; notes.push('午后犯困：认真工作额外 −5 快乐'); }
      if (S.coffeeCharges > 0) {
        prod += 5; S.coffeeCharges--;
        notes.push('咖啡加持：进度额外 +5（剩余 ' + S.coffeeCharges + ' 次）');
      }
    }
    if (id === 'report' && phase.id === 'drowsy') { happy -= 5; notes.push('午后犯困：额外 −5 快乐'); }
    if (freeUsed) notes.push('使用免费投递机会：不消耗时间');

    let workPenalty = 0;
    if (id === 'work' && S.workStreak % 3 === 0) {
      workPenalty = -10;
      notes.push('连续认真工作 ' + S.workStreak + ' 次：额外损失 10 点快乐');
    }
    if (slackPenalty) notes.push('连续摸鱼 3 次：怀疑度额外 +15');
    if (toiletPenalty) notes.push('带薪上厕所第 ' + S.toiletCount + ' 次：老板开始怀疑你的身体状况，怀疑度 +15');

    // 计时与统计
    advanceClock(minutes);
    if (act.work) S.workMin += minutes; else S.slackMin += minutes;
    if (act.sleepAct) S.sleepMin += minutes;
    if (act.toilet) S.toiletMin += minutes;

    S.player.emoji = act.emoji;
    S.player.emojiUntil = performance.now() + 1900;

    const instant = { happy: workPenalty, prod: 0, susp: slackPenalty + toiletPenalty, affinity: 0 };
    const reward = { happy: happy, prod: prod, susp: susp, affinity: aff };

    if (act.slack) {
      applyFx(instant);
      const dur = 1.5 + Math.min(2.2, minutes * 0.055);
      // 降低突袭频率：触发半径比旧版缩小约 7–9 像素（老板得走到很近），
      // 且每次摸鱼只掷一次骰子（约 30–50% 概率被盯上）才可能触发突袭
      const radius = 78 + (act.risk || 10) * 0.5;
      const alertChance = Math.min(0.55, 0.28 + (act.risk || 10) * 0.003);
      S.mode = 'slack';
      S.slack = { act: act, actId: id, actName: act.name, remain: dur, total: dur, radius: radius, alertChance: alertChance, alertRoll: undefined, pending: reward, notes: notes, minutes: minutes };
      showSlackHud(act);
      const immNotes = [];
      if (slackPenalty) immNotes.push('🐟 连续摸鱼 3 次：老板怀疑度 +15');
      if (toiletPenalty) immNotes.push('🚽 带薪上厕所第 ' + S.toiletCount + ' 次：老板开始怀疑你的身体状况（怀疑度 +15）');
      if (immNotes.length) toast(immNotes.join('；'), 'warn');
      if (act.cost) toast('💰 −¥' + act.cost, 'info');
      if (freeUsed) toast('📄 使用免费投递机会：不消耗时间', 'info');
      checkVitals();
      if (S.ended) { S.mode = 'idle'; S.slack = null; hideSlackHud(); return; }
      checkAchievements();
    } else {
      const combined = {
        happy: reward.happy + instant.happy,
        prod: reward.prod,
        susp: reward.susp + instant.susp,
        affinity: reward.affinity
      };
      const d = applyFx(combined);
      fxToast(act.emoji + ' ' + act.name, d, notes, deltaKind(d));
      if (act.cost) toast('💰 花费 ¥' + act.cost, 'info');
      checkVitals();
      if (!S.ended) checkAchievements();
    }
  }

  /* =====================================================================
   *  购买（茶水间小卖部 / 手机外卖 / 请老板喝咖啡）
   * ===================================================================== */
  function buyItem(id) {
    if (!S || S.ended || S.alert) return;
    const item = GD.ITEMS.find(function (i) { return i.id === id; });
    if (!item) return;

    if (item.stationOnly) {
      // 仅限老板办公室菜单使用（performAction('bossCoffee')）
      toast('这个要当面买哦～', 'warn');
      return;
    }
    if (S.money < item.price) { toast('钱包余额不足，买不起…', 'warn'); window.Audio8.play('bad'); return; }

    S.money -= item.price;
    const phase = phaseAt(S.minutes);
    const notes = [];
    let happy = 0, susp = 0;

    if (id === 'coffee') {
      S.coffeeCharges = 2;
      notes.push('接下来两次「认真工作」进度额外 +5');
    } else if (id === 'milktea') {
      happy = 15; S.milkTea++;
    } else if (id === 'cake') {
      happy = 20;
    } else if (id === 'lunch') {
      happy = 30;
    } else if (id === 'snack') {
      happy = 8;
    }
    if (id === 'milktea' || id === 'cake' || id === 'snack' || id === 'lunch') {
      let mult = 1;
      if (phase.id === 'tea' && id !== 'lunch') mult *= 1.5;
      if (S.freeUntil > S.minutes) mult *= 1.5;
      if (mult !== 1) { happy = Math.round(happy * mult); notes.push('当前加成：快乐收益 ×' + mult); }
    }

    const d = applyFx({ happy: happy, susp: susp });
    window.Audio8.play('coin');
    fxToast(item.emoji + ' ' + item.name + '（−¥' + item.price + '）', d, notes, 'good');
    if (S.money === 0) toast('💸 钱包见底了！', 'warn');
    checkVitals();
    if (!S.ended) checkAchievements();
    refreshAfterPurchase();
  }

  function refreshAfterPurchase() {
    if (!modalState.open || !modalState.opts) return;
    const t = modalState.opts.type;
    if (t === 'shop') openShop(modalState.opts.station || 'pantry');
    else if (t === 'phone' && phoneTab === 'shop') renderPhone();
  }

  function shopRowHtml(item) {
    const can = S.money >= item.price;
    return '<div class="shop-mini">' +
      '<div class="sm-emoji">' + item.emoji + '</div>' +
      '<div class="sm-main"><div class="sm-name">' + item.name + '</div><div class="sm-desc">' + item.desc + '</div></div>' +
      '<button class="sm-buy" ' + (can ? '' : 'disabled') + ' onclick="Game.buy(\'' + item.id + '\')">¥' + item.price + '</button>' +
      '</div>';
  }

  function openShop(from) {
    const items = GD.ITEMS.filter(function (i) { return !i.stationOnly; });
    const html =
      '<p style="font-size:12.5px;color:var(--ink2);font-weight:700;margin:0 0 10px">当前余额：<b style="font-family:var(--mono);font-size:15px;color:var(--ink)">¥' + Math.round(S.money) + '</b> · 16:00–17:00 下午茶时间，奶茶 / 蛋糕 / 零食快乐 +50%</p>' +
      items.map(shopRowHtml).join('') +
      '<p style="font-size:11.5px;color:var(--ink3);font-weight:700;margin:8px 0 0">☕ 咖啡：接下来两次认真工作进度额外 +5；🧋 奶茶计入「奶茶续命」成就。</p>';
    openModal({
      type: 'shop', station: from || 'pantry', kind: 'game', icon: '🛒', title: '茶水间小卖部 · 点单',
      html: html,
      foot: [{ label: '买完了，继续摸鱼', cls: 'primary', onClick: closeModal }]
    });
  }

  /* =====================================================================
   *  站点菜单
   * ===================================================================== */
  function openStationMenu(st) {
    const phase = phaseAt(S.minutes);
    const html = st.actions.map(function (id) {
      if (id === 'shop') {
        return '<button class="opt" data-hot="1" onclick="Game.stationShop()"><span class="o-ico">🛒</span>' +
          '<span class="o-main"><span class="o-name">打开小卖部</span><span class="o-desc">买美式咖啡 / 奶茶 / 蛋糕 / 豪华午餐 / 团购零食</span></span>' +
          '<span class="o-meta">¥10 起</span></button>';
      }
      const act = GD.ACTIONS[id];
      const ov = st.overrides && st.overrides[id];
      const name = ov ? ov.name : act.name;
      const emoji = ov ? ov.emoji : act.emoji;
      const av = actionAvailability(id, st);
      let meta = act.min ? '⏱ ' + act.min + ' 分钟' : '即时';
      if (act.cost) meta += ' · ¥' + act.cost;
      if (id === 'ai') meta = '⏱ 15 分钟起';
      if (id === 'resume' && S.freeResume) meta = '⏱ 0 分钟（免费）';
      const invalidTip = av.ok ? '' : ' · <b style="color:#B4483E">无效：' + av.reason + '</b>（点击会先确认是否浪费 ' + (act.min || 0) + ' 分钟）';
      return '<button class="opt' + (av.ok ? '' : ' opt-invalid') + '" data-hot="1" onclick="Game.chooseAction(\'' + id + '\',\'' + st.id + '\')">' +
        '<span class="o-ico">' + emoji + '</span>' +
        '<span class="o-main"><span class="o-name">' + name + '</span><span class="o-desc">' + act.desc + invalidTip + '</span></span>' +
        '<span class="o-meta' + (av.ok ? '' : ' warn') + '">' + meta + '</span></button>';
    }).join('');

    let extra = '';
    if (st.id === 'desk' && S.freeResume) extra += '<p style="font-size:12px;color:#8A5A2A;font-weight:800;margin:8px 0 0">📄 你有一次免费投递机会：本次投递简历不消耗时间。</p>';
    if (st.id === 'pantry' && phase.id === 'tea') extra += '<p style="font-size:12px;color:#8A5A2A;font-weight:800;margin:8px 0 0">🧋 下午茶时间进行中：奶茶、蛋糕、零食快乐 +50%（去小卖部或手机点单）。</p>';
    if (st.id === 'bossdesk') extra += '<p style="font-size:12px;color:var(--ink2);font-weight:700;margin:8px 0 0">👔 老板就在办公室附近，在此处摸鱼风险极高；汇报工作可以降低怀疑度。</p>';

    openModal({
      type: 'station', kind: 'game', icon: st.emoji, title: st.emoji + ' ' + st.name + ' · 选择行动',
      html: '<div class="sec-title">' + st.emoji + ' ' + st.name + '</div>' + html + extra +
        '<p style="font-size:11.5px;color:var(--ink3);font-weight:700;margin:10px 0 0">点击选项或按数字键选择 · ESC 取消<br>虚线选项 = 当前无效的操作：点击后会先询问「确定要浪费 XXX 分钟做这个吗？」，点确定才消耗时间，点取消不消耗。</p>',
      foot: [{ label: '再想想', cls: 'ghost', onClick: closeModal }]
    });
  }

  /* =====================================================================
   *  手机
   * ===================================================================== */
  let phoneTab = 'job';

  function openPhone() {
    if (!S || S.ended || S.alert || S.modalOpen) return;
    phoneTab = 'job';
    renderPhone();
  }

  function renderPhone() {
    if (!S) return;
    const t = phoneTab;
    let body = '';

    if (t === 'job') {
      let html = '<div class="app-card">' +
        '<h5>💼 求职 APP <span style="font-size:11px;color:#8A6A4A;font-weight:700">· 偷偷看机会中</span></h5>' +
        '<div class="app-stat"><span>已投递简历</span><b>' + S.resumeAttempts + ' 次</b></div>' +
        '<div class="app-stat"><span>积极回复</span><b>' + S.positiveReplies + ' / 3</b></div>' +
        '<div class="app-stat"><span>Offer 状态</span><b>' + (S.offer ? '🎉 已收到！' : '还没有') + '</b></div>' +
        '<div class="reply-dots"><i class="' + (S.positiveReplies >= 1 ? 'on' : '') + '"></i><i class="' + (S.positiveReplies >= 2 ? 'on' : '') + '"></i><i class="' + (S.positiveReplies >= 3 ? 'on' : '') + '"></i></div>' +
        '<p>投递一次消耗 <b>30 分钟</b>，有 <b>40%</b> 概率收到积极回复；累计 3 次积极回复即可触发<b>线上面试</b>。</p>' +
        '<p style="color:#A62E33">⚠️ 投递时被老板抓到：怀疑度 +50、快乐 −15、收益取消！</p>' +
        '<button class="btn blue app-btn" onclick="Game.phoneResume()">' +
        (S.freeResume ? '📄 投递简历（免费机会 · 0 分钟）' : '📄 投递简历（⏱ 30 分钟）') + '</button>' +
        (S.offer ? '<p style="margin-top:5px;color:#8A5A2A">💡 已经有 Offer 了，再投简历属于无效操作：点击后会先问你是否要浪费 30 分钟。</p>' : '');
      if (S.positiveReplies >= 3 && !S.offer) {
        html += '<button class="btn primary app-btn" onclick="Game.startInterview()">🎙️ 参加线上面试（3/3 积极回复）</button>';
      }
      if (S.offer) {
        html += '<button class="btn red app-btn" onclick="Game.acceptOffer()">🚪 接受 Offer，立刻离职（带薪跳槽结局）</button>';
        html += '<p style="margin-top:6px">💡 也可以等到 17:59，老板消息里会出现隐藏的第 5 个选项。</p>';
      }
      html += '</div>';
      html += '<div class="app-card"><h5>📈 今日求职小贴士</h5><p>面试题没有标准答案——只有「录取概率」。选一个最像「正常人」的回答吧。</p></div>';
      body = html;
    } else if (t === 'shop') {
      let html = '<p style="font-size:12px;color:var(--ink2);font-weight:700;margin:0 0 8px">余额 <b style="font-family:var(--mono);font-size:14px;color:var(--ink)">¥' + Math.round(S.money) + '</b> · 下单后立刻送达 · 16:00–17:00 下午茶 +50%</p>';
      html += GD.ITEMS.filter(function (i) { return !i.stationOnly; }).map(shopRowHtml).join('');
      body = html;
    } else {
      body = '<div class="app-card"><h5>📊 今日打工状态</h5>' +
        '<div class="app-stat"><span>🕘 时间</span><b>' + clockText(S.minutes) + '</b></div>' +
        '<div class="app-stat"><span>😊 快乐值</span><b>' + Math.round(S.happy) + ' / 100</b></div>' +
        '<div class="app-stat"><span>💻 工作进度</span><b>' + Math.round(S.prod) + ' / 100</b></div>' +
        '<div class="app-stat"><span>👀 老板怀疑度</span><b>' + Math.round(S.susp) + ' / 100</b></div>' +
        '<div class="app-stat"><span>💰 钱包</span><b>¥' + Math.round(S.money) + '</b></div>' +
        '<div class="app-stat"><span>🤝 同事好感</span><b>' + Math.round(S.affinity) + ' / 100</b></div>' +
        '<div class="app-stat"><span>💻 今日工作时长</span><b>' + fmtDur(S.workMin) + '</b></div>' +
        '<div class="app-stat"><span>🐟 今日摸鱼时长</span><b>' + fmtDur(S.slackMin) + '</b></div>' +
        '<div class="app-stat"><span>🚽 带薪上厕所</span><b>' + fmtDur(S.toiletMin) + '</b></div>' +
        '<div class="app-stat"><span>🧋 今日奶茶</span><b>' + S.milkTea + ' 杯</b></div>' +
        '<div class="app-stat"><span>🎭 成功欺骗老板</span><b>' + S.dodgeTotal + ' 次</b></div>' +
        '<div class="app-stat"><span>🤖 AI 使用</span><b>' + S.aiUses + ' 次</b></div>' +
        '</div><div class="app-card"><h5>💡 小提示</h5><p>同事好感 20 → 地图上会提示老板的下一站；40 → 突袭反应时间 +0.5 秒；60 → 一次自动掩护；100 → 一次免于被辞退。</p></div>';
    }

    const html =
      '<div class="phone">' +
        '<div class="phone-bar"><span>🕘 ' + clockText(S.minutes) + '</span><span>5G · 🔋 87%</span></div>' +
        '<div class="phone-notch"></div>' +
        '<div class="phone-screen">' +
          '<div class="phone-tabs">' +
            '<button class="ptab ' + (t === 'job' ? 'on' : '') + '" onclick="Game.phoneTab(\'job\')">🎯 找工作</button>' +
            '<button class="ptab ' + (t === 'shop' ? 'on' : '') + '" onclick="Game.phoneTab(\'shop\')">🛒 外卖</button>' +
            '<button class="ptab ' + (t === 'me' ? 'on' : '') + '" onclick="Game.phoneTab(\'me\')">📊 状态</button>' +
          '</div>' +
          '<div class="phone-body">' + body + '</div>' +
        '</div>' +
      '</div>';

    openModal({
      type: 'phone', kind: 'game', icon: '📱', title: '我的手机', size: 'narrow', html: html,
      foot: [{ label: '收起手机 (ESC)', cls: 'ghost', onClick: closeModal }]
    });
  }

  /* =====================================================================
   *  AI 助手
   * ===================================================================== */
  function openAIModal() {
    if (!S || S.ended || S.alert) return;
    openModal({
      type: 'ai', kind: 'game', icon: '🤖', title: 'AI 助手 · 帮我写报告', size: 'narrow', closable: false,
      html: '<div class="chat">' +
        '<div class="chat-row me"><div class="chat-avatar">🙂</div><div class="chat-bubble">帮我写一份 2026 年市场分析报告，老板十分钟后就要。</div></div>' +
        '<div class="chat-row"><div class="chat-avatar">🤖</div><div class="chat-bubble" id="ai-bubble"><span class="typing-dots"><i></i><i></i><i></i></span></div></div>' +
        '</div><div id="ai-action-area" style="margin-top:12px"></div>',
      foot: [{ label: '算了，不麻烦 AI 了', cls: 'ghost', onClick: closeModal }]
    });

    const token = modalState.token;
    setTimeout(function () {
      if (!modalState.open || modalState.token !== token) return;
      const bubble = $('ai-bubble');
      if (!bubble) return;
      bubble.classList.add('ai-output');
      bubble.textContent = '当然可以！以下是一份专业且有说服力的《2026 年市场分析报告》初稿：\n\n# 2026 年市场分析报告\n一、宏观趋势：消费趋于理性…\n二、竞争格局：头部集中度提升…\n三、消费者洞察：性价比与情绪价值并重…\n（共 12 页，引用了 37 处数据）';
      const area = $('ai-action-area');
      if (!area) return;
      area.innerHTML =
        '<div class="sec-title">报告已生成（草稿）</div>' +
        '<button class="opt" data-hot="1" onclick="Game.resolveAI(true)"><span class="o-ico">🔍</span>' +
        '<span class="o-main"><span class="o-name">花 15 分钟仔细检查一遍</span><span class="o-desc">可以避免「编造市场数据」和「忘记删除‘作为一个AI’」两种严重翻车；发现问题会手动修好，进度 +10</span></span>' +
        '<span class="o-meta">⏱ 共 30 分钟</span></button>' +
        '<button class="opt" data-hot="1" onclick="Game.resolveAI(false)"><span class="o-ico">🚀</span>' +
        '<span class="o-main"><span class="o-name">不改了，直接交上去！</span><span class="o-desc">相信 AI 的力量（也相信自己的运气）</span></span>' +
        '<span class="o-meta">⏱ 15 分钟</span></button>';
    }, 1150);
  }

  function pickAIOutcome() {
    const roll = Math.random();
    let acc = 0;
    for (let i = 0; i < GD.AI_OUTCOMES.length; i++) {
      acc += GD.AI_OUTCOMES[i].p;
      if (roll < acc) return GD.AI_OUTCOMES[i];
    }
    return GD.AI_OUTCOMES[GD.AI_OUTCOMES.length - 1];
  }

  function resolveAI(checked) {
    if (!S || S.ended) return;
    closeModal();

    const minutes = 15 + (checked ? 15 : 0);
    advanceClock(minutes);
    S.aiMin += minutes;
    S.workMin += minutes;
    S.aiUses++;
    S.workStreak = 0;
    S.slackStreak = 0;
    S.lastEnt = null; S.entRepeat = 0;
    S.player.emoji = '🤖'; S.player.emojiUntil = performance.now() + 2000;

    const out = pickAIOutcome();
    const converted = checked && (out.id === 'fake' || out.id === 'leak');
    let fx, resName, resText, kindClass;
    if (converted) {
      fx = { prod: 10 };
      resName = '仔细检查救了你';
      kindClass = 'ok';
      resText = '你逐页核对时发现了不对劲：' + out.text + '\n\n你花时间手工修正了问题，报告终于能见人了。';
    } else {
      fx = Object.assign({}, out.fx);
      resName = out.name;
      kindClass = out.kind === 'good' ? 'good' : out.kind === 'ok' ? 'ok' : out.kind === 'meh' ? 'meh' : 'bad';
      resText = out.text;
    }

    const d = applyFx(fx);
    if (d.prod > 0) S.aiProgress += d.prod;

    window.Audio8.play((kindClass === 'bad') ? 'bad' : 'good');

    let preview = out.preview;
    if (converted) preview = preview.replace('8,888', '（已修正）');
    const chips = fxChips(d);

    checkVitals();
    checkAchievements();
    if (S.ended) return;

    openModal({
      type: 'aiResult', kind: 'game', icon: converted ? '🔍' : '🤖', title: 'AI 助手 · 交付结果', size: 'narrow', closable: false,
      html:
        '<div class="result-banner ' + kindClass + '"><span class="rb-emoji">' + (converted ? '🛠️' : out.emoji) + '</span>' +
        '<div><div class="rb-name">' + resName + '</div><div class="rb-text">' + escapeHtml(resText) + '</div></div></div>' +
        '<div class="sec-title">交付的 AI 报告</div>' +
        '<pre style="margin:0;background:#F4F7F2;border:2px solid #B9C9B2;border-radius:10px;padding:9px 11px;font-family:var(--mono);font-size:11.5px;line-height:1.55;white-space:pre-wrap;max-height:150px;overflow:auto">' + escapeHtml(preview) + '</pre>' +
        '<div class="fx-line">' + chips + '</div>' +
        '<p style="font-size:11.5px;color:var(--ink3);font-weight:700;margin:9px 0 0">' +
        (checked ? '🔍 已花费额外 15 分钟人工检查（总耗时 30 分钟）' : '⏱ 耗时 15 分钟 · 没有人工检查') +
        ' · AI 使用次数 ' + S.aiUses + '</p>',
      foot: [{ label: '继续上班', cls: 'primary', onClick: function () { closeModal(); checkAchievements(); } }]
    });
  }

  /* =====================================================================
   *  线上面试
   * ===================================================================== */
  let interviewQ = null;

  function openInterview() {
    if (!S || S.ended || S.alert || S.modalOpen) return;
    if (S.positiveReplies < 3 || S.offer) return;
    const pool = GD.INTERVIEWS.filter(function (q) { return S.askedInterviewIds.indexOf(q.q) === -1; });
    const src = pool.length ? pool : GD.INTERVIEWS;
    interviewQ = src[Math.floor(Math.random() * src.length)];
    S.askedInterviewIds.push(interviewQ.q);
    window.Audio8.play('phone');

    openModal({
      type: 'interview', kind: 'game', icon: '🎙️', title: '线上面试 · HR 的视频请求', size: 'narrow', closable: false,
      html: '<div class="chat">' +
        '<div class="chat-row"><div class="chat-avatar">💼</div><div class="chat-bubble">你好，我是新公司的 HR。恭喜你进入线上面试环节！\n\n' + interviewQ.q + '</div></div>' +
        '</div>' +
        '<div class="sec-title" style="margin-top:12px">选择你的回答（不同回答录取概率不同）</div>' +
        interviewQ.options.map(function (o, i) {
          const mark = ['🅰️', '🅱️', '🅾️', '🆎'][i] || '•';
          return '<button class="opt" data-hot="1" onclick="Game.answerInterview(' + i + ')">' +
            '<span class="o-ico">' + mark + '</span>' +
            '<span class="o-main"><span class="o-name">' + o.t.replace(/^[A-D]\.\s*/, '') + '</span><span class="o-desc">面试官会怎么想呢…</span></span></button>';
        }).join(''),
      foot: [{ label: '挂断（稍后再面试）', cls: 'ghost', onClick: closeModal }]
    });
  }

  function answerInterview(idx) {
    if (!S || !interviewQ) return;
    const o = interviewQ.options[idx];
    const pass = Math.random() < o.p;
    closeModal();
    if (pass) {
      S.offer = true;
      S.positiveReplies = 3;
      window.Audio8.play('good');
      window.Audio8.play('unlock');
      toast('🎉 面试通过！你拿到了新公司的 Offer！', 'epic');
      toast('💡 17:59 老板消息会出现隐藏第 5 个选项；也可以现在打开手机 📱「找工作」立刻接受 Offer 离职。', 'info');
    } else {
      S.positiveReplies = Math.max(1, S.positiveReplies - 2);
      window.Audio8.play('bad');
      toast('😅 HR：「今天的面试就到这里吧，回去等通知。」', 'bad');
      toast('📄 积极回复回退到 ' + S.positiveReplies + '/3，再投几份简历吧。', 'warn');
    }
    checkAchievements();
  }

  function startInterview() {
    closeModal();
    openInterview();
  }

  function acceptOffer() {
    if (!S || S.ended || !S.offer) return;
    closeModal();
    S.minutes = CFG.endMinutes;
    S.overtime = false;
    endGame('quit');
  }

  /* =====================================================================
   *  随机事件
   * ===================================================================== */
  const EVENTS = {
    kevin: {
      title: '同事突然甩锅', emoji: '🙋‍♂️', speaker: 'Kevin',
      text: '“这个 PPT 你能帮我改一下吗？很简单的，五分钟就好。”\nKevin 把 U 盘放到了你的桌上，眼神真诚得像在求你救命。',
      options: [
        { label: '好的，交给我吧', hint: '⏱ 45 分钟 · 😊 −15 · 🤝 同事好感 +20', run: function () {
          S.requestsTotal++; S.requestsAccepted++;
          advanceClock(45);
          const d = applyFx({ happy: -15, affinity: 20 });
          return { text: '你埋头苦改了 45 分钟，Kevin 拿走后连句完整的谢谢都没说。', d: d };
        }},
        { label: '不好意思，我也很忙', hint: '🤝 同事好感 −10', run: function () {
          S.requestsTotal++;
          const d = applyFx({ affinity: -10 });
          return { text: '你礼貌地拒绝了。Kevin 撇了撇嘴：「行吧，我自己想办法。」', d: d };
        }},
        { label: '直接交给 AI', hint: '⏱ 10 分钟 · 有概率翻车', run: function () {
          S.requestsTotal++; S.requestsAccepted++;
          advanceClock(10);
          if (Math.random() < 0.55) {
            const d = applyFx({ prod: 6 });
            return { text: 'AI 三下五除二改完了 PPT，意外地还不错。Kevin 很满意。', d: d, note: 'AI 顺手也帮你理清了一点报告思路（进度 +6）' };
          }
          const d = applyFx({ prod: -8, susp: 12 });
          return { text: 'AI 把 PPT 改成了《2026 年市场分析报告》，配色还是荧光绿。老板看到后眉头紧皱。', d: d };
        }},
        { label: '假装没看到消息', hint: '😊 +5 · 40% 概率被当面追问', run: function () {
          S.requestsTotal++; S.requestsIgnored++;
          const d = applyFx({ happy: 5 });
          if (Math.random() < 0.4) {
            S.requestsAccepted++; S.requestsIgnored = Math.max(0, S.requestsIgnored - 1);
            advanceClock(30);
            const d2 = applyFx({ happy: -10 });
            return { text: '五分钟后 Kevin 直接站到了你工位旁边，盯着你直到你点头。', d: d, d2: d2, note: '被当面追问，只能接下：时间 −30 分钟 · 😊 −10' };
          }
          return { text: '你把聊天窗口划走了。世界清净了，Kevin 暂时还没发现。', d: d };
        }}
      ]
    },
    kevin2: {
      title: 'Kevin 的咖啡订单', emoji: '☕', speaker: 'Kevin',
      text: '“下楼帮我拿杯咖啡呗，就在一楼大堂，跑一趟很快的。”\n你看了眼时间，又看了眼他。',
      options: [
        { label: '行吧，我去', hint: '⏱ 20 分钟 · 😊 −5 · 🤝 同事好感 +10', run: function () {
          S.requestsTotal++; S.requestsAccepted++;
          advanceClock(20);
          const d = applyFx({ happy: -5, affinity: 10 });
          return { text: '你跑了一趟楼下，回来时咖啡已经洒了四分之一。', d: d };
        }},
        { label: '我没空，你自己去吧', hint: '🤝 同事好感 −5', run: function () {
          S.requestsTotal++;
          const d = applyFx({ affinity: -5 });
          return { text: '「啊？这么小气。」Kevin 嘟囔着走开了。', d: d };
        }},
        { label: '假装没看到消息', hint: '😊 +5 · 50% 概率被当面追问', run: function () {
          S.requestsTotal++; S.requestsIgnored++;
          const d = applyFx({ happy: 5 });
          if (Math.random() < 0.5) {
            S.requestsAccepted++; S.requestsIgnored = Math.max(0, S.requestsIgnored - 1);
            advanceClock(20);
            const d2 = applyFx({ happy: -8, affinity: 5 });
            return { text: 'Kevin 直接在你旁边打了一行字：「看到消息了吗？」你只好去了。', d: d, d2: d2, note: '被当面追问，只能照办：时间 −20 分钟' };
          }
          return { text: '你专注地盯着屏幕，装作在赶报告。', d: d };
        }}
      ]
    },
    lisaAsk: {
      title: 'Lisa 的小请求', emoji: '💅', speaker: 'Lisa',
      text: '“亲爱的，帮我去前台拿个快递呗？我这边走不开～”\nLisa 冲你眨了眨眼，她平时对你不错。',
      options: [
        { label: '没问题，我去拿', hint: '⏱ 20 分钟 · 🤝 同事好感 +15', run: function () {
          S.requestsTotal++; S.requestsAccepted++;
          advanceClock(20);
          const d = applyFx({ affinity: 15 });
          return { text: '你帮 Lisa 取了快递。她笑着说：「回头给你透露点老板的行程～」', d: d };
        }},
        { label: '我现在走不开', hint: '🤝 同事好感 −5', run: function () {
          S.requestsTotal++;
          const d = applyFx({ affinity: -5 });
          return { text: '「哎呀没事，我再想想办法。」Lisa 看起来有点失望。', d: d };
        }},
        { label: '假装没看到消息', hint: '😊 +5 · 40% 概率被当面追问', run: function () {
          S.requestsTotal++; S.requestsIgnored++;
          const d = applyFx({ happy: 5 });
          if (Math.random() < 0.4) {
            S.requestsAccepted++; S.requestsIgnored = Math.max(0, S.requestsIgnored - 1);
            advanceClock(20);
            const d2 = applyFx({ affinity: 10 });
            return { text: 'Lisa 踩着高跟鞋走到你旁边：「看到我的消息了吗？」你只好去了。', d: d, d2: d2, note: '被当面追问，只好照办：时间 −20 分钟' };
          }
          return { text: '你默默把手机扣在了桌上。', d: d };
        }}
      ]
    },
    milktea: {
      title: '奶茶刺客', emoji: '🧋', speaker: '外卖小哥',
      text: '你的奶茶到了，但外卖小哥发消息说：「老板正站在公司门口和客户聊天呢。」\n他拎着你的奶茶，站在门口等你。',
      options: [
        { label: '大大方方出去拿', hint: '30% 概率 👀 +15 · 成功则 😊 +10 并拿到奶茶', run: function () {
          if (Math.random() < 0.3) {
            S.milkTea++;
            const d = applyFx({ susp: 15, happy: 10 });
            return { text: '你刚走到门口就被老板看到了：「上班时间取外卖？」奶茶还是拿到了，但也被记了一笔。', d: d };
          }
          S.milkTea++;
          const d = applyFx({ happy: 10 });
          return { text: '你趁老板转头和客户握手的瞬间，飞快地把奶茶接了过来。完美。', d: d, note: '🧋 奶茶计数 +1' };
        }},
        { label: '拜托同事帮忙', hint: '🤝 同事好感 −5 · 拿到奶茶 😊 +8', run: function () {
          S.milkTea++;
          const d = applyFx({ affinity: -5, happy: 8 });
          return { text: '你拜托了旁边的同事，对方一脸「又是我」的表情，但还是帮你拿回来了。', d: d };
        }},
        { label: '等老板离开', hint: '⏱ 20 分钟 · 拿到奶茶 😊 +8', run: function () {
          advanceClock(20);
          S.milkTea++;
          const d = applyFx({ happy: 8 });
          return { text: '你等了 20 分钟，老板终于走了。奶茶已经不冰了，但总比没有好。', d: d };
        }},
        { label: '告诉老板这是给他买的', hint: '失去奶茶 · 👀 −20', run: function () {
          const d = applyFx({ susp: -20 });
          return { text: '老板接过奶茶，很满意：「小同志很懂事嘛。」你的奶茶没了，但老板看你的眼神温柔了许多。', d: d, note: '失去这次奶茶（不计入喝奶茶次数）' };
        }}
      ]
    },
    wifi: {
      title: '公司突然断网', emoji: '📡', speaker: '办公室全员',
      text: '公司 Wi-Fi 突然失灵，整个办公室陷入混乱。\n「网管呢？」「网管在开会！」「那谁去修一下？」',
      options: [
        { label: '主动帮忙解决问题', hint: '⏱ 30 分钟 · 👀 −20', run: function () {
          advanceClock(30);
          const d = applyFx({ susp: -20 });
          return { text: '你重启了路由器、改了 DNS、还顺便把网线插紧了一点。网络恢复了，老板向你投来赞许的目光。', d: d };
        }},
        { label: '趁机带薪休息', hint: '😊 +15', run: function () {
          const d = applyFx({ happy: 15 });
          return { text: '断网了，什么都做不了。你心安理得地发起了呆。', d: d };
        }},
        { label: '打开手机热点继续工作', hint: '⏱ 10 分钟 · 💻 +15 · 😊 −10', run: function () {
          advanceClock(10);
          const d = applyFx({ prod: 15, happy: -10 });
          return { text: '你打开热点继续改报告。流量在燃烧，你的快乐也是。', d: d };
        }},
        { label: '大声宣布可以提前下班', hint: '😊 +25 · 👀 +30', run: function () {
          const d = applyFx({ happy: 25, susp: 30 });
          return { text: '你喊了一嗓子「没网不如提前下班」——办公室响起了零星的欢呼，然后老板从办公室里走了出来。', d: d };
        }}
      ]
    },
    pie: {
      title: '老板画饼', emoji: '🥧', speaker: 'Tony（老板）',
      text: '老板拍了拍你的肩膀：「公司非常看好你，等这个项目做完，就考虑给你升职加薪。」\n他的眼神真诚得像在说真的。',
      options: [
        { label: '谢谢老板，我一定努力', hint: '👀 −15 · 😊 −10', run: function () {
          const d = applyFx({ susp: -15, happy: -10 });
          return { text: '你挤出一个感动的微笑。老板满意地点点头，转身又去给别人画饼了。', d: d };
        }},
        { label: '请问具体加多少？', hint: '50% 概率 ¥50 奖励 · 失败 👀 +15', run: function () {
          if (Math.random() < 0.5) {
            addMoney(50);
            const d = applyFx({ susp: -5 });
            return { text: '老板愣了一下，随即笑了：「年轻人很直接嘛！」当场给你发了 50 元「鼓励红包」。', d: d, note: '💰 +¥50' };
          }
          const d = applyFx({ susp: 15 });
          return { text: '老板脸上的笑容消失了：「先看表现，先看表现。」空气突然安静。', d: d };
        }},
        { label: '默默打开招聘软件', hint: '获得一次免费投递机会', run: function () {
          S.freeResume = true;
          return { text: '你一边点头，一边悄悄点开了招聘 APP。下一次投递简历不消耗时间。', d: null, note: '📄 获得一次免费投递机会（下次投递简历 0 分钟）' };
        }},
        { label: '老板，您上次也是这么说的', hint: '😊 +20 · 👀 +25', run: function () {
          const d = applyFx({ happy: 20, susp: 25 });
          return { text: '办公室安静得能听见空调声。老板干笑两声：「你这孩子，真幽默。」', d: d };
        }}
      ]
    },
    freeMilkTea: {
      title: '办公室奶茶自由', emoji: '🎉', speaker: '公司通知', auto: true,
      text: '同事宣布今天生日，请全公司喝奶茶！\n全员暂停工作 15 分钟，办公室一片欢呼。',
      options: [
        { label: '谢谢！（其实是谢谢同事）', hint: '😊 +20 · ⏱ 15 分钟', run: function () {
          advanceClock(15);
          S.milkTea++;
          const d = applyFx({ happy: 20 });
          return { text: '你喝到了今天的一杯免费奶茶，快乐值回升了。', d: d, note: '🧋 奶茶计数 +1' };
        }}
      ]
    },
    salary: {
      title: '意外收到工资', emoji: '🏦', speaker: '银行短信', auto: true,
      text: '【XX银行】您的实习补贴 ¥100 已到账，请查收。\n你反复数了三遍零。',
      options: [
        { label: '收下这笔意外之财', hint: '💰 +¥100 · 😊 +15', run: function () {
          addMoney(100);
          const d = applyFx({ happy: 15 });
          return { text: '你盯着余额看了好几秒，嘴角不自觉上扬。', d: d, note: '💰 +¥100' };
        }}
      ]
    },
    bossTrip: {
      title: '老板提前出差', emoji: '✈️', speaker: 'Tony（老板）', auto: true,
      text: '老板拎起公文包宣布：「我接下来一小时要出去见客户，你们好好干。」\n门关上的那一刻，办公室的 BGM 都变轻快了。',
      options: [
        { label: '🎉 FREE TIME！', hint: '接下来 60 分钟：老板不在 · 摸鱼快乐 +50%', run: function () {
          S.freeUntil = Math.min(CFG.finalAt, S.minutes + 60);
          S.freeExpired = false;
          S.boss.visible = false; S.boss.moving = false;
          window.Audio8.setEnergetic(true);
          return { text: '老板走了！同事们开始集体摸鱼，办公室背景音乐变得轻快起来。', d: null, note: '🎉 FREE TIME：接下来 60 分钟老板不在公司，被发现的概率降为 0，所有娱乐行为快乐收益 +50%' };
        }}
      ]
    }
  };

  /* 随机事件：只在 17:30–18:00（临下班）之间触发。
   * - 进入 17:30 时决定本局数量：基础 1–3 个；若怀疑度 ≥ 50 或摸鱼 ≥ 90 分钟，再追加 1 个（视情况而定）
   * - 7 种事件全部在池中，每局随机抽取，任一事件都有可能发生
   * - 任意两次事件之间至少间隔 40 秒真实时间（配合时钟减速并封顶到 17:57:30，保证都发生在下班前） */
  function planEvents() {
    S.eventsPlanned = true;
    let n = 1 + Math.floor(Math.random() * 3);          // 1–3 个
    if (S.susp >= 50 || S.slackMin >= 90) n += 1;        // 情况特殊：+1 个
    n = Math.min(n, S.eventPool.length);
    S.eventCount = n;
    S.eventQueue = S.eventPool.slice(0, n);
    S.lastEventAt = 0;
    toast('📨 17:30 临下班事件期：今天似乎不太平，临下班前可能会碰上 ' + n + ' 件突发状况…', 'warn');
  }

  function updateEvents() {
    if (!S || S.ended || S.finalShown) return;
    if (!S.eventsPlanned) {
      if (S.minutes >= CFG.eventWindow) planEvents();
      return;
    }
    if (S.eventsFired >= S.eventCount) return;
    const now = performance.now();
    if (S.eventsFired > 0 && now - S.lastEventAt < CFG.eventGapMs) return;
    if (S.eventsFired === 0 && S.minutes < CFG.eventWindow + 0.2) return;
    const id = S.eventQueue[S.eventsFired];
    S.eventsFired++;
    S.lastEventAt = now;
    fireEvent(id);
  }

  function fireEvent(id) {
    const ev = EVENTS[id];
    if (!ev) return;
    const optsHtml = ev.options.map(function (o, i) {
      return '<button class="opt" data-hot="1" onclick="Game.eventPick(\'' + id + '\',' + i + ')">' +
        '<span class="o-ico">' + (ev.options.length > 1 ? (i + 1) : '👉') + '</span>' +
        '<span class="o-main"><span class="o-name">' + o.label + '</span><span class="o-desc">' + (o.hint || '') + '</span></span></button>';
    }).join('');
    openModal({
      type: 'event', kind: 'game', icon: ev.emoji, title: '随机事件 · ' + ev.title, closable: false,
      html: '<div class="result-banner ok" style="background:#FFF9EE;border-color:#E6C89A;align-items:flex-start"><span class="rb-emoji">' + ev.emoji + '</span>' +
        '<div><div class="rb-name">' + ev.speaker + '</div><div class="rb-text" style="white-space:pre-wrap">' + ev.text + '</div></div></div>' +
        '<div class="sec-title">' + (ev.auto ? '点头即可' : '你的选择') + '</div>' + optsHtml
    });
  }

  function eventPick(id, idx) {
    if (!S || S.ended) return;
    const ev = EVENTS[id];
    if (!ev) return;
    const o = ev.options[idx];
    if (!o) return;
    const res = o.run();
    window.Audio8.play('ok');
    const chips = fxChips(res.d);
    const chips2 = fxChips(res.d2);
    openModal({
      type: 'eventResult', kind: 'game', icon: ev.emoji, title: '结果 · ' + ev.title, closable: false,
      html: '<div class="result-banner ' + ((res.d && (res.d.happy < 0 || res.d.susp > 0)) ? 'meh' : 'ok') + '">' +
        '<span class="rb-emoji">📝</span><div><div class="rb-name">' + o.label + '</div><div class="rb-text" style="white-space:pre-wrap">' + res.text + '</div></div></div>' +
        (chips ? '<div class="fx-line">' + chips + '</div>' : '') +
        (chips2 ? '<div class="fx-line">' + chips2 + '</div>' : '') +
        (res.note ? '<p style="font-size:12px;color:#8A5A2A;font-weight:800;margin:9px 0 0">' + res.note + '</p>' : ''),
      foot: [{ label: '继续上班', cls: 'primary', onClick: function () { closeModal(); checkVitals(); checkAchievements(); } }]
    });
  }

  /* =====================================================================
   *  17:59 最终挑战
   * ===================================================================== */
  function triggerFinal() {
    if (S.finalShown) return;
    S.finalShown = true;
    S.minutes = CFG.finalAt;

    // 若正在摸鱼读条中，先把奖励结算掉（不再触发突袭）
    if (S.mode === 'slack' && S.slack) {
      const sl = S.slack;
      S.mode = 'idle'; S.slack = null; hideSlackHud();
      applyFx(sl.pending);
      if (sl.notes && sl.notes.length) toast(sl.notes.join('；'), 'info');
    }
    if (S.player) S.player.emoji = null;

    window.Audio8.play('phone');
    openModal({
      type: 'final', kind: 'game', icon: '📱', title: 'Tony（老板）· 17:59', size: 'narrow', closable: false,
      html: '<div class="boss-msg-wrap">' +
        '<div class="boss-msg-head"><div class="bm-avatar">👔</div><div><b>Tony（老板）</b><br><span>17:59 · 在线</span></div></div>' +
        '<div id="final-msgs"><div class="boss-msg typing">对方正在输入…</div></div>' +
        '<div id="final-opts"></div>' +
        '</div>',
      foot: []
    });

    const token = modalState.token;
    setTimeout(function () {
      if (!modalState.open || modalState.token !== token) return;
      const box = $('final-msgs');
      if (box) box.innerHTML = '<div class="boss-msg">在吗？</div><div class="boss-msg typing" id="fm2">对方正在输入…</div>';
    }, 900);
    setTimeout(function () {
      if (!modalState.open || modalState.token !== token) return;
      const m2 = $('fm2');
      if (m2) m2.outerHTML = '<div class="boss-msg">有个小需求，今天下班前帮我改一下，应该很快的。</div>';
    }, 2000);
    setTimeout(function () {
      if (!modalState.open || modalState.token !== token) return;
      buildFinalOptions();
    }, 2700);
  }

  function buildFinalOptions() {
    const area = $('final-opts');
    if (!area) return;
    const opts = [
      { t: '在的老板，马上改！', d: '加班 2 小时 · 工作 +20 · 快乐 −30', idx: 0 },
      { t: '老板，我已经在地铁上了', d: '50% 成功准时下班，失败怀疑度 +30 并加班', idx: 1 },
      { t: '申请明天再处理', d: '工作进度 ≥ 80 时成功，否则怀疑度 +20 并加班', idx: 2 },
      { t: '（假装手机没电，不回消息）', d: '怀疑度 +25 · 快乐 +20 · 准时下班', idx: 3 }
    ];
    if (S.offer) opts.push({ t: '老板，有件事正好也想跟您说……', d: '✨ 隐藏选项（已拿到 Offer）：直接触发带薪跳槽结局', idx: 4 });
    area.innerHTML = '<div class="sec-title" style="margin-top:12px">' + (S.offer ? '你的回复（含 1 个隐藏选项）' : '你的回复') + '</div>' +
      opts.map(function (o) {
        return '<button class="opt" data-hot="1" onclick="Game.finalChoose(' + o.idx + ')">' +
          '<span class="o-ico">' + (o.idx === 4 ? '✨' : '💬') + '</span>' +
          '<span class="o-main"><span class="o-name">' + o.t + '</span><span class="o-desc">' + o.d + '</span></span></button>';
      }).join('');
  }

  function finalChoose(idx) {
    if (!S || S.ended || S.finalDone) return;
    S.finalDone = true;
    closeModal();
    S.minutes = CFG.endMinutes;

    let text = '', reason = 'eod', chipFx = null;
    if (idx === 0) {
      S.overtime = true;
      chipFx = applyFx({ prod: 20, happy: -30 });
      text = '你：「在的老板，马上改！」\n老板：「很好，改完发我。」\n\n你独自留了下来。2 小时后，你终于改完了第 7 版。';
    } else if (idx === 1) {
      if (Math.random() < 0.5) {
        text = '你：「老板，我已经在地铁上了。」\n老板：「哦，那算了，明天弄吧。」\n\n你面不改色地走出了公司大门。';
      } else {
        S.overtime = true;
        chipFx = applyFx({ susp: 30 });
        text = '你：「老板，我已经在地铁上了。」\n老板：「地铁？那你先回来改一下，很快的。」\n\n你只好在下一站下了车……';
      }
    } else if (idx === 2) {
      if (S.prod >= 80) {
        text = '你：「老板，这个我想明天上午仔细处理。」\n老板：「行，明天上班给我。」\n\n你准时合上了电脑。';
      } else {
        S.overtime = true;
        chipFx = applyFx({ susp: 20 });
        text = '你：「老板，这个我想明天上午处理。」\n老板：「才做到这个程度就想走？今晚改完。」\n\n你被留了下来……';
      }
    } else if (idx === 3) {
      chipFx = applyFx({ susp: 25, happy: 20 });
      text = '你默默关掉了手机屏幕。\n老板等了 3 分钟：「行吧，明天再说。」\n\n假装手机没电大成功！';
    } else if (idx === 4) {
      reason = 'quit';
      text = '你：「老板，有件事正好也想跟您说——\n我要离职了。谢谢您这段时间的照顾。」\n\n老板盯着屏幕上的「在吗？」看了很久，办公室陷入了安静。';
    }

    const onTime = !S.overtime && S.endingId !== 'fired' && S.endingId !== 'burnout';
    openModal({
      type: 'finalResult', kind: 'game', icon: idx === 4 ? '✨' : '📱', title: '你的回复', size: 'narrow', closable: false,
      html: '<div class="result-banner ' + (onTime && idx !== 0 ? 'good' : 'meh') + '">' +
        '<span class="rb-emoji">' + (idx === 4 ? '✨' : (onTime ? '🌇' : '🌙')) + '</span>' +
        '<div><div class="rb-name">' + (idx === 4 ? '体面的告别' : (onTime ? '准时下班！' : '加班 2 小时')) + '</div>' +
        '<div class="rb-text" style="white-space:pre-wrap">' + text + '</div></div></div>' +
        (chipFx ? '<div class="fx-line">' + fxChips(chipFx) + '</div>' : ''),
      foot: [{ label: '查看今日结算 →', cls: 'primary', onClick: function () { closeModal(); endGame(reason); } }]
    });
    checkAchievements();
  }

  /* =====================================================================
   *  结局判定与结算
   * ===================================================================== */
  function decideEnding() {
    if (S.reason === 'burnout' || S.happy <= 0) return 'burnout';
    if (S.reason === 'fired' || S.susp >= 100) return 'fired';
    if (S.reason === 'quit') return 'jobhop';
    if (S.overtime) return (S.prod >= 100) ? 'ox' : 'ordinary';
    // 以下是准时下班
    if (S.prod >= 100 && S.happy >= 90 && S.susp <= 0) return 'legend';
    if (S.prod >= 80 && S.happy >= 80 && S.susp <= 30) return 'master';
    if (S.prod >= 100 && S.happy < 50 && S.susp <= 20) return 'star';
    if (S.prod < 30 && S.happy >= 80) return 'slacker';
    return 'ordinary';
  }

  function endGame(reason) {
    if (!S || S.ended) return;
    S.ended = true;
    S.reason = reason || 'eod';
    S.minutes = Math.min(CFG.endMinutes, S.minutes);
    if (S.mode === 'slack') { S.mode = 'idle'; S.slack = null; hideSlackHud(); }
    if (S.alert) { S.alert = null; hideAlertHud(); }
    if (S.boss) { S.boss.notice = null; S.boss.bubble = null; }
    keys[' '] = false;
    hidePrompt();
    $('boss-banner').classList.add('hidden');
    $('phase-chip').classList.add('hidden');

    S.endingId = decideEnding();

    // 成就随机掉落：每局结算时，每个尚未获得的成就各有 0.1% 概率获得
    rollAchievements();
    if (save.endings.indexOf(S.endingId) === -1) save.endings.push(S.endingId);
    save.plays = (save.plays || 0) + 1;
    persist();

    window.Audio8.setEnergetic(false);
    window.Audio8.stopMusic();
    window.Audio8.play((S.endingId === 'fired' || S.endingId === 'burnout') ? 'bad' : 'good');
    refreshMenuProgress();

    setTimeout(function () { if (S && S.ended) showSettlement(); }, 400);
  }

  function statHtml(label, value) {
    return '<div class="stat"><span>' + label + '</span><b>' + value + '</b></div>';
  }

  function showSettlement() {
    const ending = GD.ENDINGS.find(function (e) { return e.id === S.endingId; }) || GD.ENDINGS[5];
    const onTime = !S.overtime && S.endingId !== 'fired' && S.endingId !== 'burnout';
    // 今日打工报告：显示「已经获得的成就」（全部已获得成就；本局新掉落的标 NEW）
    const owned = GD.ACHIEVEMENTS.filter(function (a) { return save.achievements.indexOf(a.id) !== -1; });
    const achHtml = '<div class="report-ach-wrap">' +
      '<div class="report-ach-head">🏆 已获得的成就 <span>' + owned.length + ' / ' + GD.ACHIEVEMENTS.length + '</span></div>' +
      (owned.length
        ? '<div class="new-ach-list">' + owned.map(function (a) {
            const fresh = S.newAchievements.indexOf(a.id) !== -1;
            return '<span class="new-ach' + (fresh ? ' fresh' : '') + '">' + a.emoji + ' ' + a.name + (fresh ? ' · NEW' : '') + '</span>';
          }).join('') + '</div>'
        : '<div class="report-ach-empty">还没有获得任何成就 · 每局结算时，每个尚未获得的成就各有 0.1% 概率随机掉落，比如「🐟 摸鱼之神」</div>') +
      '</div>';

    const html =
      '<div class="report-hero">' +
        '<div class="report-emoji">' + ending.emoji + '</div>' +
        '<div class="report-name">' + ending.name + '</div>' +
        '<div class="report-cond">触发条件：' + ending.cond + '</div>' +
      '</div>' +
      '<div class="report-quote">「' + ending.text + '」</div>' +
      achHtml +
      '<div class="report-title">YOUR DAILY WORK REPORT · 今日打工报告</div>' +
      '<div class="stat-grid">' +
        statHtml('🏆 获得称号', ending.name + ' ' + ending.emoji) +
        statHtml('⏰ 准时下班', onTime ? 'YES ✅' : 'NO ❌') +
        statHtml('🕘 今日工作时长', fmtDur(S.workMin)) +
        statHtml('🐟 今日摸鱼时长', fmtDur(S.slackMin)) +
        statHtml('🚽 今日带薪上厕所', fmtDur(S.toiletMin)) +
        statHtml('🧋 今日喝奶茶', S.milkTea + ' 杯') +
        statHtml('🎭 成功欺骗老板', S.dodgeTotal + ' 次') +
        statHtml('🙈 被老板抓包', S.caughtCount + ' 次') +
        statHtml('🤖 AI 使用次数', S.aiUses + ' 次') +
        statHtml('📊 工作完成度', Math.round(S.prod) + '%') +
        statHtml('😊 最终快乐值', Math.round(S.happy) + ' / 100') +
        statHtml('👀 最终怀疑度', Math.round(S.susp) + ' / 100') +
        statHtml('💰 钱包余额', '¥' + Math.round(S.money)) +
        statHtml('🤝 同事好感', Math.round(S.affinity) + ' / 100') +
      '</div>' +
      '<div class="report-grade"><span style="font-size:20px">💬</span><div><div style="font-size:11.5px;color:#7A6A5C;letter-spacing:.08em;font-weight:800">今日评价</div><b>' + ending.quote + '</b></div></div>';

    openModal({
      type: 'settlement', kind: 'game', icon: '📋', title: '今日结算 · 18:00', size: 'wide', closable: false,
      html: html,
      foot: [
        { label: '🔄 重新挑战', cls: 'primary', onClick: function () { closeModal(); startGame(); } },
        { label: '💾 保存成绩卡片', cls: 'blue', onClick: saveReportCard },
        { label: '🏆 成就图鉴', cls: 'ghost', onClick: function () { openAchievements(true); } },
        { label: '🏠 返回主菜单', cls: 'ghost', onClick: function () { closeModal(); goMenu(); } }
      ]
    });
  }

  /* =====================================================================
   *  成绩卡片（Canvas 导出 PNG）
   * ===================================================================== */
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function wrapText(ctx, text, cx, y, maxW, lineH) {
    const chars = String(text).split('');
    let line = '';
    const lines = [];
    for (let i = 0; i < chars.length; i++) {
      const test = line + chars[i];
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = chars[i]; }
      else line = test;
    }
    if (line) lines.push(line);
    lines.forEach(function (ln, i) { ctx.fillText(ln, cx, y + i * lineH); });
    return y + lines.length * lineH;
  }

  /* 生成成绩卡片 canvas（760×1160） */
  function buildReportCard() {
    if (!S) return null;
    const ending = GD.ENDINGS.find(function (e) { return e.id === S.endingId; }) || GD.ENDINGS[5];
    const onTime = !S.overtime && S.endingId !== 'fired' && S.endingId !== 'burnout';
      const CW = 760, CH = 1160;
      const c = document.createElement('canvas'); c.width = CW; c.height = CH;
      const x = c.getContext('2d');
      const F = '"Microsoft YaHei","PingFang SC","Segoe UI",sans-serif';
      const M = 'Consolas,"Menlo",monospace';

      x.fillStyle = '#FFF7EA'; x.fillRect(0, 0, CW, CH);
      // 顶部条
      x.fillStyle = '#FFE9C9'; x.fillRect(0, 0, CW, 152);
      x.fillStyle = '#3F342B'; x.fillRect(0, 150, CW, 5);
      ['#FF8F8F', '#FFD86B', '#8FD3B6'].forEach(function (col, i) {
        x.beginPath(); x.arc(58 + i * 36, 62, 11, 0, Math.PI * 2);
        x.fillStyle = col; x.fill(); x.lineWidth = 4; x.strokeStyle = '#3F342B'; x.stroke();
      });
      x.textAlign = 'center'; x.textBaseline = 'alphabetic';
      x.fillStyle = '#7A6A5C'; x.font = '900 21px ' + M;
      x.fillText('OFFICE SURVIVOR · DAILY WORK REPORT', CW / 2, 70);
      x.fillStyle = '#8A5A2A'; x.font = '800 18px ' + F;
      x.fillText('今日打工报告 · 打工人摸鱼模拟器', CW / 2, 112);

      // 结局
      x.font = '92px "Segoe UI Emoji","Apple Color Emoji",sans-serif';
      x.fillText(ending.emoji, CW / 2, 276);
      x.fillStyle = '#3F342B'; x.font = '900 56px ' + F;
      x.fillText(ending.name, CW / 2, 352);
      x.fillStyle = '#A08060'; x.font = '600 17px ' + M;
      x.fillText('触发条件：' + ending.cond, CW / 2, 390);

      // 引言
      x.fillStyle = '#FFF1DA'; rr(x, 66, 418, 628, 72, 16); x.fill();
      x.strokeStyle = '#E2C9A4'; x.lineWidth = 3; x.setLineDash([9, 7]); x.stroke(); x.setLineDash([]);
      x.fillStyle = '#5E4B3A'; x.font = '800 22px ' + F;
      wrapText(x, '「' + ending.text + '」', CW / 2, 462, 560, 30);

      // 数据格子
      const stats = [
        ['🕘 今日工作时长', fmtDur(S.workMin)],
        ['🐟 今日摸鱼时长', fmtDur(S.slackMin)],
        ['🚽 今日带薪上厕所', fmtDur(S.toiletMin)],
        ['🧋 今日喝奶茶', S.milkTea + ' 杯'],
        ['🎭 成功欺骗老板', S.dodgeTotal + ' 次'],
        ['🤖 AI 使用次数', S.aiUses + ' 次'],
        ['📊 工作完成度', Math.round(S.prod) + '%'],
        ['😊 最终快乐值', Math.round(S.happy) + ' / 100'],
        ['👀 最终怀疑度', Math.round(S.susp) + ' / 100'],
        ['💰 钱包余额', '¥' + Math.round(S.money)],
        ['🤝 同事好感度', Math.round(S.affinity) + ' / 100'],
        ['⏰ 准时下班', onTime ? 'YES' : 'NO']
      ];
      stats.forEach(function (st, i) {
        const col = i % 2, row = Math.floor(i / 2);
        const bx = 66 + col * 318, by = 518 + row * 64;
        x.fillStyle = '#FFF9EE'; rr(x, bx, by, 302, 52, 12); x.fill();
        x.strokeStyle = '#EFE0CB'; x.lineWidth = 2.5; x.stroke();
        x.textAlign = 'left'; x.fillStyle = '#7A6A5C'; x.font = '700 17px ' + F;
        x.fillText(st[0], bx + 14, by + 33);
        x.textAlign = 'right'; x.fillStyle = '#3F342B'; x.font = '800 20px ' + M;
        x.fillText(String(st[1]), bx + 288, by + 34);
      });

      // 已获得的成就（全部已获得；本局新掉落的标 ★）
      let cy = 924;
      x.textAlign = 'left';
      const ownedAch = GD.ACHIEVEMENTS.filter(function (a) { return save.achievements.indexOf(a.id) !== -1; });
      x.fillStyle = '#8A5A2A'; x.font = '800 18px ' + F;
      x.fillText('已获得的成就（' + ownedAch.length + ' / ' + GD.ACHIEVEMENTS.length + '）', 70, cy);
      cy += 12;
      if (ownedAch.length) {
        let cx2 = 70; let rowY = cy;
        ownedAch.forEach(function (a) {
          const fresh = S.newAchievements.indexOf(a.id) !== -1;
          const label = (fresh ? '★ ' : '') + a.emoji + ' ' + a.name;
          x.font = '800 15px ' + F;
          const w = Math.min(CW - 140, x.measureText(label).width + 24);
          if (cx2 + w > CW - 60) { cx2 = 70; rowY += 38; }
          x.fillStyle = fresh ? '#FFE9A8' : '#FFF6DA'; rr(x, cx2, rowY, w, 30, 15); x.fill();
          x.strokeStyle = fresh ? '#C9921B' : '#E8C869'; x.lineWidth = 2; x.stroke();
          x.fillStyle = '#6B4F1E'; x.fillText(label, cx2 + 12, rowY + 21);
          cx2 += w + 8;
        });
        cy = rowY + 46;
      } else {
        x.fillStyle = '#A89886'; x.font = '700 15px ' + F;
        x.fillText('还没有获得任何成就 · 每局结算每个成就各有 0.1% 概率随机掉落', 70, cy + 26);
        cy += 46;
      }

      // 底部评价 + 日期
      x.textAlign = 'center';
      x.fillStyle = '#5E4B3A'; x.font = '700 19px ' + F;
      const qy = Math.max(cy + 10, 1036);
      wrapText(x, '「' + ending.quote + '」', CW / 2, qy, 620, 28);
      x.fillStyle = '#A89886'; x.font = '600 15px ' + M;
      x.fillText('生成于 ' + new Date().toLocaleString('zh-CN'), CW / 2, CH - 44);

    // 外框
    x.strokeStyle = '#3F342B'; x.lineWidth = 5; rr(x, 16, 16, CW - 32, CH - 32, 22); x.stroke();
    x.strokeStyle = '#E2C9A4'; x.lineWidth = 2; rr(x, 26, 26, CW - 52, CH - 52, 16); x.stroke();
    return c;
  }

  function saveReportCard() {
    if (!S) return;
    try {
      const ending = GD.ENDINGS.find(function (e) { return e.id === S.endingId; }) || GD.ENDINGS[5];
      const c = buildReportCard();
      if (!c) return;
      const fname = '打工报告_' + ending.name + '.png';
      const download = function (url, revoke) {
        const a = document.createElement('a');
        a.href = url; a.download = fname;
        document.body.appendChild(a); a.click(); a.remove();
        if (revoke) setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      };
      if (c.toBlob) {
        c.toBlob(function (blob) {
          if (!blob) { download(c.toDataURL('image/png'), false); } else { download(URL.createObjectURL(blob), true); }
        }, 'image/png');
      } else {
        download(c.toDataURL('image/png'), false);
      }
      toast('💾 成绩卡片已保存到下载文件夹', 'good');
      window.Audio8.play('coin');
    } catch (e) {
      toast('保存失败：' + (e && e.message ? e.message : e), 'bad');
    }
  }

  /* =====================================================================
   *  菜单面板：游戏说明 / 成就 / 结局 / 设置
   * ===================================================================== */
  function openHowTo(fromPause) {
    const phaseRows = GD.PHASES.filter(function (p) { return p.id !== 'final'; }).map(function (p) {
      const h1 = 9 + Math.floor(p.from / 60), m1 = p.from % 60;
      const h2 = 9 + Math.floor(p.to / 60), m2 = p.to % 60;
      return '<tr><td><span class="tag">' + pad2(h1) + ':' + pad2(m1) + '–' + pad2(h2) + ':' + pad2(m2) + '</span></td><td>' + p.emoji + ' ' + p.name + '</td><td>' + p.tip + '</td></tr>';
    }).join('');

    const html = '<div class="howto">' +
      '<p><b>你是「牛马无限责任公司」的实习生</b>，月薪 3000，却干着月薪 30000 的活。今天是实习期的最后一天，老板会根据你的表现决定是否转正——而你昨晚熬夜到凌晨三点，今天只想喝奶茶、刷手机、带薪上厕所，顺便看看有没有更好的工作机会。</p>' +
      '<div class="sec-title">操作方式</div>' +
      '<div class="kbd-row">' +
        '<span class="kbd"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / 方向键 移动</span>' +
        '<span class="kbd"><kbd>E</kbd> 互动</span>' +
        '<span class="kbd"><kbd>空格</kbd> 突袭预警时按住假装工作</span>' +
        '<span class="kbd"><kbd>M</kbd> 手机（招聘 / 外卖 / 状态）</span>' +
        '<span class="kbd"><kbd>ESC</kbd> 暂停 / 关闭弹窗</span>' +
        '<span class="kbd">鼠标点击 选项</span>' +
        '<span class="kbd">数字键 1–9 快速选择</span>' +
      '</div>' +
      '<div class="sec-title">核心数值</div>' +
      '<div class="ht-grid">' +
        '<div class="ht-card"><b>😊 快乐值 0–100（初始 60）</b>80–100：精神饱满，认真工作效率 +25%；50–79：正常；20–49：身心疲惫，效率 −20%；1–19：屏幕变灰、开始流泪；<b>0 → 精神崩溃结局</b>。</div>' +
        '<div class="ht-card"><b>💻 工作进度 0–100%（初始 0）</b>认真工作 +20；进度 100% 后可以自由安排剩余时间，但仍要小心老板。<b>≥ 80% 才算达到老板的最低要求。</b></div>' +
        '<div class="ht-card"><b>👀 老板怀疑度 0–100（初始 0）</b>认真工作 −10、成功汇报 −15。60+ 老板频繁经过你的工位，80+ 重点监视；<b>100 → 实习提前结束结局</b>。</div>' +
        '<div class="ht-card"><b>💰 钱包（初始 ¥100）</b>在茶水间或手机里买咖啡、奶茶、蛋糕、零食，也可以请老板喝咖啡（怀疑度 −20，每局限一次）。余额不足无法购买。</div>' +
      '</div>' +
      '<div class="sec-title">核心特色玩法</div>' +
      '<div class="ht-card" style="margin-bottom:8px;border-color:#F2BDBD;background:#FFF7F6">' +
        '<b>⚠️ 老板突袭 BOSS ALERT（不弹窗，盯紧老板头顶！）</b><br>' +
        '你在摸鱼时，如果老板真的走到你身边才会被盯上：触发半径比旧版缩小，每次摸鱼只掷一次骰子（约 30–50% 概率被注意到），两次突袭至少间隔 22 秒。<b>预警时老板头顶会闪出强烈的「！」+ 屏幕边缘泛红</b>——没有弹窗打断你。<br>' +
        '✅ <b>正确做法：按住 <kbd>空格</kbd> 假装工作！</b>按住即进入「假装工作」状态（每次最多持续 2.6 秒）；松开空格立即失效；一直按住会在 0.3 秒后自动重新进入。倒计时结束时，<b>累计假装时间 ≥ 总时长的 55%</b> 即蒙混过关：<b>怀疑度额外 −5，本次摸鱼收益保留</b>，老板还会夸你一句。<br>' +
        '❌ <b>被抓包：</b>「你看起来好像很闲啊？」→ <b>怀疑度 +30、快乐 −15、本次摸鱼收益取消</b>，还有 25% 概率被额外安排工作（时间 −30 分钟）。<br>' +
        '<b>预警→抓包时间已加长：</b>怀疑度 0–29 → 6 秒；30–59 → 5.2 秒；60–79 → 4.6 秒；80–99 → 4 秒。同事好感 ≥ 40 再 +0.5 秒。<br>' +
        '<span style="color:#A62E33">⚠️ 投递简历时被抓到：怀疑度 +50！</span>' +
      '</div>' +
      '<div class="ht-grid" style="margin-bottom:8px">' +
        '<div class="ht-card"><b>🤖 AI 代写系统</b>点击「使用 AI 写报告」和 AI 聊天，15 分钟生成报告并抽结果：🌟完美 +40（40%）/ 📄正常 +30（25%）/ 🫧空泛 +10（20%）/ 🚨编造数据 −10 且怀疑度 +20（10%）/ 💀忘删「作为一个AI」怀疑度 +35 且快乐 −10（5%）。<br>还可以<b>再花 15 分钟人工检查</b>，避开后两种严重翻车（转为进度 +10）。</div>' +
        '<div class="ht-card"><b>💰 带薪跳槽系统</b>手机或工位「投递简历」（30 分钟）：40% 收到积极回复，累计 <b>3 次</b>触发<b>线上面试</b>，回答随机问题（选项录取概率不同）→ 通过后拿到 Offer。<br>拿到 Offer 后：17:59 老板消息出现<b>隐藏第 5 个选项</b>；也可以在手机「找工作」里立刻接受 Offer 离职。</div>' +
        '<div class="ht-card"><b>🤝 同事关系系统</b>与 Lisa 聊天、分享零食提升「同事好感」：<b>20</b> 地图显示老板下一站；<b>40</b> 突袭反应 +0.5 秒；<b>60</b> 一次自动掩护；<b>100</b> 一次免于被辞退。Kevin、Lisa 也会突然找你帮忙（甩锅）。</div>' +
        '<div class="ht-card"><b>🎲 随机事件（只在 17:30–18:00）</b>进入 17:30 时决定本局数量：基础随机 <b>1–3 个</b>；若怀疑度 ≥ 50 或已摸鱼 ≥ 90 分钟再追加 1 个（视情况而定）。<b>7 种事件全部可能发生</b>：同事甩锅、奶茶刺客、公司断网、老板画饼、办公室奶茶自由、意外收到工资、老板提前出差（60 分钟 FREE TIME）。任意两次事件至少间隔 <b>40 秒</b>；事件没处理完时时钟会在 17:30–17:57 之间放慢等待，全部处理完才走向 17:59。</div>' +
      '</div>' +
      '<div class="ht-card" style="margin-bottom:8px;border-color:#E8C869;background:#FFFBEF">' +
        '<b>⚠️ 无效操作确认 & 老板头顶的「？ / ？！」提示</b><br>' +
        '• <b>无效操作（虚线选项）不直接消耗时间：</b>例如工作进度已满还认真工作、撸猫超过 3 次、快递已拆过、绿植看够了、已有 Offer 还投简历、余额不足……点击后会弹出「<b>确定要浪费 XXX 分钟做这个吗？</b>」——点「确定」才消耗时间（纯浪费、无任何收益），点「取消」不消耗时间。<br>' +
        '• <b>被老板注意到：</b>每次开始摸鱼行动时，老板头顶会冒出「<b>？</b>」（高风险行动——风险 ≥ 40 的刷短视频 / 玩游戏 / 睡觉 / 投递简历则是「<b>？！</b>」）——这是被注意到的信号，但不代表已经被抓包。' +
      '</div>' +
      '<div class="sec-title">特殊规则（防止无脑重复点击）</div>' +
      '<div class="ht-grid">' +
        '<div class="ht-card"><b>同一种娱乐连续使用</b>快乐收益依次降为 100% → 70% → 40%。<b>连续摸鱼 3 次</b>：怀疑度额外 +15。</div>' +
        '<div class="ht-card"><b>连续认真工作 3 次</b>：额外损失 10 点快乐值。认真工作一次：怀疑度 −10；成功汇报一次：怀疑度 −15。</div>' +
        '<div class="ht-card"><b>带薪上厕所</b>每天超过 3 次：老板开始质疑你的身体状况，怀疑度 +15。</div>' +
        '<div class="ht-card"><b>撸猫</b>每天最多 3 次，超过后猫咪拒绝营业。</div>' +
      '</div>' +
      '<div class="sec-title">办公室地图（WASD 走过去，按 E 互动）</div>' +
      '<table class="ht">' +
        '<tr><th>区域 / 小物</th><th>可以做什么</th></tr>' +
        '<tr><td>🖥️ 自己的工位</td><td>认真工作 / 假装认真工作 / 刷小红书 / 刷短视频 / 偷偷玩游戏 / 用 AI 写报告 / 投递简历</td></tr>' +
        '<tr><td>☕ 茶水间</td><td>茶水间八卦 / 和 Lisa 聊天 / 分享零食给 Lisa / 小卖部点单</td></tr>' +
        '<tr><td>🚽 洗手间</td><td>带薪上厕所</td></tr>' +
        '<tr><td>📊 会议室</td><td>假装开会 / 偷偷打盹</td></tr>' +
        '<tr><td>👔 老板办公室</td><td>向老板汇报 / 请老板喝咖啡（¥30，怀疑度 −20，每局限一次）</td></tr>' +
        '<tr><td>🛋️ 休息区</td><td>午睡一会儿 / 撸猫</td></tr>' +
        '<tr><td>🧩 可互动小物</td><td>打印机（打印资料）、饮水机（喝口水）、快递箱（拆快递，限一次）、两盆绿植（各限两次）</td></tr>' +
      '</table>' +
      '<div class="sec-title">每日时间线</div>' +
      '<table class="ht">' +
        '<tr><th>时间</th><th>阶段</th><th>特殊机制</th></tr>' + phaseRows +
        '<tr><td><span class="tag">17:59</span></td><td>📱 最终挑战</td><td>老板发来一条消息「在吗？」，4 个选项（+1 隐藏）决定你的结局</td></tr>' +
        '<tr><td><span class="tag">18:00</span></td><td>🏁 游戏结算</td><td>根据数值与选择解锁结局，生成「今日打工报告」成绩卡片</td></tr>' +
      '</table>' +
      '<div class="sec-title">多结局（9 种）</div>' +
      '<table class="ht"><tr><th>结局</th><th>触发条件</th></tr>' +
        GD.ENDINGS.map(function (e) { return '<tr><td>' + e.emoji + ' <b>' + e.name + '</b></td><td>' + e.cond + '</td></tr>'; }).join('') +
      '</table>' +
      '<p style="font-size:12.5px;color:var(--ink2);margin-top:6px">当多个结局条件同时满足时，优先判定提前失败（精神崩溃 / 实习提前结束）、主动跳槽及稀有结局（职场传奇）。去「ENDING COLLECTION」收集全部结局；去「ACHIEVEMENTS」查看 11 个成就——每局 18:00 结算时，每个尚未获得的成就各有 <b>0.1%</b> 概率随机掉落（比如「🐟 摸鱼之神」），今日打工报告会展示你已经获得的全部成就。</p>' +
      '</div>';

    openModal({
      kind: 'menu', type: 'howto', icon: '📖', title: 'HOW TO PLAY · 游戏说明', size: 'wide', html: html,
      foot: [{ label: fromPause ? '返回暂停菜单' : '我知道了', cls: 'primary', onClick: function () { if (fromPause) openPauseMenu(); else closeModal(); } }]
    });
  }

  function openAchievements(fromSettlement) {
    const grid = GD.ACHIEVEMENTS.map(function (a) {
      const on = save.achievements.indexOf(a.id) !== -1;
      return '<div class="ach ' + (on ? 'on' : '') + '">' +
        '<div class="a-emoji">' + (on ? a.emoji : '🔒') + '</div>' +
        '<div style="min-width:0"><div class="a-name">' + a.name + '</div><div class="a-desc">' + a.desc + '</div></div>' +
        '<div class="a-state">' + (on ? '已获得' : '未获得') + '</div></div>';
    }).join('');
    const html = '<div class="ach-note">🎲 全部成就都是概率掉落：每局 18:00 结算时，每个尚未获得的成就各有 <b>0.1%</b> 概率随机获得（比如「🐟 摸鱼之神」）。今日打工报告会展示你已经获得的全部成就。</div>' +
      '<div class="ach-grid">' + grid + '</div>' +
      '<p class="end-collection-hint">已获得 ' + save.achievements.length + ' / ' + GD.ACHIEVEMENTS.length + ' · 成就保存在本地浏览器中</p>';
    openModal({
      kind: fromSettlement ? 'game' : 'menu', type: 'achievements', icon: '🏆', title: 'ACHIEVEMENTS · 成就图鉴', size: 'wide', html: html,
      foot: [{ label: fromSettlement ? '返回结算' : '关闭', cls: 'ghost', onClick: closeModal }],
      onClose: function () {
        if (fromSettlement && S && S.ended) setTimeout(function () { if (S && S.ended && !modalState.open) showSettlement(); }, 10);
      }
    });
  }

  function openEndings() {
    const grid = GD.ENDINGS.map(function (e) {
      const on = save.endings.indexOf(e.id) !== -1;
      return '<div class="end ' + (on ? 'on' : '') + '">' +
        '<div class="e-head"><span class="e-emoji">' + (on ? e.emoji : '❔') + '</span><span class="e-name">' + (on ? e.name : '？？？') + '</span></div>' +
        '<div class="e-cond">条件：' + e.cond + '</div>' +
        '<div class="e-quote">' + (on ? '「' + e.text + '」' : '尚未解锁这个结局…') + '</div></div>';
    }).join('');
    const html = '<div class="end-grid">' + grid + '</div>' +
      '<p class="end-collection-hint">已收集 ' + save.endings.length + ' / ' + GD.ENDINGS.length + ' 个结局 · 触发条件已公开，去试试看吧</p>';
    openModal({
      kind: 'menu', type: 'endings', icon: '🎬', title: 'ENDING COLLECTION · 结局收集', size: 'wide', html: html,
      foot: [{ label: '关闭', cls: 'ghost', onClick: closeModal }]
    });
  }

  let clearArm = false;
  function openSettings() {
    const html =
      '<div class="set-row"><div><div class="s-name">🎵 背景音乐</div><div class="s-desc">8-bit 办公室小旋律；老板巡查期与 FREE TIME 会自动加快</div></div>' +
        '<button class="switch ' + (save.settings.music ? 'on' : '') + '" aria-label="背景音乐" onclick="Game.toggleSetting(\'music\')"></button></div>' +
      '<div class="set-row"><div><div class="s-name">🔊 音效</div><div class="s-desc">点击、警报、奶茶到账、猫叫、成就解锁…</div></div>' +
        '<button class="switch ' + (save.settings.sfx ? 'on' : '') + '" aria-label="音效" onclick="Game.toggleSetting(\'sfx\')"></button></div>' +
      '<div class="set-row"><div><div class="s-name">🗑 清空本地记录</div><div class="s-desc">清除已解锁成就、结局收集（不可恢复）</div></div>' +
        '<button class="btn ' + (clearArm ? 'red' : '') + '" style="flex-shrink:0" onclick="Game.clearSave()">' + (clearArm ? '再点一次确认' : '清空') + '</button></div>' +
      '<p style="font-size:11.5px;color:var(--ink3);font-weight:700;margin:10px 0 0">记录只保存在当前浏览器的 localStorage 中，不会上传到任何服务器。</p>';
    openModal({
      kind: 'menu', type: 'settings', icon: '⚙️', title: 'SETTINGS · 设置', size: 'narrow', html: html,
      foot: [{ label: '完成', cls: 'primary', onClick: closeModal }]
    });
  }

  function toggleSetting(key) {
    save.settings[key] = !save.settings[key];
    persist();
    applyAudioSettings();
    window.Audio8.play('click');
    openSettings();
  }

  function clearSave() {
    if (!clearArm) { clearArm = true; openSettings(); return; }
    clearArm = false;
    const settings = save.settings;
    save = JSON.parse(JSON.stringify(DEFAULT_SAVE));
    save.settings = settings;
    persist();
    refreshMenuProgress();
    toast('本地记录已清空', 'info');
    openSettings();
  }

  function refreshMenuProgress() {
    const el = $('menu-progress');
    if (el) el.textContent = '🏆 ' + save.achievements.length + '/' + GD.ACHIEVEMENTS.length + ' · 🎬 ' + save.endings.length + '/' + GD.ENDINGS.length;
  }

  /* =====================================================================
   *  暂停菜单
   * ===================================================================== */
  function openPauseMenu() {
    if (!S || S.ended || S.modalOpen || S.alert) return;
    openModal({
      type: 'pause', kind: 'game', icon: '⏸', title: '游戏暂停', size: 'narrow', closable: true,
      html: '<p style="margin:0 0 10px;font-weight:700">当前时间 <b style="font-family:var(--mono)">' + clockText(S.minutes) + '</b> · 暂停中，老板不会动、时钟不会走。</p>' +
        '<div class="sec-title">快速操作</div>' +
        '<button class="opt" data-hot="1" onclick="Game.closeModal()"><span class="o-ico">▶</span><span class="o-main"><span class="o-name">继续上班</span><span class="o-desc">回到工位（ESC）</span></span></button>' +
        '<button class="opt" onclick="Game.howtoFromPause()"><span class="o-ico">📖</span><span class="o-main"><span class="o-name">查看游戏说明</span><span class="o-desc">忘了规则？再看一眼</span></span></button>' +
        '<button class="opt" onclick="Game.restart()"><span class="o-ico">🔄</span><span class="o-main"><span class="o-name">重新开始今天</span><span class="o-desc">放弃当前进度，重新从 09:00 开始</span></span></button>' +
        '<button class="opt" onclick="Game.toMenu()"><span class="o-ico">🏠</span><span class="o-main"><span class="o-name">返回主菜单</span><span class="o-desc">当前这一局不会保存</span></span></button>',
      foot: [{ label: '继续上班', cls: 'primary', onClick: closeModal }]
    });
  }

  /* =====================================================================
   *  开始 / 结束一局
   * ===================================================================== */
  function startGame() {
    if (modalState.open) closeModal();
    modalRoot.classList.remove('show');
    modalState.open = false; modalState.opts = null;

    S = newState();
    lastVals.happy = null; lastVals.prod = null; lastVals.susp = null; lastEnergy = null;
    $('toasts').innerHTML = '';
    promptKey = '';

    $('menu-layer').classList.add('hidden');
    $('hud').classList.remove('hidden');
    $('zone-chip').classList.remove('hidden');
    $('phase-chip').classList.remove('hidden');
    $('slack-status').classList.add('hidden');
    hideAlertHud();
    for (const k in keys) keys[k] = false;
    $('boss-banner').classList.add('hidden');
    hidePrompt();
    stageEl.classList.remove('gloom');
    $('val-happy').__txt = null; $('val-prod').__txt = null; $('val-susp').__txt = null; $('val-money').__txt = null; $('val-time').__txt = null;
    ['bar-happy', 'bar-prod', 'bar-susp'].forEach(function (id) { $(id).__w = null; });

    applyAudioSettings();
    window.Audio8.setEnergetic(false);
    window.Audio8.startMusic();

    handleClockMilestones();
    updateHUD();
    updatePrompt();

    toast('🕘 09:00 打卡成功！今天也要好好摸鱼哦～', 'info');
    toast('🎯 目标：18:00 前让工作进度 ≥ 80%，并活着、快乐地走出办公室。', 'info');
  }

  function goMenu() {
    if (modalState.open) closeModal();
    modalRoot.classList.remove('show');
    modalState.open = false; modalState.opts = null;
    S = null;
    $('hud').classList.add('hidden');
    $('zone-chip').classList.add('hidden');
    $('phase-chip').classList.add('hidden');
    $('prompt').classList.add('hidden');
    $('slack-status').classList.add('hidden');
    hideAlertHud();
    for (const k in keys) keys[k] = false;
    $('boss-banner').classList.add('hidden');
    $('toasts').innerHTML = '';
    stageEl.classList.remove('gloom');
    $('menu-layer').classList.remove('hidden');
    window.Audio8.setEnergetic(false);
    window.Audio8.stopMusic();
    refreshMenuProgress();
  }

  /* =====================================================================
   *  对外 API（内联 onclick 使用）
   * ===================================================================== */
  window.Game = {
    closeModal: closeModal,
    alertPress: function () { resolveAlert(true); },
    chooseAction: function (id, stationId) { closeModal(); performAction(id, stationId); },
    stationShop: function () { closeModal(); openShop('pantry'); },
    buy: buyItem,
    resolveAI: resolveAI,
    answerInterview: answerInterview,
    eventPick: eventPick,
    finalChoose: finalChoose,
    phoneTab: function (t) { phoneTab = t; renderPhone(); },
    phoneResume: function () { closeModal(); performAction('resume'); },
    startInterview: startInterview,
    acceptOffer: acceptOffer,
    toggleSetting: toggleSetting,
    clearSave: clearSave,
    howtoFromPause: function () { openHowTo(true); },
    restart: function () { closeModal(); startGame(); },
    toMenu: function () { closeModal(); goMenu(); }
  };

  /* =====================================================================
   *  启动
   * ===================================================================== */
  function bindEvents() {
    const bindClick = function (id, fn) {
      const el = $(id);
      if (el) el.addEventListener('click', function () { window.Audio8.unlock(); window.Audio8.play('click'); fn(); });
    };
    bindClick('btn-start', startGame);
    bindClick('btn-howto', function () { openHowTo(false); });
    bindClick('btn-achv', function () { openAchievements(false); });
    bindClick('btn-endings', openEndings);
    bindClick('btn-settings', openSettings);

    bindClick('btn-phone', openPhone);
    bindClick('btn-pause', openPauseMenu);
    $('btn-sound').addEventListener('click', function () {
      window.Audio8.unlock();
      const anyOn = save.settings.music || save.settings.sfx;
      save.settings.music = !anyOn; save.settings.sfx = !anyOn;
      persist(); applyAudioSettings();
      window.Audio8.play('click');
      toast(anyOn ? '🔇 已静音' : '🔊 已开启声音', 'info');
    });

    $('prompt').addEventListener('click', function () { tryInteract(); });
    $('phase-chip').addEventListener('click', function () { /* 纯展示 */ });

    modalRoot.addEventListener('mousedown', function (e) {
      if (e.target && e.target.classList && e.target.classList.contains('modal-backdrop')) {
        if (modalState.opts && modalState.opts.closable !== false) closeModal();
      }
    });

    window.addEventListener('pointerdown', function once() { window.Audio8.unlock(); window.removeEventListener('pointerdown', once); }, { once: true });
    window.addEventListener('keydown', function onceK() { window.Audio8.unlock(); window.removeEventListener('keydown', onceK); }, { once: true });
  }

  function boot() {
    bindEvents();
    applyAudioSettings();
    refreshMenuProgress();
    requestAnimationFrame(loop);
  }

  // 调试钩子（便于测试/调试；不影响游戏）
  window.__MOYU = {
    state: function () { return S; },
    start: startGame,
    performAction: function (id, sid) { performAction(id, sid); },
    endGame: endGame,
    setMinutes: function (m) { if (S) S.minutes = m; },
    events: EVENTS,
    fireEvent: fireEvent,
    grantAch: function (id) { return unlockAchievement(id, false); },
    startAlert: startAlert,
    reportCard: function () { try { const c = buildReportCard(); return c ? c.toDataURL('image/png') : null; } catch (e) { return 'ERR:' + e.message; } }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
