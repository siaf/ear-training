// The animated mascots on fifths.io: a plain-JS version of src/components/Mascot.tsx.
// Built into site/mascots/mascot.js by scripts/build-site-mascots.mjs.
//
//   <span class="fifths-mascot" data-mascot="fable" data-view="bust" data-face="curious"
//         data-label="Fable the fox"></span>
//   <script defer src="/mascots/mascot.js"></script>
//
// The span's size comes from the page's CSS, so nothing moves when the drawing arrives.
// Each mascot loads (/mascots/<key>.json) as it nears the screen, says hello once, keeps
// breathing and blinking while on screen, and plays its music moves when tapped. People who
// ask for reduced motion get it standing still.

const BASE = '/mascots/';
const reduced = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const cache = {};
let cssAdded = false;

function addCss() {
  if (cssAdded) return;
  cssAdded = true;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = BASE + 'mascot.css';
  document.head.appendChild(link);
  const style = document.createElement('style');
  style.textContent = '.fifths-mascot svg{display:block;width:100%;height:100%;overflow:visible;animation:fifths-mascot-in .35s ease-out both}'
    + '@keyframes fifths-mascot-in{from{opacity:0;transform:scale(.92)}to{opacity:1;transform:none}}'
    + '@media (prefers-reduced-motion: reduce){.fifths-mascot svg{animation:none}}';
  document.head.appendChild(style);
}

function load(key) {
  if (!cache[key]) cache[key] = fetch(BASE + key + '.json').then((r) => {
    if (!r.ok) throw new Error('mascot ' + key + ': ' + r.status);
    return r.json();
  });
  return cache[key];
}

function applyFace(svg, def, name, fx) {
  const f = def.faces[name] || def.faces.neutral;
  svg.setAttribute('data-eyes', f.eyes);
  svg.setAttribute('data-mouth', f.mouth);
  svg.setAttribute('data-blush', f.blush || 'off');
  svg.setAttribute('data-fx', fx || f.fx || 'none');
  const extra = f.extra || {};
  for (const k in extra) svg.setAttribute('data-' + k, extra[k]);
}

function mount(el, def) {
  addCss();
  el.innerHTML = def.svg;
  const svg = el.querySelector('svg');
  if (!svg) return;
  svg.removeAttribute('width');
  svg.removeAttribute('height');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const view = el.dataset.view === 'bust' ? 'bust' : 'full';
  svg.setAttribute('viewBox', def.viewBox[view]);
  svg.setAttribute('data-view', view);
  const face = el.dataset.face || 'neutral';
  applyFace(svg, def, face);
  if (el.dataset.label) {
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', el.dataset.label);
  } else {
    el.setAttribute('aria-hidden', 'true');
  }

  let busy = false;
  let onScreen = true;
  let taps = 0;
  const flash = (cls, ms) => {
    svg.classList.remove(cls);
    void svg.getBoundingClientRect();
    svg.classList.add(cls);
    setTimeout(() => svg.classList.remove(cls), ms);
  };
  const play = (name) => {
    const a = def.acts[name];
    if (!a || busy || reduced()) return false;
    busy = true;
    // What it last played, and how many moves so far: for tests and debugging.
    el.dataset.played = name;
    el.dataset.plays = String(Number(el.dataset.plays || 0) + 1);
    applyFace(svg, def, a.face, a.fx);
    flash('anim-' + a.anim, a.ms);
    setTimeout(() => { busy = false; applyFace(svg, def, face); }, a.ms + 150);
    return true;
  };

  // Idle life only while on screen: breathing (CSS), blinks and the odd ear flick.
  const setIdle = () => svg.classList.toggle('idle', onScreen && !reduced());
  setIdle();
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; setIdle(); }).observe(el);
  }
  const tick = () => setTimeout(() => {
    if (onScreen && !busy && !document.hidden && !reduced()) {
      if (def.blinkEyes.indexOf(svg.getAttribute('data-eyes')) >= 0) {
        flash('blink', 170);
        if (Math.random() < 0.25) setTimeout(() => flash('blink', 170), 260);
      }
      if (Math.random() < 0.3) flash(Math.random() < 0.5 ? 'flick-l' : 'flick-r', 460);
    }
    tick();
  }, 1800 + Math.random() * 2600);
  tick();

  if (def.greeting) setTimeout(() => play(def.greeting), 500);
  if (def.tapMoves.length) {
    el.style.cursor = 'pointer';
    el.addEventListener('click', () => {
      if (play(def.tapMoves[taps % def.tapMoves.length])) taps += 1;
    });
  }
  el.classList.add('is-ready');
}

function start() {
  const els = Array.prototype.slice.call(document.querySelectorAll('.fifths-mascot[data-mascot]'));
  const go = (el) => load(el.dataset.mascot).then((def) => mount(el, def)).catch((err) => {
    // A missing mascot leaves its space empty; the page still works.
    if (window.console) console.warn(String(err));
  });
  if (!('IntersectionObserver' in window)) return els.forEach(go);
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      go(e.target);
    });
  }, { rootMargin: '200px' });
  els.forEach((el) => io.observe(el));
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
else start();
