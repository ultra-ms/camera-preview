# camera-preview
Since switching to Windows 10 Enterprise IoT LTSC, my camera app has been unavailable. So this is the way I've been using my webcam.

Open `index.html` in a browser, or serve this folder locally:

```powershell
python -m http.server 8000 --bind 127.0.0.1
```

Visit <http://localhost:8000> and allow camera access. The page requests the camera automatically, without requesting a microphone. Browsers require a secure context (HTTPS, localhost, or a supported local file) and camera permission.

- The preview fills the available browser window while keeping the camera's aspect ratio. At 100%, the whole frame fits without cropping.
- The three floating controls at the lower right save a picture, pause/resume, and adjust zoom from 25% to 400%. Drag with a mouse, pen, or touch at any zoom other than 100%; double-click to recenter and fit.
- Pictures download as full-resolution PNGs. Zoom and panning only affect the preview. While paused, pictures use the frozen frame. Pausing keeps the camera connected; closing or leaving the page releases it.
- The upper-right controls open a floating window or enter fullscreen. In browsers supporting Document Picture-in-Picture, the floating window includes zoom, dragging, and capture controls. Otherwise, standard video Picture-in-Picture is used when available; that mode shows the camera feed without the page's custom zoom or controls. Close the floating window to return the preview to the tab. Floating-window support depends on the browser.
- Shortcuts: **Space** pauses/resumes, **S** saves a picture, **Z** opens zoom settings, **+ / −** adjusts zoom, and **0** resets to fit. When the preview has keyboard focus, arrow keys pan a zoomed image.

No build step, dependencies, uploads, or external services are needed. Camera frames stay in the browser.

Browser API references: [camera access](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia), [Document Picture-in-Picture](https://developer.mozilla.org/en-US/docs/Web/API/Document_Picture-in-Picture_API), and [video Picture-in-Picture](https://developer.mozilla.org/en-US/docs/Web/API/Picture-in-Picture_API).
