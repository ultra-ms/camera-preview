'use strict';
const $ = (id) => document.getElementById(id);
// Keep references because the entire app can move to a Document PiP window.
const app = $('app'), home = $('home'), away = $('away');
const video = $('video'), viewport = $('viewport'), image = $('image'), frozen = $('frozenFrame');
const cameraMessage = $('cameraMessage'), startBtn = $('startBtn');
const screenshotBtn = $('screenshotBtn'), pauseBtn = $('pauseBtn'), zoomBtn = $('zoomBtn');
const zoomPanel = $('zoomPanel'), zoomInput = $('zoomInput'), zoomRange = $('zoomRange');
const pipBtn = $('pipBtn'), fullscreenBtn = $('fullscreenBtn');
const stateLabel = $('stateLabel'), resolution = $('resolution'), viewHint = $('viewHint');
const pauseIcon = $('pauseIcon'), pauseLabel = $('pauseLabel'), zoomValue = $('zoomValue');
const messageTitle = $('messageTitle'), messageText = $('messageText'), toast = $('toast'), flash = $('flash');
let stream = null, starting = false, paused = false, zoom = 100, pan = { x: 0, y: 0 };
let drag = null, pipWindow = null, toastTimer, resumePending = false;
const supportsDocumentPip = 'documentPictureInPicture' in window;
const supportsVideoPip = Boolean(document.pictureInPictureEnabled && video.requestPictureInPicture);
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

function notify(message) {
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.hidden = false;
  toastTimer = setTimeout(() => { toast.hidden = true; }, 3500);
}

function setState(state) {
  app.dataset.state = state;
  stateLabel.textContent = state.toUpperCase();
}

function setReady(ready) {
  screenshotBtn.disabled = pauseBtn.disabled = zoomBtn.disabled = !ready;
  pipBtn.disabled = !ready || !(supportsDocumentPip || supportsVideoPip);
  if (!(supportsDocumentPip || supportsVideoPip)) {
    pipBtn.title = 'Floating windows are not supported in this browser';
    pipBtn.setAttribute('aria-label', pipBtn.title);
  }
}

function layout() {
  if (!video.videoWidth || !video.videoHeight) return;
  const width = viewport.clientWidth, height = viewport.clientHeight;
  const fit = Math.min(width / video.videoWidth, height / video.videoHeight);
  const imageWidth = video.videoWidth * fit, imageHeight = video.videoHeight * fit;
  if (zoom === 100) pan = { x: 0, y: 0 };
  // Leave a reachable edge when panning, including at zoom levels below 100%.
  const limitX = Math.max(0, (width + imageWidth * zoom / 100) / 2 - 48);
  const limitY = Math.max(0, (height + imageHeight * zoom / 100) / 2 - 48);
  pan.x = clamp(pan.x, -limitX, limitX);
  pan.y = clamp(pan.y, -limitY, limitY);
  image.style.width = `${imageWidth}px`;
  image.style.height = `${imageHeight}px`;
  image.style.transform = `translate(calc(-50% + ${pan.x}px), calc(-50% + ${pan.y}px)) scale(${zoom / 100})`;
  viewport.classList.toggle('draggable', zoom !== 100);
  resolution.textContent = `${video.videoWidth} × ${video.videoHeight}`;
  viewHint.textContent = zoom === 100 ? 'Fit to window · Original aspect ratio' : `${zoom}% zoom · Drag to reposition`;
}

function setZoom(value) {
  const next = Number(value);
  zoom = clamp(Number.isFinite(next) && value !== '' ? Math.round(next) : 100, 25, 400);
  zoomRange.value = zoomInput.value = zoom;
  zoomValue.textContent = `${zoom}%`;
  layout();
}

function setZoomOpen(open) {
  zoomPanel.hidden = !open;
  zoomBtn.setAttribute('aria-expanded', String(open));
}

function stopStream() {
  if (stream) stream.getTracks().forEach(track => track.stop());
  stream = null;
  video.srcObject = null;
  paused = false;
  frozen.hidden = true;
  image.hidden = true;
  pauseIcon.setAttribute('href', '#i-pause');
  pauseLabel.textContent = 'Pause';
  pauseBtn.setAttribute('aria-pressed', 'false');
  pauseBtn.setAttribute('aria-label', 'Pause preview');
  pauseBtn.title = 'Pause preview (Space)';
  setZoomOpen(false);
  setReady(false);
}

function showError(title, message) {
  stopStream();
  setState('offline');
  cameraMessage.hidden = false;
  messageTitle.textContent = title;
  messageText.textContent = message;
  startBtn.hidden = false;
  resolution.textContent = 'Camera unavailable';
}

