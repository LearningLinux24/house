export class InputManager {
  constructor() {
    this.keys = {
      forward: false,
      backward: false,
      left: false,
      right: false,
      sprint: false,
      jump: false
    };

    // Smooth analog movement vector for mobile touch joystick
    this.moveVector = { x: 0, y: 0 };

    this.actionListeners = new Map();
    this.init();
  }

  init() {
    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    window.addEventListener('keyup', (e) => this.onKeyUp(e));
    window.addEventListener('blur', () => this.resetKeys());
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) this.resetKeys();
      });
    }
  }

  resetKeys() {
    this.keys.forward = false;
    this.keys.backward = false;
    this.keys.left = false;
    this.keys.right = false;
    this.keys.sprint = false;
    this.keys.jump = false;
    this.moveVector.x = 0;
    this.moveVector.y = 0;
  }

  onKeyDown(e) {
    if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    // Keybinds help screen hotkey: '/' or '?'
    if (e.key === '?' || e.key === '/' || e.code === 'Slash') {
      if (e.repeat) return;
      e.preventDefault();
      this.emit('toggleKeybinds');
      return;
    }
    if (e.code === 'Escape') {
      if (!e.repeat) this.emit('closeKeybinds');
      return;
    }

    // Prevent default scroll on arrow keys / space
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }

    switch (e.code) {
      // Movement
      case 'KeyW':
      case 'ArrowUp':
        this.keys.forward = true;
        break;
      case 'KeyS':
      case 'ArrowDown':
        this.keys.backward = true;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        this.keys.left = true;
        break;
      case 'KeyD':
      case 'ArrowRight':
        this.keys.right = true;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        this.keys.sprint = true;
        break;
      case 'Space':
        this.keys.jump = true;
        break;

      // Hotkey Actions (debounced against auto-repeat)
      case 'KeyV':
        if (!e.repeat) this.emit('toggleView');
        break;
      case 'Digit5':
      case 'Numpad5':
      case 'KeyP':
        if (!e.repeat) this.emit('togglePOV');
        break;
      case 'KeyC':
        if (!e.repeat) this.emit('toggleRoof');
        break;
      case 'KeyL':
        if (!e.repeat) this.emit('toggleLabels');
        break;
      case 'KeyF':
        if (!e.repeat) this.emit('toggleFurniture');
        break;
      case 'KeyG':
        if (!e.repeat) this.emit('toggleGarage');
        break;
      case 'KeyE':
        if (!e.repeat) this.emit('interact');
        break;
      case 'KeyH':
        if (!e.repeat) this.emit('togglePrompts');
        break;
      case 'KeyR':
        if (!e.repeat) this.emit('resetPlayer');
        break;
      case 'KeyT':
        if (!e.repeat) this.emit('cycleLighting');
        break;
      case 'KeyB':
        if (!e.repeat) this.emit('togglePostFX');
        break;
      case 'KeyX':
        if (!e.repeat) this.emit('toggleExterior');
        break;

      // Floor Isolation Hotkeys (Dollhouse Overview)
      case 'Digit1':
      case 'Numpad1':
        if (!e.repeat) this.emit('filterFloor', 'ground_floor');
        break;
      case 'Digit2':
      case 'Numpad2':
        if (!e.repeat) this.emit('filterFloor', 'first_floor');
        break;
      case 'Digit3':
      case 'Numpad3':
      case 'Digit0':
      case 'Numpad0':
        if (!e.repeat) this.emit('filterFloor', 'all');
        break;
    }
  }

  onKeyUp(e) {
    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        this.keys.forward = false;
        break;
      case 'KeyS':
      case 'ArrowDown':
        this.keys.backward = false;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        this.keys.left = false;
        break;
      case 'KeyD':
      case 'ArrowRight':
        this.keys.right = false;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        this.keys.sprint = false;
        break;
      case 'Space':
        this.keys.jump = false;
        break;
    }
  }

  on(action, callback) {
    if (!this.actionListeners.has(action)) {
      this.actionListeners.set(action, []);
    }
    this.actionListeners.get(action).push(callback);
  }

  emit(action, data) {
    const list = this.actionListeners.get(action);
    if (list) {
      list.forEach(cb => cb(data));
    }
  }
}
