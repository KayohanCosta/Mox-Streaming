// The supplied 664 × 363 wordmark has its optical center at (334, 209).
// Only the transparent region around the dot is cropped out of the letters.
const center = 334;
const baseline = 209;
const spot = 626.5;
const smooth = (a: number, b: number, t: number) => {
  const u = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

export const INTRO_DURATION = 3650;

export function createIntroScene(canvas: HTMLCanvasElement, image: HTMLImageElement, tv = false) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const letters = document.createElement('canvas');
  letters.width = 664;
  letters.height = 363;
  const mark = letters.getContext('2d');
  if (!ctx || !mark) return null;

  // A small pre-rendered light texture keeps the glow independent of CSS filters.
  const light = document.createElement('canvas');
  light.width = light.height = 256;
  const lamp = light.getContext('2d');
  if (!lamp) return null;
  const glow = lamp.createRadialGradient(128,128,0,128,128,128);
  glow.addColorStop(0, '#f5e6ff');
  glow.addColorStop(.13, '#c091ffbd');
  glow.addColorStop(.36, '#8f42fa61');
  glow.addColorStop(.7, '#6626dc18');
  glow.addColorStop(1, '#4015a000');
  lamp.fillStyle = glow;
  lamp.fillRect(0,0,256,256);

  function shine(x: number, y: number, w: number, h: number, opacity: number) {
    if (opacity <= .001) return;
    ctx!.globalAlpha = Math.min(1, opacity);
    ctx!.drawImage(light, x - w, y - h, w * 2, h * 2);
    ctx!.globalAlpha = 1;
  }

  const dust = Array.from({ length: 94 }, () => ({
    angle: Math.random() * 2 * Math.PI,
    distance: 75 + Math.random() * 760,
    depth: Math.random(),
    size: .45 + Math.random() ** 4 * 2.2,
  }));

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    const ratio = Math.min(window.devicePixelRatio || 1, 2, (tv ? 1280 : 1920) / (w || 1), (tv ? 720 : 1440) / (h || 1));
    canvas.width = Math.max(1, Math.round(w * ratio));
    canvas.height = Math.max(1, Math.round(h * ratio));
  }
  resize();

  function draw(ms: number) {
    const t = ms / 1000;
    const { width, height } = canvas;
    const size = Math.min(width * (width < height ? .68 : .39), height * .94, 860);
    const scale = size / 640 * (.93 + .07 * smooth(.3, 3.15, t));
    const rise = smooth(0, .55, t);
    const travel = smooth(.54, 1.68, t);
    const pulse = smooth(.36, .71, t) * (1 - smooth(.71, 1.66, t));
    const settle = smooth(1.46, 1.75, t) * (1 - smooth(1.75, 2.42, t));
    const reveal = smooth(.58, 1.77, t);
    const afterglow = 1 - smooth(2.28, 3.32, t);
    const x = (spot - center) * travel;

    ctx!.setTransform(1,0,0,1,0,0);
    ctx!.fillStyle = '#040309';
    ctx!.fillRect(0,0,width,height);
    ctx!.setTransform(scale,0,0,scale,width / 2,height / 2);
    ctx!.globalCompositeOperation = 'lighter';
    shine(0, 0, 880, 490, rise * (.07 + pulse * .32 + afterglow * .08));
    shine(x, 0, 470, 295, rise * (.1 + .25 * pulse + .23 * settle));

    // Out-of-focus specks radiate at different depths as the light opens up.
    const dustStrength = smooth(.3, 1.05, t) * afterglow;
    for (const p of dust) {
      const r = p.distance * (.28 + .64 * reveal + .13 * t * p.depth);
      const px = Math.cos(p.angle) * r;
      const py = Math.sin(p.angle) * r * .62;
      const intensity = dustStrength * (.12 + p.depth * .58) * smooth(55,160,r);
      shine(px, py, p.size * 2.6, p.size * 2.6, intensity);
    }

    // A thin anamorphic streak separates into filaments, then fades behind the mark.
    const trail = smooth(.12, .64, t) * (1 - smooth(.84, 1.97, t));
    shine(0, 0, 1450, 16, trail * .52);
    shine(0, 0, 1220, 2.2, trail);
    if (trail > 0) {
      const ribbon = ctx!.createLinearGradient(-840,0,840,0);
      ribbon.addColorStop(0, '#7146f400');
      ribbon.addColorStop(.32, '#9960ff');
      ribbon.addColorStop(.55, '#ecdfff');
      ribbon.addColorStop(1, '#753aff00');
      ctx!.strokeStyle = ribbon;
      for (let i = 0; i < 19; i++) {
        const offset = (i - 9) * (2 + 14 * travel);
        ctx!.lineWidth = i % 4 === 0 ? 1.4 : .65;
        ctx!.globalAlpha = trail * (i % 4 === 0 ? .23 : .12);
        ctx!.beginPath();
        ctx!.moveTo(-840, offset * Math.sin(t * 3 + i * .08));
        ctx!.bezierCurveTo(-390, offset * 1.8, -210, -offset * 1.8, x, 0);
        ctx!.bezierCurveTo(x + 180, offset * .85, 550, -offset, 840, offset * .38);
        ctx!.stroke();
      }
      ctx!.globalAlpha = 1;
    }
    ctx!.globalCompositeOperation = 'source-over';

    if (reveal > 0) {
      mark!.clearRect(0,0,letters.width,letters.height);
      mark!.drawImage(image,0,0,letters.width,letters.height);
      mark!.clearRect(589,170,75,83);
      mark!.globalCompositeOperation = 'source-atop';
      const sweep = -160 + smooth(.63, 2.53, t) * 1100;
      const silver = mark!.createLinearGradient(sweep - 280,290,sweep + 170,130);
      silver.addColorStop(0,'#ffffff');
      silver.addColorStop(.44,'#d9d2f4');
      silver.addColorStop(.61,'#ffffff');
      silver.addColorStop(.82,'#a67cea');
      silver.addColorStop(1,'#604783');
      mark!.fillStyle = silver;
      mark!.fillRect(0,0,letters.width,letters.height);
      mark!.globalCompositeOperation = 'destination-in';
      const mask = mark!.createRadialGradient(center,baseline,0,center,baseline,410);
      mask.addColorStop(Math.max(0, reveal - .2),'#fff');
      mask.addColorStop(reveal,'#ffffff00');
      mark!.fillStyle = mask;
      mark!.fillRect(0,0,letters.width,letters.height);
      mark!.globalCompositeOperation = 'source-over';
      ctx!.drawImage(letters,-center,-baseline);
    }

    // Land the original violet dot, then let its highlight recede to the brand color.
    const radius = rise * (29 + 8.5 * travel + 6 * settle);
    if (radius > 0) ctx!.drawImage(image,1178,340,150,166,x-radius,2.5-radius*166/150,2*radius,2*radius*166/150);
    ctx!.globalCompositeOperation = 'lighter';
    shine(x, 0, 93, 93, rise * (.14 * afterglow + .82 * pulse + .6 * settle));
    shine(x, 0, 410, 3.5, settle * .95);
    shine(x - 4, -5, 34, 34, rise * (1 - travel) + .66 * settle);
    ctx!.globalCompositeOperation = 'source-over';
  }
  return { draw, resize };
}
