import type { Palette, Settings } from './types';

export const palettes: Palette[] = [
  { name: '电光樱', neon: ['#ff438e', '#36e6ff', '#ffab50', '#9975ff'], horizon: '#534278', zenith: '#0b1030' },
  { name: '薄荷潮', neon: ['#2ef5be', '#63baff', '#e6ff85', '#25c7ee'], horizon: '#216075', zenith: '#051b35' },
  { name: '琥珀夜', neon: ['#ffad48', '#ff644c', '#ffe6a1', '#fe8788'], horizon: '#985364', zenith: '#241633' },
  { name: '紫罗兰', neon: ['#bb8bff', '#768aff', '#fa69ed', '#8afffb'], horizon: '#674791', zenith: '#180e38' },
];

type Preset = Pick<Settings, 'hour' | 'rain' | 'theme'> & { name: string };
export const presets: Preset[] = [
  { name: '樱色夜雨', hour: 21.5, rain: true, theme: 0 },
  { name: '晴空午后', hour: 14, rain: false, theme: 1 },
  { name: '落日余晖', hour: 18.25, rain: false, theme: 2 },
  { name: '凌晨微光', hour: 4.75, rain: true, theme: 3 },
];
