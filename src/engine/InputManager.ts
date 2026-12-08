export interface TouchControlState {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  nitro: boolean;
}

export class InputManager {
  private heldKeys = new Set<string>();
  private justPressedKeys = new Set<string>();
  public touchState: TouchControlState = {
    throttle: false,
    brake: false,
    left: false,
    right: false,
    nitro: false,
  };

  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onBlurBound: () => void;
  private onVisibilityChangeBound: () => void;

  constructor() {
    this.onKeyDownBound = this.handleKeyDown.bind(this);
    this.onKeyUpBound = this.handleKeyUp.bind(this);
    this.onBlurBound = this.clearHeld.bind(this);
    this.onVisibilityChangeBound = () => {
      if (document.hidden) this.clearHeld();
    };

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
    document.addEventListener('visibilitychange', this.onVisibilityChangeBound);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const code = e.code;
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    if (!this.heldKeys.has(code)) {
      this.justPressedKeys.add(code);
    }
    this.heldKeys.add(code);
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.heldKeys.delete(e.code);
  }

  public clearHeld(): void {
    this.heldKeys.clear();
    this.touchState.throttle = false;
    this.touchState.brake = false;
    this.touchState.left = false;
    this.touchState.right = false;
    this.touchState.nitro = false;
  }

  public isHeld(code: string): boolean {
    return this.heldKeys.has(code);
  }

  public consumeJustPressed(code: string): boolean {
    if (this.justPressedKeys.has(code)) {
      this.justPressedKeys.delete(code);
      return true;
    }
    return false;
  }

  public clearJustPressed(): void {
    this.justPressedKeys.clear();
  }

  public getThrottle(): number {
    return this.heldKeys.has('KeyW') ||
      this.heldKeys.has('ArrowUp') ||
      this.touchState.throttle
      ? 1
      : 0;
  }

  public getBrake(): number {
    return this.heldKeys.has('KeyS') ||
      this.heldKeys.has('ArrowDown') ||
      this.touchState.brake
      ? 1
      : 0;
  }

  public getSteer(): number {
    const left =
      this.heldKeys.has('KeyA') ||
      this.heldKeys.has('ArrowLeft') ||
      this.touchState.left;
    const right =
      this.heldKeys.has('KeyD') ||
      this.heldKeys.has('ArrowRight') ||
      this.touchState.right;
    if (left && !right) return 1;
    if (right && !left) return -1;
    return 0;
  }

  public isHandbrake(): boolean {
    return this.heldKeys.has('Space');
  }

  public isNitro(): boolean {
    return (
      this.heldKeys.has('ShiftLeft') ||
      this.heldKeys.has('ShiftRight') ||
      this.touchState.nitro
    );
  }

  public isHorn(): boolean {
    return this.heldKeys.has('KeyH');
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    document.removeEventListener('visibilitychange', this.onVisibilityChangeBound);
  }
}
