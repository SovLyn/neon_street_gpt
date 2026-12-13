import { readFile } from 'node:fs/promises';
import { expect, test, type Download, type Page } from '@playwright/test';
import type { Settings } from '../web/types';

type State = Settings & { elapsed: number; night: number; wet: number; ripples: number };
type Picker = (kind: 'sign' | 'lamp' | 'water') => { x: number; y: number } | null;

// Check the actual exported WebGL frame, not an image of the HTML overlay.
async function checkPhoto(page: Page, download: Download) {
  const png = await readFile(await download.path());
  expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  const deviation = await page.evaluate(async data => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const sample = document.createElement('canvas');
    sample.width = 64;
    sample.height = 36;
    const ctx = sample.getContext('2d')!;
    ctx.drawImage(image, 0, 0, sample.width, sample.height);
    const { data: pixels } = ctx.getImageData(0, 0, sample.width, sample.height);
    let sum = 0, squares = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const brightness = (pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3;
      sum += brightness;
      squares += brightness ** 2;
    }
    const count = pixels.length / 4;
    return Math.sqrt(squares / count - (sum / count) ** 2);
  }, png.toString('base64'));
  expect(deviation, 'PNG brightness standard deviation').toBeGreaterThan(5);
}

// Compare only the WebGL surface, never the clock, tips or other DOM overlays.
async function frameChanged(page: Page) {
  return page.locator('#scene').evaluate(async element => {
    await new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done())));
    const canvas = element as HTMLCanvasElement & { previous?: string };
    const current = canvas.toDataURL();
    const different = current !== canvas.previous;
    canvas.previous = current;
    return different;
  });
}

test('pointer hits change the rendered sign, lamp and water, even without ambient motion', async ({ page }) => {
  // Keep drawing, but give the simulation zero delta: no traffic, waves or rain
  // motion can satisfy these assertions in place of actual click feedback.
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = callback => raf(() => callback(0));
  });
  await page.goto('./?qa');
  const scene = page.locator('#scene');
  await expect(scene).toHaveAttribute('data-ready', 'true', { timeout: 45_000 });
  await frameChanged(page);
  expect(await frameChanged(page), 'stationary baseline').toBe(false);
  for (const kind of ['sign', 'lamp', 'lamp', 'water'] as const) {
    const point = await page.evaluate(target => {
      const { __pick } = window as Window & { __pick?: Picker };
      if (!__pick) throw new Error('QA picking unavailable');
      return __pick(target);
    }, kind);
    if (!point) throw new Error(`No visible ${kind} target`);
    await page.mouse.click(point.x, point.y);
    await expect(scene).toHaveAttribute('data-hit', kind);
    expect(await frameChanged(page), `${kind} click should visibly change the frame`).toBe(true);
  }
  const state: State = JSON.parse((await scene.getAttribute('data-state'))!);
  expect(state.ripples).toBe(1);
  expect(state.elapsed).toBe(0);
});

