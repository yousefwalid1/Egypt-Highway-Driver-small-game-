import * as THREE from 'three';
import { SignDestination } from '../types/world';
import { CustomPlateConfig, PlateGovernorate } from '../types/vehicle';

const PLATE_BAND_COLORS: Record<PlateGovernorate, { bg: string; label: string }> = {
  cairo: { bg: '#1d5fa7', label: 'CAIRO' },
  giza: { bg: '#ea580c', label: 'GIZA' },
  alex: { bg: '#0d9488', label: 'ALEX' },
  luxor: { bg: '#7c3aed', label: 'LUXOR' },
  diplomatic: { bg: '#15803d', label: 'DIPLOMAT' },
};

export class TextureFactory {
  private maxAnisotropy: number;
  private cache = new Map<string, THREE.Texture>();

  constructor(maxAnisotropy = 8) {
    this.maxAnisotropy = maxAnisotropy;
  }

  private configureColorTex(
    tex: THREE.CanvasTexture,
    repeatX = 1,
    repeatY = 1,
  ): THREE.CanvasTexture {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = this.maxAnisotropy;
    tex.needsUpdate = true;
    return tex;
  }

  private configureDataTex(
    tex: THREE.CanvasTexture,
    repeatX = 1,
    repeatY = 1,
  ): THREE.CanvasTexture {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = this.maxAnisotropy;
    tex.needsUpdate = true;
    return tex;
  }

