// Единая конфигурация фона: парящие сигареты с живым дымом и английские булавки.
// Размеры — в долях «единицы» U = min(ширина экрана, 520px); X — доля ширины,
// Y — доля периода слоя.

export type AssetKind = 'cigBrown' | 'cigWhite' | 'pin';
export type LayerName = 'far' | 'mid' | 'near';

export interface AssetConfig {
  src: string;
  /** откуда идёт дым (доли текстуры, 0..1) */
  emitter?: [number, number];
  /** центр огонька — для свечения */
  ember?: [number, number];
  /** «масса» для физики пальца: тяжелее — меньше отлетает */
  mass: number;
}

export interface LayerConfig {
  speed: number;     // скорость относительно прокрутки
  period: number;    // период повторения, в высотах экрана
  amplitude: number; // сила автономного парения
  reaction: number;  // реакция на скорость прокрутки
  blur: number;      // размытие текстуры (глубина)
  tint: number;      // яркость: дальние темнее
  smoke: number;     // плотность дыма слоя
}

export interface SlotConfig {
  kind: AssetKind;
  layer: LayerName;
  x: number;
  y: number;
  size: number;   // длинная сторона, в U
  rot: number;    // градусы
  flip?: boolean;
  opacity: number;
}

export interface ParallaxConfig {
  assets: Record<AssetKind, AssetConfig>;
  layers: Record<LayerName, LayerConfig>;
  slots: SlotConfig[];
  maxDpr: number;
  lowPowerDpr: number;
  wind: { stiffness: number; damping: number; gain: number; max: number };
  drift: { stiffness: number; damping: number; gain: number; max: number };
  /** взаимодействие с пальцем */
  touch: { radius: number; push: number; repel: number; spin: number; homeSpring: number; drag: number; angularDrag: number };
  smoke: {
    ribbons: number;      // струек на сигарету
    rate: number;         // точек в секунду на струйку
    life: number;         // сек
    buoyancy: number;     // px/s² вверх
    turbulence: number;   // сила вихрей
    widthStart: number;   // px
    widthGrow: number;    // px в секунду
    alpha: number;
  };
}

export const PARALLAX_CONFIG: ParallaxConfig = {
  assets: {
    cigBrown: { src: '/img/cig-brown.webp', emitter: [0.035, 0.36], ember: [0.075, 0.45], mass: 1 },
    cigWhite: { src: '/img/cig-white.webp', emitter: [0.04, 0.4], ember: [0.11, 0.55], mass: 1.1 },
    pin: { src: '/img/pin.webp', mass: 0.8 },
  },
  layers: {
    far:  { speed: 0.14, period: 1.5,  amplitude: 0.6, reaction: 0.45, blur: 1.3,  tint: 0.62, smoke: 0.45 },
    mid:  { speed: 0.32, period: 1.75, amplitude: 0.8, reaction: 0.75, blur: 0.35, tint: 0.82, smoke: 0.75 },
    near: { speed: 0.56, period: 2.15, amplitude: 1.0, reaction: 1.0,  blur: 0.0,  tint: 1.0,  smoke: 1.0 },
  },
  slots: [
    // y — доля периода слоя; при прокрутке 0 видимы примерно 0.25…0.75
    // ближний слой
    { kind: 'cigWhite', layer: 'near', x: 0.52, y: 0.4,  size: 0.46, rot: -16, opacity: 0.85 },
    { kind: 'pin',      layer: 'near', x: 0.92, y: 0.7,  size: 0.34, rot: 32,  opacity: 0.8 },
    { kind: 'cigBrown', layer: 'near', x: 0.16, y: 0.9,  size: 0.42, rot: 24,  opacity: 0.82, flip: true },
    // средний слой
    { kind: 'cigBrown', layer: 'mid',  x: 0.76, y: 0.28, size: 0.38, rot: 14,  opacity: 0.68, flip: true },
    { kind: 'pin',      layer: 'mid',  x: 0.1,  y: 0.6,  size: 0.25, rot: -48, opacity: 0.6 },
    { kind: 'cigWhite', layer: 'mid',  x: 0.62, y: 0.95, size: 0.33, rot: 168, opacity: 0.62 },
    { kind: 'cigWhite', layer: 'mid',  x: 0.26, y: 0.12, size: 0.3,  rot: -34, opacity: 0.6, flip: true },
    // дальний слой — мелко и темнее
    { kind: 'cigBrown', layer: 'far',  x: 0.24, y: 0.26, size: 0.25, rot: -24, opacity: 0.45 },
    { kind: 'pin',      layer: 'far',  x: 0.6,  y: 0.52, size: 0.17, rot: 70,  opacity: 0.4 },
    { kind: 'cigWhite', layer: 'far',  x: 0.42, y: 0.8,  size: 0.21, rot: 22,  opacity: 0.42, flip: true },
    { kind: 'cigBrown', layer: 'far',  x: 0.84, y: 0.64, size: 0.2,  rot: -40, opacity: 0.4 },
  ],
  maxDpr: 2,
  lowPowerDpr: 1.25,
  wind: { stiffness: 34, damping: 6.5, gain: 1 / 2400, max: 1.35 },
  drift: { stiffness: 22, damping: 7.5, gain: 0.018, max: 70 },
  touch: { radius: 54, push: 0.9, repel: 260, spin: 0.85, homeSpring: 0.9, drag: 1.5, angularDrag: 1.1 },
  smoke: {
    ribbons: 2,
    rate: 38,
    life: 3.8,
    buoyancy: 46,
    turbulence: 118,
    widthStart: 2.2,
    widthGrow: 18,
    alpha: 1.05,
  },
};
