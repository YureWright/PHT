/* ============================================================
   Power HTML · Promo Film — deterministic timeline renderer
   window.renderFrame(t) writes every animated inline style as a pure function of t.
   No CSS transitions / animations; no Math.random; no Date.
   ============================================================ */
(() => {
  'use strict';

  const TL = window.FILM_TIMELINE;
  if (!TL) throw new Error('FILM_TIMELINE missing');

  // ---------- format (xhs 3:4 / github 16:9) ----------
  const params = new URLSearchParams(location.search);
  const FMT = params.get('format') === 'github' ? 'github' : 'xhs';
  document.documentElement.classList.remove('f-xhs', 'f-github');
  document.documentElement.classList.add(FMT === 'github' ? 'f-github' : 'f-xhs');
  const IS_XHS = FMT !== 'github';
  const STAGE_W = IS_XHS ? 1080 : 1920;
  const STAGE_H = IS_XHS ? 1440 : 1080;
  const GRID = IS_XHS ? 54 : 64;

  // ---------- math ----------
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const mix = (a, b, p) => a + (b - a) * p;
  const out = (p) => 1 - Math.pow(1 - p, 3);
  const out4 = (p) => 1 - Math.pow(1 - p, 4);
  const out5 = (p) => 1 - Math.pow(1 - p, 5);
  const inOut = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
  const outBack = (p, s = 1.70158) => 1 + (s + 1) * Math.pow(p - 1, 3) + s * Math.pow(p - 1, 2);
  const n = (v, d = 2) => Number(v).toFixed(d);

  // ---------- dom cache ----------
  const $ = (id) => document.getElementById(id);
  const qsa = (sel) => Array.from(document.querySelectorAll(sel));
  const E = {
    progress: $('progress-fill'),
    sceneCount: $('scene-count'),
    bgGrid: $('bg-grid'),
    orbA: $('orb-a'),
    orbB: $('orb-b'),
    flashMain: $('flash-main'),
    flashEdge: $('flash-edge'),
    captions: $('captions'),
    capText: $('cap-text'),

    // hook
    hookL1: $('hook-l1'),
    hookL2: $('hook-l2'),
    hookL3: $('hook-l3'),
    hookPpt: document.querySelector('.ppt-old'),
    hookEm: document.querySelector('.hook-l3 em'),
    hookOld: $('hook-old'),
    hookWin: $('hook-win'),
    hookBadge: $('hook-badge'),
    hookSticker: $('hook-sticker'),

    // intro
    introGhost: $('intro-ghost'),
    introLogo: document.querySelector('.intro-logo'),
    introH1: document.querySelector('.intro-logo-row h1'),
    introRule: $('intro-rule'),
    introSub: $('intro-sub'),
    introLine: $('intro-line'),
    introTags: qsa('#intro-tags span'),
    introMeta: $('intro-meta'),
    introWin: $('intro-win'),
    introCode: $('intro-code'),

    // edit
    editKicker: document.querySelector('.edit-head .kicker'),
    editH1: $('edit-h1'),
    editH2: $('edit-h2'),
    editWrap: $('edit-wrap'),
    editCursor: $('edit-cursor'),
    editRing: $('edit-ring'),
    editChips: qsa('#edit-chips .chip'),
    editCode: $('edit-code'),
    editCodeLines: qsa('#edit-code .cc-line'),

    // motion
    motionKicker: document.querySelector('.motion-head .kicker'),
    motionStatItems: qsa('#motion-stat .ms-item'),
    motionWrap: $('motion-wrap'),
    motionShots: qsa('#motion-wrap .mshot'),
    motionPill: $('motion-url-pill'),
    f5Key: $('f5-key'),
    motionBadge: $('motion-badge'),
    motionChips: qsa('#motion-chips .mchip'),

    // ai
    aiKicker: document.querySelector('.ai-head .kicker'),
    aiH: $('ai-h'),
    aiWrap: $('ai-wrap'),
    aiFocus: $('ai-focus'),
    aiFocusEm: document.querySelector('#ai-focus em'),
    aiCalls: qsa('#ai-calls span'),
    aiOffline: $('ai-offline'),
    aiCards: qsa('#ai-features .aif'),

    // import
    importKicker: document.querySelector('.import-head .kicker'),
    importH: $('import-h'),
    importFile: $('import-file'),
    importA: $('import-a'),
    importB: $('import-b'),
    importFocus: $('import-focus'),
    importLive: $('import-live'),
    impPages: qsa('#imp-pages .imp-page'),
    impTags: qsa('#imp-tags span'),

    // outro
    outroHeadKicker: document.querySelector('.outro-head .kicker'),
    outroH: $('outro-h'),
    outroExport: $('outro-export'),
    outroWinA: $('outro-win-a'),
    outroWinB: $('outro-win-b'),
    outroOffline: document.querySelector('.outro-offline'),
    outroBadges: qsa('#outro-badges span'),
    outroEnd: $('outro-end'),
    endGhost: $('end-ghost'),
    endHead: $('end-head'),
    endOpen: $('end-open'),
    endS1: $('end-s1'),
    endS2: $('end-s2'),
    endRepo: $('end-repo'),
    endQr: $('end-qr'),
    endTags: qsa('#end-tags span'),
    endFoot: $('end-foot'),
  };

  const SCENES = TL.scenes;
  const SCENE = Object.fromEntries(SCENES.map((s) => [s.id, s]));
  const SCENE_EL = Object.fromEntries(qsa('.scene').map((el) => [el.dataset.scene, el]));
  const BOUNDARIES = SCENES.slice(1).map((s) => s.t0);
  const ORB_COLORS = {
    hook: '#C8EE1F',
    intro: '#C8EE1F',
    edit: '#62B8FF',
    motion: '#C8EE1F',
    ai: '#B69CFF',
    import: '#7CFFB2',
    outro: '#C8EE1F',
  };

  // ---------- captions (beat-aligned, keyword highlighted) ----------
  const CAPTION_HTML = {
    hook: [
      '你还在用 <b>PPT</b> 做 <b>PPT</b> 吗？',
      '我已经开始，用 <b>HTML</b> 做 PPT 了。',
    ],
    intro: [
      '这是我开源的 <b>Power HTML</b>',
      '一个 <b>HTML 原生</b>的演示工作台',
    ],
    edit: [
      '像 PPT 一样：点选、拖动、<b>双击改字</b>',
      '也像网页一样：直接改 <b>HTML 和 CSS</b>',
    ],
    motion: [
      '<b>8</b> 套主题 · <b>15</b> 种版式 · <b>26</b> 种元素动画',
      '一键编排，<b>F5</b> 直接放映',
    ],
    ai: [
      '内置 AI 创作台，<b>11 个工具</b>直接改稿',
      '<b>项目记忆</b> · 每一步都能<b>回滚</b>',
      '<b>没有 API Key</b>，也能<b>离线</b>生成整套演示',
    ],
    import: [
      '已有的 <b>HTML 演示</b>直接导入',
      '自动<b>按页切分</b> · 保留原样式 · <b>继续编辑</b>',
    ],
    outro: [
      '导出<b>单个 HTML 文件</b>，断网也能放映',
      '代码已开源：<b>GitHub</b> 搜 Power HTML',
      '把每一页，<b>做成作品</b>',
    ],
  };

  // ---------- state ----------
  let curSceneIdx = -1;
  let captionKey = '';
  let aiLabelCache = '';
  let motionPillCache = '';
  let exportHidden = null;
  let endHidden = null;

  function beatLocals(S) {
    const B = S.beats.map((b) => b.t0 - S.t0);
    const BE = S.beats.map((b) => b.t1 - S.t0);
    return { B, BE, L: S.t1 - S.t0 };
  }

  /* ============================================================
     00 · HOOK
     "你还在用 PPT 做 PPT 吗？ / 我已经开始，用 HTML 做 PPT 了。"
     ============================================================ */
  function renderHook(t, S) {
    const { B, L } = beatLocals(S);
    const lt = t - S.t0;
    const b1 = B[1];
    const sign = IS_XHS ? -1 : 1;

    // line 1
    const p1 = out(seg(lt, 0.04, 0.52));
    const l1Out = seg(lt, b1 - 0.08, b1 + 0.26);
    E.hookL1.style.opacity = n(p1 * (1 - l1Out), 3);
    E.hookL1.style.transform = `translate3d(0, ${n((1 - p1) * 34 - l1Out * 30)}px, 0)`;

    // line 2
    const p2 = out5(seg(lt, 0.24, 0.74));
    E.hookL2.style.opacity = n(p2 * (1 - l1Out), 3);
    E.hookL2.style.transformOrigin = 'left center';
    E.hookL2.style.transform = `translate3d(0, ${n((1 - p2) * 46 - l1Out * 26)}px, 0) scale(${n(mix(0.95, 1, p2), 4)})`;

    // old "PPT" gets crossed out
    const strike = seg(lt, 1.25, 1.62);
    E.hookPpt.style.textDecoration = strike > 0.02 ? 'line-through' : 'none';
    E.hookPpt.style.textDecorationColor = 'rgba(255,107,74,.95)';
    E.hookPpt.style.textDecorationThickness = '8px';
    E.hookPpt.style.color = strike > 0.02 ? '#8A909B' : '#A7AEB9';

    // boring old slide
    const oldIn = out(seg(lt, 0.7, 1.26));
    const oldRot = out(seg(lt, 0.7, 1.3));
    const oldOut = inOut(seg(lt, b1 - 0.06, b1 + 0.36));
    E.hookOld.style.opacity = n(Math.min(oldIn, 1 - oldOut), 3);
    E.hookOld.style.transform = `translate3d(0, ${n((1 - oldIn) * 74 - oldOut * 26)}px, 0) rotate(${n(sign * (mix(10, 3.2, oldRot) + oldOut * 7.5))}deg) scale(${n(mix(0.92, 1, oldIn) * (1 - oldOut * 0.08), 4)})`;

    // line 3 — "用 HTML 做 PPT。"
    const l3In = out(seg(lt, b1 - 0.08, b1 + 0.2));
    const p3 = out5(seg(lt, b1 - 0.02, b1 + 0.48));
    E.hookL3.style.opacity = n(l3In, 3);
    E.hookL3.style.transformOrigin = 'left center';
    E.hookL3.style.transform = `translate3d(0, ${n((1 - p3) * 58)}px, 0) scale(${n(mix(0.94, 1, p3), 4)})`;
    const emP = clamp(outBack(seg(lt, b1 + 0.22, b1 + 0.68), 2.4), 0, 1.18);
    E.hookEm.style.display = 'inline-block';
    E.hookEm.style.transformOrigin = 'left bottom';
    E.hookEm.style.transform = `scale(${n(mix(0.55, 1, emP), 3)}) rotate(${n((1 - clamp(emP, 0, 1)) * -5)}deg)`;

    // product window slides in after "HTML"
    const wIn = out5(seg(lt, b1 + 0.22, b1 + 0.96));
    const wInOp = out(seg(lt, b1 + 0.2, b1 + 0.54));
    const wFloat = Math.sin(Math.max(0, lt - (b1 + 0.96)) * 1.35) * 3.5;
    const wPush = seg(lt, b1 + 0.96, L);
    E.hookWin.style.opacity = n(wInOp, 3);
    E.hookWin.style.transformOrigin = 'center 62%';
    E.hookWin.style.transform = `translate3d(0, ${n((1 - wIn) * 132 + wFloat)}px, 0) scale(${n(mix(0.93, 1, wIn) + wPush * 0.012, 4)})`;

    // badge
    const badgeP = clamp(outBack(seg(lt, b1 + 0.56, b1 + 0.98), 1.6), 0, 1.12);
    E.hookBadge.style.opacity = n(out(seg(lt, b1 + 0.56, b1 + 0.8)), 3);
    E.hookBadge.style.transform = `translate3d(0, ${n((1 - clamp(badgeP, 0, 1)) * 22)}px, 0) scale(${n(mix(0.84, 1, badgeP), 3)})`;

    // sticker
    const stickerIn = seg(lt, b1 + 0.92, b1 + 1.3);
    const stickerP = clamp(outBack(stickerIn, 2.6), 0, 1.2);
    E.hookSticker.style.opacity = n(out(seg(lt, b1 + 0.9, b1 + 1.08)), 3);
    E.hookSticker.style.transform = `rotate(${n(sign * -4 + (1 - out(stickerIn)) * 10)}deg) scale(${n(0.4 + 0.6 * stickerP, 3)})`;
  }

  /* ============================================================
     01 · INTRO
     ============================================================ */
  function renderIntro(t, S) {
    const { B, L } = beatLocals(S);
    const lt = t - S.t0;
    const b1 = B[1];

    // ghost
    const ghostIn = out(seg(lt, 0.0, 1.1));
    E.introGhost.style.opacity = n(ghostIn, 3);
    E.introGhost.style.transform = `translate3d(${n(mix(-46, 0, out(seg(lt, 0, 1.2))) + lt * 1.5)}px, 0, 0)`;

    // logo icon
    const lp = clamp(outBack(seg(lt, 0.04, 0.52), 1.9), 0, 1.15);
    E.introLogo.style.opacity = n(out(seg(lt, 0.04, 0.24)), 3);
    E.introLogo.style.transform = `scale(${n(0.45 + 0.55 * lp, 3)}) rotate(${n((1 - clamp(lp, 0, 1)) * -14)}deg)`;

    // h1
    const h1p = out5(seg(lt, 0.12, 0.62));
    E.introH1.style.opacity = n(out(seg(lt, 0.12, 0.32)), 3);
    E.introH1.style.transform = `translate3d(0, ${n((1 - h1p) * 42)}px, 0)`;

    // rule
    const rp = inOut(seg(lt, 0.36, 0.84));
    E.introRule.style.opacity = rp > 0.01 ? '1' : '0';
    E.introRule.style.transform = `scaleX(${n(rp, 4)})`;

    // sub
    const subp = out(seg(lt, 0.8, 1.28));
    E.introSub.style.opacity = n(subp, 3);
    E.introSub.style.transform = `translate3d(0, ${n((1 - subp) * 26)}px, 0)`;

    // line
    const linep = out(seg(lt, 1.04, 1.46));
    E.introLine.style.opacity = n(linep, 3);
    E.introLine.style.transform = `translate3d(0, ${n((1 - linep) * 20)}px, 0)`;

    // tags stagger
    E.introTags.forEach((tag, i) => {
      const t0 = 1.2 + i * 0.08;
      const p = clamp(outBack(seg(lt, t0, t0 + 0.42), 1.6), 0, 1.12);
      tag.style.opacity = n(out(seg(lt, t0, t0 + 0.22)), 3);
      tag.style.transform = `translate3d(0, ${n((1 - clamp(p, 0, 1)) * 16)}px, 0) scale(${n(mix(0.85, 1, p), 3)})`;
    });

    // meta
    const mp = out(seg(lt, 1.42, 1.82));
    E.introMeta.style.opacity = n(mp, 3);
    E.introMeta.style.transform = `translate3d(0, ${n((1 - mp) * 16)}px, 0)`;

    // window
    const wp = out5(seg(lt, 0.42, 1.14));
    const push = seg(lt, 1.14, L);
    E.introWin.style.opacity = n(out(seg(lt, 0.42, 0.74)), 3);
    E.introWin.style.transformOrigin = 'center 60%';
    E.introWin.style.transform = `translate3d(0, ${n((1 - wp) * 112)}px, 0) scale(${n(mix(0.945, 1, wp) + push * 0.02, 4)})`;

    // code chip tied to beat 2 ("HTML 原生")
    const cp = clamp(outBack(seg(lt, b1 - 0.14, b1 + 0.36), 1.8), 0, 1.12);
    E.introCode.style.opacity = n(out(seg(lt, b1 - 0.14, b1 + 0.1)), 3);
    E.introCode.style.transform = `translate3d(${n((1 - clamp(cp, 0, 1)) * 44)}px, ${n((1 - clamp(cp, 0, 1)) * 20)}px, 0) scale(${n(mix(0.86, 1, cp), 3)})`;
  }

  /* ============================================================
     02 · EDIT
     ============================================================ */
  function renderEdit(t, S) {
    const { B, L } = beatLocals(S);
    const lt = t - S.t0;
    const b1 = B[1];

    // head
    const kp = out(seg(lt, 0.03, 0.45));
    E.editKicker.style.opacity = n(kp, 3);
    E.editKicker.style.transform = `translate3d(0, ${n((1 - kp) * 16)}px, 0)`;
    const h1p = out5(seg(lt, 0.07, 0.55));
    E.editH1.style.opacity = n(out(seg(lt, 0.07, 0.3)), 3);
    E.editH1.style.transform = `translate3d(0, ${n((1 - h1p) * 36)}px, 0)`;
    const h2p = out5(seg(lt, 0.22, 0.7));
    E.editH2.style.opacity = n(out(seg(lt, 0.22, 0.45)), 3);
    E.editH2.style.transform = `translate3d(0, ${n((1 - h2p) * 28)}px, 0)`;

    // window + camera
    const wp = out5(seg(lt, 0.36, 1.04));
    const zoomIn = inOut(seg(lt, 1.55, 2.95));
    const zoomOut = inOut(seg(lt, b1 - 0.06, b1 + 0.62));
    const zoom = 1 + 0.045 * zoomIn * (1 - zoomOut);
    E.editWrap.style.opacity = n(out(seg(lt, 0.36, 0.72)), 3);
    E.editWrap.style.transform = `translate3d(0, ${n((1 - wp) * 100)}px, 0) scale(${n(mix(0.955, 1, wp) * zoom, 4)})`;

    // cursor path (coordinates relative to editWrap)
    const W = IS_XHS ? 972 : 1016;
    const H = IS_XHS ? 640 : 662;
    const CH = 28;
    const IH = H - CH;
    const xStart = 0.845 * W;
    const yStart = CH + 0.82 * IH;
    const xTarget = 0.355 * W;
    const yTarget = CH + 0.335 * IH;
    const mv = inOut(seg(lt, 0.95, 2.55));
    let cx = mix(xStart, xTarget, mv);
    let cy = mix(yStart, yTarget, mv);
    // tiny hand drift while hovering
    cx += Math.sin(lt * 2.3) * 2.2 * mv * (1 - zoomOut);
    cy += Math.cos(lt * 1.9) * 1.8 * mv * (1 - zoomOut);
    // coast away when beat 2 starts
    const mv2 = inOut(seg(lt, b1 - 0.05, b1 + 0.62));
    cx = mix(cx, 0.67 * W, mv2);
    cy = mix(cy, CH + 0.69 * IH, mv2);

    const curOp = out(seg(lt, 0.9, 1.22)) * (1 - seg(lt, b1 + 0.18, b1 + 0.58));
    const curSize = IS_XHS ? 34 : 32;
    E.editCursor.style.opacity = n(curOp, 3);
    E.editCursor.style.transform = `translate3d(${n(cx - curSize / 2)}px, ${n(cy - curSize / 2)}px, 0) scale(${n(mix(0.6, 1, out(seg(lt, 0.9, 1.3))), 3)})`;

    // click rings
    const clicks = [2.55, 3.18, 3.82];
    let ringOp = 0;
    let ringScale = 1;
    for (const ct of clicks) {
      if (lt >= ct && lt <= ct + 0.62) {
        const p = (lt - ct) / 0.62;
        ringOp = (1 - p) * 0.9;
        ringScale = 0.5 + out(p) * 2.0;
      }
    }
    const ringSize = IS_XHS ? 30 : 28;
    E.editRing.style.opacity = n(Math.max(0, ringOp), 3);
    E.editRing.style.transform = `translate3d(${n(cx - ringSize / 2)}px, ${n(cy - ringSize / 2)}px, 0) scale(${n(ringScale, 3)})`;

    // feature chips
    E.editChips.forEach((chip, k) => {
      const t0 = k < 2 ? 0.72 + k * 0.24 : b1 + 0.08;
      const p = out(seg(lt, t0, t0 + 0.42));
      const active = k < 2 ? lt < b1 - 0.04 : lt >= b1 - 0.04;
      const b = chip.querySelector('b');
      const span = chip.querySelector('span');
      chip.style.opacity = n(p * (active ? 1 : 0.62), 3);
      chip.style.borderColor = active ? 'rgba(231,255,63,.7)' : 'rgba(255,255,255,.13)';
      chip.style.background = active ? 'rgba(231,255,63,.09)' : 'rgba(16,18,23,.88)';
      chip.style.boxShadow = active ? '0 14px 34px rgba(0,0,0,.38)' : 'none';
      b.style.color = active ? '#E7FF3F' : '#F5F6F1';
      span.style.color = active ? '#D7DCE6' : '#8A919C';
      const baseX = IS_XHS ? 0 : (1 - p) * 36;
      const baseY = IS_XHS ? (1 - p) * 26 : 0;
      const actX = IS_XHS ? 0 : (active ? 10 : 0);
      const actY = IS_XHS ? (active ? -5 : 0) : 0;
      chip.style.transform = `translate3d(${n(baseX + actX)}px, ${n(baseY + actY)}px, 0) scale(${n(mix(0.97, 1, p) * (active ? 1.015 : 0.985), 4)})`;
    });

    // code card
    const cardIn = out5(seg(lt, b1 - 0.02, b1 + 0.5));
    E.editCode.style.opacity = n(out(seg(lt, b1 - 0.02, b1 + 0.22)), 3);
    E.editCode.style.transform = `translate3d(${n((1 - cardIn) * (IS_XHS ? 0 : 96))}px, ${n((1 - cardIn) * (IS_XHS ? 74 : 40))}px, 0) scale(${n(mix(0.93, 1, cardIn), 4)}) rotate(${n((1 - cardIn) * (IS_XHS ? 1.4 : 1.8))}deg)`;
    E.editCodeLines.forEach((line, i) => {
      const tl = b1 + 0.2 + i * 0.12;
      const p = out(seg(lt, tl, tl + 0.28));
      line.style.opacity = n(p, 3);
      line.style.transform = `translate3d(${n((1 - p) * 18)}px, 0, 0)`;
    });
    void L;
  }

  /* ============================================================
     03 · MOTION
     ============================================================ */
  function renderMotion(t, S) {
    const { L } = beatLocals(S);
    const lt = t - S.t0;

    // slot boundaries: 3 stat beats + F5 reveal aligned to caption beat 2
    const slots = [
      [0.16, 1.56],
      [1.58, 2.95],
      [2.97, 4.56],
      [4.6, L + 1],
    ];
    const labels = ['08 THEMES', '15 LAYOUTS', '26 ANIMATIONS', 'F5 PRESENT'];
    let curK = -1;
    for (let k = 0; k < slots.length; k++) {
      if (lt >= slots[k][0] && lt < slots[k][1]) curK = k;
    }
    if (lt >= slots[3][0]) curK = 3;

    // kicker
    const kp = out(seg(lt, 0.03, 0.45));
    E.motionKicker.style.opacity = n(kp, 3);
    E.motionKicker.style.transform = `translate3d(0, ${n((1 - kp) * 14)}px, 0)`;

    // stat items
    E.motionStatItems.forEach((item, k) => {
      const [s0, s1] = slots[k];
      const pin = out(seg(lt, s0, s0 + 0.34));
      const pout = k === 3 ? 1 : 1 - out(seg(lt, s1 - 0.12, s1 + 0.16));
      const op = Math.max(0, Math.min(pin, pout));
      item.style.opacity = n(op, 3);
      item.style.transform = `translate3d(${n((1 - pin) * 48 - (1 - pout) * 22)}px, 0, 0)`;
    });

    // window wrapper
    const wp = out5(seg(lt, 0.22, 0.94));
    const push = seg(lt, 0.94, L);
    E.motionWrap.style.opacity = n(out(seg(lt, 0.22, 0.56)), 3);
    E.motionWrap.style.transformOrigin = 'center 55%';
    E.motionWrap.style.transform = `translate3d(0, ${n((1 - wp) * 102)}px, 0) scale(${n(mix(0.95, 1, wp) + push * 0.015, 4)})`;

    // screenshot shots
    E.motionShots.forEach((shot, k) => {
      const [s0, s1] = slots[k];
      const pin = out(seg(lt, s0 + 0.04, s0 + 0.44));
      const pout = k === 3 ? 1 : 1 - out(seg(lt, s1 - 0.04, s1 + 0.22));
      const op = Math.max(0, Math.min(pin, pout));
      shot.style.opacity = n(op, 3);
      let sc = mix(1.05, 1, pin);
      let tx = 0;
      let ty = 0;
      if (k === 2) {
        // dive into the animation inspector on the right side of the editor
        sc = 1.35;
        tx = -13;
        ty = 2;
      } else if (k === 3) {
        // slow push-in on the fullscreen presentation
        sc = mix(1.07, 1.025, seg(lt, s0, L));
      }
      shot.style.transform = `scale(${n(sc, 4)}) translate(${n(tx)}%, ${n(ty)}%)`;
    });

    // pill label
    const pillIdx = curK < 0 ? 0 : curK;
    if (motionPillCache !== labels[pillIdx]) {
      motionPillCache = labels[pillIdx];
      E.motionPill.textContent = labels[pillIdx];
    }

    // chips
    E.motionChips.forEach((chip, k) => {
      const t0 = 0.52 + k * 0.1;
      const p = out(seg(lt, t0, t0 + 0.42));
      const active = curK === k;
      const b = chip.querySelector('b');
      const span = chip.querySelector('span');
      chip.style.opacity = n(p * (active ? 1 : 0.6), 3);
      chip.style.borderColor = active ? 'rgba(231,255,63,.7)' : 'rgba(255,255,255,.13)';
      chip.style.background = active ? 'rgba(231,255,63,.09)' : 'rgba(16,18,23,.88)';
      chip.style.boxShadow = active ? '0 14px 34px rgba(0,0,0,.38)' : 'none';
      b.style.color = active ? '#E7FF3F' : '#F5F6F1';
      span.style.color = active ? '#D7DCE6' : '#8A919C';
      const baseX = IS_XHS ? 0 : (1 - p) * 34;
      const baseY = IS_XHS ? (1 - p) * 24 : 0;
      const actX = IS_XHS ? 0 : (active ? 10 : 0);
      const actY = IS_XHS ? (active ? -5 : 0) : 0;
      chip.style.transform = `translate3d(${n(baseX + actX)}px, ${n(baseY + actY)}px, 0) scale(${n(mix(0.97, 1, p) * (active ? 1.02 : 0.985), 4)})`;
    });

    // F5 key
    const f5Start = slots[3][0] + 0.02;
    const f5p = seg(lt, f5Start, f5Start + 0.4);
    const fp = clamp(outBack(f5p, 2.1), 0, 1.16);
    const press = Math.max(0, 1 - Math.abs(lt - (f5Start + 0.58)) / 0.1);
    E.f5Key.style.opacity = n(out(seg(lt, f5Start, f5Start + 0.18)), 3);
    E.f5Key.style.transform = `translate3d(0, ${n((1 - clamp(fp, 0, 1)) * 36 + press * 6)}px, 0) scale(${n(mix(0.35, 1, fp) - press * 0.045, 3)}) rotate(${n(-4 * (1 - clamp(fp, 0, 1)))}deg)`;

    // badge
    const bp = out5(seg(lt, f5Start + 0.32, f5Start + 0.72));
    E.motionBadge.style.opacity = n(out(seg(lt, f5Start + 0.32, f5Start + 0.52)), 3);
    E.motionBadge.style.transform = `translate3d(0, ${n((1 - bp) * 20)}px, 0) scale(${n(mix(0.92, 1, bp), 3)})`;
  }

  /* ============================================================
     04 · AI
     ============================================================ */
  function renderAI(t, S) {
    const { B, L } = beatLocals(S);
    const lt = t - S.t0;
    const beatIdx = lt < B[1] ? 0 : lt < B[2] ? 1 : 2;

    // head
    const kp = out(seg(lt, 0.03, 0.45));
    E.aiKicker.style.opacity = n(kp, 3);
    E.aiKicker.style.transform = `translate3d(0, ${n((1 - kp) * 14)}px, 0)`;
    const hp = out5(seg(lt, 0.06, 0.56));
    E.aiH.style.opacity = n(out(seg(lt, 0.06, 0.3)), 3);
    E.aiH.style.transform = `translate3d(0, ${n((1 - hp) * 34)}px, 0)`;

    // window
    const wp = out5(seg(lt, 0.28, 0.98));
    const push = seg(lt, 0.98, L);
    E.aiWrap.style.opacity = n(out(seg(lt, 0.28, 0.62)), 3);
    E.aiWrap.style.transformOrigin = 'center 55%';
    E.aiWrap.style.transform = `translate3d(0, ${n((1 - wp) * 102)}px, 0) scale(${n(mix(0.95, 1, wp) + push * 0.018, 4)})`;

    // focus box on AI panel
    const themes = [
      { color: '#E7FF3F', glow: 'rgba(231,255,63,.35)', ring: 'rgba(231,255,63,.12)', label: 'AI 正在操作页面' },
      { color: '#B69CFF', glow: 'rgba(182,156,255,.42)', ring: 'rgba(182,156,255,.14)', label: '项目记忆 · 可回滚' },
      { color: '#FF6B4A', glow: 'rgba(255,107,74,.4)', ring: 'rgba(255,107,74,.14)', label: '离线模板引擎 · 0 Key' },
    ];
    const th = themes[beatIdx];
    const fAnchor = beatIdx === 0 ? 0.86 : B[beatIdx] - 0.08;
    const fp = out(seg(lt, fAnchor, fAnchor + 0.34));
    const fPulse = 0.86 + 0.14 * Math.sin((lt - fAnchor) * 5.4);
    E.aiFocus.style.opacity = n(fp * fPulse, 3);
    E.aiFocus.style.borderColor = th.color;
    E.aiFocus.style.boxShadow = `0 0 0 4px ${th.ring}, 0 0 38px ${th.glow}`;
    E.aiFocus.style.transform = `scale(${n(mix(0.94, 1, out(fp)), 4)})`;
    E.aiFocusEm.style.background = th.color;
    E.aiFocusEm.style.boxShadow = `0 6px 16px ${th.glow}`;
    if (aiLabelCache !== th.label) {
      aiLabelCache = th.label;
      E.aiFocusEm.textContent = th.label;
    }

    // tool-call chips (beat 1)
    E.aiCalls.forEach((chip, i) => {
      const tin = 1.02 + i * 0.44;
      const pin = out(seg(lt, tin, tin + 0.3));
      const pout = 1 - seg(lt, B[1] - 0.14, B[1] + 0.12);
      chip.style.opacity = n(Math.max(0, Math.min(pin, pout)), 3);
      chip.style.transform = `translate3d(${n((1 - pin) * -20)}px, 0, 0) scale(${n(mix(0.84, 1, pin), 3)})`;
    });

    // offline bubble (beat 3)
    const op = seg(lt, B[2] + 0.12, B[2] + 0.56);
    const opb = clamp(outBack(op, 2.0), 0, 1.12);
    E.aiOffline.style.opacity = n(out(seg(lt, B[2] + 0.12, B[2] + 0.32)), 3);
    E.aiOffline.style.transform = `translate3d(0, ${n((1 - clamp(opb, 0, 1)) * 28)}px, 0) scale(${n(mix(0.68, 1, opb), 3)}) rotate(${n((1 - clamp(opb, 0, 1)) * -3)}deg)`;

    // feature cards
    const beatStarts = [0.32, B[1], B[2]];
    E.aiCards.forEach((card, k) => {
      const enterT = 0.44 + k * 0.13;
      const p = out(seg(lt, enterT, enterT + 0.46));
      const active = beatIdx === k && lt >= beatStarts[k] - 0.05;
      const pulse = active ? Math.max(0, 1 - (lt - beatStarts[k] + 0.05) / 0.38) : 0;
      const h4 = card.querySelector('h4');
      const para = card.querySelector('p');
      card.style.opacity = n(p, 3);
      card.style.borderColor = active ? 'rgba(231,255,63,.68)' : 'rgba(255,255,255,.12)';
      card.style.background = active ? 'rgba(231,255,63,.085)' : 'rgba(15,17,22,.9)';
      card.style.boxShadow = active
        ? '0 20px 46px rgba(0,0,0,.45), 0 0 0 1px rgba(231,255,63,.16), 0 0 34px rgba(231,255,63,.10)'
        : 'none';
      h4.style.color = active ? '#E7FF3F' : '#F5F6F1';
      para.style.color = active ? '#D5DBE5' : '#8A919C';
      const enterX = IS_XHS ? 0 : (1 - p) * 40;
      const enterY = IS_XHS ? (1 - p) * 28 : 0;
      const actX = IS_XHS ? 0 : (active ? 10 : 0);
      const actY = IS_XHS ? (active ? -6 : 0) : 0;
      const sc = 1 + (active ? 0.018 : 0) + pulse * 0.018;
      card.style.transform = `translate3d(${n(enterX + actX)}px, ${n(enterY + actY)}px, 0) scale(${n(sc, 4)})`;
    });
  }

  /* ============================================================
     05 · HTML IMPORT
     ============================================================ */
  function renderImport(t, S) {
    const { B, L } = beatLocals(S);
    const lt = t - S.t0;
    const b1 = B[1];

    // head
    const kp = out(seg(lt, 0.03, 0.45));
    E.importKicker.style.opacity = n(kp, 3);
    E.importKicker.style.transform = `translate3d(0, ${n((1 - kp) * 14)}px, 0)`;
    const hp = out5(seg(lt, 0.06, 0.56));
    E.importH.style.opacity = n(out(seg(lt, 0.06, 0.3)), 3);
    E.importH.style.transform = `translate3d(0, ${n((1 - hp) * 34)}px, 0)`;

    // dropped HTML file chip
    const fin = seg(lt, 0.24, 0.82);
    const fp = clamp(outBack(fin, 1.6), 0, 1.1);
    const fout = inOut(seg(lt, b1 - 0.2, b1 + 0.16));
    E.importFile.style.opacity = n(out(seg(lt, 0.24, 0.46)) * (1 - fout), 3);
    E.importFile.style.transform = `translate3d(${n((1 - clamp(fp, 0, 1)) * 76)}px, ${n((1 - clamp(fp, 0, 1)) * -118 - fout * 34)}px, 0) rotate(${n((1 - out(fin)) * 9)}deg) scale(${n(mix(0.8, 1, fp) * (1 - fout * 0.2), 3)})`;

    // before: import modal preview
    const ain = out5(seg(lt, 0.4, 1.08));
    const aout = inOut(seg(lt, b1 - 0.1, b1 + 0.32));
    E.importA.style.opacity = n(Math.min(out(seg(lt, 0.4, 0.72)), 1 - aout), 3);
    E.importA.style.transform = `translate3d(${n(-aout * 64)}px, ${n((1 - ain) * 102)}px, 0) scale(${n(mix(0.95, 1, ain) * (1 - aout * 0.035), 4)}) rotate(${n(-aout * 1.2)}deg)`;

    // after: split pages, editable in editor
    const bin = out5(seg(lt, b1 + 0.04, b1 + 0.74));
    const bPush = seg(lt, b1 + 0.74, L);
    E.importB.style.opacity = n(out(seg(lt, b1 + 0.04, b1 + 0.36)), 3);
    E.importB.style.transformOrigin = 'center 55%';
    E.importB.style.transform = `translate3d(${n((1 - bin) * 92)}px, 0, 0) scale(${n(mix(0.955, 1, bin) + bPush * 0.02, 4)})`;

    // focus frame around the editable slide canvas
    const fin2 = out(seg(lt, b1 + 0.72, b1 + 1.1));
    const fpulse = 0.76 + 0.24 * Math.sin((lt - b1) * 4.8);
    E.importFocus.style.opacity = n(fin2 * fpulse, 3);
    E.importFocus.style.transform = `scale(${n(mix(0.975, 1, fin2), 4)})`;

    // live badge
    const lin = clamp(outBack(seg(lt, b1 + 0.92, b1 + 1.32), 1.7), 0, 1.1);
    E.importLive.style.opacity = n(out(seg(lt, b1 + 0.92, b1 + 1.1)), 3);
    E.importLive.style.transform = `translate3d(0, ${n((1 - clamp(lin, 0, 1)) * 16)}px, 0) scale(${n(mix(0.8, 1, lin), 3)})`;

    // split page cards
    E.impPages.forEach((el, k) => {
      const t0 = b1 + 0.2 + k * 0.15;
      const p = clamp(outBack(seg(lt, t0, t0 + 0.44), 1.8), 0, 1.1);
      const pc = clamp(p, 0, 1);
      const flash = 1 - seg(lt, t0 + 0.22, t0 + 0.95);
      el.style.opacity = n(out(seg(lt, t0, t0 + 0.22)), 3);
      el.style.borderColor = `rgba(231,255,63,${n(0.3 + flash * 0.45, 3)})`;
      el.style.background = `rgba(231,255,63,${n(0.045 + flash * 0.075, 3)})`;
      el.style.boxShadow = flash > 0.05 ? `0 0 28px rgba(231,255,63,${n(flash * 0.22, 3)})` : 'none';
      const ex = IS_XHS ? 0 : (1 - pc) * 36;
      const ey = IS_XHS ? (1 - pc) * 26 : 0;
      el.style.transform = `translate3d(${n(ex)}px, ${n(ey)}px, 0) scale(${n(mix(0.86, 1, p), 3)})`;
    });

    // capability tags
    E.impTags.forEach((el, i) => {
      const t0 = b1 + 0.72 + i * 0.1;
      const p = out(seg(lt, t0, t0 + 0.34));
      el.style.opacity = n(p, 3);
      el.style.transform = `translate3d(0, ${n((1 - p) * 12)}px, 0)`;
    });
  }

  /* ============================================================
     06 · OUTRO
     ============================================================ */
  function renderOutro(t, S) {
    const { B, L } = beatLocals(S);
    const lt = t - S.t0;
    const b1 = B[1]; // GitHub CTA
    const b2 = B[2]; // slogan

    // ===== Phase A: export + offline =====
    const kp = out(seg(lt, 0.03, 0.45));
    E.outroHeadKicker.style.opacity = n(kp, 3);
    E.outroHeadKicker.style.transform = `translate3d(0, ${n((1 - kp) * 14)}px, 0)`;
    const hp = out5(seg(lt, 0.06, 0.56));
    E.outroH.style.opacity = n(out(seg(lt, 0.06, 0.3)), 3);
    E.outroH.style.transform = `translate3d(0, ${n((1 - hp) * 34)}px, 0)`;

    // window A: export dialog
    const wAin = out5(seg(lt, 0.4, 1.06));
    const cross = inOut(seg(lt, 2.2, 2.8));
    E.outroWinA.style.opacity = n(Math.min(out(seg(lt, 0.4, 0.72)), 1 - cross), 3);
    E.outroWinA.style.transform = `translate3d(0, ${n((1 - wAin) * 102)}px, 0) scale(${n(mix(0.95, 1, wAin) * (1 - cross * 0.03), 4)}) rotate(${n(-cross * 1.2)}deg)`;

    // window B: offline presentation
    const wBin = out5(seg(lt, 2.22, 2.86));
    const wBpush = seg(lt, 2.86, 4.2);
    E.outroWinB.style.opacity = n(out(seg(lt, 2.34, 2.74)), 3);
    E.outroWinB.style.transformOrigin = 'center 55%';
    E.outroWinB.style.transform = `translate3d(0, ${n((1 - wBin) * 74)}px, 0) scale(${n(mix(0.95, 1, wBin) + wBpush * 0.018, 4)})`;

    // offline bubble
    const offp = clamp(outBack(seg(lt, 2.74, 3.16), 1.9), 0, 1.12);
    E.outroOffline.style.opacity = n(out(seg(lt, 2.74, 2.94)), 3);
    E.outroOffline.style.transform = `translate3d(0, ${n((1 - clamp(offp, 0, 1)) * 24)}px, 0) scale(${n(mix(0.7, 1, offp), 3)}) rotate(${n((1 - clamp(offp, 0, 1)) * -2)}deg)`;

    // badges
    E.outroBadges.forEach((el, i) => {
      const t0 = 0.94 + i * 0.16;
      const p = out(seg(lt, t0, t0 + 0.42));
      el.style.opacity = n(p, 3);
      const x = IS_XHS ? 0 : (1 - p) * 36;
      const y = IS_XHS ? (1 - p) * 22 : 0;
      el.style.transform = `translate3d(${n(x)}px, ${n(y)}px, 0)`;
    });

    // export phase exits as GitHub beat begins
    const expOut = inOut(seg(lt, b1 - 0.06, b1 + 0.3));
    E.outroExport.style.opacity = n(1 - expOut, 3);
    E.outroExport.style.transform = `translate3d(0, ${n(-expOut * 48)}px, 0) scale(${n(1 - expOut * 0.035, 4)})`;
    if (expOut > 0.999 && exportHidden !== true) {
      exportHidden = true;
      E.outroExport.style.visibility = 'hidden';
    } else if (expOut <= 0.999 && exportHidden !== false) {
      exportHidden = false;
      E.outroExport.style.visibility = 'visible';
    }

    // ===== Phase B: open source end card =====
    const endShow = lt >= b1 - 0.02;
    if (endShow && endHidden !== false) {
      endHidden = false;
      E.outroEnd.style.display = 'block';
    } else if (!endShow && endHidden !== true) {
      endHidden = true;
      E.outroEnd.style.display = 'none';
    }
    if (!endShow) return;

    const endIn = out(seg(lt, b1, b1 + 0.28));
    E.outroEnd.style.opacity = n(endIn, 3);

    // ghost word drift
    const ghostIn = out(seg(lt, b1, b1 + 1.15));
    E.endGhost.style.opacity = n(ghostIn, 3);
    E.endGhost.style.transform = `translate3d(${n(mix(86, 0, ghostIn) - Math.max(0, lt - b1 - 1.15) * 2.2)}px, 0, 0)`;

    // brand head
    const headIn = out5(seg(lt, b1 + 0.06, b1 + 0.54));
    E.endHead.style.opacity = n(out(seg(lt, b1 + 0.06, b1 + 0.28)), 3);
    E.endHead.style.transform = `translate3d(0, ${n((1 - headIn) * 28)}px, 0)`;

    // "open source on github" block (beat 2)
    const openIn = out5(seg(lt, b1 + 0.32, b1 + 0.86));
    const openOut = inOut(seg(lt, b2 - 0.18, b2 + 0.04));
    const openVis = lt >= b1 + 0.28 && openOut < 0.999;
    E.endOpen.style.visibility = openVis ? 'visible' : 'hidden';
    E.endOpen.style.opacity = n(out(seg(lt, b1 + 0.32, b1 + 0.58)) * (1 - openOut), 3);
    E.endOpen.style.transform = `translate3d(${n(openOut * 46)}px, ${n((1 - openIn) * 56)}px, 0) scale(${n(mix(0.95, 1, openIn) - openOut * 0.02, 4)})`;

    // repo card + QR
    const repoIn = out5(seg(lt, b1 + 0.42, b1 + 1.02));
    const repoFloat = Math.sin(Math.max(0, lt - (b1 + 1.02)) * 0.9) * 2.2;
    E.endRepo.style.opacity = n(out(seg(lt, b1 + 0.42, b1 + 0.68)), 3);
    E.endRepo.style.transform = `translate3d(0, ${n((1 - repoIn) * 72 + repoFloat)}px, 0) scale(${n(mix(0.94, 1, repoIn), 4)})`;
    const qrPulse = 0.5 + 0.5 * Math.sin(Math.max(0, lt - (b1 + 0.7)) * 3.1);
    E.endQr.style.boxShadow = `0 0 0 ${n(3 + qrPulse * 2.5)}px rgba(231,255,63,${n(0.36 + qrPulse * 0.22, 3)})`;

    // tags
    E.endTags.forEach((el, i) => {
      const t0 = b1 + 0.78 + i * 0.07;
      const p = out(seg(lt, t0, t0 + 0.36));
      el.style.opacity = n(p, 3);
      el.style.transform = `translate3d(0, ${n((1 - p) * 16)}px, 0)`;
    });

    // footer meta
    E.endFoot.style.opacity = n(out(seg(lt, b1 + 0.95, b1 + 1.35)), 3);

    // slogan reveal (beat 3: "把每一页，做成作品")
    const s1p = out5(seg(lt, b2 + 0.02, b2 + 0.56));
    const s1op = out(seg(lt, b2 + 0.02, b2 + 0.28));
    const s2p = out5(seg(lt, b2 + 0.4, b2 + 0.98));
    const s2op = out(seg(lt, b2 + 0.4, b2 + 0.66));
    const s1Vis = lt >= b2;
    E.endS1.style.visibility = s1Vis ? 'visible' : 'hidden';
    E.endS2.style.visibility = lt >= b2 + 0.38 ? 'visible' : 'hidden';
    E.endS1.style.opacity = n(s1op, 3);
    E.endS1.style.transformOrigin = 'left bottom';
    E.endS1.style.transform = `translate3d(0, ${n((1 - s1p) * 78)}px, 0) scale(${n(mix(0.94, 1, s1p), 4)})`;
    E.endS2.style.opacity = n(s2op, 3);
    E.endS2.style.transformOrigin = 'left bottom';
    E.endS2.style.transform = `translate3d(0, ${n((1 - s2p) * 88)}px, 0) scale(${n(mix(0.94, 1, s2p), 4)})`;
    void L;
  }

  /* ============================================================
     global overlay: captions, progress, flash, background
     ============================================================ */
  function renderCaptions(t, sc) {
    const beats = sc.beats;
    let idx = -1;
    if (t < beats[0].t0) idx = 0;
    else {
      for (let i = 0; i < beats.length; i++) {
        if (t >= beats[i].t0 && t < beats[i].t1) {
          idx = i;
          break;
        }
      }
    }
    // after last beat ends -> tail, hide caption
    if (idx === -1) {
      E.captions.style.opacity = '0';
      E.captions.style.transform = 'translate3d(0, 10px, 0)';
      return;
    }
    const beat = beats[idx];
    const isFirst = idx === 0;
    const isLast = idx === beats.length - 1;
    const inStart = isFirst ? sc.t0 : beat.t0 - 0.1;
    const aIn = out(seg(t, inStart, inStart + 0.26));
    let aOut = 1;
    if (isLast) aOut = 1 - seg(t, beat.t1 - 0.02, beat.t1 + 0.16);
    else aOut = 1 - seg(t, beat.t1 - 0.06, beat.t1);
    const alpha = Math.max(0, Math.min(aIn, aOut));
    E.captions.style.opacity = n(alpha, 3);
    E.captions.style.transform = `translate3d(0, ${n((1 - aIn) * 14)}px, 0)`;

    const key = sc.id + ':' + idx;
    if (key !== captionKey) {
      captionKey = key;
      const arr = CAPTION_HTML[sc.id];
      E.capText.innerHTML = arr && arr[idx] ? arr[idx] : beat.text;
    }
  }

  function renderFlash(t) {
    let b = null;
    for (const x of BOUNDARIES) {
      if (t >= x - 0.17 && t <= x + 0.2) {
        b = x;
        break;
      }
    }
    if (b === null) {
      E.flashMain.style.opacity = '0';
      E.flashEdge.style.opacity = '0';
      return;
    }
    if (t < b) {
      const p = inOut(seg(t, b - 0.17, b));
      E.flashMain.style.transformOrigin = 'left center';
      E.flashMain.style.transform = `scaleX(${n(p, 4)})`;
      E.flashMain.style.opacity = p > 0.002 ? '1' : '0';
      E.flashEdge.style.opacity = p > 0.06 ? '1' : '0';
      E.flashEdge.style.transform = `translate3d(${n(p * STAGE_W - 14, 1)}px, 0, 0) skewX(-16deg)`;
    } else {
      const p = inOut(seg(t, b, b + 0.2));
      E.flashMain.style.transformOrigin = 'right center';
      E.flashMain.style.transform = `scaleX(${n(1 - p, 4)})`;
      E.flashMain.style.opacity = '1';
      E.flashEdge.style.opacity = '0';
    }
  }

  // ---------- main renderer ----------
  function renderFrame(tRaw) {
    const t = clamp(Number(tRaw) || 0, 0, TL.total - 0.0005);

    // active scene
    let idx = SCENES.length - 1;
    for (let i = 0; i < SCENES.length; i++) {
      if (t < SCENES[i].t1) {
        idx = i;
        break;
      }
    }
    const sc = SCENES[idx];
    if (curSceneIdx !== idx) {
      if (curSceneIdx >= 0) {
        const prev = SCENES[curSceneIdx];
        SCENE_EL[prev.id].style.display = 'none';
      }
      SCENE_EL[sc.id].style.display = 'block';
      curSceneIdx = idx;
      E.sceneCount.textContent = `${String(idx + 1).padStart(2, '0')} / ${String(SCENES.length).padStart(2, '0')}`;
      E.orbA.style.background = ORB_COLORS[sc.id] || '#C8EE1F';
    }

    // progress
    E.progress.style.width = `${n((t / TL.total) * 100, 3)}%`;

    // ambient background
    E.bgGrid.style.transform = `translate3d(${n((t * 3.2) % GRID, 2)}px, ${n((t * 2.1) % GRID, 2)}px, 0)`;
    E.orbA.style.transform = `translate3d(${n(Math.sin(t * 0.22) * 54, 1)}px, ${n(Math.cos(t * 0.17) * 44, 1)}px, 0) scale(${n(1 + 0.07 * Math.sin(t * 0.31), 3)})`;
    E.orbB.style.transform = `translate3d(${n(Math.sin(t * 0.19 + 1.2) * 46, 1)}px, ${n(Math.cos(t * 0.23 + 0.6) * 50, 1)}px, 0) scale(${n(1 + 0.08 * Math.cos(t * 0.27), 3)})`;

    // flash wipe at scene cuts
    renderFlash(t);

    // scene content
    switch (sc.id) {
      case 'hook': renderHook(t, SCENE.hook); break;
      case 'intro': renderIntro(t, SCENE.intro); break;
      case 'edit': renderEdit(t, SCENE.edit); break;
      case 'motion': renderMotion(t, SCENE.motion); break;
      case 'ai': renderAI(t, SCENE.ai); break;
      case 'import': renderImport(t, SCENE.import); break;
      case 'outro': renderOutro(t, SCENE.outro); break;
      default: break;
    }

    // captions
    renderCaptions(t, sc);

    return true;
  }

  window.renderFrame = renderFrame;
  window.__film = { timeline: TL, format: FMT, width: STAGE_W, height: STAGE_H, total: TL.total, fps: TL.fps };
  window.__filmReady = (async () => {
    if (document.fonts && document.fonts.ready) {
      try { await document.fonts.ready; } catch (_) { /* noop */ }
    }
    const imgs = Array.from(document.images);
    await Promise.all(imgs.map((img) => {
      if (img.complete && img.naturalWidth > 0) return img.decode ? img.decode().catch(() => {}) : Promise.resolve();
      return new Promise((resolve) => {
        img.addEventListener('load', () => resolve(), { once: true });
        img.addEventListener('error', () => resolve(), { once: true });
      });
    }));
    return true;
  })();

  // initial render: deterministic if ?t= is given, otherwise realtime preview
  renderFrame(0);
  if (params.has('t')) {
    renderFrame(parseFloat(params.get('t')) || 0);
  } else if (params.get('play') !== '0') {
    // manual preview loop (capture mode passes ?t= per frame and never runs this)
    let start = null;
    const loop = (now) => {
      if (start === null) start = now;
      const t = ((now - start) / 1000) % TL.total;
      renderFrame(t);
      requestAnimationFrame(loop);
    };
    window.__filmReady.then(() => requestAnimationFrame(loop));
  }
})();