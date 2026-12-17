// 独立 HTML 导出所用运行时：零依赖、内联注入，负责舞台缩放、翻页、动画、转场、总览、备注、激光笔与计时。
export const EXPORT_RUNTIME_CSS = `
*{box-sizing:border-box}
html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#060709;color:#fff;font-family:"PingFang SC","Microsoft YaHei","Noto Sans SC",system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased;user-select:none}
#view{position:fixed;inset:0;overflow:hidden;background:radial-gradient(1200px 800px at 50% 40%,#171a20 0%,#07080a 70%)}
#fit{position:absolute;left:0;top:0;width:1280px;height:720px;transform-origin:top left;perspective:2200px}
.ph-slide-host{position:absolute;left:0;top:0;width:1280px;height:720px;overflow:hidden;background:#000;box-shadow:0 30px 90px rgba(0,0,0,.55);will-change:transform,opacity,clip-path}
#click-catcher{position:absolute;inset:0;z-index:3;cursor:default}
#progress{position:fixed;left:0;right:0;bottom:0;height:3px;background:rgba(255,255,255,.08);z-index:40}
#progress i{display:block;height:100%;width:0;background:#E7FF3F;transition:width .35s cubic-bezier(.22,.8,.24,1)}
#hud{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:50;display:flex;align-items:center;gap:6px;padding:7px 10px;border-radius:999px;background:rgba(14,16,20,.82);border:1px solid rgba(255,255,255,.1);backdrop-filter:blur(14px);box-shadow:0 10px 34px rgba(0,0,0,.45);transition:opacity .3s ease;opacity:.95}
#hud.idle{opacity:.18}
#hud:hover{opacity:1}
#hud button{appearance:none;border:0;background:transparent;color:#e9ebef;width:32px;height:32px;border-radius:50%;display:grid;place-items:center;cursor:pointer;padding:0}
#hud button:hover{background:rgba(255,255,255,.12);color:#E7FF3F}
#hud button svg{width:16px;height:16px;display:block}
#hud .sep{width:1px;height:18px;background:rgba(255,255,255,.12);margin:0 3px}
#hud .pageno{font:600 12px/1 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:.04em;color:#fff;padding:0 7px;white-space:nowrap}
#hud .pageno b{color:#E7FF3F}
#hud .timer{font:500 12px/1 ui-monospace,SFMono-Regular,Consolas,monospace;color:#aab1bd;padding:0 7px;min-width:44px;text-align:center}
#notes{position:fixed;left:50%;bottom:74px;transform:translateX(-50%) translateY(14px);width:min(860px,calc(100vw - 48px));max-height:34vh;overflow:auto;z-index:48;background:rgba(12,14,18,.92);border:1px solid rgba(255,255,255,.12);border-radius:14px;padding:16px 20px;backdrop-filter:blur(14px);opacity:0;pointer-events:none;transition:opacity .22s ease,transform .22s ease;user-select:text}
#notes.on{opacity:1;pointer-events:auto;transform:translateX(-50%) translateY(0)}
#notes h4{margin:0 0 6px;font:600 11px/1.4 ui-monospace,Consolas,monospace;letter-spacing:.14em;text-transform:uppercase;color:#E7FF3F}
#notes p{margin:0;font-size:14px;line-height:1.75;color:#dfe3ea;white-space:pre-wrap}
#overview{position:fixed;inset:0;z-index:80;background:rgba(7,8,10,.96);backdrop-filter:blur(10px);overflow:auto;padding:64px 40px 90px;display:none}
#overview.on{display:block}
#overview h3{position:sticky;top:0;margin:0 -40px 22px;padding:0 40px 16px;font:600 13px/1.2 ui-monospace,Consolas,monospace;letter-spacing:.16em;text-transform:uppercase;color:#8b93a1;background:linear-gradient(rgba(7,8,10,.98),rgba(7,8,10,.88) 70%,transparent);z-index:2}
#overview h3 b{color:#E7FF3F}
#ov-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:20px}
.ov-item{appearance:none;border:1px solid rgba(255,255,255,.09);border-radius:10px;padding:0;background:#111319;cursor:pointer;overflow:hidden;text-align:left;color:#cfd5df;transition:border-color .15s ease,transform .15s ease}
.ov-item:hover{border-color:rgba(231,255,63,.55);transform:translateY(-2px)}
.ov-item.active{border-color:#E7FF3F;box-shadow:0 0 0 1px #E7FF3F}
.ov-wrap{position:relative;width:100%;aspect-ratio:16/9;overflow:hidden;background:#000}
.ov-wrap .ph-slide-host{transform-origin:top left;pointer-events:none;box-shadow:none}
.ov-cap{display:flex;align-items:center;gap:8px;padding:9px 11px;font-size:12px;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ov-cap i{font:600 10px/1 ui-monospace,Consolas,monospace;color:#111;background:#E7FF3F;padding:3px 4px;border-radius:3px;font-style:normal;flex:none}
#laser{position:fixed;left:0;top:0;width:26px;height:26px;margin:-13px 0 0 -13px;z-index:120;pointer-events:none;opacity:0;transition:opacity .15s ease;will-change:transform}
#laser.on{opacity:1}
#laser::before{content:"";position:absolute;inset:7px;border-radius:50%;background:#ff3b30;box-shadow:0 0 10px 4px rgba(255,59,48,.85),0 0 34px 12px rgba(255,59,48,.45);}
#laser::after{content:"";position:absolute;inset:0;border-radius:50%;border:1px solid rgba(255,80,70,.55);animation:lpulse 1.4s ease-out infinite}
@keyframes lpulse{0%{transform:scale(.6);opacity:.9}100%{transform:scale(1.8);opacity:0}}
#blackout{position:fixed;inset:0;z-index:200;background:#000;display:none;cursor:pointer}
#blackout.on{display:block}
#blackout span{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);font:500 11px/1 ui-monospace,Consolas,monospace;letter-spacing:.14em;color:#3a3e46}
#help{position:fixed;inset:0;z-index:220;background:rgba(6,7,9,.86);backdrop-filter:blur(12px);display:none;align-items:center;justify-content:center;padding:24px}
#help.on{display:flex}
#help-card{width:min(680px,100%);background:#101216;border:1px solid rgba(255,255,255,.1);border-radius:18px;padding:26px 28px;box-shadow:0 30px 90px rgba(0,0,0,.6)}
#help-card h3{margin:0 0 4px;font-size:20px;letter-spacing:-.01em;color:#fff}
#help-card p.sub{margin:0 0 18px;color:#8b93a1;font-size:12.5px}
#help-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px 22px}
.help-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:7px 0;border-bottom:1px dashed rgba(255,255,255,.07);font-size:13px;color:#c9cfda}
.help-row kbd{font:600 11px/1 ui-monospace,Consolas,monospace;color:#E7FF3F;background:rgba(231,255,63,.08);border:1px solid rgba(231,255,63,.25);border-radius:5px;padding:5px 7px;white-space:nowrap}
#help-card .tip{margin:16px 0 0;font-size:12px;color:#78808d;line-height:1.6}
#boot{position:fixed;inset:0;z-index:300;background:#060709;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:14px;transition:opacity .4s ease}
#boot.off{opacity:0;pointer-events:none}
#boot .dot{width:10px;height:10px;border-radius:50%;background:#E7FF3F;box-shadow:0 0 24px #E7FF3F}
#boot span{font:600 11px/1 ui-monospace,Consolas,monospace;letter-spacing:.22em;color:#6d7583;text-transform:uppercase}
@media (max-width:640px){#hud{bottom:10px;padding:5px 7px}#hud .timer{display:none}#notes{bottom:60px}}
`;