async function startCamera() {
  if (starting) return;
  starting = true;
  stopStream();
  startBtn.hidden = true;
  cameraMessage.hidden = false;
  setState('starting');
  messageTitle.textContent = 'Opening your camera';
  messageText.textContent = 'Allow camera access in your browser to start your preview.';
  try {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      showError('A secure connection is needed', 'Open this page over HTTPS or localhost so your browser can access the camera.');
      return;
    }
    stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    stream.getVideoTracks()[0].addEventListener('ended', () => {
      showError('Camera disconnected', 'Reconnect your camera or check browser permissions, then try again.');
    }, { once: true });
    video.srcObject = stream;
    await video.play();
    image.hidden = false;
    cameraMessage.hidden = true;
    setState('live');
    setReady(true);
    layout();
  } catch (error) {
    const errors = {
      NotAllowedError: ['Camera access is blocked', 'Allow camera access in your browser’s site settings, then try again.'],
      NotFoundError: ['No camera found', 'Connect a camera to your device, then try again.'],
      NotReadableError: ['Your camera is unavailable', 'Close other apps using your camera and check your device’s camera privacy settings.'],
      AbortError: ['Camera could not start', 'The camera was interrupted. Please try again.']
    };
    const [title, message] = errors[error.name] || ['Could not open the camera', 'Check your camera connection and browser permissions, then try again.'];
    showError(title, message);
  } finally { starting = false; }
}

function drawFrame(canvas) {
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
}

async function togglePause() {
  if (!stream || resumePending) return;
  if (!paused) {
    drawFrame(frozen);
    video.pause();
    frozen.hidden = false;
    paused = true;
  } else {
    resumePending = true;
    try { await video.play(); frozen.hidden = true; paused = false; }
    catch { notify('Could not resume the preview. Please try again.'); }
    finally { resumePending = false; }
  }
  setState(paused ? 'paused' : 'live');
  pauseBtn.setAttribute('aria-pressed', String(paused));
  pauseBtn.setAttribute('aria-label', paused ? 'Resume preview' : 'Pause preview');
  pauseBtn.title = paused ? 'Resume preview (Space)' : 'Pause preview (Space)';
  pauseLabel.textContent = paused ? 'Resume' : 'Pause';
  pauseIcon.setAttribute('href', paused ? '#i-play' : '#i-pause');
}

function takePicture() {
  if (!stream || !video.videoWidth || video.readyState < 2) return;
  const canvas = document.createElement('canvas');
  if (paused) {
    canvas.width = frozen.width;
    canvas.height = frozen.height;
    canvas.getContext('2d').drawImage(frozen, 0, 0);
  } else { drawFrame(canvas); }
  canvas.toBlob((blob) => {
    if (!blob) { notify('Could not save the picture. Please try again.'); return; }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `camera-${new Date().toISOString().replace(/[:.]/g, '-')}.png`;
    // Download from the opener so saving works from Document PiP too.
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    notify('Picture saved · Full resolution');
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      flash.animate([{ opacity: .35 }, { opacity: 0 }], { duration: 220 });
    }
  }, 'image/png');
}

function setPipActive(active) {
  pipBtn.setAttribute('aria-pressed', String(active));
  pipBtn.title = active ? 'Close floating window' : 'Open floating window';
  pipBtn.setAttribute('aria-label', pipBtn.title);
}

function styleFloatingWindow(floatingDocument) {
  const appStyles = $('appStyles');

  try {
    const style = floatingDocument.createElement('style');
    style.textContent = Array.from(appStyles.sheet.cssRules, (rule) => rule.cssText).join('\n');
    floatingDocument.head.appendChild(style);
  } catch (error) {
    if (error.name !== 'SecurityError') throw error;
    // Local file stylesheets can apply even when CSSOM access is blocked.
    const link = floatingDocument.createElement('link');
    link.rel = 'stylesheet';
    link.href = appStyles.href;
    link.setAttribute('blocking', 'render');
    floatingDocument.head.appendChild(link);
  }

  floatingDocument.documentElement.toggleAttribute(
    'data-light-theme', document.documentElement.hasAttribute('data-light-theme')
  );
}

