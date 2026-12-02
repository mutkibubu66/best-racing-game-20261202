// Keyboard + mouse input. Keys are read as a live state object; clicks are
// delivered as events the screens consume once.

export function createInput(canvas) {
  const keys = Object.create(null);
  const pressed = [];
  const clicks = [];
  let anyKey = false;

  function onKeyDown(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
      e.preventDefault();
    }
    if (!keys[e.key]) pressed.push(e.key);
    keys[e.key] = true;
    anyKey = true;
  }
  function onKeyUp(e) {
    keys[e.key] = false;
  }
  function onPointerDown(e) {
    const rect = canvas.getBoundingClientRect();
    clicks.push({
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    });
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);

  return {
    keys,
    get up() { return !!(keys.ArrowUp || keys.w || keys.W); },
    get down() { return !!(keys.ArrowDown || keys.s || keys.S); },
    get left() { return !!(keys.ArrowLeft || keys.a || keys.A); },
    get right() { return !!(keys.ArrowRight || keys.d || keys.D); },
    get nitro() { return !!keys[' ']; },
    get anyKey() { return anyKey; },
    // Keys pressed since the last read (edge-triggered).
    takePressed() {
      const out = pressed.splice(0);
      anyKey = false;
      return out;
    },
    // Clicks since the last read, in canvas coordinates.
    takeClicks() {
      return clicks.splice(0);
    },
  };
}
