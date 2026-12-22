/* One input model for the globe, lunar terrain and walk-through paintings. */
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const it = document.documentElement.lang === 'it';
  const clamp = (value, limit = 1) => Math.max(-limit, Math.min(limit, value));

  // The key order in each pair matches the two labels in the guide.
  const pairs = [
    ['w', 's', 'forward', 'back', it ? 'Avanti / indietro' : 'Forward / back'],
    ['a', 'd', 'left', 'right', it ? 'Spostati a sinistra / destra' : 'Move left / right'],
    ['e', 'q', 'up', 'down', it ? 'Sali / scendi' : 'Rise / descend'],
    ['j', 'l', 'turnLeft', 'turnRight', it ? 'Gira a sinistra / destra' : 'Turn left / right'],
    ['i', 'k', 'lookUp', 'lookDown', it ? 'Guarda in alto / in basso' : 'Look up / down']
  ];
  const bindings = new Map([
    ['arrowup', 'forward'], ['arrowdown', 'back'], ['arrowleft', 'left'], ['arrowright', 'right'],
    ['shift', 'fast']
  ]);
  for (const [a, b, first, second] of pairs) {
    bindings.set(a, first);
    bindings.set(b, second);
  }

  function showGuide() {
    const rows = pairs.map(([a, b, , , label]) =>
      `<div><dt><kbd>${a.toUpperCase()}</kbd> <kbd>${b.toUpperCase()}</kbd></dt><dd>${label}</dd></div>`
    ).join('');
    const touch = it
      ? 'Tieni premute le frecce per muoverti e + o − per salire o scendere. Trascina la scena con un altro dito per guardarti intorno.'
      : 'Hold the arrows to move and + or − to rise or descend. Drag the scene with another finger to look around as you move.';
    const keyboard = it
      ? 'Puoi anche muoverti con le frecce e guardarti intorno trascinando la scena con il mouse. Tieni premuto Maiusc per accelerare. Premi R per tornare alla partenza.'
      : 'You can also move with the arrow keys and drag with the mouse to look around. Hold Shift to go faster. Press R to return to the start.';
    const gamepad = it
      ? 'Premi un pulsante per attivarlo. Usa la leva per muoverti. Su un gamepad standard puoi anche usare la croce direzionale, guardarti intorno con la leva destra e salire con RB/R1 o scendere con LB/L1.'
      : 'Press a button to activate it. Move with the stick. On a standard gamepad you can also move with the D-pad, look with the right stick, rise with RB/R1 and descend with LB/L1.';
    const table = `<dl class="movement-keys">${rows}</dl>`;
    byId('welcomeControls').innerHTML = `
      <div class="quick-keys">${table}</div>
      <p class="quick-touch">${touch}</p>
      <p class="more-controls">${it ? 'Seleziona ? per tutti i comandi.' : 'Select ? for all controls, including joystick support.'}</p>`;
    byId('helpControls').innerHTML = `
      <div><h3>${it ? 'Tastiera e mouse' : 'Keyboard and mouse'}</h3>
      ${table}<p>${keyboard}</p></div>
      <div class="touch-help"><h3>${it ? 'Schermo tattile' : 'Touchscreen'}</h3><p>${touch}</p></div>
      <div><h3>${it ? 'Joystick e gamepad' : 'Joystick and gamepad'}</h3><p>${gamepad}</p></div>`;
  }
  showGuide();

  // Standard Gamepad indices follow the W3C mapping. A raw joystick can
  // have a throttle on axis 2, so only use its first two movement axes.
  function stick(axes, index) {
    const x = axes[index] || 0, y = axes[index + 1] || 0;
    const length = Math.hypot(x, y), deadZone = 0.16;
    if (length <= deadZone) return [0, 0];
    const factor = (Math.min(length, 1) - deadZone) / ((1 - deadZone) * length);
    return [x * factor, -y * factor];
  }

  function readGamepad() {
    let pads;
    try {
      pads = navigator.getGamepads?.();
    } catch {
      // Some embedded browsers deny Gamepad access. Other inputs still work.
      return null;
    }
    if (!pads) return null;
    for (const pad of pads) {
      if (!pad || !pad.connected) continue;
      let [right, forward] = stick(pad.axes, 0);
      let rise = 0, turn = 0, tilt = 0;
      if (pad.mapping === 'standard') {
        const press = index => pad.buttons[index]?.pressed ? 1 : 0;
        right = press(15) - press(14) || right;
        forward = press(12) - press(13) || forward;
        rise = press(5) - press(4);
        [turn, tilt] = stick(pad.axes, 2);
      }
      if (forward || right || rise || turn || tilt) return { forward, right, rise, turn, tilt };
    }
    return null;
  }

  function create({ canvas, enterLabel, reset, onEnter, onOriginal }) {
    const welcome = byId('welcome'), help = byId('help'), original = byId('original');
    const enter = byId('enter'), error = byId('error');
    const buttons = [...document.querySelectorAll('.touch-controls [data-move]')];
    const keys = new Map(), fingers = new Map(), pulses = new Map();
    // Keep a brief press until the camera has sampled it at least once.
    const pending = new Map();
    const modal = () => [welcome, help, original].find(dialog => !dialog.hidden);
    let look = null, dragX = 0, dragY = 0, last = null, focused = document.hasFocus();
    let waitForNeutral = false;

    function clear() {
      keys.clear();
      fingers.clear();
      pulses.clear();
      pending.clear();
      buttons.forEach(button => button.classList.remove('pressed'));
      look = null;
      dragX = dragY = 0;
      last = null;
      waitForNeutral = true;
    }

    function open(dialog) {
      clear();
      dialog.hidden = false;
      dialog.querySelector('.modal-card').scrollTop = 0;
      dialog.querySelector('button').focus({ preventScroll: true });
    }

    function close(dialog) {
      dialog.hidden = true;
      byId(dialog === help ? 'helpBtn' : 'originalBtn').focus({ preventScroll: true });
    }

    enter.textContent = enterLabel;
    enter.disabled = false;
    enter.focus({ preventScroll: true });
    enter.addEventListener('click', () => {
      welcome.hidden = true;
      onEnter();
      canvas.focus({ preventScroll: true });
      setTimeout(() => byId('hint').classList.add('fade'), 9000);
    });
    byId('helpBtn').addEventListener('click', () => open(help));
    byId('originalBtn').addEventListener('click', () => {
      onOriginal?.();
      open(original);
    });
    byId('resetBtn').addEventListener('click', () => {
      clear();
      reset();
      help.hidden = true;
      canvas.focus({ preventScroll: true });
    });
    for (const dialog of [help, original]) {
      dialog.querySelector('[data-close]').addEventListener('click', () => close(dialog));
      dialog.addEventListener('click', event => { if (event.target === dialog) close(dialog); });
    }

    window.addEventListener('keydown', event => {
      if (!error.hidden || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
      const key = event.key.toLowerCase(), dialog = modal();
      if (key === 'escape') {
        if (dialog && dialog !== welcome) close(dialog);
        clear();
        return;
      }
      if (dialog) {
        if (key !== 'tab') return;
        const items = [...dialog.querySelectorAll('button:not([disabled]),a[href]')];
        const first = items[0], end = items[items.length - 1];
        if (!dialog.contains(document.activeElement) ||
            document.activeElement === (event.shiftKey ? first : end)) {
          event.preventDefault();
          (event.shiftKey ? end : first).focus();
        }
        return;
      }
      if (key === '?' && !event.repeat) {
        open(help);
      } else if (key === 'r' && !event.repeat) {
        clear();
        reset();
      } else if (bindings.has(key)) {
        // Do not suppress Shift+Tab or restart on auto-repeat after a dialog.
        if (key !== 'shift') event.preventDefault();
        if (!event.repeat) {
          const id = event.code || key;
          keys.set(id, bindings.get(key));
          pending.set(id, [bindings.get(key)]);
        }
      }
    });
    window.addEventListener('keyup', event => keys.delete(event.code || event.key.toLowerCase()));
    window.addEventListener('blur', () => { focused = false; clear(); });
    window.addEventListener('focus', () => { focused = true; });
    window.addEventListener('pagehide', clear);
    document.addEventListener('visibilitychange', () => {
      focused = document.hasFocus();
      clear();
    });

    // Each pointer owns only its action. One thumb can steer while another
    // changes the viewing angle, even if a finger slides off its original target.
    canvas.addEventListener('pointerdown', event => {
      if (modal() || look || event.button !== 0) return;
      event.preventDefault();
      canvas.setPointerCapture(event.pointerId);
      const sensitivity = event.pointerType === 'touch'
        ? Math.PI / Math.max(360, Math.min(canvas.clientWidth, canvas.clientHeight))
        : 0.0045;
      look = { id: event.pointerId, x: event.clientX, y: event.clientY, sensitivity };
    });
    canvas.addEventListener('pointermove', event => {
      if (event.pointerId !== look?.id) return;
      dragX += (event.clientX - look.x) * look.sensitivity;
      dragY -= (event.clientY - look.y) * look.sensitivity;
      look.x = event.clientX;
      look.y = event.clientY;
    });
    function updateButtons() {
      for (const button of buttons) {
        const action = button.dataset.move;
        button.classList.toggle('pressed', [...fingers.values()].some(actions => actions.includes(action)));
      }
    }
    function release(event) {
      if (look?.id === event.pointerId) look = null;
      if (fingers.delete(event.pointerId)) {
        if (event.type !== 'pointerup') pending.delete(event.pointerId);
        updateButtons();
      }
    }
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      window.addEventListener(type, release, true);
    }
    for (const group of document.querySelectorAll('.touch-controls > div')) {
      const isPad = group.classList.contains('pad');
      function steer(event) {
        const box = group.getBoundingClientRect();
        const x = (event.clientX - box.left) / box.width - 0.5;
        const y = (event.clientY - box.top) / box.height - 0.5;
        const actions = [];
        if (isPad) {
          if (Math.abs(x) > 0.17) actions.push(x > 0 ? 'right' : 'left');
          if (Math.abs(y) > 0.17) actions.push(y > 0 ? 'back' : 'forward');
        } else {
          actions.push(y > 0 ? 'down' : 'up');
        }
        if (event.type === 'pointerdown' || pending.has(event.pointerId)) {
          pending.set(event.pointerId, actions);
        }
        fingers.set(event.pointerId, actions);
        updateButtons();
      }
      group.addEventListener('pointerdown', event => {
        if (modal() || event.button !== 0) return;
        event.preventDefault();
        group.setPointerCapture(event.pointerId);
        steer(event);
      });
      group.addEventListener('pointermove', event => {
        if (fingers.has(event.pointerId)) steer(event);
      });
      group.addEventListener('contextmenu', event => event.preventDefault());
    }
    // A keyboard or assistive-technology click supplies a short nudge.
    for (const button of buttons) {
      button.addEventListener('click', event => {
        if (!modal() && event.detail === 0) pulses.set(button.dataset.move, performance.now() + 220);
      });
    }

    // Distances are in local scene units, angles in radians. All three
    // renderers apply the same increments in their own terrain coordinates.
    function step(time, pitch) {
      if (!focused || document.hidden || !error.hidden || modal()) return null;
      const dt = last === null ? 0 : Math.max(0, Math.min((time - last) / 1000, 0.1));
      last = time;
      const held = new Set(keys.values());
      for (const actions of fingers.values()) for (const action of actions) held.add(action);
      for (const actions of pending.values()) for (const action of actions) held.add(action);
      if (dt > 0) pending.clear();
      for (const [action, until] of pulses) {
        if (time < until) held.add(action);
        else pulses.delete(action);
      }
      const pad = readGamepad();
      if (!pad) waitForNeutral = false;
      const axis = (plus, minus, name) => clamp(
        Number(held.has(plus)) - Number(held.has(minus)) + (waitForNeutral ? 0 : pad?.[name] || 0)
      );
      const f = axis('forward', 'back', 'forward'), r = axis('right', 'left', 'right');
      const v = axis('up', 'down', 'rise');
      const travel = (held.has('fast') ? 10 : 5) * dt / Math.max(1, Math.hypot(f, r, v));
      const turn = dragX + axis('turnRight', 'turnLeft', 'turn') * dt * 1.3;
      const tilt = dragY + axis('lookUp', 'lookDown', 'tilt') * dt * 1.1;
      dragX = dragY = 0;
      return { forward: f * travel, right: r * travel, rise: v * travel, turn,
        pitch: clamp(pitch + tilt, 1.35), dt };
    }
    return { step };
  }
  window.MonticoControls = { create };
})();
