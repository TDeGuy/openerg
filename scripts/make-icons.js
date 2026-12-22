// Draws the app icon (a painted oar blade on a diagonal) and writes every PNG variant.
// Run: node scripts/make-icons.js
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');

// Tideway colours, same as src/ui/theme.ts.
const BG = [0x0f, 0x3a, 0x38];
const PAINT = [0xff, 0xd4, 0x47];
const CHEVRON = [0xff, 0x7d, 0x5c];
const SHAFT = [0xf6, 0xf1, 0xe1];
const WHITE = [255, 255, 255];

const cubic = (p0, p1, p2, p3, n = 24) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, u = 1 - t;
    return [0, 1].map((k) => u * u * u * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * p3[k]);
  });
// BLADE_PATH from src/ui/Blade.tsx, on its 100 x 40 canvas; the tip is on the right.
const blade = [
  ...cubic([38, 17.6], [45, 15.6], [49, 9], [58, 7.4]), [94, 3.2], [97, 3.6], [98.4, 7.4],
  [96.4, 33], [95, 36.4], [91.6, 37], [57, 33.4], ...cubic([57, 33.4], [48, 32.4], [45, 24.4], [38, 22.4]),
];
const ZOOM = 1.45;

const inside = (poly, x, y) => {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
};

const A = (-45 * Math.PI) / 180, COS = Math.cos(A), SIN = Math.sin(A);
/** Colour of the artwork at icon coordinate (x, y), or null where there is none. */
function art(x, y, scale, mono) {
  const dx = (x - 50) / (scale * ZOOM), dy = (y - 50) / (scale * ZOOM);
  // Turned 45 degrees with the middle of the blade at the middle of the icon.
  const bx = 68 + dx * COS + dy * SIN, by = 20 - dx * SIN + dy * COS;
  if (inside(blade, bx, by)) {
    const k = bx + Math.abs(by - 20) * 0.41;
    const chevron = [90, 78.5, 67].some((c) => Math.abs(k - c) <= 2.7);
    return chevron ? (mono ? null : CHEVRON) : mono ? WHITE : PAINT;
  }
  if (bx < 42 && bx > 38 - 45 && Math.abs(by - 20) <= 2.4) return mono ? WHITE : SHAFT;
  return null;
}

const inRounded = (x, y, r) => {
  const cx = Math.min(Math.max(x, r), 100 - r), cy = Math.min(Math.max(y, r), 100 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
};

/** bg: 'solid' | 'rounded' | 'none'. */
function render(file, size, { scale = 1, bg = 'solid', mono = false, artwork = true }) {
  const png = new PNG({ width: size, height: size });
  const S = 3;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let s = 0; s < S * S; s++) {
        const x = ((px + ((s % S) + 0.5) / S) / size) * 100, y = ((py + (Math.floor(s / S) + 0.5) / S) / size) * 100;
        const clip = bg !== 'rounded' || inRounded(x, y, 22);
        const c = clip ? (artwork ? art(x, y, scale, mono) : null) ?? (bg === 'none' ? null : BG) : null;
        if (c) (r += c[0]), (g += c[1]), (b += c[2]), a++;
      }
      const i = (py * size + px) * 4;
      png.data[i] = a ? r / a : 0;
      png.data[i + 1] = a ? g / a : 0;
      png.data[i + 2] = a ? b / a : 0;
      png.data[i + 3] = Math.round((a / (S * S)) * 255);
    }
  }
  fs.writeFileSync(path.join(__dirname, '..', 'assets', 'images', file), PNG.sync.write(png));
  console.log('wrote', file);
}

render('icon.png', 1024, {});
// Adaptive icon: launchers show only the middle ~66 %, so the artwork is drawn smaller.
render('android-icon-foreground.png', 1024, { scale: 0.58, bg: 'none' });
render('android-icon-monochrome.png', 1024, { scale: 0.58, bg: 'none', mono: true });
render('android-icon-background.png', 1024, { artwork: false });
render('splash-icon.png', 512, { bg: 'rounded' });
render('favicon.png', 48, { bg: 'rounded' });
