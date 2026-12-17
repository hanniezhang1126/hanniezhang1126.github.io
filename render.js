/* =====================================================================
 *  render.js — 960×540 像素风办公室渲染（纯 Canvas 2D，无外部图片）
 *  - 窗外天色随游戏时间从清晨渐变到橙色夕阳
 *  - Q 版大头小人 / 橘猫 / 办公家具全部用像素块程序化绘制
 * ===================================================================== */
window.Render = (function () {
  const W = 960, H = 540, WALL_H = 56;
  const GD = window.GD;
  let cvs = null, ctx = null;

  const FONT = '"Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';

  function init(c) { cvs = c; ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false; }

  /* ---------------- 基础工具 ---------------- */
  function rect(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
  function roundRect(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function hex2rgb(h) {
    h = h.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function lerpColor(a, b, t) {
    const A = hex2rgb(a), B = hex2rgb(b);
    return 'rgb(' + Math.round(A[0] + (B[0] - A[0]) * t) + ',' + Math.round(A[1] + (B[1] - A[1]) * t) + ',' + Math.round(A[2] + (B[2] - A[2]) * t) + ')';
  }

  /* ---------------- 天色 ---------------- */
  const SKY_STOPS = [
    { m: 0,   top: '#A9DDF8', bot: '#E8F8FF', sun: '#FFF2B8' },
    { m: 200, top: '#8FD4F8', bot: '#EAF9FF', sun: '#FFF6C9' },
    { m: 360, top: '#FFE2A6', bot: '#FFF4DB', sun: '#FFE07A' },
    { m: 440, top: '#FFC084', bot: '#FFE6BC', sun: '#FFB55E' },
    { m: 500, top: '#F79A62', bot: '#FFD39B', sun: '#FF8A4C' },
    { m: 540, top: '#DC6A52', bot: '#F9A862', sun: '#FF7A45' },
  ];
  function skyAt(m) {
    m = Math.max(0, Math.min(540, m));
    for (let i = 0; i < SKY_STOPS.length - 1; i++) {
      const a = SKY_STOPS[i], b = SKY_STOPS[i + 1];
      if (m >= a.m && m <= b.m) {
        const t = (m - a.m) / (b.m - a.m);
        return { top: lerpColor(a.top, b.top, t), bot: lerpColor(a.bot, b.bot, t), sun: lerpColor(a.sun, b.sun, t) };
      }
    }
    return SKY_STOPS[SKY_STOPS.length - 1];
  }

  /* =====================================================================
   *  背景：墙、窗、时钟、地板、区域
   * ===================================================================== */
  const WINDOWS = [
    { x: 66,  y: 8, w: 118, h: 36 },
    { x: 356, y: 8, w: 130, h: 36 },
    { x: 508, y: 8, w: 130, h: 36 },
    { x: 764, y: 8, w: 118, h: 36 },
  ];

  function drawWall(minutes, t) {
    // 墙面
    rect(0, 0, W, WALL_H, '#F6E8D6');
    rect(0, 0, W, 6, '#EBD9C2');
    // 细条纹
    for (let x = 0; x < W; x += 24) rect(x, 6, 10, WALL_H - 12, 'rgba(255,255,255,0.20)');
    // 踢脚线
    rect(0, WALL_H - 8, W, 8, '#E2CDB1');
    rect(0, WALL_H - 2, W, 2, '#CBB18F');
    rect(0, WALL_H, W, 4, 'rgba(120,90,60,0.12)');

    // 窗户
    const sky = skyAt(minutes);
    WINDOWS.forEach(function (win, i) {
      rect(win.x - 4, win.y - 4, win.w + 8, win.h + 8, '#C49A6C');
      rect(win.x - 2, win.y - 2, win.w + 4, win.h + 4, '#E9D2B0');
      ctx.save();
      ctx.beginPath(); ctx.rect(win.x, win.y, win.w, win.h); ctx.clip();
      const g = ctx.createLinearGradient(0, win.y, 0, win.y + win.h);
      g.addColorStop(0, sky.top); g.addColorStop(1, sky.bot);
      ctx.fillStyle = g; ctx.fillRect(win.x, win.y, win.w, win.h);

      // 太阳（缓慢移动）
      const prog = Math.max(0, Math.min(1, minutes / 540));
      const sx = win.x + win.w * (0.18 + 0.64 * prog) + (i % 2 ? 10 : -6);
      const sy = win.y + win.h * (0.62 - 0.38 * Math.sin(Math.PI * prog)) + 4;
      ctx.fillStyle = sky.sun; ctx.globalAlpha = 0.95;
      ctx.beginPath(); ctx.arc(sx, sy, 8, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.25; ctx.beginPath(); ctx.arc(sx, sy, 12, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;

      // 云
      const drift = (t * (6 + i * 2) + i * 37) % (win.w + 50) - 25;
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (let c = 0; c < 2; c++) {
        const cx2 = win.x + ((drift + c * win.w * 0.62) % (win.w + 40)) - 20;
        const cy2 = win.y + 10 + c * 13 + (i % 2) * 3;
        ctx.beginPath(); ctx.ellipse(cx2, cy2, 13, 5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(cx2 + 8, cy2 - 3, 8, 4, 0, 0, Math.PI * 2); ctx.fill();
      }
      // 傍晚暖色滤镜
      if (minutes > 380) {
        const warm = Math.min(1, (minutes - 380) / 140);
        ctx.fillStyle = 'rgba(255,140,70,' + (0.28 * warm) + ')';
        ctx.fillRect(win.x, win.y, win.w, win.h);
      }
      ctx.restore();

      // 窗棂
      rect(win.x + win.w / 2 - 1.5, win.y, 3, win.h, '#D7B68C');
      rect(win.x, win.y + win.h / 2 - 1.5, win.w, 3, '#D7B68C');
      // 窗台
      rect(win.x - 6, win.y + win.h + 4, win.w + 12, 4, '#D9BE99');
    });

    // 时钟（显示真实游戏时间）
    const cxk = 480, cyk = 27;
    ctx.fillStyle = '#8A6A4A';
    ctx.beginPath(); ctx.arc(cxk, cyk, 18, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFFDF5';
    ctx.beginPath(); ctx.arc(cxk, cyk, 15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#B79C7C';
    [0, 3, 6, 9].forEach(function (h) {
      const a = h / 12 * Math.PI * 2;
      ctx.beginPath(); ctx.arc(cxk + Math.sin(a) * 11.5, cyk - Math.cos(a) * 11.5, 1.6, 0, Math.PI * 2); ctx.fill();
    });
    const totalM = 540 + minutes;
    const ha = ((totalM / 60) % 12) / 12 * Math.PI * 2;
    const ma = (totalM % 60) / 60 * Math.PI * 2;
    ctx.strokeStyle = '#3F342B'; ctx.lineCap = 'round';
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(cxk, cyk); ctx.lineTo(cxk + Math.sin(ha) * 7.5, cyk - Math.cos(ha) * 7.5); ctx.stroke();
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(cxk, cyk); ctx.lineTo(cxk + Math.sin(ma) * 11, cyk - Math.cos(ma) * 11); ctx.stroke();
    ctx.fillStyle = '#E85D5D'; ctx.beginPath(); ctx.arc(cxk, cyk, 2, 0, Math.PI * 2); ctx.fill();

    // 墙面便签 & 装饰画
    rect(262, 12, 56, 30, '#FFFDF5'); // 公告板
    rect(262, 12, 56, 4, '#C49A6C'); rect(262, 38, 56, 4, '#C49A6C');
    rect(266, 20, 12, 12, '#FFD86B'); rect(281, 19, 14, 13, '#FFB7C5'); rect(298, 21, 12, 11, '#B7E4C7');
    rect(610, 14, 44, 28, '#FFFDF5'); rect(610, 14, 44, 3, '#C49A6C'); rect(610, 39, 44, 3, '#C49A6C');
    rect(616, 20, 32, 16, '#CFE8F7'); rect(620, 30, 8, 6, '#7EC3E6'); rect(631, 26, 6, 10, '#F2A65A'); rect(640, 22, 5, 14, '#7FC8A9');
  }

  function drawFloor() {
    // 走廊底色
    rect(0, WALL_H, W, H - WALL_H, '#F2EADC');
    ctx.strokeStyle = 'rgba(190,170,145,0.28)'; ctx.lineWidth = 1;
    for (let x = 24; x < W; x += 48) { ctx.beginPath(); ctx.moveTo(x + 0.5, WALL_H); ctx.lineTo(x + 0.5, H); ctx.stroke(); }
    for (let y = WALL_H + 24; y < H; y += 36) { ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); ctx.stroke(); }

    // 六个区域
    Object.keys(GD.ZONES).forEach(function (k) {
      const z = GD.ZONES[k];
      // 投影
      rect(z.x, z.y + z.h, z.w, 3, 'rgba(120,90,60,0.10)');
      rect(z.x, z.y, z.w, z.h, z.floor);
      // 地砖
      ctx.save();
      ctx.beginPath(); ctx.rect(z.x, z.y, z.w, z.h); ctx.clip();
      ctx.strokeStyle = 'rgba(120,90,60,0.06)'; ctx.lineWidth = 1;
      for (let x = z.x; x < z.x + z.w; x += 28) { ctx.beginPath(); ctx.moveTo(x + 0.5, z.y); ctx.lineTo(x + 0.5, z.y + z.h); ctx.stroke(); }
      for (let y = z.y; y < z.y + z.h; y += 28) { ctx.beginPath(); ctx.moveTo(z.x, y + 0.5); ctx.lineTo(z.x + z.w, y + 0.5); ctx.stroke(); }
      ctx.restore();
      // 边框
      const e = z.edge;
      rect(z.x, z.y, z.w, 3, e); rect(z.x, z.y + z.h - 3, z.w, 3, e);
      rect(z.x, z.y, 3, z.h, e); rect(z.x + z.w - 3, z.y, 3, z.h, e);
      // 内亮线
      rect(z.x + 3, z.y + 3, z.w - 6, 1, 'rgba(255,255,255,0.65)');
    });
  }

  function drawZoneLabels() {
    Object.keys(GD.ZONES).forEach(function (k) {
      const z = GD.ZONES[k];
      const text = z.emoji + ' ' + z.name;
      ctx.font = '700 13px ' + FONT;
      const tw = ctx.measureText(text).width;
      const bx = z.x + 8, by = z.y + 7, bw = tw + 16, bh = 22;
      ctx.fillStyle = 'rgba(255,253,246,0.90)';
      roundRect(bx, by, bw, bh, 7); ctx.fill();
      ctx.strokeStyle = z.edge; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = '#5E4B3A'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(text, bx + 8, by + bh / 2 + 1);
    });
  }

  /* =====================================================================
   *  家具绘制
   * ===================================================================== */
  function drawRugs() {
    // 老板办公室地毯
    ctx.save();
    ctx.strokeStyle = 'rgba(150,120,190,0.35)'; ctx.lineWidth = 2; ctx.setLineDash([7, 5]);
    roundRect(722, 78, 204, 118, 12); ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    // 休息区地毯
    roundRect(26, 452, 168, 66, 12);
    ctx.fillStyle = '#CFE9DA'; ctx.fill();
    ctx.strokeStyle = '#A9D7C0'; ctx.lineWidth = 2; ctx.stroke();
  }

  function drawPantry(t) {
    // 吧台：台面 + 柜体
    rect(20, 62, 246, 32, '#D8BD98');
    rect(20, 62, 246, 13, '#EEDDC3');
    rect(20, 75, 246, 2, '#C4A67E');
    for (let i = 0; i < 5; i++) {
      const dx = 24 + i * 48;
      rect(dx, 80, 44, 10, '#E4CFAF');
      rect(dx, 80, 44, 1, '#C8AE88');
      rect(dx + 34, 84, 6, 2, '#8A6A4A');
    }
    rect(20, 92, 246, 2, '#B89B75');
    // 咖啡机
    rect(32, 40, 30, 22, '#5D6D7E'); rect(32, 40, 30, 4, '#7E90A3');
    rect(36, 46, 10, 4, '#9FE3FF'); rect(50, 48, 3, 3, '#FF8F6B');
    rect(40, 52, 12, 9, '#3E4B59'); rect(43, 55, 6, 4, '#FFFDF5');
    rect(45, 34, 4, 8, '#B8C4CE'); // 蒸汽
    // 杯子架
    rect(118, 44, 44, 18, '#EAD7BB'); rect(118, 44, 44, 3, '#C9AE87');
    rect(122, 50, 8, 9, '#FFB7C5'); rect(133, 51, 8, 8, '#B7E4C7'); rect(144, 50, 8, 9, '#FFD86B'); rect(154, 52, 6, 7, '#CFE8F7');
    // 冰箱
    rect(22, 142, 40, 46, '#F5F8FA');
    rect(22, 142, 40, 3, '#D6DEE6'); rect(22, 164, 40, 2, '#D0D9E1');
    rect(55, 150, 3, 12, '#A9B6C2'); rect(55, 170, 3, 12, '#A9B6C2');
    rect(28, 148, 8, 8, '#FFD86B'); rect(38, 152, 8, 8, '#FFB7C5'); rect(50, 146, 7, 7, '#B7E4C7');
    // 饮水机
    rect(274, 148, 30, 40, '#F2F4F6'); rect(274, 184, 30, 4, '#D4DADF');
    rect(277, 126, 24, 24, '#BFE6F5'); rect(279, 129, 3, 18, '#E9F8FF');
    rect(277, 126, 24, 3, '#8FCBE0');
    rect(280, 156, 5, 5, '#FF8F6B'); rect(293, 156, 5, 5, '#7EC3E6');
    rect(283, 168, 12, 6, '#D4DADF');
    // 菜单小黑板
    rect(196, 68, 56, 22, '#4E5B4F'); rect(196, 68, 56, 2, '#A67C52'); rect(196, 88, 56, 2, '#A67C52');
    ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.font = '8px ' + FONT; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText('☕ 咖啡', 200, 72); ctx.fillText('🧋 奶茶 ¥20', 200, 80);
  }

  function drawMeeting(t) {
    // 白板（墙上风格）
    rect(470, 60, 176, 11, '#FFFDF5'); rect(470, 60, 176, 11, '#FFFFFF');
    rect(470, 60, 176, 2, '#B9C6D2'); rect(470, 69, 176, 2, '#B9C6D2');
    rect(476, 65, 22, 6, '#7EC3E6'); rect(502, 63, 12, 8, '#F2A65A'); rect(518, 66, 18, 5, '#7FC8A9');
    ctx.fillStyle = '#9FB0BE'; ctx.font = '7px ' + FONT; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText('Q4 GOALS ↑', 636, 66);
    // 会议桌（带一点透视的长桌）
    ctx.fillStyle = 'rgba(120,90,60,0.14)';
    ctx.beginPath(); ctx.ellipse(506, 176, 84, 10, 0, 0, Math.PI * 2); ctx.fill();
    rect(424, 116, 164, 52, '#B78D60');
    rect(424, 112, 164, 52, '#D8B083');
    rect(424, 112, 164, 8, '#E8C89D');
    rect(428, 120, 156, 40, 'rgba(255,255,255,0.10)');
    // 桌上的东西
    rect(444, 122, 26, 16, '#FFFDF5'); rect(447, 125, 14, 2, '#C9D3DB'); rect(447, 129, 18, 2, '#C9D3DB'); rect(447, 133, 10, 2, '#C9D3DB');
    rect(500, 120, 30, 20, '#3E4B59'); rect(503, 123, 24, 13, '#9FD9F0');
    rect(552, 126, 16, 14, '#FFFDF5'); rect(555, 129, 10, 2, '#D0C6B8'); 
    rect(470, 146, 8, 8, '#FF8F6B'); rect(478, 146, 8, 8, '#FFB7C5');
    rect(536, 148, 7, 7, '#FFFFFF'); rect(544, 148, 7, 7, '#FFFFFF');
    // 椅子（上 3 下 2）
    [446, 496, 546].forEach(function (cx) {
      rect(cx, 100, 24, 10, '#7FA6BC'); rect(cx + 2, 96, 20, 6, '#93B7CA');
    });
    [[404, 124], [586, 124]].forEach(function (p) {
      rect(p[0], p[1], 12, 26, '#7FA6BC'); rect(p[0] + 2, p[1] + 2, 8, 22, '#93B7CA');
    });
    // 投影仪（天花板上的小盒子，装饰）
    rect(560, 88, 20, 8, '#DDE3E8'); rect(566, 96, 8, 3, '#BFC9D1');
  }

  function drawBossOffice(t) {
    // 书柜
    rect(906, 66, 32, 78, '#A87B52'); rect(909, 70, 26, 22, '#8C6440'); rect(909, 95, 26, 22, '#8C6440'); rect(909, 120, 26, 20, '#8C6440');
    const books = ['#E85D5D', '#7EC3E6', '#FFD86B', '#7FC8A9', '#D8B4F0'];
    for (let s = 0; s < 3; s++) {
      for (let i = 0; i < 5; i++) rect(911 + i * 5, 72 + s * 25 + (i % 2), 4, 16 - (i % 2), books[(i + s) % 5]);
    }
    rect(916, 128, 10, 10, '#FFD86B'); rect(918, 131, 6, 4, '#FFF3C4'); // 奖杯
    // 老板桌
    rect(790, 80, 112, 38, '#A97E52');
    rect(790, 80, 112, 14, '#C9A16E'); rect(790, 94, 112, 2, '#8E6A45');
    rect(796, 100, 44, 12, '#B58A5E'); rect(852, 100, 44, 12, '#B58A5E');
    rect(802, 105, 16, 2, '#7B5A3B'); rect(870, 105, 16, 2, '#7B5A3B');
    // 显示器（背面）
    rect(820, 60, 40, 26, '#3E4B59'); rect(824, 64, 32, 18, '#55677A'); rect(836, 86, 8, 5, '#3E4B59'); rect(828, 90, 24, 3, '#2F3A45');
    // 老板椅
    rect(852, 42, 30, 20, '#3B3B48'); rect(856, 46, 22, 12, '#4B4B5C'); rect(866, 62, 4, 10, '#2B2B34');
    // 桌面摆件
    rect(796, 72, 8, 8, '#FFD86B'); rect(888, 72, 8, 8, '#CFE8F7');
    rect(796, 86, 12, 8, '#FFFDF5'); // 名牌
    // 台灯
    rect(770, 66, 3, 26, '#8A6A4A'); rect(762, 58, 19, 10, '#FFD86B'); rect(764, 68, 15, 2, '#FFF3C4');
  }

  function drawLounge(t) {
    // 沙发
    rect(44, 478, 126, 44, '#8FBFAE');
    rect(44, 474, 126, 18, '#A4CDBD');
    rect(50, 496, 56, 20, '#B7DCCB'); rect(108, 496, 56, 20, '#B7DCCB');
    rect(50, 496, 56, 2, '#9BC7B4'); rect(108, 496, 56, 2, '#9BC7B4');
    rect(36, 482, 12, 40, '#8FBFAE'); rect(166, 482, 12, 40, '#8FBFAE');
    rect(36, 482, 12, 4, '#A4CDBD'); rect(166, 482, 12, 4, '#A4CDBD');
    rect(48, 520, 6, 4, '#6B5847'); rect(160, 520, 6, 4, '#6B5847');
    // 抱枕
    rect(58, 486, 18, 14, '#FFC9D6'); rect(60, 488, 14, 10, '#FFDCE4');
    // 猫窝
    ctx.fillStyle = '#F3C9D4';
    ctx.beginPath(); ctx.ellipse(242, 502, 26, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFE0E8';
    ctx.beginPath(); ctx.ellipse(242, 500, 19, 7, 0, 0, Math.PI * 2); ctx.fill();
    // 小边桌 + 杂志
    rect(186, 464, 30, 18, '#D9B88C'); rect(186, 464, 30, 4, '#EBD1AA'); rect(198, 482, 6, 10, '#B99064'); rect(190, 490, 22, 4, '#B99064');
    rect(190, 468, 12, 8, '#FFB7C5'); rect(203, 470, 10, 6, '#B7E4C7');
    // 置物架
    rect(20, 312, 30, 46, '#B58A5E'); rect(23, 316, 24, 12, '#8C6440'); rect(23, 331, 24, 12, '#8C6440'); rect(23, 346, 24, 9, '#8C6440');
    rect(26, 318, 4, 8, '#FFB7C5'); rect(31, 319, 4, 7, '#CFE8F7'); rect(36, 318, 5, 8, '#FFD86B');
    // 落地灯
    rect(280, 388, 3, 60, '#B99064'); rect(270, 376, 24, 14, '#FFE3A1'); rect(274, 390, 16, 3, '#D9B77C');
  }

  function drawDeskZone(t) {
    // ——— 我的工位 ———
    ctx.fillStyle = 'rgba(120,90,60,0.12)';
    ctx.beginPath(); ctx.ellipse(460, 430, 66, 8, 0, 0, Math.PI * 2); ctx.fill();
    // 显示器
    rect(432, 360, 40, 28, '#3E4B59'); rect(435, 363, 34, 22, '#8FD4EE');
    // 屏幕内容（表格小格子，轻微闪烁）
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
      const flick = ((Math.floor(t * 2) + r + c) % 7 === 0) ? '#FFF3C4' : '#D6F1FB';
      rect(438 + c * 7, 366 + r * 6, 6, 4, flick);
    }
    rect(462, 388, 8, 4, '#3E4B59'); // 支架
    // 键盘 & 鼠标
    rect(436, 394, 34, 8, '#DCE2E8'); rect(438, 396, 8, 4, '#C2CBD4'); rect(448, 396, 10, 4, '#C2CBD4');
    rect(490, 396, 8, 10, '#DCE2E8');
    // 桌面
    rect(398, 388, 124, 40, '#C8A678');
    rect(398, 388, 124, 14, '#E2C69D'); rect(398, 402, 124, 2, '#B08C61');
    rect(406, 408, 50, 14, '#D6B689'); rect(466, 408, 48, 14, '#D6B689');
    rect(446, 414, 12, 2, '#9C7C55'); rect(504, 414, 12, 2, '#9C7C55');
    // 便利贴 / 笔筒 / 小盆栽 / 马克杯
    rect(508, 380, 12, 11, '#FFE27A'); rect(510, 382, 8, 2, '#C9B45E'); rect(510, 385, 6, 1, '#C9B45E');
    rect(404, 374, 11, 11, '#FFB7C5'); rect(406, 376, 7, 2, '#D98A9B');
    rect(518, 384, 6, 10, '#7EC3E6'); rect(519, 380, 1, 4, '#FFD86B'); rect(521, 379, 1, 5, '#E85D5D');
    rect(398, 376, 12, 12, '#D9A066'); rect(400, 372, 3, 4, '#5FA877'); rect(404, 370, 3, 6, '#5FA877'); rect(406, 374, 3, 4, '#4C9465');
    // 马克杯
    rect(476, 384, 9, 8, '#FFFDF5'); rect(485, 386, 3, 4, '#FFFDF5'); rect(478, 382, 5, 2, '#8A5A3C');
    // 工牌
    rect(420, 402, 22, 6, '#FFFDF5'); rect(422, 404, 12, 2, '#9FB0BE');

    // ——— Kevin 的桌子 ———
    ctx.fillStyle = 'rgba(120,90,60,0.10)';
    ctx.beginPath(); ctx.ellipse(606, 396, 44, 7, 0, 0, Math.PI * 2); ctx.fill();
    rect(566, 356, 80, 38, '#BFA07A');
    rect(566, 356, 80, 14, '#DEC29A'); rect(566, 370, 80, 2, '#A8895F');
    rect(572, 374, 32, 12, '#CFB18B'); rect(612, 374, 28, 12, '#CFB18B');
    // 笔记本电脑（打开）
    rect(588, 340, 34, 20, '#3E4B59'); rect(591, 343, 28, 14, '#9FD9F0');
    rect(584, 360, 42, 5, '#55677A');
    // 纸堆 + 咖啡杯
    rect(570, 344, 14, 10, '#FFFDF5'); rect(572, 340, 12, 5, '#F2EEE4'); rect(570, 341, 14, 1, '#D0C6B8');
    rect(630, 346, 9, 9, '#FFB7C5'); rect(632, 343, 5, 2, '#8A5A3C');
    // 立式隔板
    rect(538, 338, 5, 62, '#9CBCCB'); rect(538, 336, 5, 4, '#86A9BA');
  }

  function drawRestroom(t) {
    // 地面瓷砖加强
    ctx.save();
    ctx.beginPath(); ctx.rect(704, 300, 240, 228); ctx.clip();
    for (let x = 704; x < 944; x += 24) rect(x, 300, 1, 228, 'rgba(120,160,175,0.20)');
    for (let y = 300; y < 528; y += 24) rect(704, y, 240, 1, 'rgba(120,160,175,0.20)');
    ctx.restore();
    // 洗手台（左下）
    rect(712, 498, 66, 26, '#E9EEF1'); rect(712, 498, 66, 6, '#FFFFFF'); rect(712, 510, 66, 2, '#C9D4DA');
    ctx.fillStyle = '#B9D8E4'; ctx.beginPath(); ctx.ellipse(730, 506, 10, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(762, 506, 10, 5, 0, 0, Math.PI * 2); ctx.fill();
    rect(728, 493, 4, 7, '#B7C3CC'); rect(760, 493, 4, 7, '#B7C3CC');
    // 镜子（贴在区域顶部，装饰）
    rect(712, 304, 76, 6, '#CDE5F0'); rect(712, 304, 76, 1, '#FFFFFF');
    // 隔间门 × 3
    [[878, 308], [878, 358], [878, 408]].forEach(function (p, i) {
      rect(p[0], p[1], 60, 46, '#9DBECB'); rect(p[0] + 4, p[1] + 4, 52, 38, '#B8D6E0');
      rect(p[0] + 4, p[1] + 4, 52, 2, '#D6EBF1');
      rect(p[0] + 46, p[1] + 20, 5, 8, '#5B7A88');
      rect(p[0] + 24, p[1] + 10, 12, 4, '#7FA3B1');
    });
    rect(878, 460, 60, 6, '#8FB2BF');
    // 垃圾桶 / 卫生纸
    rect(806, 500, 16, 18, '#C9D4DA'); rect(806, 500, 16, 3, '#DEE7EB');
  }

  function drawCorridorProps(t) {
    // 打印机
    rect(628, 238, 48, 28, '#E7EBEF'); rect(628, 238, 48, 6, '#F7FAFC'); rect(628, 262, 48, 4, '#C9D2D9');
    rect(634, 246, 22, 10, '#CBD5DC'); rect(632, 260, 40, 4, '#B7C3CC');
    rect(650, 232, 16, 8, '#FFFDF5'); // 出纸
    const blink = (Math.sin(t * 4) > 0);
    rect(666, 244, 4, 4, blink ? '#5FD18D' : '#2F8F5E');
    rect(640, 268, 30, 2, 'rgba(120,90,60,0.15)');
    // 快递箱
    rect(224, 234, 36, 28, '#D8B27C'); rect(224, 234, 36, 4, '#E8C795');
    rect(238, 234, 6, 28, '#E9D3A6'); rect(240, 234, 2, 28, '#C69F66');
    rect(228, 244, 9, 6, '#FFFDF5'); rect(230, 246, 5, 1, '#B7C3CC'); rect(230, 248, 4, 1, '#B7C3CC');
    rect(256, 240, 3, 8, '#B58A5E'); // 易碎标记
    // 绿植 2
    drawPlantPot(918, 226, 22, 24);
    // 绿植 1
    drawPlantPot(30, 506, 26, 22);
    // 地面导向牌
    rect(352, 252, 30, 14, '#FFFDF5'); rect(352, 252, 30, 2, '#B7C3CC'); rect(356, 256, 20, 2, '#9FB0BE'); rect(356, 260, 14, 2, '#9FB0BE');
  }
  function drawPlantPot(x, y, w, h) {
    rect(x, y + h * 0.55, w, h * 0.45, '#D9A066');
    rect(x - 1, y + h * 0.55, w + 2, 3, '#E8B87E');
    const cx = x + w / 2;
    rect(cx - 2, y + h * 0.28, 4, h * 0.3, '#4C9465');
    rect(cx - 8, y + 2, 6, h * 0.4, '#5FA877');
    rect(cx + 2, y, 6, h * 0.45, '#5FA877');
    rect(cx - 4, y + h * 0.16, 4, h * 0.2, '#74BC8C');
    rect(cx + 1, y + h * 0.22, 4, h * 0.18, '#74BC8C');
  }

  /* =====================================================================
   *  人物（Q 版像素小人）
   * ===================================================================== */
  const PAL = {
    player: { skin: '#F7D2B2', hair: '#3B2E2A', hairStyle: 'short', shirt: '#9FD3EE', shade: '#7CBDE0', pants: '#4A5568', shoes: '#2F2A33', eye: '#2B2733', mouth: '#8A4A42', darkCircles: true, bag: '#E8C078', girl: false, kind: 'plain' },
    boss:   { skin: '#F3C9A6', hair: '#4A3B33', hairStyle: 'balding', shirt: '#FFFFFF', shade: '#DCE3EC', pants: '#2F3B57', shoes: '#26232B', eye: '#2B2733', mouth: '#8A4A42', girl: false, kind: 'suit', tie: '#D9534F' },
    lisa:   { skin: '#F9D6BC', hair: '#6B4436', hairStyle: 'long', shirt: '#F7A8BC', shade: '#E58EA4', pants: '#3F4A5A', shoes: '#5B3A3A', eye: '#2B2733', mouth: '#D8607A', girl: true, kind: 'blouse' },
    kevin:  { skin: '#F4CFAF', hair: '#2E2B2A', hairStyle: 'short', shirt: '#8FD3B6', shade: '#74BC9C', pants: '#5A6470', shoes: '#3A3630', eye: '#2B2733', mouth: '#8A4A42', girl: false, kind: 'hoodie', glasses: true },
    amy:    { skin: '#FADCC4', hair: '#2C2830', hairStyle: 'bun', shirt: '#FFFFFF', shade: '#DCE3EC', pants: '#3A4560', shoes: '#2B2733', eye: '#2B2733', mouth: '#C2556B', girl: true, kind: 'suit', skirt: true },
  };
  const EXPR_MOUTH = { normal: '#8A4A42', smile: '#B04A5A', happy: '#7A3B34', panic: '#7A3B34', sleepy: '#8A4A42', grin: '#7A3B34' };

  function drawPerson(x, y, key, t, opt) {
    opt = opt || {};
    const p = PAL[key];
    const bob = Math.round(opt.bob || 0);
    const ox = Math.round(x - 20), oy = Math.round(y - 62 + bob);
    const P = function (dx, dy, w, h, c) { ctx.fillStyle = c; ctx.fillRect(ox + dx, oy + dy, w, h); };
    const expr = opt.expr || 'normal';

    // 影子
    ctx.fillStyle = 'rgba(60,40,30,0.16)';
    ctx.beginPath(); ctx.ellipse(x, y - 1, 15, 5, 0, 0, Math.PI * 2); ctx.fill();

    // 腿 / 裙
    if (p.girl) {
      P(14, 48, 5, 7, p.skin); P(21, 48, 5, 7, p.skin);
      P(13, 55, 7, 5, p.shoes); P(21, 55, 7, 5, p.shoes);
    } else {
      P(13, 48, 6, 9, p.pants); P(21, 48, 6, 9, p.pants);
      P(12, 56, 8, 5, p.shoes); P(20, 56, 8, 5, p.shoes);
    }
    if (p.skirt) P(10, 46, 20, 6, p.pants);

    // 身体
    if (p.kind === 'suit') {
      P(10, 30, 20, 19, p.shade);
      P(10, 30, 20, 19, p.shade);
      P(14, 30, 12, 19, p.shade);
      // 西装外套 + 白衬衫 V 领
      P(10, 30, 4, 19, p.shade);
      P(26, 30, 4, 19, p.shade);
      P(15, 30, 10, 4, '#FFFFFF');
      P(17, 34, 6, 9, '#FFFFFF');
      P(13, 31, 3, 10, p.kind === 'suit' ? p.pants : p.shade);
      P(24, 31, 3, 10, p.pants);
      P(17, 43, 6, 6, p.shade);
      // 外套正面
      P(14, 30, 12, 19, p.shade);
      P(18, 30, 4, 19, 'rgba(0,0,0,0)');
      // 衬衫 V
      ctx.fillStyle = '#FFFFFF'; ctx.beginPath();
      ctx.moveTo(ox + 15, oy + 30); ctx.lineTo(ox + 25, oy + 30); ctx.lineTo(ox + 20, oy + 40); ctx.closePath(); ctx.fill();
      if (p.tie) { P(19, 32, 2, 8, p.tie); P(18, 31, 4, 2, p.tie); }
      if (key === 'amy') {
        P(19, 32, 2, 9, '#F2D06B'); P(16, 41, 8, 6, '#FFFFFF'); P(18, 43, 4, 1, '#9FB0BE'); P(18, 45, 3, 1, '#9FB0BE');
      }
    } else if (p.kind === 'hoodie') {
      P(10, 30, 20, 19, p.shirt);
      P(11, 29, 18, 4, p.shade);
      P(15, 39, 11, 6, p.shade); P(15, 39, 11, 1, '#7BBFA2');
      P(17, 32, 1, 5, '#FFFFFF'); P(22, 32, 1, 5, '#FFFFFF');
      P(13, 30, 3, 9, p.shade); P(24, 30, 3, 9, p.shade);
    } else if (p.kind === 'blouse') {
      P(10, 30, 20, 16, p.shirt);
      P(16, 30, 8, 4, p.skin);
      P(18, 36, 4, 3, '#FFD86B');
      P(11, 30, 2, 14, p.shade); P(27, 30, 2, 14, p.shade);
    } else {
      P(10, 30, 20, 19, p.shirt);
      P(15, 30, 10, 3, '#FFFFFF'); P(19, 32, 2, 4, '#FFFFFF');
      P(12, 40, 16, 1, p.shade);
      // 帆布包（斜挎）
      P(26, 30, 2, 3, p.bag); P(27, 33, 2, 3, p.bag); P(28, 36, 2, 3, p.bag); P(29, 39, 2, 3, p.bag);
      P(30, 42, 7, 12, p.bag); P(30, 42, 7, 3, '#D2A65E'); P(33, 45, 2, 2, '#8A6A3A');
    }

    // 手臂
    const arm = (p.kind === 'suit') ? p.shade : p.shirt;
    P(6, 32, 5, 12, arm); P(29, 32, 5, 12, arm);
    if (p.kind === 'suit') { P(6, 42, 5, 2, '#FFFFFF'); P(29, 42, 5, 2, '#FFFFFF'); }
    P(6, 43, 5, 4, p.skin); P(29, 43, 5, 4, p.skin);

    // 脖子 + 头
    P(17, 28, 6, 3, p.skin);
    P(9, 3, 22, 29, p.skin);
    P(6, 10, 28, 17, p.skin);
    P(4, 15, 2, 7, p.skin); P(34, 15, 2, 7, p.skin);

    // 头发
    const h = p.hair;
    if (p.hairStyle === 'short') {
      P(8, 0, 24, 9, h);
      P(5, 6, 4, 11, h); P(31, 6, 4, 11, h);
      P(9, 8, 5, 4, h); P(16, 8, 7, 5, h); P(25, 8, 6, 4, h);
      P(13, 1, 6, 3, h); P(20, 0, 5, 3, h);
    } else if (p.hairStyle === 'balding') {
      P(4, 6, 6, 12, h); P(30, 6, 6, 12, h);
      P(13, 2, 14, 2, h);
      P(17, 5, 6, 1, h);
      P(19, 4, 8, 2, '#FBE1C8');
    } else if (p.hairStyle === 'long') {
      P(7, 0, 26, 10, h);
      P(8, 8, 7, 5, h); P(16, 8, 7, 3, h); P(23, 8, 10, 5, h);
      P(3, 7, 6, 31, h); P(31, 7, 6, 31, h);
      P(4, 20, 2, 16, '#7C5343');
    } else if (p.hairStyle === 'bun') {
      ctx.fillStyle = h; ctx.beginPath(); ctx.arc(ox + 20, oy + 1, 7, 0, Math.PI * 2); ctx.fill();
      P(7, 2, 26, 9, h);
      P(8, 9, 24, 3, h);
      P(5, 8, 4, 14, h); P(31, 8, 4, 14, h);
    }

    // 耳朵（长发时后画一部分）
    if (p.hairStyle !== 'long') { P(3, 16, 2, 5, p.skin); P(35, 16, 2, 5, p.skin); }
    if (key === 'lisa') { P(3, 22, 2, 3, '#FFD86B'); P(35, 22, 2, 3, '#FFD86B'); }

    // 脸
    const eye = p.eye;
    if (expr === 'panic') {
      P(12, 17, 7, 8, '#FFFFFF'); P(22, 17, 7, 8, '#FFFFFF');
      P(15, 20, 2, 3, eye); P(25, 20, 2, 3, eye);
      P(33, 9, 3, 5, '#9ADBF5'); P(34, 8, 2, 2, '#9ADBF5');
      P(17, 27, 6, 4, '#7A3B34');
    } else if (expr === 'happy') {
      P(13, 20, 5, 2, eye); P(12, 19, 2, 1, eye); P(17, 19, 2, 1, eye);
      P(23, 20, 5, 2, eye); P(22, 19, 2, 1, eye); P(27, 19, 2, 1, eye);
      P(17, 26, 7, 4, '#7A3B34'); P(19, 28, 3, 2, '#F58E8E');
    } else if (expr === 'sleepy') {
      P(13, 21, 5, 2, eye); P(23, 21, 5, 2, eye);
      P(18, 27, 4, 1, p.mouth);
    } else {
      P(13, 18, 5, 6, eye); P(23, 18, 5, 6, eye);
      P(14, 19, 2, 2, '#FFFFFF'); P(24, 19, 2, 2, '#FFFFFF');
      P(13, 16, 5, 1, '#5A4436'); P(23, 16, 5, 1, '#5A4436');
      if (expr === 'grin') { P(15, 26, 11, 4, '#7A3B34'); P(16, 26, 9, 2, '#FFFFFF'); }
      else if (expr === 'smile') { P(17, 27, 6, 2, p.mouth); P(16, 26, 1, 1, p.mouth); P(23, 26, 1, 1, p.mouth); }
      else { P(18, 27, 5, 2, p.mouth); }
    }
    if (p.darkCircles) { P(12, 24, 7, 2, '#C4B2D0'); P(22, 24, 7, 2, '#C4B2D0'); }
    if (key !== 'player') { P(9, 24, 4, 3, '#F7B3A6'); P(27, 24, 4, 3, '#F7B3A6'); }
    else { P(8, 25, 4, 2, '#F5B5A8'); P(28, 25, 4, 2, '#F5B5A8'); }
    if (p.girl && expr !== 'panic' && expr !== 'happy') { P(18, 27, 5, 2, p.mouth); }

    // 眼镜
    if (p.glasses) {
      const fr = '#2F2F3A';
      P(10, 16, 10, 1, fr); P(10, 24, 10, 1, fr); P(10, 16, 1, 9, fr); P(19, 16, 1, 9, fr);
      P(22, 16, 10, 1, fr); P(22, 24, 10, 1, fr); P(22, 16, 1, 9, fr); P(31, 16, 1, 9, fr);
      P(20, 19, 2, 1, fr);
    }

    // 老板的咖啡杯
    if (key === 'boss' && !opt.noProp) {
      P(30, 36, 7, 10, '#FFFFFF'); P(31, 38, 5, 4, '#B07A4A'); P(30, 35, 7, 2, '#6B4A38'); P(36, 38, 2, 5, '#FFFFFF');
      const st = Math.floor(t * 3) % 3;
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.fillRect(ox + 32 + (st === 1 ? 1 : 0), oy + 30 - st * 2, 2, 2);
    }
    // 玩家的手机（摸鱼时）
    if (opt.phone) {
      const glow = ctx.createRadialGradient(ox + 32, oy + 40, 2, ox + 32, oy + 40, 22);
      glow.addColorStop(0, 'rgba(143,230,255,0.55)'); glow.addColorStop(1, 'rgba(143,230,255,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(ox + 32, oy + 40, 22, 0, Math.PI * 2); ctx.fill();
      P(29, 35, 6, 10, '#2E3440'); P(30, 36, 4, 7, '#8FE6FF');
      P(10, 42, 5, 6, p.skin);
    }
    // 指向 / 睡觉 状态由外部气泡表达
  }

  /* ---------------- 橘猫 ---------------- */
  function drawCat(x, y, t, opt) {
    opt = opt || {};
    const o = { x: Math.round(x), y: Math.round(y) };
    const P = function (dx, dy, w, h, c) { ctx.fillStyle = c; ctx.fillRect(o.x + dx, o.y + dy, w, h); };
    ctx.fillStyle = 'rgba(60,40,30,0.16)';
    ctx.beginPath(); ctx.ellipse(x, y - 1, 20, 6, 0, 0, Math.PI * 2); ctx.fill();
    // 尾巴
    const wag = Math.round(Math.sin(t * 2.1) * 3);
    P(10, -12, 7, 5, '#F2A65A'); P(15, -17 + Math.floor(wag / 2), 6, 6, '#E8913F'); P(19, -24 + wag, 6, 7, '#F2A65A'); P(21, -29 + wag, 5, 5, '#E8913F');
    // 身体
    P(-12, -24, 24, 20, '#F2A65A'); P(-15, -18, 30, 12, '#F2A65A'); P(-15, -6, 30, 3, '#E8913F');
    P(-4, -24, 2, 6, '#D9853B'); P(2, -24, 2, 6, '#D9853B'); P(-10, -22, 2, 4, '#D9853B');
    P(-8, -11, 16, 6, '#FFE3BF');
    // 爪
    P(-11, -6, 7, 6, '#FFE3BF'); P(4, -6, 7, 6, '#FFE3BF');
    P(-10, -4, 1, 3, '#E3C39A'); P(-7, -4, 1, 3, '#E3C39A'); P(6, -4, 1, 3, '#E3C39A'); P(9, -4, 1, 3, '#E3C39A');
    // 头
    P(-11, -40, 22, 16, '#F2A65A'); P(-14, -35, 28, 10, '#F2A65A');
    // 耳朵
    P(-13, -45, 7, 7, '#F2A65A'); P(-11, -48, 4, 4, '#F2A65A'); P(-10, -44, 4, 4, '#FFC1B0');
    P(6, -45, 7, 7, '#F2A65A'); P(7, -48, 4, 4, '#F2A65A'); P(6, -44, 4, 4, '#FFC1B0');
    // 眉毛/条纹
    P(-3, -40, 2, 5, '#D9853B'); P(1, -40, 2, 5, '#D9853B'); P(-4, -40, 8, 1, '#D9853B');
    // 眼睛（睡觉是弯线）
    if (opt.awake) {
      P(-8, -31, 5, 5, '#3B2B20'); P(3, -31, 5, 5, '#3B2B20'); P(-7, -30, 2, 2, '#FFFFFF'); P(4, -30, 2, 2, '#FFFFFF');
    } else {
      P(-8, -29, 5, 2, '#5B3A2A'); P(3, -29, 5, 2, '#5B3A2A');
    }
    // 鼻子嘴
    P(-1, -26, 3, 2, '#F08A8A'); P(-3, -24, 2, 1, '#A8664E'); P(2, -24, 2, 1, '#A8664E');
    // 胡须
    P(-19, -29, 5, 1, 'rgba(255,255,255,0.8)'); P(-19, -26, 5, 1, 'rgba(255,255,255,0.8)');
    P(14, -29, 5, 1, 'rgba(255,255,255,0.8)'); P(14, -26, 5, 1, 'rgba(255,255,255,0.8)');
  }

  /* ---------------- 气泡 ---------------- */
  function emojiBubble(text, cx, topY, t) {
    const by = Math.round(topY - 32 + Math.sin(t * 4) * 2);
    const bx = Math.round(cx - 16);
    roundRect(bx, by, 32, 30, 9);
    ctx.fillStyle = '#FFFDF7'; ctx.fill();
    ctx.strokeStyle = '#3F342B'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#FFFDF7';
    ctx.beginPath(); ctx.moveTo(cx - 5, by + 29); ctx.lineTo(cx + 5, by + 29); ctx.lineTo(cx, by + 37); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#3F342B'; ctx.beginPath(); ctx.moveTo(cx - 5, by + 30); ctx.lineTo(cx, by + 37); ctx.lineTo(cx + 5, by + 30); ctx.stroke();
    ctx.font = '17px "Segoe UI Emoji","Apple Color Emoji",sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, by + 16);
  }

  function speechBubble(text, cx, footY) {
    ctx.font = '700 13px ' + FONT;
    const tw = ctx.measureText(text).width;
    const w = Math.round(tw + 24), h = 28;
    let bx = Math.round(cx - w / 2), by = Math.round(footY - 62 - 48);
    bx = Math.max(8, Math.min(W - w - 8, bx));
    by = Math.max(WALL_H + 6, by);
    roundRect(bx, by, w, h, 10);
    ctx.fillStyle = '#FFFDF7'; ctx.fill();
    ctx.strokeStyle = '#3F342B'; ctx.lineWidth = 2; ctx.stroke();
    // 小尾巴
    const tx = Math.max(bx + 14, Math.min(bx + w - 14, cx));
    ctx.fillStyle = '#FFFDF7';
    ctx.beginPath(); ctx.moveTo(tx - 6, by + h - 1); ctx.lineTo(tx + 6, by + h - 1); ctx.lineTo(tx, by + h + 8); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#3F342B'; ctx.beginPath(); ctx.moveTo(tx - 6, by + h); ctx.lineTo(tx, by + h + 8); ctx.lineTo(tx + 6, by + h); ctx.stroke();
    ctx.fillStyle = '#3F342B'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + w / 2, by + h / 2 + 1);
  }

  /* 老板头顶标记（漫画风：粗描边 + 弹跳 / 闪烁）
   * style: 'alert'（突袭预警：强烈的「！」+ 光晕 + 射线闪烁）| 'strong'（？！）| 'soft'（？） */
  function bossMark(sym, cx, cy, t, style) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;

    if (style === 'alert') {
      const pulse = 0.5 + 0.5 * Math.sin(t * 24);
      const jx = Math.sin(t * 70) * 2.4, jy = Math.cos(t * 55) * 1.8;
      // 身后的警示光晕
      const g = ctx.createRadialGradient(cx, cy - 4, 2, cx, cy - 4, 40 + pulse * 8);
      g.addColorStop(0, 'rgba(255,80,80,' + (0.5 + pulse * 0.28) + ')');
      g.addColorStop(1, 'rgba(255,80,80,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy - 4, 44 + pulse * 8, 0, Math.PI * 2); ctx.fill();
      // 爆闪的漫画小射线
      ctx.strokeStyle = 'rgba(255,59,59,' + (0.6 + pulse * 0.4) + ')';
      ctx.lineWidth = 3.2; ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI * 2 / 6) * i + t * 1.8;
        const r1 = 27 + pulse * 4, r2 = 37 + pulse * 7;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * r1, cy - 2 + Math.sin(ang) * r1 * 0.8);
        ctx.lineTo(cx + Math.cos(ang) * r2, cy - 2 + Math.sin(ang) * r2 * 0.8);
        ctx.stroke();
      }
      ctx.save();
      ctx.translate(cx + jx, cy + jy);
      ctx.rotate(Math.sin(t * 30) * 0.12);
      ctx.font = '900 ' + Math.round(50 + pulse * 12) + 'px "Segoe UI", "Microsoft YaHei", "Arial Black", sans-serif';
      ctx.lineWidth = 10; ctx.strokeStyle = '#3F342B';
      ctx.strokeText('!', 0, 0);
      ctx.fillStyle = pulse > 0.5 ? '#FF3B3B' : '#FFD23F';
      ctx.fillText('!', 0, 0);
      ctx.restore();
    } else {
      // 漫画气泡底 + 弹跳的「？」/「？！」
      const wob = Math.sin(t * 9) * 2.6;
      const bw = sym.length > 1 ? 64 : 40, bh = 38;
      ctx.save();
      ctx.translate(cx, cy + wob);
      ctx.rotate(Math.sin(t * 9) * 0.07);
      ctx.fillStyle = '#FFFDF8';
      ctx.strokeStyle = '#3F342B'; ctx.lineWidth = 2.6;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 12);
      else ctx.rect(-bw / 2, -bh / 2, bw, bh);
      ctx.fill(); ctx.stroke();
      // 气泡小尾巴
      ctx.beginPath();
      ctx.moveTo(-7, bh / 2 - 1); ctx.lineTo(7, bh / 2 - 1); ctx.lineTo(0, bh / 2 + 9); ctx.closePath();
      ctx.fillStyle = '#FFFDF8'; ctx.fill();
      ctx.strokeStyle = '#3F342B'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-7, bh / 2); ctx.lineTo(0, bh / 2 + 9); ctx.lineTo(7, bh / 2); ctx.stroke();
      ctx.font = '900 ' + (sym.length > 1 ? 27 : 30) + 'px "Segoe UI", "Microsoft YaHei", "Arial Black", sans-serif';
      ctx.lineWidth = 5; ctx.strokeStyle = '#3F342B';
      ctx.strokeText(sym, 0, 1);
      ctx.fillStyle = style === 'strong' ? '#E5484D' : '#F08A2E';
      ctx.fillText(sym, 0, 1);
      ctx.restore();
    }
    ctx.restore();
  }

  /* =====================================================================
   *  主入口
   * ===================================================================== */
  let cloudT = 0;
  function draw(P, t) {
    const S = P && P.S ? P.S : null;
    const minutes = S ? S.minutes : 150;
    ctx.clearRect(0, 0, W, H);

    drawWall(minutes, t);
    drawFloor();
    drawRugs();
    drawPantry(t);
    drawMeeting(t);
    drawBossOffice(t);
    drawLounge(t);
    drawDeskZone(t);
    drawRestroom(t);
    drawCorridorProps(t);
    drawZoneLabels();

    // 傍晚整体暖光
    if (minutes > 430) {
      const warm = Math.min(1, (minutes - 430) / 110);
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, 'rgba(255,150,80,' + (0.10 * warm) + ')');
      g.addColorStop(1, 'rgba(255,120,60,' + (0.04 * warm) + ')');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }

    const npc = GD.NPCS;

    if (!S) {
      /* ---------- 主菜单吸引场景 ---------- */
      // 同事
      drawPerson(npc.lisa.x, npc.lisa.y, 'lisa', t, { expr: 'smile' });
      drawPerson(npc.kevin.x, npc.kevin.y, 'kevin', t, { expr: 'sleepy' });
      drawPerson(npc.amy.x, npc.amy.y, 'amy', t, { expr: 'smile' });
      drawCat(npc.cat.x, npc.cat.y, t, {});
      // 睡着的实习生
      const zy = 438;
      drawPerson(460, zy, 'player', t, { expr: 'sleepy', bob: Math.sin(t * 1.6) * 1.5 });
      // Zzz
      ctx.font = '700 14px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (let i = 0; i < 3; i++) {
        const ph = (t * 0.7 + i * 0.33) % 1;
        ctx.globalAlpha = 0.9 * (1 - ph);
        ctx.fillStyle = '#5E7C99';
        ctx.fillText('z', 498 + ph * 26 + i * 4, 366 - ph * 33);
      }
      ctx.globalAlpha = 1;
      // 老板蹑手蹑脚靠近
      const s = (Math.sin(t * 0.45) + 1) / 2;
      const bx = 660 - s * 150, by = 374 + Math.sin(t * 6) * 1.5;
      drawPerson(bx, by, 'boss', t, { expr: 'grin', bob: Math.sin(t * 6) * 1.2 });
      if (s > 0.72) { ctx.font = '16px "Segoe UI Emoji",sans-serif'; ctx.textAlign = 'center'; ctx.fillText('💢', bx + 12, by - 70); }
    } else {
      /* ---------- 游戏中 ---------- */
      const list = [];
      list.push({ y: npc.lisa.y, f: function () { drawPerson(npc.lisa.x, npc.lisa.y, 'lisa', t, { expr: S.affinity >= 40 ? 'happy' : 'smile', bob: Math.sin(t * 2 + 1) * 1.2 }); } });
      list.push({ y: npc.kevin.y, f: function () { drawPerson(npc.kevin.x, npc.kevin.y, 'kevin', t, { expr: 'sleepy', bob: Math.sin(t * 1.6) * 1 }); } });
      list.push({ y: npc.amy.y, f: function () { drawPerson(npc.amy.x, npc.amy.y, 'amy', t, { expr: 'smile', bob: Math.sin(t * 2 + 2) * 1 }); } });
      list.push({ y: npc.cat.y, f: function () { drawCat(npc.cat.x, npc.cat.y, t, { awake: S.catAwake > 0 }); } });

      const nowMs = performance.now();
      const al = S.alert;
      const pretending = !!(al && nowMs < al.pretendUntil);

      if (S.boss.visible) {
        const B = S.boss;
        list.push({ y: B.y, f: function () {
          const walking = B.moving;
          drawPerson(B.x, B.y, 'boss', t, {
            expr: al ? 'normal' : 'normal',
            bob: walking ? -Math.abs(Math.sin(t * 9)) * 2.5 : Math.sin(t * 1.8) * 1,
            noProp: false,
          });
          // 头顶标记：突袭预警时闪烁的大「！」；摸鱼被注意到时冒出「？/？！」
          if (al) bossMark('!', B.x, B.y - 82, t, 'alert');
          else if (B.notice && nowMs < B.notice.until) {
            bossMark(B.notice.sym, B.x, B.y - 78, t, B.notice.sym.length > 1 ? 'strong' : 'soft');
          }
        }});
      }

      const pl = S.player;
      list.push({ y: pl.y + 0.5, f: function () {
        let expr = 'normal';
        if (al) expr = pretending ? 'normal' : 'panic';
        else if (S.mode === 'slack') expr = 'happy';
        else if (S.happy <= 19) expr = 'sleepy';
        let bob = 0;
        if (al) bob = pretending ? Math.sin(t * 30) * 1.3 : Math.sin(t * 40) * 1.6;
        else if (pl.moving) bob = -Math.abs(Math.sin(t * 9.5)) * 2.4;
        else if (S.mode === 'slack') bob = Math.sin(t * 3) * 1;
        drawPerson(pl.x, pl.y, 'player', t, {
          expr: expr,
          bob: bob,
          phone: S.mode === 'slack' && !al,
        });
        if (S.happy <= 19 && !al) { // 流泪
          ctx.fillStyle = '#7EC3E6';
          ctx.fillRect(Math.round(pl.x - 6), Math.round(pl.y - 44 + (t * 20 % 8)), 2, 4);
        }
        // 状态表情气泡
        if (al) {
          if (pretending) emojiBubble('💻', pl.x, pl.y - 62, t);
        }
        else if (pl.emoji) emojiBubble(pl.emoji, pl.x, pl.y - 62, t);
        else if (S.mode === 'slack' && S.slack) emojiBubble(S.slack.act.emoji || '📱', pl.x, pl.y - 62, t);
      }});

      list.sort(function (a, b) { return a.y - b.y; });
      list.forEach(function (o) { o.f(); });

      // 老板台词气泡
      if (S.boss.visible && S.boss.bubble && !al) speechBubble(S.boss.bubble.text, S.boss.x, S.boss.y);

      // 同事好感 ≥20：提示老板下一个去向
      if (S.affinity >= 20 && S.boss.visible && S.boss.path) {
        const nx = S.boss.path[S.boss.nextIdx % S.boss.path.length];
        const pulse = 0.5 + 0.5 * Math.sin(t * 5);
        ctx.fillStyle = 'rgba(232,93,93,' + (0.25 + pulse * 0.25) + ')';
        ctx.beginPath(); ctx.arc(nx.x, nx.y, 16 + pulse * 3, 0, Math.PI * 2); ctx.fill();
        ctx.font = '14px "Segoe UI Emoji",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('👀', nx.x, nx.y - 22);
      }
    }
  }

  return { init: init, draw: draw, W: W, H: H };
})();
