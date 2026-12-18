import { dockKeyframes, DOCK_DURATION, TAKEOFF_OFFSET } from './logo-dock.mjs?v=1';

// Crop of the settled stack in the 1920 × 1080 loader frame.
const mark = { x: 769, y: 269, width: 283, height: 487 };

function sourceBox(video) {
  const box = video.getBoundingClientRect();
  const scale = Math.min(box.width / video.videoWidth, box.height / video.videoHeight);
  return {
    left: box.left + (box.width - video.videoWidth * scale) / 2 + mark.x * scale,
    top: box.top + (box.height - video.videoHeight * scale) / 2 + mark.y * scale,
    width: mark.width * scale,
    height: mark.height * scale,
  };
}

function destinationBox(box) {
  const scale = Math.min(box.width / mark.width, box.height / mark.height);
  const width = mark.width * scale;
  const height = mark.height * scale;
  return {
    left: box.left + (box.width - width) / 2,
    top: box.top + (box.height - height) / 2,
    width,
    height,
  };
}

const root = document.documentElement;
const intro = document.getElementById('logo-intro');
const video = document.getElementById('logo-intro-video');
const content = document.getElementById('site-content');
const target = document.querySelector('.wordmark-icon');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let finished = false;
let watchdog;
let revealTimer;
let jumper;
let flight;

function finish() {
  if (finished) return;
  finished = true;
  clearTimeout(watchdog);
  clearTimeout(revealTimer);
  video.pause();
  flight?.cancel();
  jumper?.remove();
  const restoreFocus = intro.contains(document.activeElement);
  content.inert = false;
  root.classList.remove('intro-landing', 'intro-pending');
  intro.remove();
  if (restoreFocus) target.closest('a')?.focus({ preventScroll: true });
}

function jumpToHeader() {
  if (finished) return;
  const box = target.getBoundingClientRect();
  if (!target.naturalWidth || !video.videoWidth || box.top < 0 || box.bottom > innerHeight) {
    finish();
    return;
  }
  clearTimeout(watchdog);
  const start = sourceBox(video);
  jumper = new Image();
  jumper.src = target.currentSrc;
  jumper.className = 'intro-jumping-goats';
  jumper.alt = '';
  Object.assign(jumper.style, {
    left: start.left + 'px',
    top: start.top + 'px',
    width: start.width + 'px',
    height: start.height + 'px',
  });
  document.body.append(jumper);
  video.style.visibility = 'hidden';
  flight = jumper.animate(dockKeyframes(start, destinationBox(box)), {
    duration: DOCK_DURATION,
    fill: 'both',
  });
  revealTimer = setTimeout(() => root.classList.add('intro-landing'), DOCK_DURATION * TAKEOFF_OFFSET);
  flight.finished.then(() => {
    if (finished) return;
    root.classList.add('wordmark-writing');
    finish();
  }, finish);
}

if (root.classList.contains('intro-pending')) {
  content.inert = true;
  intro.focus({ preventScroll: true });
  intro.addEventListener('keydown', event => { if (event.key === 'Escape') finish(); });
  video.addEventListener('ended', jumpToHeader, { once: true });
  video.addEventListener('error', finish, { once: true });
  video.querySelector('source').addEventListener('error', finish, { once: true });
  reducedMotion.addEventListener('change', event => { if (event.matches) finish(); });
  window.addEventListener('pagehide', finish, { once: true });
  window.addEventListener('resize', () => { if (flight) finish(); });
  watchdog = setTimeout(finish, 12000);
  video.play()?.catch(finish);
} else {
  finish();
}