test('production street: WASM, photography, controls and shared URL', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.stack ?? error.message));
  page.on('console', message => {
    if (message.type() === 'error' || /shader error|VALIDATE_STATUS false|context lost/i.test(message.text())) {
      errors.push(message.text());
    }
  });
  const scene = page.locator('#scene');
  const state = async (): Promise<State> => JSON.parse((await scene.getAttribute('data-state'))!);
  const ui = (id: string) => page.getByTestId(id);

  try {
    await test.step('initialize WASM with malformed URL fields and preserve the valid hour', async () => {
      const [wasm] = await Promise.all([
        page.waitForResponse(response => new URL(response.url()).pathname.endsWith('.wasm')),
        page.goto('./?qa&seed=bad&theme=0x2&rain=00&hour=21.25'),
      ]);
      expect(wasm.ok(), wasm.url()).toBe(true);
      await expect(scene).toHaveAttribute('data-ready', 'true', { timeout: 45_000 });
      await expect(ui('share-url')).toBeHidden();
      await expect.poll(async () => (await state()).elapsed).toBeGreaterThan(0);
      const initial = await state();
      expect(initial).toMatchObject({ seed: 91, theme: 0, rain: true, hour: 21.25, auto: false });
      expect(initial.night).toBeGreaterThan(0.9);
    });

    await test.step('pause across frames, export with P and resume with Escape', async () => {
      await ui('photo').click();
      await expect(ui('dock')).toBeHidden();
      const frozen = await state();
      expect(frozen.photo).toBe(true);
      await frameChanged(page);
      expect(await frameChanged(page), 'frozen photo').toBe(false);
      for (const key of ['c', 'g']) {
        await page.keyboard.press(key);
        expect(await frameChanged(page), `filter ${key}`).toBe(true);
      }
      const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('p')]);
      await checkPhoto(page, download);
      await page.evaluate(() => new Promise<void>(resolve => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }));
      expect((await state()).elapsed).toBe(frozen.elapsed);
      await page.keyboard.press('Escape');
      await expect(ui('dock')).toBeVisible();
      await expect.poll(async () => (await state()).elapsed).toBeGreaterThan(frozen.elapsed);
    });

    await test.step('advance WASM time automatically, then stop it with the slider', async () => {
      const { hour } = await state();
      await ui('auto').click();
      await expect(ui('auto')).toHaveAttribute('aria-pressed', 'true');
      await expect.poll(async () => (await state()).hour).toBeGreaterThan(hour);
      await ui('time').fill('12');
      await expect(ui('auto')).toHaveAttribute('aria-pressed', 'false');
      await expect.poll(state).toMatchObject({ hour: 12, night: 0, auto: false });
      const manual = await state();
      await expect.poll(async () => {
        const next = await state();
        return next.elapsed > manual.elapsed ? next.hour : null;
      }).toBe(12);
    });

    await test.step('change UI palette and WASM weather', async () => {
      await ui('theme').click();
      await ui('theme-1').click();
      await expect.poll(state).toMatchObject({ theme: 1 });
      await expect(ui('theme')).toHaveAttribute('title', /薄荷潮/);
      await expect(page.locator('#ui')).toHaveCSS('--accent', '#2ef5be');
      await ui('clear').click();
      await expect.poll(async () => (await state()).wet).toBeLessThan(1);
      const dry = await state();
      expect(dry.rain).toBe(false);
      await ui('rain').click();
      await expect.poll(state).toMatchObject({ rain: true });
      await expect.poll(async () => (await state()).wet).toBeGreaterThan(dry.wet);
    });

    await test.step('apply sunset, shuffle, share and reload the serialized street', async () => {
      const sunset = { hour: 18.25, theme: 2, rain: false };
      await ui('preset').click();
      await ui('preset-2').click();
      await expect.poll(state).toMatchObject(sunset);
      const previous = (await state()).seed;
      await ui('shuffle').click();
      await expect.poll(async () => (await state()).seed).not.toBe(previous);
      const { seed } = await state();
      const address = page.url();
      expect(Object.fromEntries(new URL(address).searchParams)).toMatchObject({
        seed: String(seed), hour: '18.25', theme: '2', rain: '0',
      });

      // Keep clipboard behavior deterministic on localhost and GitHub Pages.
      await page.evaluate(() => {
        let copied = '';
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: {
            writeText: async (text: string) => { copied = text; },
            readText: async () => copied,
          },
        });
      });
      await ui('share').click();
      await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(address);
      await expect(ui('share-url')).toBeHidden();

      await page.evaluate(() => {
        Object.defineProperty(navigator, 'clipboard', { value: undefined });
      });
      await ui('share').click();
      await expect(ui('share-url')).toBeVisible();
      await expect(ui('share-url')).toHaveValue(address);
      await page.keyboard.press('Escape');
      await expect(ui('share-url')).toBeHidden();
      await expect(ui('share')).toBeFocused();

      await page.reload();
      await expect(scene).toHaveAttribute('data-ready', 'true', { timeout: 45_000 });
      expect(await state()).toMatchObject({ ...sunset, seed });
    });
  } finally {
    expect.soft(errors, 'browser runtime and shader errors').toEqual([]);
  }
});
