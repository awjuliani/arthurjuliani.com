// All navigation and content is rendered at build time. Only the controls need JS.
const menu = document.querySelector('#menu');
const nav = document.querySelector('#nav');
const theme = document.querySelector('#theme');
const options = document.querySelector('#themes');

function openMenu(open) {
  menu.setAttribute('aria-expanded', open);
  nav.classList.toggle('open', open);
}

function openThemes(open) {
  theme.setAttribute('aria-expanded', open);
  options.hidden = !open;
}

menu.onclick = () => {
  openThemes(false);
  const open = !nav.classList.contains('open');
  openMenu(open);
  if (open) nav.querySelector('a').focus();
};
theme.onclick = () => {
  openMenu(false);
  openThemes(options.hidden);
};

function closeOutside(event) {
  if (!event.target.closest('#menu, #nav')) openMenu(false);
  if (!event.target.closest('.appearance')) openThemes(false);
}
document.addEventListener('click', closeOutside);
document.addEventListener('focusin', closeOutside);
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if (nav.classList.contains('open')) {
    openMenu(false);
    menu.focus();
  }
  if (!options.hidden) {
    openThemes(false);
    theme.focus();
  }
});

const system = matchMedia('(prefers-color-scheme: dark)');
const root = document.documentElement;
function updateTheme() {
  const mode = root.dataset.theme;
  root.classList.toggle('dark', mode === 'system' ? system.matches : mode === 'dark');
  theme.title = 'Appearance (' + mode + ')';
  theme.setAttribute('aria-label', theme.title);
  for (const button of options.children) {
    button.setAttribute('aria-pressed', button.dataset.theme === mode);
  }
}
system.addEventListener('change', updateTheme);
updateTheme();
for (const button of options.children) {
  button.onclick = () => {
    root.dataset.theme = button.dataset.theme;
    try { localStorage.setItem('appearance', root.dataset.theme); } catch {}
    updateTheme();
    openThemes(false);
    theme.focus();
  };
}

// Draw the book, stems and leaves on arrival.
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const mark = document.querySelector('.mark svg');
function drawMark() {
  if (reduced.matches || !mark.animate) return;
  function stroke(path, delay, duration) {
    const n = path.getTotalLength() + 2;
    path.animate([
      {strokeDasharray: n + ' ' + n, strokeDashoffset: n, opacity: 0},
      {strokeDasharray: n + ' ' + n, strokeDashoffset: n * .9, opacity: 1, offset: .1},
      {strokeDasharray: n + ' ' + n, strokeDashoffset: 0, opacity: 1}
    ], {duration, delay, fill: 'backwards', easing: 'cubic-bezier(.4,0,.2,1)'});
  }
  mark.querySelectorAll('.page-lines path').forEach((s,i) => stroke(s,[0,12,110,88,98][i],[420,420,230,335,335][i]));
  mark.querySelectorAll('.trunk path').forEach((s,i) => stroke(s,252+i*57,402-i*40));
  mark.querySelectorAll('.twigs path').forEach((s,i) => stroke(s,460+i*42,255));
  mark.querySelectorAll('.foliage > *').forEach((s,i) => {
    s.animate([{transform:'scale(.02)',opacity:0},{transform:'scale(1)',opacity:1}],
      {duration:325,delay:525+i*40,fill:'backwards',easing:'cubic-bezier(.22,.72,.24,1)'});
  });
}

// Keep the link stationary so the artwork's tilt never moves its hit area.
const logoLink = mark.closest('a');
const pitch = {target:0, eased:0, angle:0};
const yaw = {target:0, eased:0, angle:0};
let tiltFrame, lastTiltTime;

function animateTilt(now) {
  // Ease twice so changes of direction and the return to center both start gently.
  const blend = 1 - Math.exp(-Math.max(0, now - lastTiltTime) / 44);
  lastTiltTime = now;
  let moving = false;
  for (const axis of [pitch, yaw]) {
    axis.eased += (axis.target - axis.eased) * blend;
    axis.angle += (axis.eased - axis.angle) * blend;
    if (Math.abs(axis.target - axis.angle) + Math.abs(axis.target - axis.eased) < .02) {
      axis.angle = axis.eased = axis.target;
    } else {
      moving = true;
    }
  }
  mark.style.setProperty('--tilt', `rotateX(${pitch.angle}deg) rotateY(${yaw.angle}deg)`);
  tiltFrame = moving ? requestAnimationFrame(animateTilt) : null;
}

function aimTilt(x, y) {
  pitch.target = -y * 20;
  yaw.target = x * 24;
  if (tiltFrame == null) {
    lastTiltTime = performance.now();
    tiltFrame = requestAnimationFrame(animateTilt);
  }
}

