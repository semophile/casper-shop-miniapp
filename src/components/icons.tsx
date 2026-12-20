// Иконки: тонкая линия, круглые концы — как нитка.
import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };
const base = (size = 20): SVGProps<SVGSVGElement> => ({
  width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
  stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round',
});

export const IconSearch = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4 4" /></svg>
);
/** Крестик-стежок: как шов на голове персонажа */
export const IconCross = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></svg>
);
export const IconArrow = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M5 12h13M13 6.5l5.5 5.5-5.5 5.5" /></svg>
);
export const IconChevron = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M9.5 5.5l6.5 6.5-6.5 6.5" /></svg>
);
export const IconBack = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M14.5 5.5L8 12l6.5 6.5" /></svg>
);
export const IconSort = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M7 5v14M4 16l3 3 3-3M17 19V5M14 8l3-3 3 3" /></svg>
);
export const IconCheck = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
);
export const IconHanger = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M12 8.5c0-1.6 2.6-1.6 2.6-3.2A2.6 2.6 0 0 0 9.4 5.3" /><path d="M12 8.5L3.4 15.2c-.9.7-.4 2.3.8 2.3h15.6c1.2 0 1.7-1.6.8-2.3z" /></svg>
);
export const IconParcel = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M12 3l8 4.2v9.6L12 21l-8-4.2V7.2z" /><path d="M4 7.2l8 4.3 8-4.3M12 11.5V21" strokeDasharray="2.2 2.2" /></svg>
);
export const IconPlus = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M12 5v14M5 12h14" /></svg>
);
export const IconChat = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M20 11.5a7.5 7.5 0 0 1-11 6.6L4 19.5l1.4-4.6A7.5 7.5 0 1 1 20 11.5z" /></svg>
);
export const IconStar = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M12 4l2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z" /></svg>
);
export const IconExternal = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M14 5h5v5M19 5l-8 8M18 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h4" /></svg>
);
export const IconUp = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M6 14l6-6 6 6" /></svg>
);
export const IconDown = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M6 10l6 6 6-6" /></svg>
);
export const IconLeft = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M14 6l-6 6 6 6" /></svg>
);
export const IconRight = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M10 6l6 6-6 6" /></svg>
);
export const IconTrash = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5" /></svg>
);
export const IconPinch = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M4 4l5 5M4 4v4M4 4h4M20 20l-5-5M20 20v-4M20 20h-4" /></svg>
);
export const IconGear = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M8 8l8 8M16 8l-8 8" /><circle cx="12" cy="12" r="8.5" strokeDasharray="3 2.6" /></svg>
);
