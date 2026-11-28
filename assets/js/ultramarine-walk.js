(() => {
  "use strict";

  const canvas = document.getElementById("threshold-world");
  const painting = document.getElementById("threshold-painting");
  const actions = document.getElementById("threshold-actions");
  const original = document.getElementById("threshold-original");
  const reset = document.getElementById("threshold-reset");
  const instructions = document.getElementById("threshold-instructions");
  const unavailable = document.getElementById("threshold-unavailable");
  const touchPad = document.getElementById("threshold-touch");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const start = { x: 0, z: 12, yaw: 0, pitch: 0 };
  const camera = { ...start };
  const walkSpeed = 1.2;
  const turnSpeed = 1.8;
  const stepTime = 0.35;
  const turnTapTime = 0.14;
  const pitchLimit = 1.18;
  const fullTurn = Math.PI * 2;
  const keyActions = new Map([
    ["w", "forward"], ["s", "back"], ["a", "left"], ["d", "right"],
    ["arrowleft", "turnLeft"], ["arrowright", "turnRight"],
    ["arrowup", "lookUp"], ["arrowdown", "lookDown"]
  ]);
  const keys = new Map();
  const padPointers = new Map();
  let scene;
  let comparing = false;
  let drag = null;
  let frameId = 0;
  let lastFrame = null;

  function look(yaw, pitch) {
    camera.yaw = (camera.yaw + yaw) % fullTurn;
    camera.pitch = Math.max(-pitchLimit, Math.min(pitchLimit, camera.pitch + pitch));
  }

  function move(forward, strafe, distance) {
    const length = Math.hypot(forward, strafe);
    if (!length) return;

    const sinYaw = Math.sin(camera.yaw);
    const cosYaw = Math.cos(camera.yaw);
    const stride = distance / length;
    const x = camera.x + (forward * sinYaw + strafe * cosYaw) * stride;
    const z = camera.z + (-forward * cosYaw + strafe * sinYaw) * stride;

    // Check each axis so a diagonal can slide along a wall.
    if (scene.canWalk(x, camera.z)) camera.x = x;
    if (scene.canWalk(camera.x, z)) camera.z = z;
  }

  function advance(active, elapsed) {
    const weight = (positive, negative) => Number(active.has(positive)) - Number(active.has(negative));
    look(weight("turnRight", "turnLeft") * turnSpeed * elapsed,
      weight("lookUp", "lookDown") * turnSpeed * elapsed);
    move(weight("forward", "back"), weight("right", "left"), walkSpeed * elapsed);
  }

  function finishTap(action, started) {
    // Very brief taps still count as a small step or turn.
    const minimum = action.startsWith("turn") || action.startsWith("look") ? turnTapTime : stepTime;
    const elapsed = (performance.now() - started) / 1000;
    if (elapsed < minimum) {
      advance(new Set([action]), minimum - elapsed);
      requestFrame();
    }
  }

  function isWalkingView() {
    return scene && !comparing && !document.hidden;
  }

  function cancelFrame() {
    if (frameId) window.cancelAnimationFrame(frameId);
    frameId = 0;
    lastFrame = null;
  }

  function requestFrame() {
    if (!frameId && isWalkingView()) frameId = window.requestAnimationFrame(drawFrame);
  }

  function drawFrame(now) {
    frameId = 0;
    if (!isWalkingView()) return;

    const elapsed = lastFrame === null ? 1 / 60 : Math.min((now - lastFrame) / 1000, 0.05);
    lastFrame = now;
    const active = new Set(keys.keys());
    for (const { button } of padPointers.values()) active.add(button.dataset.move);
    advance(active, elapsed);

    try {
      scene.render({ ...camera, time: reducedMotion.matches ? 0 : now / 1000, reducedMotion: reducedMotion.matches });
    } catch (error) {
      showFallback(error);
      return;
    }

    if (!reducedMotion.matches || active.size) requestFrame();
    else lastFrame = null;
  }

  function releaseDrag() {
    if (!drag) return;
    const { id } = drag;
    drag = null;
    delete canvas.dataset.dragging;
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }

  function releasePad(id) {
    const press = padPointers.get(id);
    if (!press) return;
    const { button } = press;
    padPointers.delete(id);
    if (![...padPointers.values()].some((other) => other.button === button)) delete button.dataset.held;
    if (button.hasPointerCapture(id)) button.releasePointerCapture(id);
  }

  function clearControls() {
    keys.clear();
    releaseDrag();
    for (const id of padPointers.keys()) releasePad(id);
  }

  function showPainting(show) {
    comparing = show;
    original.setAttribute("aria-pressed", String(show));
    canvas.hidden = show;
    painting.hidden = !show;
    instructions.hidden = show;
    touchPad.hidden = show;
    if (show) {
      clearControls();
      cancelFrame();
    } else {
      requestFrame();
    }
  }

  function showFallback(error) {
    if (error) console.warn("Ultramarine Threshold renderer unavailable", error);
    scene = null;
    showPainting(true);
    actions.hidden = true;
    unavailable.hidden = false;
  }

  function initialize() {
    try {
      scene = window.UltramarineScene.create(canvas);
      if (!scene) throw new Error("WebGL context unavailable");
      actions.hidden = false;
      unavailable.hidden = true;
      showPainting(false);
    } catch (error) {
      showFallback(error);
    }
  }

  function allowKeyboardInput(event) {
    const target = event.target;
    return isWalkingView() && (target === document.body || target === canvas)
      && !event.altKey && !event.ctrlKey && !event.metaKey;
  }

  window.addEventListener("keydown", (event) => {
    const action = keyActions.get(event.key.toLowerCase());
    if (!action || !allowKeyboardInput(event)) return;
    event.preventDefault();
    if (!keys.has(action)) keys.set(action, performance.now());
    requestFrame();
  });

  window.addEventListener("keyup", (event) => {
    const action = keyActions.get(event.key.toLowerCase());
    if (!keys.has(action)) return;
    const started = keys.get(action);
    keys.delete(action);
    if (allowKeyboardInput(event)) finishTap(action, started);
  });

  canvas.addEventListener("pointerdown", (event) => {
    if (!isWalkingView() || drag || event.button !== 0) return;
    event.preventDefault();
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.dataset.dragging = "";
  });

  canvas.addEventListener("pointermove", (event) => {
    if (drag?.id !== event.pointerId) return;
    const sensitivity = event.pointerType === "touch" ? .006 : .004;
    look((event.clientX - drag.x) * sensitivity, (drag.y - event.clientY) * sensitivity);
    drag.x = event.clientX;
    drag.y = event.clientY;
    requestFrame();
  });

  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    canvas.addEventListener(type, (event) => {
      if (drag?.id === event.pointerId) releaseDrag();
    });
  }

  for (const button of touchPad.querySelectorAll("[data-move]")) {
    button.addEventListener("pointerdown", (event) => {
      if (!isWalkingView() || event.button !== 0) return;
      event.preventDefault();
      padPointers.set(event.pointerId, { button, started: performance.now() });
      button.setPointerCapture(event.pointerId);
      button.dataset.held = "";
      requestFrame();
    });

    button.addEventListener("pointerup", (event) => {
      const press = padPointers.get(event.pointerId);
      releasePad(event.pointerId);
      if (press && isWalkingView()) finishTap(button.dataset.move, press.started);
    });

    for (const type of ["pointercancel", "lostpointercapture"]) {
      button.addEventListener(type, (event) => releasePad(event.pointerId));
    }

    button.addEventListener("click", (event) => {
      if (event.detail === 0 && isWalkingView()) {
        advance(new Set([button.dataset.move]), stepTime);
        requestFrame();
      }
    });
  }

  original.addEventListener("click", () => {
    showPainting(!comparing);
    if (!comparing) canvas.focus({ preventScroll: true });
  });
  reset.addEventListener("click", () => {
    clearControls();
    Object.assign(camera, start);
    showPainting(false);
    canvas.focus({ preventScroll: true });
  });

  window.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "touch") document.body.classList.add("uses-touch");
  }, { passive: true });
  window.addEventListener("blur", clearControls);
  window.addEventListener("resize", requestFrame);
  reducedMotion.addEventListener("change", requestFrame);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      clearControls();
      cancelFrame();
    } else requestFrame();
  });
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    showFallback();
  });
  canvas.addEventListener("webglcontextrestored", initialize);

  initialize();
})();