function resetTilt() {
  if (!reduced.matches) return aimTilt(0, 0);
  cancelAnimationFrame(tiltFrame);
  tiltFrame = null;
  for (const axis of [pitch, yaw]) axis.target = axis.eased = axis.angle = 0;
  mark.style.removeProperty('--tilt');
}
logoLink.addEventListener('pointermove', event => {
  if (reduced.matches || event.pointerType !== 'mouse') return;
  const box = logoLink.getBoundingClientRect();
  const x = (event.clientX - box.left) / box.width - .5;
  const y = (event.clientY - box.top) / box.height - .5;
  aimTilt(x, y);
});
logoLink.addEventListener('pointerleave', resetTilt);
logoLink.addEventListener('pointercancel', resetTilt);
window.addEventListener('blur', resetTilt);

// Animate only the active rule on same-site visits, leaving native links and history intact.
function moveRule(previousPath) {
  const previous = [...nav.querySelectorAll('a')].find(link =>
    link.pathname === previousPath || (link.pathname === '/blog/' && previousPath.startsWith('/blog/')));
  const rule = nav.querySelector('[aria-current] .rule');
  if (!previous || !rule?.offsetWidth || !rule.animate || previous.hasAttribute('aria-current')) return;
  const from = previous.querySelector('.rule').getBoundingClientRect();
  const to = rule.getBoundingClientRect();
  rule.animate([{ transform: `translateY(${from.top - to.top}px) scaleX(${from.width / to.width})` },
    { transform: 'none' }], {duration:320, easing:'cubic-bezier(.22,.72,.24,1)'});
}
const internal = document.referrer.startsWith(location.origin + '/');
if (internal && !reduced.matches) moveRule(new URL(document.referrer).pathname);
if (!internal || document.querySelector('#selected')) drawMark();
reduced.addEventListener('change', () => {
  resetTilt();
  if (reduced.matches) document.querySelector('.mast').getAnimations({subtree:true}).forEach(a => a.cancel());
});

// The links remain ordinary links. The numbers let touch users change figures independently.
for (const note of document.querySelectorAll('.note')) {
  const controls = note.querySelector('.choices');
  const buttons = [...controls.querySelectorAll('button')];
  const refs = note.querySelectorAll('[data-ref]');
  const plates = note.querySelectorAll('[data-figure]');
  let current = 0, timer;
  function position() {
    const button = buttons[current];
    const x = button.offsetLeft + button.offsetWidth / 2 - 6;
    const y = button.offsetTop + button.offsetHeight / 2 + 11;
    controls.style.setProperty('--position', x + 'px, ' + y + 'px');
  }
  function choose(index) {
    clearTimeout(timer);
    refs[current].classList.remove('cue');
    buttons[current].setAttribute('aria-pressed', 'false');
    plates[current].inert = true;
    current = index;
    plates[index].inert = false;
    buttons[index].setAttribute('aria-pressed', 'true');
    position();
  }
  buttons.forEach((button, i) => {
    refs[i].addEventListener('pointerenter', event => {
      if (event.pointerType !== 'touch') choose(i);
    });
    refs[i].addEventListener('focus', () => choose(i));
    button.onclick = () => {
      choose(i);
      refs[i].classList.add('cue');
      timer = setTimeout(() => refs[i].classList.remove('cue'), 1100);
    };
    plates[i].onpointerenter = () => refs[i].classList.add('cue');
    plates[i].onpointerleave = () => refs[i].classList.remove('cue');
  });
  position();
  new ResizeObserver(position).observe(controls);
}

const search = document.querySelector('.paper-tools input');
if (search) {
  const entries = document.querySelectorAll('.papers > a');
  const count = document.querySelector('#result-count');
  const empty = document.querySelector('#empty');

  function filterPapers() {
    const query = search.value.trim().toLowerCase();
    let total = 0;
    for (const entry of entries) {
      entry.hidden = !entry.textContent.toLowerCase().includes(query);
      if (!entry.hidden) total++;
    }
    empty.hidden = total !== 0;
    count.textContent = total + (total === 1 ? ' paper' : ' papers');
  }
  search.addEventListener('input', filterPapers);
  filterPapers();
}

const libraryViews = document.querySelectorAll('.library-tools button');
for (const button of libraryViews) {
  button.onclick = () => {
    for (const other of libraryViews) other.setAttribute('aria-pressed', other === button);
    document.querySelector('.library').classList.toggle('shelf', button.value === 'shelf');
  };
}