  getAsphaltTextures(
    lanesPerDirection: number,
    baseHex = '#282c33',
  ): {
    map: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
    bumpMap: THREE.CanvasTexture;
  } {
    const key = `asphalt_v2_${lanesPerDirection}_${baseHex}`;
    const cachedMap = this.cache.get(key) as THREE.CanvasTexture | undefined;
    const cachedRough = this.cache.get(`${key}_rough`) as THREE.CanvasTexture | undefined;
    const cachedBump = this.cache.get(`${key}_bump`) as THREE.CanvasTexture | undefined;
    if (cachedMap && cachedRough && cachedBump) {
      return { map: cachedMap, roughnessMap: cachedRough, bumpMap: cachedBump };
    }

    const w = 1024;
    const h = 1024;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = w;
    roughCanvas.height = h;
    const rCtx = roughCanvas.getContext('2d')!;

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = w;
    bumpCanvas.height = h;
    const bCtx = bumpCanvas.getContext('2d')!;

    // Rich dark weathered asphalt base (no bright longitudinal streaks)
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);
    rCtx.fillStyle = '#cfcfcf';
    rCtx.fillRect(0, 0, w, h);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, w, h);

    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // Fine mineral aggregate grain & micro-relief
    for (let i = 0; i < 24000; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const dark = rand() > 0.35;
      const shade = dark ? Math.floor(24 + rand() * 22) : Math.floor(54 + rand() * 22);
      ctx.fillStyle = `rgba(${shade},${shade + 2},${shade + 5},0.34)`;
      ctx.fillRect(x, y, 2, 2);

      const rShade = Math.floor(155 + rand() * 85);
      rCtx.fillStyle = `rgb(${rShade},${rShade},${rShade})`;
      rCtx.fillRect(x, y, 2, 2);

      const bShade = Math.floor(105 + rand() * 50);
      bCtx.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
      bCtx.fillRect(x, y, 2, 2);
    }

    // Subtle dark rubber tire wear tracks per lane (keep roughness uniformly matte)
    const laneStep = w / lanesPerDirection;
    for (let l = 0; l < lanesPerDirection; l++) {
      const lx = l * laneStep + laneStep * 0.5;
      const grad = ctx.createLinearGradient(
        lx - laneStep * 0.34,
        0,
        lx + laneStep * 0.34,
        0,
      );
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.32, 'rgba(12,14,18,0.14)');
      grad.addColorStop(0.5, 'rgba(12,14,18,0.04)');
      grad.addColorStop(0.68, 'rgba(12,14,18,0.14)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(lx - laneStep * 0.34, 0, laneStep * 0.68, h);
    }

    // Weathered tar-sealed cracks
    ctx.strokeStyle = 'rgba(14, 16, 20, 0.52)';
    ctx.lineWidth = 1.6;
    bCtx.strokeStyle = 'rgba(40, 40, 40, 0.7)';
    bCtx.lineWidth = 2;
    for (let c = 0; c < 18; c++) {
      let cx = rand() * w;
      let cy = rand() * h;
      ctx.beginPath();
      bCtx.beginPath();
      ctx.moveTo(cx, cy);
      bCtx.moveTo(cx, cy);
      for (let s = 0; s < 6; s++) {
        cx += (rand() - 0.5) * 44;
        cy += rand() * 58;
        ctx.lineTo(cx, cy);
        bCtx.lineTo(cx, cy);
      }
      ctx.stroke();
      bCtx.stroke();
    }

    // Crisp solid white edge lines (inner median edge & outer shoulder edge)
    ctx.fillStyle = '#e8edf3';
    ctx.fillRect(10, 0, 14, h);
    ctx.fillRect(w - 24, 0, 14, h);

    // Dashed white lane dividers (4 crisp dashes per tile)
    const dashCount = 4;
    const segH = h / dashCount;
    for (let l = 1; l < lanesPerDirection; l++) {
      const dx = Math.round(l * laneStep) - 6;
      for (let d = 0; d < dashCount; d++) {
        ctx.fillStyle = '#e5ebf2';
        ctx.fillRect(dx, d * segH + segH * 0.18, 12, segH * 0.48);
      }
    }

    const map = this.configureColorTex(new THREE.CanvasTexture(canvas), 1, 2);
    const roughnessMap = this.configureDataTex(new THREE.CanvasTexture(roughCanvas), 1, 2);
    const bumpMap = this.configureDataTex(new THREE.CanvasTexture(bumpCanvas), 1, 2);
    this.cache.set(key, map);
    this.cache.set(`${key}_rough`, roughnessMap);
    this.cache.set(`${key}_bump`, bumpMap);
    return { map, roughnessMap, bumpMap };
  }

  getSandTextures(baseHex = '#d1b389'): {
    map: THREE.CanvasTexture;
    bumpMap: THREE.CanvasTexture;
  } {
    const key = `sand_${baseHex}`;
    const cached = this.cache.get(key) as THREE.CanvasTexture | undefined;
    const cachedBump = this.cache.get(`${key}_bump`) as THREE.CanvasTexture | undefined;
    if (cached && cachedBump) return { map: cached, bumpMap: cachedBump };

    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    const bCanvas = document.createElement('canvas');
    bCanvas.width = size;
    bCanvas.height = size;
    const bCtx = bCanvas.getContext('2d')!;

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y += 6) {
      const wave = Math.sin((y / size) * Math.PI * 16) * 0.5 + 0.5;
      ctx.fillStyle = `rgba(255, 240, 214, ${0.06 * wave})`;
      ctx.fillRect(0, y, size, 3);
      ctx.fillStyle = `rgba(120, 88, 52, ${0.06 * (1 - wave)})`;
      ctx.fillRect(0, y + 3, size, 3);

      const g = Math.floor(105 + wave * 50);
      bCtx.fillStyle = `rgb(${g},${g},${g})`;
      bCtx.fillRect(0, y, size, 6);
    }

    let seed = 409;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 6500; i++) {
      const x = rand() * size;
      const y = rand() * size;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(130,98,64,0.22)' : 'rgba(255,244,222,0.2)';
      ctx.fillRect(x, y, 2, 2);
    }

    const map = this.configureColorTex(new THREE.CanvasTexture(canvas), 6, 6);
    const bumpMap = this.configureDataTex(new THREE.CanvasTexture(bCanvas), 6, 6);
    this.cache.set(key, map);
    this.cache.set(`${key}_bump`, bumpMap);
    return { map, bumpMap };
  }

  getHighwaySignTexture(
    dest: SignDestination,
    variant: 'green' | 'blue' = 'green',
  ): THREE.CanvasTexture {
    const key = `sign_${variant}_${dest.englishPrimary}_${dest.englishSecondary}`;
    const cached = this.cache.get(key) as THREE.CanvasTexture | undefined;
    if (cached) return cached;

    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 384;
    const ctx = canvas.getContext('2d')!;

    const bg = variant === 'green' ? '#0f5c3a' : '#134b8a';
    const border = '#f8fafc';

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 384);

    ctx.strokeStyle = border;
    ctx.lineWidth = 14;
    ctx.strokeRect(18, 18, 988, 348);

    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(48, 48, 140, 94);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 4;
    ctx.strokeRect(52, 52, 132, 86);
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 38px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('75M', 118, 108);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'right';
    ctx.font = 'bold 58px "Cairo", "Plus Jakarta Sans", sans-serif';
    ctx.fillText(dest.arabicPrimary, 956, 118);

    ctx.font = 'bold 42px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#e2f5ea';
    ctx.fillText(dest.englishPrimary, 956, 178);

    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.fillRect(48, 208, 928, 3);

    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 42px "Cairo", "Plus Jakarta Sans", sans-serif';
    ctx.fillText(dest.arabicSecondary, 956, 272);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '600 32px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(dest.englishSecondary, 956, 326);

    ctx.fillStyle = '#ffffff';
    for (let a = 0; a < 3; a++) {
      const ax = 85 + a * 68;
      ctx.beginPath();
      ctx.moveTo(ax, 240);
      ctx.lineTo(ax - 22, 280);
      ctx.lineTo(ax - 9, 280);
      ctx.lineTo(ax - 9, 336);
      ctx.lineTo(ax + 9, 336);
      ctx.lineTo(ax + 9, 280);
      ctx.lineTo(ax + 22, 280);
      ctx.closePath();
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAnisotropy;
    tex.needsUpdate = true;
    this.cache.set(key, tex);
    return tex;
  }

  getEgyptianPlateTexture(
    plateOrText: CustomPlateConfig | string = 'س ج أ  ٤٧٢٩',
  ): THREE.CanvasTexture {
    const config: CustomPlateConfig =
      typeof plateOrText === 'string'
        ? { letters: plateOrText, digits: '', governorate: 'cairo' }
        : plateOrText;

    const fullText = config.digits
      ? `${config.letters.trim()}  ${config.digits.trim()}`
      : config.letters;
    const gov = PLATE_BAND_COLORS[config.governorate] ?? PLATE_BAND_COLORS.cairo;
    const key = `plate_${config.governorate}_${fullText}`;
    const cached = this.cache.get(key) as THREE.CanvasTexture | undefined;
    if (cached) return cached;

    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 256, 128);
    // Egyptian governorate header bar
    ctx.fillStyle = gov.bg;
    ctx.fillRect(0, 0, 256, 40);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px "Chakra Petch", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`EGYPT · ${gov.label}`, 12, 27);
    ctx.font = 'bold 20px "Cairo", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('مـصـر', 244, 28);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 34px "Cairo", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(fullText, 128, 96);

    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 250, 122);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAnisotropy;
    tex.needsUpdate = true;
    this.cache.set(key, tex);
    return tex;
  }

  getBillboardTexture(index: number): THREE.CanvasTexture {
    const key = `billboard_${index}`;
    const cached = this.cache.get(key) as THREE.CanvasTexture | undefined;
    if (cached) return cached;

    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 384;
    const ctx = canvas.getContext('2d')!;

    const themes = [
      {
        bg1: '#0f2744',
        bg2: '#1e4b7a',
        accent: '#f59e0b',
        ar: 'الساحل الشمالي · منتجع اللوتس',
        en: 'NORTH COAST · LOTUS BAY RESIDENCES',
      },
      {
        bg1: '#143d2b',
        bg2: '#1e6b48',
        accent: '#facc15',
        ar: 'شبكة الجيل الخامس · تغطية شاملة',
        en: 'EGYPT 5G NETWORK · FULL DESERT COVERAGE',
      },
      {
        bg1: '#4c1d24',
        bg2: '#7c2d37',
        accent: '#fde047',
        ar: 'مدينة الشيخ زايد · الممشى الجديد',
        en: 'SHEIKH ZAYED · NEW WALKWAY DISTRICT',
      },
    ];
    const t = themes[index % themes.length];
    const grad = ctx.createLinearGradient(0, 0, 1024, 384);
    grad.addColorStop(0, t.bg1);
    grad.addColorStop(1, t.bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 384);

    ctx.fillStyle = t.accent;
    ctx.fillRect(0, 0, 28, 384);
    ctx.fillRect(996, 0, 28, 384);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = 'bold 62px "Cairo", sans-serif';
    ctx.fillText(t.ar, 512, 168);

    ctx.fillStyle = t.accent;
    ctx.font = 'bold 34px "Chakra Petch", sans-serif';
    ctx.fillText(t.en, 512, 260);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAnisotropy;
    tex.needsUpdate = true;
    this.cache.set(key, tex);
    return tex;
  }

  getFuelTotemTexture(): THREE.CanvasTexture {
    const key = 'fuel_totem';
    const cached = this.cache.get(key) as THREE.CanvasTexture | undefined;
    if (cached) return cached;

    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#0d5e3c';
    ctx.fillRect(0, 0, 256, 512);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, 256, 98);

    ctx.fillStyle = '#0d5e3c';
    ctx.font = 'bold 38px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MISR FUEL', 128, 52);
    ctx.font = 'bold 24px "Cairo", sans-serif';
    ctx.fillText('محطة مصر', 128, 84);

    const rows = [
      { label: '95 OCT', price: '17.00' },
      { label: '92 OCT', price: '15.25' },
      { label: 'SOLAR', price: '13.50' },
    ];
    rows.forEach((r, idx) => {
      const y = 135 + idx * 112;
      ctx.fillStyle = '#072f1e';
      ctx.fillRect(20, y, 216, 86);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 22px "Chakra Petch", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(r.label, 34, y + 34);
      ctx.fillStyle = '#4ade80';
      ctx.font = 'bold 34px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.fillText(r.price, 222, y + 66);
    });

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    this.cache.set(key, tex);
    return tex;
  }

  getTollBannerTexture(): THREE.CanvasTexture {
    const key = 'toll_banner';
    const cached = this.cache.get(key) as THREE.CanvasTexture | undefined;
    if (cached) return cached;

    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 192;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#123a63';
    ctx.fillRect(0, 0, 1024, 192);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 0, 1024, 18);
    ctx.fillRect(0, 174, 1024, 18);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = 'bold 54px "Cairo", sans-serif';
    ctx.fillText('بوابة رسوم الطريق · الكارتة', 512, 86);
    ctx.fillStyle = '#93c5fd';
    ctx.font = 'bold 30px "Chakra Petch", sans-serif';
    ctx.fillText('HIGHWAY TOLL PLAZA · ELECTRONIC PASS', 512, 142);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    this.cache.set(key, tex);
    return tex;
  }

  getContactShadowTexture(): THREE.CanvasTexture {
    const key = 'contact_shadow';
    const cached = this.cache.get(key) as THREE.CanvasTexture | undefined;
    if (cached) return cached;

    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.08,
      size / 2,
      size / 2,
      size * 0.48,
    );
    grad.addColorStop(0, 'rgba(6, 8, 12, 0.85)');
    grad.addColorStop(0.55, 'rgba(6, 8, 12, 0.45)');
    grad.addColorStop(1, 'rgba(6, 8, 12, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    this.cache.set(key, tex);
    return tex;
  }

  getHaloTexture(): THREE.CanvasTexture {
    const key = 'lamp_halo';
    const cached = this.cache.get(key) as THREE.CanvasTexture | undefined;
    if (cached) return cached;

    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    grad.addColorStop(0, 'rgba(230, 244, 255, 0.95)');
    grad.addColorStop(0.35, 'rgba(190, 225, 255, 0.42)');
    grad.addColorStop(1, 'rgba(190, 225, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    this.cache.set(key, tex);
    return tex;
  }

  dispose(): void {
    this.cache.forEach((tex) => tex.dispose());
    this.cache.clear();
  }
}
