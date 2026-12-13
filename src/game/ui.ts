/**
 * Small PixiJS UI helpers shared by the HUD and overlays.
 */

import * as PIXI from 'pixi.js';
import { sfx } from './sound';

export interface ButtonOptions {
  width?: number;
  height?: number;
  fontSize?: number;
  fill?: number;
  stroke?: number;
  textColor?: number;
  radius?: number;
  glow?: number;
}

interface ResolvedButtonOptions {
  width: number;
  height: number;
  fontSize: number;
  fill: number;
  stroke: number;
  textColor: number;
  radius: number;
  glow: number;
}

const DEFAULTS: ResolvedButtonOptions = {
  width: 120,
  height: 34,
  fontSize: 13,
  fill: 0x1c2544,
  stroke: 0x5574b8,
  textColor: 0xf4f7ff,
  radius: 10,
  glow: 0x6ea8ff,
};

/** Minimum touch target (CSS px ≈ dp), expanded invisibly around small visuals. */
const MIN_TOUCH_TARGET = 48;

export class UIButton extends PIXI.Container {
  public readonly background: PIXI.Graphics;
  public readonly labelText: PIXI.Text;
  private enabled = true;
  private pressed = false;
  private hovered = false;
  private widthValue: number;
  private heightValue: number;
  private readonly options: ResolvedButtonOptions;

  constructor(label: string, onClick: () => void, options: ButtonOptions = {}) {
    super();
    this.options = { ...DEFAULTS, ...options };
    this.widthValue = this.options.width;
    this.heightValue = this.options.height;

    this.background = new PIXI.Graphics();
    this.labelText = new PIXI.Text({
      text: label,
      style: {
        fontFamily: 'Roboto, Arial',
        fontSize: this.options.fontSize,
        fill: this.options.textColor,
        fontWeight: 'bold',
      },
    });
    this.labelText.anchor.set(0.5);
    this.addChild(this.background, this.labelText);
    this.syncBackgroundPivot();

    this.eventMode = 'static';
    this.cursor = 'pointer';
    this.on('pointerover', () => {
      if (!this.enabled) return;
      this.hovered = true;
      this.redraw();
    });
    this.on('pointerout', () => {
      this.hovered = false;
      this.pressed = false;
      this.redraw();
    });
    this.on('pointerdown', () => {
      if (!this.enabled) return;
      this.pressed = true;
      this.redraw();
    });
    this.on('pointerup', () => {
      if (!this.enabled) return;
      const wasPressed = this.pressed;
      this.pressed = false;
      this.redraw();
      if (wasPressed) {
        sfx.click();
        onClick();
      }
    });
    this.on('pointerupoutside', () => {
      this.pressed = false;
      this.hovered = false;
      this.redraw();
    });
    this.on('pointercancel', () => {
      this.pressed = false;
      this.hovered = false;
      this.redraw();
    });

    this.applyHitArea();
    this.redraw();
  }

  get widthValuePx(): number {
    return this.widthValue;
  }

  get heightValuePx(): number {
    return this.heightValue;
  }

  setEnabled(value: boolean): void {
    if (this.enabled === value) return;
    this.enabled = value;
    this.cursor = value ? 'pointer' : 'default';
    this.redraw();
  }

  setLabel(label: string): void {
    this.labelText.text = label;
  }

  setSize(width: number, height: number): void {
    this.widthValue = width;
    this.heightValue = height;
    this.syncBackgroundPivot();
    this.applyHitArea();
    this.redraw();
  }

  /** Center the background on the button so press scaling shrinks in place. */
  private syncBackgroundPivot(): void {
    const cx = this.widthValue / 2;
    const cy = this.heightValue / 2;
    this.background.pivot.set(cx, cy);
    this.background.position.set(cx, cy);
  }

  setFontSize(size: number): void {
    this.labelText.style.fontSize = size;
  }

