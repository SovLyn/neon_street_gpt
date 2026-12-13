import { emblem, icon } from './icons';
import { palettes, presets } from './themes';
import type { Actions, Settings } from './types';

function clock(minutes: number): string {
  return [Math.floor(minutes / 60), minutes % 60].map(n => String(n).padStart(2, '0')).join(':');
}

function swatches(index: number): string {
  return `<span class="swatches" aria-hidden="true">${palettes[index].neon.map(color => `<i style="background:${color}"></i>`).join('')}</span>`;
}

function popup(id: 'theme' | 'preset', label: string, graphic: string, rows: string[]): string {
  return `<div class="picker">
    <button data-testid="${id}" title="选择${label}" aria-controls="${id}-choices" aria-expanded="false">${graphic}${label}${icon('up')}</button>
    <div class="glass choices" id="${id}-choices" role="group" aria-label="选择${label}" hidden>
      ${rows.map((row, i) => `<button data-testid="${id}-${i}">${row}${icon('check')}</button>`).join('')}
    </div>
  </div>`;
}

export function createUI(root: HTMLElement, actions: Actions): { sync: (settings: Settings) => void } {
  root.innerHTML = `
    <div class="overlay">
      <header>
        <h1>${emblem}<span>霓虹街区<small>NEON STREET</small></span></h1>
        <button class="glass" data-testid="share" title="复制当前街景链接">${icon('share')}分享</button>
        <button class="glass" data-testid="photo" title="暂停并隐藏界面；C 切换色差，G 切换胶片颗粒，P 保存，Esc 返回">${icon('camera')}摄影模式</button>
      </header>
      <div class="glass link" hidden>
        <label>复制街景链接<input data-testid="share-url" readonly></label>
        <button title="关闭" aria-label="关闭">${icon('close')}</button>
      </div>
      <div class="bottom">
        <div class="hint">${icon('cursor')}点击招牌、路灯或水面<b>·</b>拖动环绕<b>·</b>滚轮缩放</div>
        <div class="glass dock" role="group" aria-label="街景控制" data-testid="dock">
          <div class="timeline">
            <time data-testid="clock"></time><button data-testid="auto"></button>
            <input data-testid="time" type="range" min="0" max="23.99" step="0.01" aria-label="时间" title="调整时间，暂停自动循环">
          </div>
          <div class="weather" role="group" aria-label="天气">
            <button data-testid="clear" title="晴天">${icon('sun')}晴</button>
            <button data-testid="rain" title="下雨">${icon('rain')}雨</button>
          </div>
          ${popup('theme', '配色', '<span class="current"></span>', palettes.map((p, i) => `${swatches(i)}${p.name}`))}
          ${popup('preset', '预设', icon('frames'), presets.map(p => `${swatches(p.theme)}${p.name}<small>${clock(p.hour * 60)}</small>${icon(p.rain ? 'rain' : 'sun')}`))}
          <button data-testid="shuffle" title="随机生成新街区">${icon('shuffle')}换一条街</button>
        </div>
      </div>
    </div>
    <div class="glass notice" role="status" hidden></div>`;

  const get = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const button = (id: string) => get<HTMLButtonElement>(`[data-testid="${id}"]`);
  const overlay = get('.overlay');
  const notice = get('.notice');
  const link = get('.link');
  const url = get<HTMLInputElement>('.link input');
  const time = get<HTMLInputElement>('input[type="range"]');
  const display = get('time');
  const auto = button('auto');
  const photo = button('photo');
  const share = button('share');
  const themeButtons = palettes.map((_, i) => button(`theme-${i}`));
  const presetButtons = presets.map((_, i) => button(`preset-${i}`));
  let playing = false;
  let hideNotice: number;

  function message(text: string, duration = 2400) {
    window.clearTimeout(hideNotice);
    notice.hidden = false;
    notice.textContent = text;
    notice.style.setProperty('--duration', `${duration}ms`);
    for (const animation of notice.getAnimations()) animation.currentTime = 0;
    hideNotice = window.setTimeout(() => { notice.hidden = true; }, duration);
  }

  let chroma = false;
  let grain = false;
  function photoTip() {
    message(`摄影模式　 C 色差：${chroma ? '开' : '关'}　 ·　 G 胶片颗粒：${grain ? '开' : '关'}　 ·　 P 保存 PNG　 ·　 Esc 返回`, 3600);
  }

  let open: HTMLButtonElement | undefined;
  function close(restore = false) {
    if (!open) return;
    const trigger = open;
    open = undefined;
    trigger.setAttribute('aria-expanded', 'false');
    get(`#${trigger.getAttribute('aria-controls')}`).hidden = true;
    if (restore) trigger.focus();
  }
  for (const id of ['theme', 'preset']) {
    const trigger = button(id);
    trigger.onclick = () => {
      const toggleOff = trigger === open;
      close();
      if (!toggleOff) {
        open = trigger;
        trigger.setAttribute('aria-expanded', 'true');
        get(`#${id}-choices`).hidden = false;
      }
    };
  }
  function dismissOutside(event: Event) {
    if (!(event.target instanceof Node)) return;
    if (!open?.parentElement?.contains(event.target)) close();
    if (!link.contains(event.target) && !share.contains(event.target)) link.hidden = true;
  }
  document.addEventListener('pointerdown', dismissOutside);
  document.addEventListener('focusin', dismissOutside);
  themeButtons.forEach((item, theme) => {
    item.onclick = () => { close(true); actions.change({ theme }); };
  });
  presetButtons.forEach((item, i) => {
    const { hour, rain, theme } = presets[i];
    item.onclick = () => { close(true); actions.change({ hour, rain, theme, auto: false }); };
  });
  time.oninput = () => actions.change({ hour: time.valueAsNumber, auto: false });
  auto.onclick = () => actions.change({ auto: !playing });
  button('clear').onclick = () => actions.change({ rain: false });
  button('rain').onclick = () => actions.change({ rain: true });
  button('shuffle').onclick = () => actions.change({ seed: crypto.getRandomValues(new Uint32Array(1))[0] });
  photo.onclick = () => actions.change({ photo: true });
  share.onclick = async () => {
    link.hidden = true;
    let address: string;
    try {
      address = await actions.share();
    } catch {
      if (!overlay.hidden) message('暂时无法生成链接，请重试');
      return;
    }
    try {
      await navigator.clipboard.writeText(address);
      if (!overlay.hidden) message('街景链接已复制');
    } catch {
      if (overlay.hidden) return;
      url.value = address;
      link.hidden = false;
      url.focus();
      url.select();
    }
  };
  url.onclick = () => url.select();
  get('.link button').onclick = () => { link.hidden = true; share.focus(); };
  document.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.repeat) return;
    if (event.key === 'Escape') {
      if (overlay.hidden) actions.change({ photo: false });
      else if (!link.hidden) { link.hidden = true; share.focus(); }
      else close(true);
    } else if (overlay.hidden) {
      const key = event.key.toLowerCase();
      switch (key) {
        case 'c': chroma = !chroma; break;
        case 'g': grain = !grain; break;
        case 'p': actions.exportPNG(); break;
        default: return;
      }
      event.preventDefault();
      if (key !== 'p') actions.setFilters(chroma, grain);
      photoTip();
    }
  });

  // The parent may mutate the same settings object every frame. Cache scalar values only.
  let minute = -1;
  let palette = -1;
  let wet: boolean | undefined;
  function sync(settings: Settings) {
    if (overlay.hidden !== settings.photo) {
      overlay.hidden = settings.photo;
      if (settings.photo) {
        close();
        link.hidden = true;
        get('.hint').hidden = true;
        photoTip();
      } else {
        chroma = grain = false;
        actions.setFilters(chroma, grain);
        notice.hidden = true;
        photo.focus();
      }
    }
    if (playing !== settings.auto || minute === -1) {
      playing = settings.auto;
      auto.innerHTML = icon(playing ? 'pause' : 'play');
      auto.title = playing ? '暂停时间循环' : '自动循环时间';
      auto.setAttribute('aria-label', auto.title);
      auto.setAttribute('aria-pressed', String(playing));
    }
    const nextMinute = Math.floor(settings.hour * 60 + 0.0001) % 1440;
    if (minute === nextMinute && wet === settings.rain && palette === settings.theme) return;
    if (minute !== nextMinute) {
      minute = nextMinute;
      display.textContent = clock(minute);
      time.setAttribute('aria-valuetext', display.textContent);
      if (Math.floor(time.valueAsNumber * 60 + 0.0001) !== minute) {
        time.valueAsNumber = Math.ceil(minute * 100 / 60) / 100;
      }
      time.style.setProperty('--progress', `${minute / 1439 * 100}%`);
    }
    if (wet !== settings.rain) {
      wet = settings.rain;
      button('clear').setAttribute('aria-pressed', String(!wet));
      button('rain').setAttribute('aria-pressed', String(wet));
    }
    if (palette !== settings.theme) {
      palette = settings.theme;
      root.style.setProperty('--accent', palettes[palette].neon[0]);
      get('.current').innerHTML = swatches(palette);
      button('theme').title = `选择配色：${palettes[palette].name}`;
      themeButtons.forEach((item, i) => item.setAttribute('aria-pressed', String(i === palette)));
    }
    presets.forEach((p, i) => {
      const match = p.theme === palette && p.rain === wet && p.hour * 60 === minute;
      presetButtons[i].setAttribute('aria-pressed', String(match));
    });
  }
  return { sync };
}
