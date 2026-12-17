/* =====================================================================
 *  Office Survivor: Paid to Chill — data.js
 *  静态配置：地图、区域、可互动物、行动、道具、AI 结果、面试题、结局、成就
 * ===================================================================== */
window.GD = {

  CFG: {
    startHappy: 60,
    startProd: 0,
    startSusp: 0,
    startMoney: 100,
    endMinutes: 540,     // 18:00
    finalAt: 539,        // 17:59
    clockRate: 1.8,      // 真实 1 秒 = 1.8 游戏分钟（整天纯挂机约 5 分钟）
    playerStart: { x: 460, y: 478 },
    playerSpeed: 168,
    saveKey: 'office-survivor-save-v1',

    // 老板突袭（BOSS ALERT）
    alertCooldownSec: 22,          // 两次突袭之间至少间隔 22 秒（真实时间）
    alertBase: [6, 5.2, 4.6, 4],   // 预警→抓包时间：怀疑度 0–29 / 30–59 / 60–79 / 80–99
    affinityAlertBonus: 0.5,       // 好感 ≥ 40 反应时间 +0.5 秒
    pretendHoldMs: 2600,           // 按住空格：一次「假装工作」状态最多持续 2.6 秒
    pretendGapMs: 300,             // 一直按住时，状态到期后 0.3 秒重新进入
    pretendRatio: 0.55,            // 累计假装时间达到倒计时的 55% 即蒙混过关

    // 随机事件（仅 17:30–18:00）
    eventWindow: 510,              // 17:30 事件窗口开启
    eventWindowEnd: 539,           // 17:59 窗口结束
    eventGapMs: 40000,             // 两次随机事件至少间隔 40 秒（真实时间）
    eventSlowRate: 0.45,           // 还有事件排队时，窗口内时钟减速（分钟/秒）

    // 成就
    achChance: 0.001,              // 每个未获得成就：每局结算时 0.1% 概率随机获得
  },

  /* ---------------- 六个区域 ---------------- */
  ZONES: {
    pantry:   { x: 16,  y: 60,  w: 296, h: 152, name: '茶水间',     emoji: '☕', floor: '#FFEBD0', edge: '#F2D3A7' },
    meeting:  { x: 332, y: 60,  w: 344, h: 152, name: '会议室',     emoji: '📊', floor: '#DDEDFA', edge: '#B9D9F0' },
    boss:     { x: 704, y: 60,  w: 240, h: 152, name: '老板办公室', emoji: '👔', floor: '#E8E0F8', edge: '#CDBFEF' },
    lounge:   { x: 16,  y: 300, w: 288, h: 228, name: '休息区',     emoji: '🛋️', floor: '#DFF3E4', edge: '#B9E2C7' },
    desk:     { x: 324, y: 300, w: 336, h: 228, name: '工位区',     emoji: '🖥️', floor: '#FFF0DA', edge: '#F2D8B4' },
    restroom: { x: 704, y: 300, w: 240, h: 228, name: '洗手间',     emoji: '🚽', floor: '#D8EEF3', edge: '#B1DCE5' },
  },

  /* ---------------- 碰撞体（会挡住玩家的家具） ---------------- */
  OBSTACLES: [
    { x: 20,  y: 62,  w: 246, h: 32 },   // 茶水间吧台
    { x: 22,  y: 142, w: 40,  h: 46 },   // 冰箱
    { x: 274, y: 148, w: 30,  h: 40 },   // 饮水机
    { x: 424, y: 112, w: 164, h: 60 },   // 会议桌
    { x: 790, y: 80,  w: 112, h: 38 },   // 老板办公桌
    { x: 906, y: 66,  w: 32,  h: 78 },   // 老板书柜
    { x: 44,  y: 478, w: 126, h: 44 },   // 休息区沙发
    { x: 398, y: 388, w: 124, h: 40 },   // 我的工位桌
    { x: 566, y: 356, w: 80,  h: 38 },   // Kevin 的桌子
    { x: 628, y: 238, w: 48,  h: 28 },   // 打印机
    { x: 224, y: 234, w: 36,  h: 28 },   // 快递箱
    { x: 878, y: 308, w: 60,  h: 150 },  // 洗手间隔间
    { x: 30,  y: 506, w: 26,  h: 20 },   // 绿植 1
    { x: 918, y: 226, w: 22,  h: 24 },   // 绿植 2
  ],

  /* ---------------- 可互动物 / 站点 ---------------- */
  STATIONS: [
    { id: 'desk',     zone: 'desk',     x: 460, y: 432, r: 60, name: '自己的工位', emoji: '🖥️', menu: true,
      actions: ['work', 'pretend', 'xiaohongshu', 'video', 'game', 'ai', 'resume'] },
    { id: 'pantry',   zone: 'pantry',   x: 150, y: 98,  r: 62, name: '茶水间',     emoji: '☕', menu: true,
      actions: ['gossip', 'chatLisa', 'shareSnack', 'shop'] },
    { id: 'meeting',  zone: 'meeting',  x: 505, y: 178, r: 58, name: '会议室',     emoji: '📊', menu: true,
      actions: ['meeting', 'sleep'], overrides: { sleep: { name: '偷偷打盹', emoji: '😪' } } },
    { id: 'bossdesk', zone: 'boss',     x: 845, y: 124, r: 62, name: '老板办公室', emoji: '👔', menu: true,
      actions: ['report', 'bossCoffee'] },
    { id: 'lounge',   zone: 'lounge',   x: 106, y: 474, r: 56, name: '休息区沙发', emoji: '🛋️', menu: true,
      actions: ['sleep'], overrides: { sleep: { name: '午睡一会儿', emoji: '😪' } } },
    { id: 'restroom', zone: 'restroom', x: 855, y: 400, r: 62, name: '洗手间',     emoji: '🚽', actions: ['toilet'] },
    { id: 'cat',      zone: 'lounge',   x: 240, y: 486, r: 48, name: '办公室的猫', emoji: '🐱', actions: ['cat'] },
    { id: 'printer',  zone: 'corridor', x: 652, y: 254, r: 46, name: '打印机',     emoji: '🖨️', actions: ['print'] },
    { id: 'water',    zone: 'pantry',   x: 289, y: 178, r: 44, name: '饮水机',     emoji: '🚰', actions: ['water'] },
    { id: 'parcel',   zone: 'corridor', x: 242, y: 248, r: 44, name: '快递箱',     emoji: '📦', actions: ['parcel'] },
    { id: 'plant1',   zone: 'lounge',   x: 44,  y: 504, r: 44, name: '绿植',       emoji: '🪴', actions: ['plant'], maxUses: 2 },
    { id: 'plant2',   zone: 'corridor', x: 926, y: 236, r: 44, name: '绿植',       emoji: '🪴', actions: ['plant'], maxUses: 2 },
  ],

  /* ---------------- 老板巡逻路线（真实坐标为房间/走廊） ---------------- */
  BOSS_PATH: [
    { x: 845, y: 152 },  // 0 老板办公室
    { x: 772, y: 272 },  // 1 走廊·东
    { x: 826, y: 420 },  // 2 洗手间门口
    { x: 706, y: 272 },  // 3 走廊
    { x: 458, y: 362 },  // 4 我的工位后方
    { x: 505, y: 238 },  // 5 会议室门口
    { x: 392, y: 272 },  // 6 走廊
    { x: 188, y: 196 },  // 7 茶水间
    { x: 112, y: 424 },  // 8 休息区
    { x: 142, y: 272 },  // 9 走廊·西
    { x: 520, y: 272 },  // 10 走廊·中
  ],

  /* ---------------- 同事初始位置 ---------------- */
  NPCS: {
    lisa:  { x: 220, y: 152, zone: 'pantry' },
    kevin: { x: 606, y: 414, zone: 'desk' },
    amy:   { x: 736, y: 250, zone: 'corridor' },
    cat:   { x: 240, y: 494, zone: 'lounge' },
  },

  /* ---------------- 时间段 ---------------- */
  PHASES: [
    { id: 'warmup',    from: 0,   to: 60,  name: '开机缓冲期', emoji: '🌤️', tip: '老板还没喝完咖啡，巡逻比较慢' },
    { id: 'morning',   from: 60,  to: 180, name: '上午工作期', emoji: '☀️', tip: '正常上班，摸鱼需谨慎' },
    { id: 'lunch',     from: 180, to: 240, name: '午休黄金期', emoji: '🍱', tip: '娱乐行为不会被老板处罚！' },
    { id: 'drowsy',    from: 240, to: 300, name: '午后犯困期', emoji: '😪', tip: '认真工作额外消耗 5 点快乐值' },
    { id: 'patrol',    from: 300, to: 420, name: '老板巡查期', emoji: '👀', tip: '老板巡逻频率提高 50%！' },
    { id: 'tea',       from: 420, to: 480, name: '下午茶时间', emoji: '🧋', tip: '奶茶和零食的快乐收益 +50%' },
    { id: 'countdown', from: 480, to: 510, name: '下班倒计时', emoji: '⏳', tip: '老板开始检查工作进度' },
    { id: 'rush',      from: 510, to: 539, name: '临下班事件期', emoji: '📨', tip: '17:30–18:00 随机事件高发，老板就在附近' },
    { id: 'final',     from: 539, to: 540, name: '最终挑战',   emoji: '📱', tip: '17:59 · 老板发来一条消息…' },
  ],

  /* ---------------- 道具（茶水间 / 外卖商城） ---------------- */
  ITEMS: [
    { id: 'coffee',    name: '美式咖啡',     emoji: '☕', price: 15, desc: '接下来两次「认真工作」进度额外 +5' },
    { id: 'milktea',   name: '奶茶',          emoji: '🧋', price: 20, desc: '快乐 +15' },
    { id: 'cake',      name: '蛋糕',          emoji: '🍰', price: 25, desc: '快乐 +20' },
    { id: 'lunch',     name: '豪华午餐',      emoji: '🍱', price: 45, desc: '快乐 +30' },
    { id: 'snack',     name: '同事团购零食',  emoji: '🍪', price: 10, desc: '快乐 +8' },
    { id: 'bossCoffee',name: '请老板喝咖啡',  emoji: '👔', price: 30, desc: '怀疑度 −20（每局限一次，需到老板办公室）', stationOnly: 'bossdesk' },
  ],

  /* ---------------- 玩家行动 ---------------- */
  ACTIONS: {
    work:        { name: '认真工作',       emoji: '💻', min: 30, happy: -10, prod: 20, susp: -10, work: true, workish: true,
                   desc: '怀疑度 −10 · 快乐 −10 · 进度 +20（精神状态会影响效率）' },
    pretend:     { name: '假装认真工作',   emoji: '⌨️', min: 15, happy: 3,   prod: 2,  work: true, workish: true,
                   desc: '快乐 +3 · 进度 +2' },
    report:      { name: '向老板汇报',     emoji: '📋', min: 15, happy: -5,  prod: 5,  susp: -15, work: true, workish: true,
                   desc: '怀疑度 −15 · 快乐 −5 · 进度 +5' },
    meeting:     { name: '假装开会',       emoji: '🗣️', min: 30, happy: 5,   prod: 5,  risk: 10, slack: true, work: true, workish: true,
                   desc: '快乐 +5 · 进度 +5（看着像在工作，老板路过也要装像）' },
    xiaohongshu: { name: '刷小红书',       emoji: '📕', min: 20, happy: 15,  risk: 30, slack: true, ent: true, slackStreak: true,
                   desc: '快乐 +15' },
    video:       { name: '刷短视频',       emoji: '🎬', min: 30, happy: 20,  risk: 40, slack: true, ent: true, slackStreak: true,
                   desc: '快乐 +20' },
    game:        { name: '偷偷玩游戏',     emoji: '🎮', min: 30, happy: 25,  risk: 50, slack: true, ent: true, slackStreak: true,
                   desc: '快乐 +25' },
    toilet:      { name: '带薪上厕所',     emoji: '🚽', min: 30, happy: 20,  risk: 20, slack: true, ent: true, slackStreak: true, toilet: true,
                   desc: '快乐 +20 · 每天第 4 次起老板会开始怀疑' },
    gossip:      { name: '茶水间八卦',     emoji: '💬', min: 20, happy: 12,  risk: 15, slack: true, ent: true, slackStreak: true,
                   desc: '快乐 +12' },
    sleep:       { name: '偷偷睡觉',       emoji: '😴', min: 30, happy: 30,  risk: 60, slack: true, ent: true, slackStreak: true, sleepAct: true,
                   desc: '快乐 +30 · 摸鱼风险最高' },
    resume:      { name: '投递简历',       emoji: '📄', min: 30, happy: 15,  risk: 70, slack: true, slackStreak: true, resume: true,
                   desc: '快乐 +15 · 40% 收到积极回复，累计 3 次触发线上面试 · 被抓到怀疑度 +50' },
    ai:          { name: '用 AI 写报告',   emoji: '🤖', min: 15, workish: false,
                   desc: '花 15 分钟让 AI 生成报告，结果看运气（可再花 15 分钟人工检查）' },
    cat:         { name: '撸猫',           emoji: '🐱', min: 10, happy: 8,   risk: 5,  slack: true, slackStreak: true, catAct: true,
                   desc: '快乐 +8 · 每天最多 3 次' },
    chatLisa:    { name: '和 Lisa 聊天',   emoji: '💬', min: 10, happy: 2,   affinity: 5,  workish: false,
                   desc: '快乐 +2 · 同事好感 +5' },
    shareSnack:  { name: '分享零食给 Lisa',emoji: '🍪', min: 10, happy: 5,   affinity: 15, cost: 10, workish: false,
                   desc: '花费 ¥10 · 快乐 +5 · 同事好感 +15' },
    bossCoffee:  { name: '请老板喝咖啡',   emoji: '👔', min: 0,  cost: 30, susp: -20, once: 'bossCoffee', workish: false,
                   desc: '花费 ¥30 · 怀疑度 −20 · 每局限一次' },
    print:       { name: '打印资料',       emoji: '🖨️', min: 10, prod: 3, susp: -2, work: true, workish: true,
                   desc: '进度 +3 · 怀疑度 −2' },
    water:       { name: '喝口水',         emoji: '🚰', min: 5,  happy: 2,  workish: false,
                   desc: '快乐 +2' },
    parcel:      { name: '拆快递',         emoji: '📦', min: 10, happy: 8,  once: 'parcel', workish: false,
                   desc: '快乐 +8 · 每人限拆一次' },
    plant:       { name: '看看绿植',       emoji: '🪴', min: 5,  happy: 3,  workish: false,
                   desc: '快乐 +3 · 每盆最多 2 次' },
  },

  /* ---------------- AI 生成结果 ---------------- */
  AI_OUTCOMES: [
    { id: 'perfect',  p: 0.40, name: '完美报告',              emoji: '🌟', kind: 'good',
      fx: { prod: 40, happy: 5 },
      text: '结构清晰、数据详实、结论有力。连老板都挑不出毛病，还夸了你一句「有想法」。',
      preview: '# 2026 年市场分析报告\n一、宏观趋势：消费趋于理性，性价比与情绪价值并重\n二、竞品格局：头部集中度提升，细分赛道仍在洗牌\n三、我们的机会：以差异化产品 + 精准渠道切入…' },
    { id: 'normal',   p: 0.25, name: '正常报告',              emoji: '📄', kind: 'ok',
      fx: { prod: 30 },
      text: '中规中矩，格式正确、逻辑通顺，能用。',
      preview: '# 2026 年市场分析报告\n一、行业概况\n二、竞争分析\n三、消费者洞察\n四、建议：加大投入，优化渠道，提升品牌认知。' },
    { id: 'vague',    p: 0.20, name: '内容过于空泛',          emoji: '🫧', kind: 'meh',
      fx: { prod: 10 },
      text: '通篇正确的废话。例如：「市场是复杂而多变的，企业应当积极应对挑战，抓住机遇。」',
      preview: '# 2026 年市场分析报告\n市场是复杂而多变的。企业要拥抱变化、积极创新，才能在激烈的竞争中立于不败之地……' },
    { id: 'fake',     p: 0.10, name: '编造市场数据',          emoji: '🚨', kind: 'bad',
      fx: { prod: -10, susp: 20 },
      text: '报告里写着「2026 年市场规模为 8,888 亿元，同比增长 47.3%」，来源：AI 想象的。老板当场皱眉。',
      preview: '# 2026 年市场分析报告\n据权威数据显示，2026 年市场规模达 8,888 亿元，同比增长 47.3%……' },
    { id: 'leak',     p: 0.05, name: '忘记删除「作为一个AI」', emoji: '💀', kind: 'bad',
      fx: { happy: -10, susp: 35 },
      text: '报告结尾赫然写着：「作为一个AI语言模型，我无法保证以上数据的准确性。」老板盯着屏幕看了很久。',
      preview: '# 2026 年市场分析报告\n……综上所述，建议公司立即布局。\n\n作为一个AI语言模型，我无法保证以上数据的准确性。' },
  ],

  /* ---------------- 线上面试题库 ---------------- */
  INTERVIEWS: [
    { q: '请问你为什么想离开上一家公司？', options: [
      { t: 'A. 钱少事多老板烦', p: 0.50 },
      { t: 'B. 希望寻找更有挑战性的发展机会', p: 0.75 },
      { t: 'C. 因为我现在正在上班，先不聊了', p: 0.15 },
      { t: 'D. 贵公司允许带薪上厕所吗？', p: 0.45 },
    ]},
    { q: '你觉得自己最大的缺点是什么？', options: [
      { t: 'A. 我太追求完美，经常主动加班到很晚', p: 0.65 },
      { t: 'B. 我有时候会忍不住摸鱼', p: 0.12 },
      { t: 'C. 我的缺点是没有缺点', p: 0.20 },
      { t: 'D. 贵公司几点下班？', p: 0.35 },
    ]},
    { q: '你对加班怎么看？', options: [
      { t: 'A. 只要给加班费，都可以谈', p: 0.60 },
      { t: 'B. 我热爱加班，加班使我快乐', p: 0.35 },
      { t: 'C. 我反对无效加班，但会保证按时交付', p: 0.72 },
      { t: 'D. 加班？我上一家公司从不加班', p: 0.28 },
    ]},
    { q: '你的期望薪资是多少？', options: [
      { t: 'A. 按公司标准来就好', p: 0.62 },
      { t: 'B. 翻倍，谢谢', p: 0.18 },
      { t: 'C. 和现在一样，3000 就行', p: 0.48 },
      { t: 'D. 够我每天喝三杯奶茶就行', p: 0.45 },
    ]},
  ],

  /* ---------------- 结局 ---------------- */
  ENDINGS: [
    { id: 'legend',   emoji: '👑', name: '职场传奇',     cond: '工作 100 · 快乐 ≥ 90 · 怀疑度 0 · 准时下班',
      text: '没有人知道你是怎么做到的，包括你自己。',
      quote: '你不仅完成了工作，还保住了快乐、清白与准点下班——都市传说由此诞生。' },
    { id: 'master',   emoji: '🏆', name: '摸鱼大师',     cond: '工作 ≥ 80 · 快乐 ≥ 80 · 怀疑度 ≤ 30 · 准时下班',
      text: '你用最少的努力，获得了最多的快乐。',
      quote: '公司为你的时间付了钱，你却把时间留给了自己。' },
    { id: 'star',     emoji: '💼', name: '年度优秀员工', cond: '工作 100 · 快乐 < 50 · 怀疑度 ≤ 20',
      text: '老板非常喜欢你，并决定明天给你更多工作。',
      quote: '你把自己燃烧成了 KPI 的形状，老板很满意，你很快乐吗？' },
    { id: 'ox',       emoji: '🐂', name: '天选牛马',     cond: '接受加班 且 工作进度达到 100',
      text: '恭喜，你获得了更多被工作的机会。',
      quote: '凌晨的办公室灯光很温柔，就像老板画的饼一样。' },
    { id: 'slacker',  emoji: '🐟', name: '摆烂之王',     cond: '工作 < 30 · 快乐 ≥ 80',
      text: '工作毫无进展，但你今天真的很开心。',
      quote: 'KPI 没完成，但精神状态遥遥领先。' },
    { id: 'ordinary', emoji: '🥲', name: '普通打工人',   cond: '未触发其他特殊结局',
      text: '今天平平无奇，明天继续上班。',
      quote: '不好不坏，不急不慢，这就是打工人的日常。' },
    { id: 'burnout',  emoji: '😭', name: '精神崩溃',     cond: '快乐值归零',
      text: '你决定去云南开一家咖啡店。',
      quote: '快乐归零的那一刻，你终于想起了自己的梦想。' },
    { id: 'fired',    emoji: '📦', name: '实习提前结束', cond: '怀疑度达到 100',
      text: 'HR 通知你，明天不用来了。',
      quote: '你自由了——以一种没有转正证明的方式。' },
    { id: 'jobhop',   emoji: '💰', name: '带薪跳槽成功', cond: '获得 Offer 并选择离职',
      text: '你成功利用公司的时间，找到了下一家公司。',
      quote: '带薪找工作，是打工人对资本家最温柔的反击。' },
  ],

  /* ---------------- 成就 ---------------- */
  ACHIEVEMENTS: [
    { id: 'toiletKing',  emoji: '🚽', name: '厕所战神',       desc: '一天内累计在厕所待满 90 分钟' },
    { id: 'milktea',     emoji: '🧋', name: '奶茶续命',       desc: '一天喝三杯奶茶' },
    { id: 'aiNative',    emoji: '🤖', name: 'AI 原住民',      desc: '主要依靠 AI 完成 80 点以上的工作进度' },
    { id: 'ghost',       emoji: '👻', name: '办公室幽灵',     desc: '连续躲过五次老板突袭' },
    { id: 'sleepMaster', emoji: '💤', name: '睡眠管理大师',   desc: '上班期间睡觉超过 60 分钟' },
    { id: 'catBoss',     emoji: '🐱', name: '公司真正的老板', desc: '与猫咪互动三次' },
    { id: 'broke',       emoji: '💸', name: '月光族',         desc: '将钱包余额花至 0 元' },
    { id: 'ghosted',     emoji: '📱', name: '已读不回',       desc: '忽略所有同事的求助消息（至少 2 次）' },
    { id: 'onTime',      emoji: '⏰', name: '卡点下班',       desc: '18:00 准时离开公司' },
    { id: 'oscar',       emoji: '🎭', name: '奥斯卡影帝',     desc: '成功假装工作十次' },
    { id: 'fishGod',     emoji: '🐟', name: '摸鱼之神',       desc: '摸鱼超过 4 小时还能完成 KPI · 传说级稀有' },
  ],

  /* ---------------- 老板突袭时的「掩饰动画」文案 ---------------- */
  COVER: {
    desk:     '飞快地切换到 Excel 表格，开始疯狂敲键盘',
    meeting:  '突然坐直，假装在做会议记录',
    lounge:   '迅速拿起一份文件，认真阅读',
    pantry:   '端起水杯，假装在和同事讨论项目',
    restroom: '冲水、洗手，一脸认真地走出隔间',
    boss:     '立正站好，眼神坚定',
    corridor: '低头快走，假装很忙',
  },
};