async function togglePip() {
  try {
    if (pipWindow) { pipWindow.close(); return; }
    if (document.pictureInPictureElement) { await document.exitPictureInPicture(); return; }
    if (supportsDocumentPip) {
      pipWindow = await window.documentPictureInPicture.requestWindow({ width: 640, height: 440 });
      const floating = pipWindow;
      floating.document.title = 'Camera Preview';
      styleFloatingWindow(floating.document);
      home.hidden = true;
      away.hidden = false;
      fullscreenBtn.hidden = true;
      floating.document.body.appendChild(app);
      floating.document.addEventListener('keydown', onKeyDown);
      setPipActive(true);
      floating.addEventListener('pagehide', () => {
        home.appendChild(app);
        home.hidden = false;
        away.hidden = true;
        fullscreenBtn.hidden = !document.fullscreenEnabled;
        pipWindow = null;
        setPipActive(false);
        layout();
        if (!paused && stream) video.play().catch(() => notify('Press Pause, then Resume to restart the preview.'));
      }, { once: true });
      layout();
      // Moving a media element across documents can interrupt playback.
      if (!paused) await video.play();
    } else if (supportsVideoPip) {
      await video.requestPictureInPicture();
    }
  } catch (error) {
    notify(error.name === 'NotAllowedError' ? 'Your browser blocked the floating window. Check site permissions.' : 'Could not open the floating window in this browser.');
  }
}

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await app.requestFullscreen();
  } catch { notify('Fullscreen is unavailable in this browser.'); }
}

function onKeyDown(event) {
  if (event.ctrlKey || event.altKey || event.metaKey || event.target.matches('input, textarea, select, [contenteditable="true"]')) return;
  if (event.key === 'Escape') { setZoomOpen(false); return; }
  if (!stream) return;
  if (event.target.closest('button') && (event.code === 'Space' || event.key === 'Enter')) return;
  if (event.code === 'Space') { event.preventDefault(); if (!event.repeat) togglePause(); }
  else if (event.key.toLowerCase() === 's') { if (!event.repeat) takePicture(); }
  else if (event.key.toLowerCase() === 'z') { if (!event.repeat) setZoomOpen(zoomPanel.hidden); }
  else if (event.key === '0') setZoom(100);
  else if (event.key === '+' || event.key === '=') setZoom(zoom + 10);
  else if (event.key === '-') setZoom(zoom - 10);
  else if (event.target === viewport && zoom !== 100 && event.key.startsWith('Arrow')) {
    event.preventDefault();
    pan.x += event.key === 'ArrowRight' ? 20 : event.key === 'ArrowLeft' ? -20 : 0;
    pan.y += event.key === 'ArrowDown' ? 20 : event.key === 'ArrowUp' ? -20 : 0;
    layout();
  }
}

viewport.addEventListener('pointerdown', (event) => {
  if (!stream || zoom === 100 || event.button !== 0 || !event.isPrimary) return;
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y };
  viewport.setPointerCapture(event.pointerId);
  viewport.classList.add('dragging');
});
viewport.addEventListener('pointermove', (event) => {
  if (!drag || drag.id !== event.pointerId) return;
  pan.x = drag.panX + event.clientX - drag.x;
  pan.y = drag.panY + event.clientY - drag.y;
  layout();
});
function endDrag() { drag = null; viewport.classList.remove('dragging'); }
viewport.addEventListener('pointerup', endDrag);
viewport.addEventListener('pointercancel', endDrag);
viewport.addEventListener('lostpointercapture', endDrag);
viewport.addEventListener('dblclick', () => setZoom(100));
app.addEventListener('click', (event) => {
  if (!zoomPanel.contains(event.target) && !zoomBtn.contains(event.target)) setZoomOpen(false);
});
startBtn.addEventListener('click', startCamera);
screenshotBtn.addEventListener('click', takePicture);
pauseBtn.addEventListener('click', togglePause);
zoomBtn.addEventListener('click', () => setZoomOpen(zoomPanel.hidden));
zoomRange.addEventListener('input', () => setZoom(zoomRange.value));
zoomInput.addEventListener('change', () => setZoom(zoomInput.value));
$('resetZoom').addEventListener('click', () => setZoom(100));
pipBtn.addEventListener('click', togglePip);
$('returnBtn').addEventListener('click', () => pipWindow?.close());
fullscreenBtn.addEventListener('click', toggleFullscreen);
fullscreenBtn.hidden = !document.fullscreenEnabled;
document.addEventListener('fullscreenchange', () => {
  const active = Boolean(document.fullscreenElement);
  fullscreenBtn.title = active ? 'Exit fullscreen' : 'Enter fullscreen';
  fullscreenBtn.setAttribute('aria-label', fullscreenBtn.title);
  fullscreenBtn.setAttribute('aria-pressed', String(active));
});
video.addEventListener('enterpictureinpicture', () => setPipActive(true));
video.addEventListener('leavepictureinpicture', () => setPipActive(false));
video.addEventListener('resize', layout);
new ResizeObserver(layout).observe(viewport);
document.addEventListener('keydown', onKeyDown);
window.addEventListener('pagehide', () => { pipWindow?.close(); stopStream(); });
window.addEventListener('pageshow', (event) => { if (event.persisted) startCamera(); });
startCamera();