  /** Keep small visual buttons comfortable on touch screens without changing their look. */
  private applyHitArea(): void {
    const hitWidth = Math.max(this.widthValue, MIN_TOUCH_TARGET);
    const hitHeight = Math.max(this.heightValue, MIN_TOUCH_TARGET);
    this.hitArea = new PIXI.Rectangle(
      (this.widthValue - hitWidth) / 2,
      (this.heightValue - hitHeight) / 2,
      hitWidth,
      hitHeight
    );
  }

  private redraw(): void {
    const pressScale = this.enabled && this.pressed ? 0.96 : 1;
    this.background.scale.set(pressScale);
    this.labelText.scale.set(pressScale);
    let fill = this.enabled ? this.options.fill : 0x23293a;
    let stroke = this.enabled ? this.options.stroke : 0x42495d;
    const textColor = this.enabled ? this.options.textColor : 0x8d93a8;
    const glow = this.enabled ? this.options.glow : 0x000000;

    if (this.enabled && this.pressed) {
      fill = (fill & 0x0f0f0f) + 0x101010;
      stroke = 0x8fb3ff;
    } else if (this.enabled && this.hovered) {
      fill = (fill & 0x0f0f0f) + 0x141414;
    }

    this.background.clear();
    const lift = this.enabled && this.pressed ? 1.5 : 0;
    if (this.enabled) {
      this.background
        .roundRect(1, 2 + lift, this.widthValue - 2, this.heightValue - 2, this.options.radius)
        .fill({ color: glow, alpha: this.pressed ? 0.12 : 0.08 });
    }
    this.background
      .roundRect(0, lift, this.widthValue, this.heightValue, this.options.radius)
      .fill({ color: fill, alpha: this.enabled ? (this.pressed ? 0.9 : 0.94) : 0.94 })
      .stroke({ width: this.enabled && this.pressed ? 1.8 : 1.4, color: stroke, alpha: 0.95 });
    this.background
      .roundRect(2, 2 + lift, this.widthValue - 4, Math.max(4, this.heightValue * 0.4), Math.max(4, this.options.radius - 2))
      .fill({ color: 0xffffff, alpha: this.enabled ? (this.pressed ? 0.1 : 0.06) : 0.03 });

    this.labelText.style.fill = textColor;
    this.labelText.position.set(this.widthValue / 2, this.heightValue / 2 + lift);
  }
}

export function makeText(
  text: string,
  style: Partial<PIXI.TextStyleOptions> = {}
): PIXI.Text {
  return new PIXI.Text({
    text,
    style: {
      fontFamily: 'Roboto, Arial',
      fontSize: 14,
      fill: 0xffffff,
      ...style,
    },
  });
}

export function makePanel(x: number, y: number, width: number, height: number): PIXI.Graphics {
  const panel = new PIXI.Graphics();
  panel
    .roundRect(x + 4, y + 8, width - 8, height - 8, 20)
    .fill({ color: 0x000000, alpha: 0.2 });
  panel
    .roundRect(x, y, width, height, 20)
    .fill({ color: 0x121b35, alpha: 0.985 })
    .stroke({ width: 1.5, color: 0x5b74b3, alpha: 0.9 });
  panel
    .roundRect(x + 2, y + 2, width - 4, height - 4, 18)
    .stroke({ width: 1, color: 0xaec3ff, alpha: 0.1 });
  panel
    .roundRect(x + 10, y + 10, width - 20, Math.max(24, height * 0.18), 14)
    .fill({ color: 0xffffff, alpha: 0.03 });
  return panel;
}

export function formatStars(stars: number): string {
  const safe = Math.max(0, Math.min(3, Math.floor(stars)));
  return '★'.repeat(safe) + '☆'.repeat(3 - safe);
}

export function clearContainer(container: PIXI.Container): void {
  const removed = container.removeChildren();
  for (const child of removed) {
    child.destroy({ children: true });
  }
}