export const EXPORT_RUNTIME_JS = String.raw`
(function () {
  'use strict';
  var DATA = JSON.parse(document.getElementById('phtml-data').textContent);
  var slides = DATA.slides || [];
  var total = slides.length;
  if (!total) return;
  var SHADOW_CSS = ':host{display:block;width:1280px;height:720px;overflow:hidden}.phtml-stage{width:1280px;height:720px;position:relative;overflow:hidden}';

  var $ = function (id) { return document.getElementById(id); };
  var view = $('view'), fit = $('fit'), progress = $('progress').firstElementChild;
  var pageNo = null, timerEl = null, hud = $('hud'), notesEl = $('notes'), notesBody = $('notes-body');
  var overview = $('overview'), ovGrid = $('ov-grid'), laser = $('laser'), blackout = $('blackout'), help = $('help');
  var cur = 0, animator = null, currentHost = null, currentWrap = null, oldHost = null, oldAnims = [];
  var stepIndex = 0, transitionToken = 0;
  var started = false, timerStart = 0, timerTick = 0, idleTimer = 0;
  var overviewBuilt = false, ovItems = [];
  var laserOn = false, blackOn = false, helpOn = false, overviewOn = false, notesOn = false;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function mountSlide(slide, opts) {
    opts = opts || {};
    var host = document.createElement('div');
    host.className = 'ph-slide-host';
    var sh = host.attachShadow({ mode: 'open' });
    var style = document.createElement('style');
    var useRaw = Boolean(slide.raw && DATA.rawThemeCss);
    style.textContent = (useRaw ? DATA.rawThemeCss : DATA.themeCss) + '\n' + SHADOW_CSS;
    sh.appendChild(style);
    var stage = document.createElement('div');
    stage.className = 'phtml-stage';
    stage.setAttribute('data-theme', useRaw ? 'raw' : (DATA.themeId || ''));
    stage.setAttribute('data-density', useRaw ? 'normal' : (DATA.density || 'normal'));
    stage.innerHTML = slide.html || '';
    sh.appendChild(stage);
    var anim = null;
    if (!opts.noAnim && (slide.animations || []).length) {
      try {
        anim = new SlideAnimator(stage, slide.animations, { accent: DATA.accent || '#E7FF3F' });
        if (opts.armed) anim.begin(); else anim.reset();
      } catch (e) { anim = null; }
    }
    return { host: host, stage: stage, animator: anim };
  }

  function fitStage() {
    var vw = window.innerWidth, vh = window.innerHeight;
    var s = Math.min(vw / 1280, vh / 720);
    var x = (vw - 1280 * s) / 2, y = (vh - 720 * s) / 2;
    fit.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + s + ')';
  }

  function fitThumbs() {
    ovItems.forEach(function (it) {
      it.host.style.transform = 'scale(' + (it.wrap.clientWidth / 1280) + ')';
    });
  }

  function formatTime(sec) {
    sec = Math.max(0, Math.floor(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  function startTimer() {
    if (started) return;
    started = true;
    timerStart = Date.now();
    timerTick = setInterval(function () {
      timerEl.textContent = formatTime((Date.now() - timerStart) / 1000);
    }, 500);
  }

  function updateHud() {
    pageNo.innerHTML = '<b>' + (cur + 1) + '</b> / ' + total;
    progress.style.width = (((cur + 1) / total) * 100).toFixed(2) + '%';
    if (DATA.includeNotes) {
      var nt = slides[cur].notes || '';
      notesBody.textContent = nt || '本页没有备注。';
    } else {
      notesBody.textContent = '此文件导出时未包含演讲备注。';
    }
    ovItems.forEach(function (it, i) { it.btn.classList.toggle('active', i === cur); });
    try { history.replaceState(null, '', '#' + (cur + 1)); } catch (e) {}
  }

  function cleanupOld() {
    if (oldAnims && oldAnims.length) {
      oldAnims.forEach(function (a) { try { a.cancel(); } catch (e) {} });
      oldAnims = [];
    }
    if (oldHost && oldHost.parentNode) oldHost.parentNode.removeChild(oldHost);
    oldHost = null;
  }

  function settleTransition() {
    transitionToken += 1;
    cleanupOld();
    if (currentHost) {
      currentHost.style.opacity = '';
      currentHost.style.transform = '';
      currentHost.style.clipPath = '';
      currentHost.style.zIndex = '2';
      currentHost.style.filter = '';
    }
  }

  function playTransition(fromHost, toHost, type, duration, dir, instant) {
    if (instant || !type || type === 'none' || !fromHost || !fromHost.animate) {
      cleanupOld();
      return;
    }
    var myToken = ++transitionToken;
    oldHost = fromHost;
    var ease = 'cubic-bezier(.22,.8,.24,1)';
    var opts = { duration: duration, easing: ease, fill: 'both' };
    var d = dir >= 0 ? 1 : -1;
    var anims = [];
    toHost.style.zIndex = '2';
    fromHost.style.zIndex = '1';
    try {
      if (type === 'fade') {
        anims.push(toHost.animate([{ opacity: 0 }, { opacity: 1 }], opts));
      } else if (type === 'push') {
        anims.push(fromHost.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(' + (-100 * d) + '%)' }], opts));
        anims.push(toHost.animate([{ transform: 'translateX(' + (100 * d) + '%)' }, { transform: 'translateX(0)' }], opts));
      } else if (type === 'cover') {
        anims.push(fromHost.animate([{ transform: 'translateX(0) scale(1)', opacity: 1 }, { transform: 'translateX(' + (-10 * d) + '%) scale(.94)', opacity: .55 }], opts));
        anims.push(toHost.animate([{ transform: 'translateX(' + (100 * d) + '%)' }, { transform: 'translateX(0)' }], opts));
      } else if (type === 'zoom') {
        anims.push(fromHost.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1.06)' }], opts));
        anims.push(toHost.animate([{ opacity: 0, transform: 'scale(.86)' }, { opacity: 1, transform: 'scale(1)' }], opts));
      } else if (type === 'wipe') {
        anims.push(toHost.animate([{ clipPath: 'inset(0 0 0 100%)' }, { clipPath: 'inset(0 0 0 0%)' }], opts));
      } else if (type === 'flip') {
        anims.push(fromHost.animate([{ transform: 'rotateY(0deg)', opacity: 1 }, { transform: 'rotateY(' + (-90 * d) + 'deg)', opacity: 0 }], opts));
        anims.push(toHost.animate([{ transform: 'rotateY(' + (90 * d) + 'deg)', opacity: 0 }, { transform: 'rotateY(0deg)', opacity: 1 }], opts));
      } else {
        anims.push(toHost.animate([{ opacity: 0 }, { opacity: 1 }], opts));
      }
    } catch (e) { cleanupOld(); return; }
    oldAnims = anims;
    var last = anims[anims.length - 1];
    if (last && last.finished) {
      last.finished.then(function () {
        if (myToken !== transitionToken) return;
        cleanupOld();
        toHost.style.opacity = ''; toHost.style.transform = ''; toHost.style.clipPath = ''; toHost.style.filter = '';
      }).catch(function () {});
    } else {
      setTimeout(function () { if (myToken === transitionToken) cleanupOld(); }, duration + 60);
    }
  }

  function show(index, opts) {
    opts = opts || {};
    var target = clamp(index, 0, total - 1);
    if (blackOn) toggleBlack(false);
    if (helpOn) toggleHelp(false);
    var instant = !!opts.instant;
    var dir = target >= cur ? 1 : -1;
    if (opts.dir) dir = opts.dir;
    if (target === cur && currentHost && !opts.force) return;

    settleTransition();
    if (animator) { try { animator.cancel(); } catch (e) {} }

    var armed = !opts.back;
    var mounted = mountSlide(slides[target], { armed: armed, noAnim: false });
    var previous = currentHost;
    fit.appendChild(mounted.host);
    currentHost = mounted.host;
    currentWrap = mounted.stage;
    animator = mounted.animator;
    stepIndex = 0;
    cur = target;
    var tr = slides[target].transition || { type: 'fade', duration: 450 };
    if (previous) {
      playTransition(previous, currentHost, tr.type || 'fade', Number(tr.duration) || 450, dir, instant || !!opts.back);
    } else {
      currentHost.style.zIndex = '2';
    }
    updateHud();
    startTimer();
  }

  function next() {
    if (blackOn) { toggleBlack(false); return; }
    if (helpOn) { toggleHelp(false); return; }
    if (overviewOn) return;
    startTimer();
    settleTransition();
    if (animator && animator.hasPending) {
      if (animator.finishActive()) { stepIndex = Math.max(stepIndex, animator.state.playedGroups); return; }
      if (stepIndex < animator.groupCount) {
        var g = stepIndex;
        stepIndex += 1;
        animator.playGroup(g);
        return;
      }
    }
    if (cur < total - 1) show(cur + 1, { dir: 1 });
  }

  function prev() {
    if (blackOn) { toggleBlack(false); return; }
    if (helpOn) { toggleHelp(false); return; }
    if (overviewOn) return;
    if (animator) { try { animator.cancel(); } catch (e) {} }
    if (cur > 0) show(cur - 1, { dir: -1, back: true });
  }

  function replay() {
    if (blackOn || helpOn || overviewOn) return;
    if (animator) { animator.begin(); stepIndex = 0; }
  }

  function skipAll() {
    if (animator) { animator.skipAll(); stepIndex = animator.groupCount; }
  }

  function toggleNotes(force) {
    notesOn = typeof force === 'boolean' ? force : !notesOn;
    notesEl.classList.toggle('on', notesOn);
  }

  function toggleLaser(force) {
    laserOn = typeof force === 'boolean' ? force : !laserOn;
    laser.classList.toggle('on', laserOn);
    view.style.cursor = laserOn ? 'none' : 'default';
  }

  function toggleBlack(force) {
    blackOn = typeof force === 'boolean' ? force : !blackOn;
    blackout.classList.toggle('on', blackOn);
  }

  function toggleHelp(force) {
    helpOn = typeof force === 'boolean' ? force : !helpOn;
    help.classList.toggle('on', helpOn);
  }

  function buildOverview() {
    if (overviewBuilt) return;
    overviewBuilt = true;
    ovGrid.innerHTML = '';
    slides.forEach(function (slide, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ov-item' + (i === cur ? ' active' : '');
      var wrap = document.createElement('div');
      wrap.className = 'ov-wrap';
      var mounted = mountSlide(slide, { noAnim: true });
      mounted.host.style.position = 'absolute';
      wrap.appendChild(mounted.host);
      var cap = document.createElement('div');
      cap.className = 'ov-cap';
      var num = document.createElement('i');
      num.textContent = (i + 1 < 10 ? '0' : '') + (i + 1);
      var title = document.createElement('span');
      title.textContent = slide.title || '未命名';
      cap.appendChild(num); cap.appendChild(title);
      btn.appendChild(wrap); btn.appendChild(cap);
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var back = i < cur;
        toggleOverview(false);
        show(i, { instant: false, back: back, force: true, dir: back ? -1 : 1 });
      });
      ovGrid.appendChild(btn);
      ovItems.push({ btn: btn, wrap: wrap, host: mounted.host });
    });
    requestAnimationFrame(fitThumbs);
  }

  function toggleOverview(force) {
    overviewOn = typeof force === 'boolean' ? force : !overviewOn;
    if (overviewOn) {
      buildOverview();
      updateHud();
      requestAnimationFrame(fitThumbs);
    }
    overview.classList.toggle('on', overviewOn);
  }

  function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen();
      else document.exitFullscreen();
    } catch (e) {}
  }

  function wakeHud() {
    hud.classList.remove('idle');
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(function () { hud.classList.add('idle'); }, 2600);
  }

  // ---------- 事件绑定 ----------
  $('click-catcher').addEventListener('click', function () { next(); });
  blackout.addEventListener('click', function () { toggleBlack(false); });
  help.addEventListener('click', function () { toggleHelp(false); });
  document.addEventListener('mousemove', function (ev) {
    laser.style.transform = 'translate(' + ev.clientX + 'px,' + ev.clientY + 'px)';
    wakeHud();
  }, { passive: true });
  document.addEventListener('pointerdown', function (ev) {
    if (laserOn) laser.style.transform = 'translate(' + ev.clientX + 'px,' + ev.clientY + 'px)';
  }, { passive: true });

  var touchX = 0, touchY = 0;
  view.addEventListener('touchstart', function (ev) {
    var t = ev.changedTouches[0]; touchX = t.clientX; touchY = t.clientY;
  }, { passive: true });
  view.addEventListener('touchend', function (ev) {
    if (blackOn) { toggleBlack(false); return; }
    if (overviewOn || helpOn) return;
    var t = ev.changedTouches[0];
    var dx = t.clientX - touchX, dy = t.clientY - touchY;
    if (Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy)) { if (dx < 0) next(); else prev(); }
  }, { passive: true });

  document.addEventListener('keydown', function (ev) {
    var k = ev.key;
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (k === 'Escape') {
      if (helpOn) { toggleHelp(false); ev.preventDefault(); return; }
      if (overviewOn) { toggleOverview(false); ev.preventDefault(); return; }
      if (blackOn) { toggleBlack(false); ev.preventDefault(); return; }
      if (notesOn) { toggleNotes(false); ev.preventDefault(); return; }
      if (laserOn) { toggleLaser(false); ev.preventDefault(); return; }
      if (document.fullscreenElement) { try { document.exitFullscreen(); } catch (e) {} return; }
      if (window.parent && window.parent !== window) { try { window.parent.postMessage({ type: 'phtml-exit' }, '*'); } catch (e) {} }
      return;
    }
    if (helpOn) { if (k === '?' || k === 'h' || k === 'H' || k === 'Enter' || k === ' ') { toggleHelp(false); ev.preventDefault(); } return; }
    if (overviewOn) {
      if (k === 'o' || k === 'O') { toggleOverview(false); ev.preventDefault(); }
      else if (k === 'ArrowRight' || k === 'ArrowDown' || k === ' ') {
        ev.preventDefault();
        if (cur < total - 1) { show(cur + 1, { force: true }); updateHud(); requestAnimationFrame(fitThumbs); }
      } else if (k === 'ArrowLeft' || k === 'ArrowUp') {
        ev.preventDefault();
        if (cur > 0) { show(cur - 1, { back: true, force: true }); updateHud(); requestAnimationFrame(fitThumbs); }
      } else if (k === 'Enter') {
        ev.preventDefault(); toggleOverview(false);
      }
      return;
    }
    switch (k) {
      case 'ArrowRight': case 'ArrowDown': case 'PageDown': case ' ': case 'Enter': ev.preventDefault(); next(); break;
      case 'ArrowLeft': case 'ArrowUp': case 'PageUp': case 'Backspace': ev.preventDefault(); prev(); break;
      case 'Home': ev.preventDefault(); show(0, { back: true }); break;
      case 'End': ev.preventDefault(); show(total - 1, { dir: 1 }); break;
      case 'f': case 'F': ev.preventDefault(); toggleFullscreen(); break;
      case 'o': case 'O': ev.preventDefault(); toggleOverview(); break;
      case 'n': case 'N': ev.preventDefault(); toggleNotes(); break;
      case 'p': case 'P': case 'l': case 'L': ev.preventDefault(); toggleLaser(); break;
      case 'b': case 'B': case '.': ev.preventDefault(); toggleBlack(); break;
      case 'r': case 'R': ev.preventDefault(); replay(); break;
      case 's': case 'S': ev.preventDefault(); skipAll(); break;
      case '?': case 'h': case 'H': ev.preventDefault(); toggleHelp(); break;
      default:
        if (k >= '1' && k <= '9') { var idx = Number(k) - 1; if (idx < total) show(idx, { back: idx < cur, force: true }); }
    }
  });

  // HUD 按钮
  var icons = {
    prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>',
    next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>',
    grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>',
    note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16M4 10h16M4 15h10"/></svg>',
    laser: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>',
    fs: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/></svg>',
    help: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.2-3 4"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>'
  };
  function hudBtn(id, icon, title, handler) {
    var b = document.createElement('button');
    b.type = 'button'; b.title = title; b.setAttribute('aria-label', title);
    b.innerHTML = icons[icon];
    b.addEventListener('click', function (ev) { ev.stopPropagation(); handler(); });
    return b;
  }
  hud.innerHTML = '';
  function hudSep() { var s = document.createElement('span'); s.className = 'sep'; return s; }
  pageNo = document.createElement('span'); pageNo.className = 'pageno'; pageNo.innerHTML = '<b>1</b> / ' + total;
  timerEl = document.createElement('span'); timerEl.className = 'timer'; timerEl.textContent = '00:00';
  hud.appendChild(hudBtn('b-prev', 'prev', '上一页 (←)', prev));
  hud.appendChild(pageNo);
  hud.appendChild(hudBtn('b-next', 'next', '下一页 (→ / 空格)', next));
  hud.appendChild(hudSep());
  hud.appendChild(timerEl);
  hud.appendChild(hudSep());
  hud.appendChild(hudBtn('b-grid', 'grid', '总览 (O)', function () { toggleOverview(); }));
  hud.appendChild(hudBtn('b-note', 'note', '演讲备注 (N)', function () { toggleNotes(); }));
  hud.appendChild(hudBtn('b-laser', 'laser', '激光笔 (P)', function () { toggleLaser(); }));
  hud.appendChild(hudBtn('b-fs', 'fs', '全屏 (F)', toggleFullscreen));
  hud.appendChild(hudBtn('b-help', 'help', '快捷键 (?)', function () { toggleHelp(); }));

  window.addEventListener('resize', function () {
    fitStage();
    if (overviewOn) fitThumbs();
  });

  // 首次进入
  fitStage();
  var hashIdx = clamp(Number(DATA.startIndex) || 0, 0, total - 1);
  var hm = (location.hash || '').match(/(\d+)/);
  if (hm) hashIdx = clamp(parseInt(hm[1], 10) - 1, 0, total - 1);
  cur = hashIdx;
  show(cur, { instant: true });
  wakeHud();
  var boot = $('boot');
  if (boot) { boot.classList.add('off'); setTimeout(function () { if (boot.parentNode) boot.parentNode.removeChild(boot); }, 500); }
  window.__phtml = { next: next, prev: prev, show: show, get index() { return cur; }, get total() { return total; } };
})();
`;