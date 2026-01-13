// content/ytsync.js  — Option 2: freeze the picture to make audio "lead"
// Drop this in place of your current file.

(() => {
  let ctx, srcNode, delayNode, gainNode, video;
  let initialized = false;
  let currentOffset = 0; // seconds (+ = audio after video, - = audio before video)
  let autoApply = false;

  // Overlay/freeze helpers
  let overlayCanvas = null;
  let overlayTimeout = null;

  async function getStored() {
    return browser.storage.local.get("yt_av_sync_state");
  }

  function findVideo() {
    // Main player video; fallback to any <video>
    return document.querySelector("video.html5-main-video") || document.querySelector("video");
  }

  async function initIfNeeded() {
    if (initialized) return true;
    video = findVideo();
    if (!video) return false;

    // Create Web Audio pipeline to control audio delay (positive side)
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    srcNode = ctx.createMediaElementSource(video);
    delayNode = ctx.createDelay(10); // allow up to 10s of delay
    gainNode = ctx.createGain();
    gainNode.gain.value = 1;

    // Connect graph: video -> delay -> gain -> speakers
    srcNode.connect(delayNode).connect(gainNode).connect(ctx.destination);

    // Mute the element itself so we don't hear it twice
    video.muted = true;

    initialized = true;
    return true;
  }

  function applyPositiveDelay(sec) {
    delayNode.delayTime.setValueAtTime(sec, ctx.currentTime);
  }

  function clearOverlay() {
    if (overlayTimeout) {
      clearTimeout(overlayTimeout);
      overlayTimeout = null;
    }
    if (overlayCanvas) {
      overlayCanvas.remove();
      overlayCanvas = null;
    }
    if (video) video.style.visibility = "";
  }

  function freezeVideoFor(sec) {
    // Remove any existing overlay first
    clearOverlay();
    if (sec <= 0) return;

    // Build canvas overlay
    const rect = video.getBoundingClientRect();

    overlayCanvas = document.createElement("canvas");
    overlayCanvas.width = rect.width * window.devicePixelRatio;
    overlayCanvas.height = rect.height * window.devicePixelRatio;
    overlayCanvas.style.position = "fixed";
    overlayCanvas.style.left = rect.left + "px";
    overlayCanvas.style.top = rect.top + "px";
    overlayCanvas.style.width = rect.width + "px";
    overlayCanvas.style.height = rect.height + "px";
    overlayCanvas.style.zIndex = "2147483647"; // on top
    overlayCanvas.style.pointerEvents = "none";
    document.documentElement.appendChild(overlayCanvas);

    const cctx = overlayCanvas.getContext("2d");
    // Draw current frame (scale to canvas)
    try {
      cctx.drawImage(
        video,
        0,
        0,
        overlayCanvas.width,
        overlayCanvas.height
      );
    } catch (_) {
      // If drawImage fails (cross-origin?), just hide video without frame grab
    }

    // Hide video element so it won't be seen until we're ready
    video.style.visibility = "hidden";

    // After sec seconds, show the real video and kill overlay
    overlayTimeout = setTimeout(() => {
      clearOverlay();
    }, sec * 1000);
  }

  async function setOffset(sec) {
    if (!initialized) {
      const ok = await initIfNeeded();
      if (!ok) return;
    }
    await ctx.resume();

    currentOffset = sec;

    if (sec >= 0) {
      // Audio AFTER video
      clearOverlay();
      applyPositiveDelay(sec);
    } else {
      // Audio BEFORE video (negative offset)
      // 1) Ensure audio has no delay
      applyPositiveDelay(0);
      // 2) Freeze the picture for |sec| seconds
      freezeVideoFor(Math.abs(sec));
    }
  }

  // Watch YouTube SPA navigations to re-apply when a new <video> appears
  function watchForNewVideo() {
    const observer = new MutationObserver(async () => {
      const vid = findVideo();
      if (vid && vid !== video) {
        // Clean overlay just in case
        clearOverlay();
        initialized = false;
        await initIfNeeded();
        if (autoApply) setOffset(currentOffset);
      }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  // Respond to popup messages
  browser.runtime.onMessage.addListener(async (msg) => {
    if (msg?.type === "SET_OFFSET") {
      const { yt_av_sync_state = {} } = await getStored();
      autoApply = !!yt_av_sync_state.autoApply;
      setOffset(msg.offset);
    }
  });

  // Initial load: read state, init, optionally auto-apply
  getStored().then(({ yt_av_sync_state = {} }) => {
    currentOffset = yt_av_sync_state.offset || 0;
    autoApply = !!yt_av_sync_state.autoApply;

    initIfNeeded().then(() => {
      if (autoApply) setOffset(currentOffset);
    });

    watchForNewVideo();
  });

  // Adjust overlay position on resize/scroll if it's active
  window.addEventListener("resize", () => {
    if (!overlayCanvas || !video) return;
    // Recompute size/position
    const rect = video.getBoundingClientRect();
    overlayCanvas.style.left = rect.left + "px";
    overlayCanvas.style.top = rect.top + "px";
    overlayCanvas.style.width = rect.width + "px";
    overlayCanvas.style.height = rect.height + "px";
    overlayCanvas.width = rect.width * window.devicePixelRatio;
    overlayCanvas.height = rect.height * window.devicePixelRatio;
    const cctx = overlayCanvas.getContext("2d");
    try {
      cctx.drawImage(video, 0, 0, overlayCanvas.width, overlayCanvas.height);
    } catch (_) {}
  }, { passive: true });

  window.addEventListener("scroll", () => {
    if (!overlayCanvas || !video) return;
    const rect = video.getBoundingClientRect();
    overlayCanvas.style.left = rect.left + "px";
    overlayCanvas.style.top = rect.top + "px";
  }, { passive: true });

})();

