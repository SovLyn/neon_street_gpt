const paths = {
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.5 6.8-4m-6.8 7 6.8 4"/>',
  camera: '<path d="M4 7h3l2-3h6l2 3h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="4"/>',
  play: '<path fill="currentColor" stroke="none" d="M6 4.9q0-2 1.8-1l12 7.1q1.7 1 0 2l-12 7.1q-1.8 1-1.8-1Z"/>',
  pause: '<path stroke-width="3.5" d="M8 5v14m8-14v14"/>',
  sun: '<circle cx="12" cy="12" r="4.5"/><path d="M12 1.5V4m0 16v2.5M1.5 12H4m16 0h2.5M4.6 4.6l1.8 1.8m11.2 11.2 1.8 1.8m0-14.8-1.8 1.8M6.4 17.6l-1.8 1.8"/>',
  rain: '<path d="M5 15a4.5 4.5 0 0 1 .7-8.6 6.4 6.4 0 0 1 12 1.1 4 4 0 0 1 1.2 7.6M9 14l-2 5m7-5-3 8m7-5-1 3"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  frames: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  shuffle: '<path d="M3 6h2q3 0 5 4l4 6q1.5 2 4 2h3m-4-4 4 4-4 4M3 18h2q2.5 0 4-3m5-6q1.5-3 4-3h3m-4-4 4 4-4 4"/>',
  cursor: '<path d="m5 4 15 8-6 1.5L11 20Z"/><path d="m15 16 5 5"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  close: '<path d="m6 6 12 12m0-12L6 18"/>',
};

export function icon(name: keyof typeof paths): string {
  return `<svg aria-hidden="true" class="icon ${name}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`;
}

export const emblem = `<svg class="emblem" viewBox="0 0 60 54" aria-hidden="true" fill="currentColor">
  <path d="M13 9a23 23 0 0 1 34 0ZM9 15q.8-2 2.5-4h37q1.7 2 2.5 4Zm-1.6 6 .8-3.6h43.6l.8 3.6ZM7 27v-3h46v3Zm1 6-.6-2.5h45.2L52 33Zm3 6-1.2-2h40.4L49 39Z"/>
  <path stroke="currentColor" stroke-linejoin="round" stroke-width="2.2" fill="#100b24" d="M2 45h4V30h7v6h4V19h8v24h5V31h6V15h8v24h4V27h6v18h4"/>
  <path stroke="currentColor" stroke-width="2" d="M40 15V9M21 19v-5M2 45h56M10 49h40m-32 4h24M21 23v3m0 3v3m19-13v3m0 3v3"/>
</svg>`;
