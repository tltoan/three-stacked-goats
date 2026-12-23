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

function showTransparentInk(video) {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 540;
  canvas.className = 'intro-ink';
  canvas.setAttribute('aria-hidden', 'true');
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return;

  let frameId;
  let lastFrame = -1;
  const hasVideoFrames = typeof video.requestVideoFrameCallback === 'function';

  function stop() {
    if (hasVideoFrames) video.cancelVideoFrameCallback(frameId);
    else cancelAnimationFrame(frameId);
    canvas.remove();
    video.classList.remove('intro-video-source');
  }

  function draw() {
    try {
      const frame = Math.floor(video.currentTime * 12);
      if (video.readyState >= 2 && (hasVideoFrames || frame !== lastFrame)) {
        lastFrame = frame;
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
        const rgba = pixels.data;
        // Keep the dark brushwork as alpha and let the live dot grid show through the paper.
        for (let i = 0; i < rgba.length; i += 4) {
          const luma = (rgba[i] * 54 + rgba[i + 1] * 183 + rgba[i + 2] * 19) / 256;
          rgba[i] = rgba[i + 1] = rgba[i + 2] = 0;
          rgba[i + 3] = (242 - luma) * 255 / 242;
        }
        context.putImageData(pixels, 0, 0);
      }
      schedule();
    } catch {
      stop();
    }
  }

  function schedule() {
    frameId = hasVideoFrames ? video.requestVideoFrameCallback(draw) : requestAnimationFrame(draw);
  }

  video.after(canvas);
  video.classList.add('intro-video-source');
  schedule();
  return stop;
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
let stopInk;

function finish() {
  if (finished) return;
  finished = true;
  clearTimeout(watchdog);
  clearTimeout(revealTimer);
  video.pause();
  stopInk?.();
  flight?.cancel();
  jumper?.remove();
  content.inert = false;
  root.classList.remove('intro-landing', 'intro-pending');
  intro.remove();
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
  stopInk?.();
  stopInk = undefined;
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
  // Only move focus to the logo when a keyboard user dismisses the intro.
  intro.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    finish();
    target.closest('a')?.focus({ preventScroll: true });
  });
  video.addEventListener('ended', jumpToHeader, { once: true });
  video.addEventListener('error', finish, { once: true });
  video.querySelector('source').addEventListener('error', finish, { once: true });
  reducedMotion.addEventListener('change', event => { if (event.matches) finish(); });
  window.addEventListener('pagehide', finish, { once: true });
  window.addEventListener('resize', () => { if (flight) finish(); });
  watchdog = setTimeout(finish, 12000);
  if (matchMedia('(max-width: 700px)').matches) stopInk = showTransparentInk(video);
  video.play()?.catch(finish);
} else {
  finish();
}
