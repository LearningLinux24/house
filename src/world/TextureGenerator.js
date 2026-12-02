import * as THREE from 'three';

/**
 * Deterministic seeded PRNG (Mulberry32) for consistent procedural textures across loads.
 */
function createRng(seed = 1337) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clampByte(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

/**
 * Tileable procedural PBR texture factory (albedo map, roughnessMap, bumpMap)
 * using cached 512px canvases to minimize VRAM & draw setup cost on Firefox / integrated GPUs.
 */
export class TextureGenerator {
  constructor(maxAnisotropy = 4) {
    this.cache = new Map();
    this.maxAnisotropy = Math.max(1, Math.min(4, maxAnisotropy));
    this.supported = typeof document !== 'undefined';
  }

  _makeCanvas(size = 512) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: false });
    return { canvas, ctx, size };
  }

  _toTexture(canvas, { isColor = true, clamp = false, isBump = false } = {}) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    tex.anisotropy = (isBump || clamp) ? 1 : this.maxAnisotropy;
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  getTriplet(key) {
    if (!this.supported) return null;
    if (this.cache.has(key)) return this.cache.get(key);

    let result = null;
    switch (key) {
      case 'vitrifiedTile':
        result = this._buildTileGrid({
          seed: 101,
          cols: 2,
          baseRGB: [232, 224, 210],
          variation: 9,
          groutRGB: [188, 180, 168],
          groutWidth: 3,
          veinColor: 'rgba(182, 168, 148, 0.14)',
          veins: 16,
          tileRough: 42,
          groutRough: 225
        });
        break;
      case 'antiskidTile':
        result = this._buildTileGrid({
          seed: 202,
          cols: 4,
          baseRGB: [192, 184, 170],
          variation: 11,
          groutRGB: [148, 141, 130],
          groutWidth: 4,
          speckles: 1800,
          tileRough: 168,
          groutRough: 238
        });
        break;
      case 'dadoCeramic':
        result = this._buildTileGrid({
          seed: 303,
          cols: 2,
          rows: 3,
          offsetAlternate: true,
          baseRGB: [242, 240, 234],
          variation: 5,
          groutRGB: [195, 192, 186],
          groutWidth: 3,
          veinColor: 'rgba(205, 198, 186, 0.10)',
          veins: 8,
          tileRough: 26,
          groutRough: 215
        });
        break;
      case 'dadoBorder':
        result = this._buildDadoBorder();
        break;
      case 'terraceTile':
        result = this._buildTileGrid({
          seed: 404,
          cols: 4,
          baseRGB: [196, 134, 102],
          variation: 16,
          groutRGB: [132, 122, 114],
          groutWidth: 5,
          speckles: 1400,
          tileRough: 188,
          groutRough: 242
        });
        break;
      case 'makranaMarble':
        result = this._buildMarble({
          seed: 505,
          baseRGB: [245, 242, 235],
          veinRGBs: ['rgba(176, 172, 165, 0.22)', 'rgba(198, 172, 126, 0.16)'],
          cols: 2,
          tileRough: 36
        });
        break;
      case 'kotaStone':
        result = this._buildTileGrid({
          seed: 606,
          cols: 2,
          baseRGB: [130, 138, 122],
          variation: 13,
          groutRGB: [98, 102, 92],
          groutWidth: 4,
          veinColor: 'rgba(88, 95, 82, 0.12)',
          veins: 10,
          speckles: 900,
          tileRough: 150,
          groutRough: 235
        });
        break;
      case 'blackGranite':
        result = this._buildBlackGranite(707);
        break;
      case 'stuccoPlaster':
        result = this._buildPlaster({ seed: 808, baseRGB: [232, 222, 200], grain: 14, rough: 215 });
        break;
      case 'interiorPaint':
        result = this._buildPlaster({ seed: 809, baseRGB: [243, 236, 222], grain: 7, rough: 196 });
        break;
      case 'woodTeak':
        result = this._buildWood({ seed: 901, baseRGB: [148, 94, 48], darkRGB: [96, 54, 24], roughBase: 120 });
        break;
      case 'woodWalnut':
        result = this._buildWood({ seed: 902, baseRGB: [112, 76, 48], darkRGB: [68, 42, 24], roughBase: 105 });
        break;
      case 'woodDark':
        result = this._buildWood({ seed: 903, baseRGB: [88, 56, 32], darkRGB: [48, 28, 14], roughBase: 112 });
        break;
      case 'fabricWeave':
        result = this._buildFabric({ seed: 1001, baseRGB: [224, 214, 194], accentRGB: [198, 186, 164] });
        break;
      case 'curtainFabric':
        result = this._buildFabric({ seed: 1002, baseRGB: [134, 152, 126], accentRGB: [108, 126, 102] });
        break;
      case 'jaipuriQuilt':
        result = this._buildJaipuriQuilt(1003);
        break;
      case 'dhurrieRug':
        result = this._buildDhurrieRug(1004);
        break;
      case 'mandirAsan':
        result = this._buildMandirAsan(1005);
        break;
      case 'lushGrass':
        result = this._buildGrass(1101);
        break;
      case 'brushedMetal':
        result = this._buildBrushedMetal(1201);
        break;
      case 'asphaltRoad':
        result = this._buildAsphalt(1301);
        break;
      case 'cobblePaver':
        result = this._buildCobblePaver(1302);
        break;
      case 'carTread':
        result = this._buildTireTread(1401);
        break;
      case 'mirrorSheen':
        result = this._buildMirrorSheen();
        break;
      case 'chunarSandstone':
        result = this._buildChunarSandstone(1501);
        break;
      case 'banarasLimeWall':
        result = this._buildBanarasLimeWall(1502);
        break;
      case 'galiFlagstone':
        result = this._buildGaliFlagstone(1503);
        break;
      case 'carvedTimberJaali':
        result = this._buildCarvedTimberJaali(1504);
        break;
      default:
        return null;
    }

    if (result) this.cache.set(key, result);
    return result;
  }

  _buildTileGrid({
    seed,
    cols = 2,
    rows = cols,
    offsetAlternate = false,
    baseRGB,
    variation = 8,
    groutRGB,
    groutWidth = 3,
    veinColor = null,
    veins = 0,
    speckles = 0,
    tileRough = 60,
    groutRough = 225
  }) {
    const rng = createRng(seed);
    const { canvas: cAlb, ctx: ctxA, size } = this._makeCanvas(512);
    const { canvas: cRough, ctx: ctxR } = this._makeCanvas(512);
    const { canvas: cBump, ctx: ctxB } = this._makeCanvas(512);

    ctxA.fillStyle = `rgb(${groutRGB.join(',')})`;
    ctxA.fillRect(0, 0, size, size);

    ctxR.fillStyle = `rgb(${groutRough},${groutRough},${groutRough})`;
    ctxR.fillRect(0, 0, size, size);

    ctxB.fillStyle = 'rgb(70,70,70)';
    ctxB.fillRect(0, 0, size, size);

    const tileW = size / cols;
    const tileH = size / rows;
    const halfG = groutWidth / 2;

    for (let r = 0; r < rows; r++) {
      const shiftX = offsetAlternate && (r % 2 === 1) ? tileW * 0.5 : 0;
      for (let c = 0; c < cols; c++) {
        const x = c * tileW + shiftX + halfG;
        const y = r * tileH + halfG;
        const w = tileW - groutWidth;
        const h = tileH - groutWidth;

        const dv = Math.round((rng() - 0.5) * 2 * variation);
        const cr = clampByte(baseRGB[0] + dv);
        const cg = clampByte(baseRGB[1] + dv);
        const cb = clampByte(baseRGB[2] + dv);
        const tr = clampByte(tileRough + (rng() - 0.5) * 14);
        const albFill = `rgb(${cr},${cg},${cb})`;
        const roughFill = `rgb(${tr},${tr},${tr})`;

        let veinCurves = null;
        if (veinColor && veins > 0) {
          veinCurves = [];
          const count = veins / (rows * cols) + 2;
          for (let v = 0; v < count; v++) {
            const lw = 1 + rng() * 2.4;
            const sx = rng() * w;
            const sy = rng() * h;
            veinCurves.push([
              lw, sx, sy,
              sx + (rng() - 0.5) * w, sy + (rng() - 0.5) * h,
              sx + (rng() - 0.5) * w, sy + (rng() - 0.5) * h,
              rng() * w, rng() * h
            ]);
          }
        }

        const xOffsets = x + w > size ? [0, -size] : (x < 0 ? [0, size] : [0]);
        for (const dx of xOffsets) {
          const tx = x + dx;
          ctxA.fillStyle = albFill;
          ctxA.fillRect(tx, y, w, h);

          // Soft tile bevel edge in albedo + bump
          ctxA.strokeStyle = 'rgba(255,255,255,0.20)';
          ctxA.lineWidth = 1.5;
          ctxA.strokeRect(tx + 1, y + 1, w - 2, h - 2);

          ctxR.fillStyle = roughFill;
          ctxR.fillRect(tx, y, w, h);

          ctxB.fillStyle = 'rgb(205,205,205)';
          ctxB.fillRect(tx, y, w, h);
          ctxB.strokeStyle = 'rgb(145,145,145)';
          ctxB.lineWidth = 2;
          ctxB.strokeRect(tx + 1, y + 1, w - 2, h - 2);

          // Veins confined inside tile
          if (veinCurves) {
            ctxA.save();
            ctxA.beginPath();
            ctxA.rect(tx, y, w, h);
            ctxA.clip();
            ctxA.strokeStyle = veinColor;
            for (const vc of veinCurves) {
              ctxA.lineWidth = vc[0];
              ctxA.beginPath();
              ctxA.moveTo(tx + vc[1], y + vc[2]);
              ctxA.bezierCurveTo(
                tx + vc[3], y + vc[4],
                tx + vc[5], y + vc[6],
                tx + vc[7], y + vc[8]
              );
              ctxA.stroke();
            }
            ctxA.restore();
          }
        }
      }
    }

    if (speckles > 0) {
      for (let i = 0; i < speckles; i++) {
        const px = rng() * size;
        const py = rng() * size;
        const rad = 0.6 + rng() * 1.6;
        const dark = rng() > 0.45;
        ctxA.fillStyle = dark ? 'rgba(60,55,48,0.16)' : 'rgba(255,250,242,0.16)';
        ctxA.fillRect(px, py, rad, rad);
        ctxB.fillStyle = dark ? 'rgba(130,130,130,0.28)' : 'rgba(235,235,235,0.24)';
        ctxB.fillRect(px, py, rad, rad);
      }
    }

    return {
      map: this._toTexture(cAlb, { isColor: true }),
      roughnessMap: this._toTexture(cRough, { isColor: false }),
      bumpMap: this._toTexture(cBump, { isColor: false, isBump: true })
    };
  }

  _buildDadoBorder() {
    const { canvas: cAlb, ctx, size } = this._makeCanvas(512);
    const { canvas: cRough, ctx: ctxR } = this._makeCanvas(512);

    ctx.fillStyle = '#e5dccb';
    ctx.fillRect(0, 0, size, size);
    ctxR.fillStyle = 'rgb(42,42,42)';
    ctxR.fillRect(0, 0, size, size);

    // Classic Indian warm terracotta + bronze geometric border bands
    ctx.fillStyle = '#9c5236';
    ctx.fillRect(0, 28, size, 28);
    ctx.fillRect(0, size - 56, size, 28);

    ctx.fillStyle = '#c49a52';
    ctx.fillRect(0, 62, size, 12);
    ctx.fillRect(0, size - 74, size, 12);

    const step = 64;
    for (let x = 0; x < size; x += step) {
      const cx = x + step * 0.5;
      const cy = size * 0.5;
      ctx.fillStyle = '#b76a46';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 110);
      ctx.lineTo(cx + 26, cy);
      ctx.lineTo(cx, cy + 110);
      ctx.lineTo(cx - 26, cy);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#c49a52';
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.fillStyle = '#4e6e68';
      ctx.beginPath();
      ctx.arc(cx, cy, 12, 0, Math.PI * 2);
      ctx.fill();
    }

    return {
      map: this._toTexture(cAlb, { isColor: true }),
      roughnessMap: this._toTexture(cRough, { isColor: false }),
      bumpMap: null
    };
  }

  _buildMarble({ seed, baseRGB, veinRGBs, cols = 2, tileRough = 35 }) {
    const rng = createRng(seed);
    const { canvas: cAlb, ctx: ctxA, size } = this._makeCanvas(512);
    const { canvas: cRough, ctx: ctxR } = this._makeCanvas(512);
    const { canvas: cBump, ctx: ctxB } = this._makeCanvas(512);

    ctxA.fillStyle = `rgb(${baseRGB.join(',')})`;
    ctxA.fillRect(0, 0, size, size);
    ctxR.fillStyle = `rgb(${tileRough},${tileRough},${tileRough})`;
    ctxR.fillRect(0, 0, size, size);
    ctxB.fillStyle = 'rgb(200,200,200)';
    ctxB.fillRect(0, 0, size, size);

    for (let i = 0; i < 28; i++) {
      ctxA.strokeStyle = veinRGBs[i % veinRGBs.length];
      ctxA.lineWidth = 1.0 + rng() * 3.2;
      let x = rng() * size;
      let y = rng() * size;
      const pts = [[x, y]];
      let minX = x, maxX = x, minY = y, maxY = y;
      for (let s = 0; s < 4; s++) {
        x += (rng() - 0.35) * 140;
        y += (rng() - 0.5) * 120;
        pts.push([x, y]);
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
      const oxList = [0];
      if (minX < 0) oxList.push(size);
      if (maxX > size) oxList.push(-size);
      const oyList = [0];
      if (minY < 0) oyList.push(size);
      if (maxY > size) oyList.push(-size);
      for (const ox of oxList) {
        for (const oy of oyList) {
          ctxA.beginPath();
          ctxA.moveTo(pts[0][0] + ox, pts[0][1] + oy);
          for (let s = 1; s < pts.length; s++) {
            ctxA.lineTo(pts[s][0] + ox, pts[s][1] + oy);
          }
          ctxA.stroke();
        }
      }
    }

    // Fine Makrana block seams
    const tile = size / cols;
    ctxA.strokeStyle = 'rgba(180,174,162,0.45)';
    ctxA.lineWidth = 2;
    ctxB.strokeStyle = 'rgb(110,110,110)';
    ctxB.lineWidth = 2;
    for (let i = 1; i < cols; i++) {
      const p = i * tile;
      ctxA.beginPath(); ctxA.moveTo(p, 0); ctxA.lineTo(p, size); ctxA.stroke();
      ctxA.beginPath(); ctxA.moveTo(0, p); ctxA.lineTo(size, p); ctxA.stroke();
      ctxB.beginPath(); ctxB.moveTo(p, 0); ctxB.lineTo(p, size); ctxB.stroke();
      ctxB.beginPath(); ctxB.moveTo(0, p); ctxB.lineTo(size, p); ctxB.stroke();
    }

    return {
      map: this._toTexture(cAlb, { isColor: true }),
      roughnessMap: this._toTexture(cRough, { isColor: false }),
      bumpMap: this._toTexture(cBump, { isColor: false, isBump: true })
    };
  }

  _buildBlackGranite(seed) {
    const rng = createRng(seed);
    const { canvas: cAlb, ctx: ctxA, size } = this._makeCanvas(512);
    const { canvas: cRough, ctx: ctxR } = this._makeCanvas(512);

    ctxA.fillStyle = '#191a1d';
    ctxA.fillRect(0, 0, size, size);
    ctxR.fillStyle = 'rgb(34,34,34)';
    ctxR.fillRect(0, 0, size, size);

    const imgA = ctxA.getImageData(0, 0, size, size);
    const imgR = ctxR.getImageData(0, 0, size, size);
    const dA = imgA.data;
    const dR = imgR.data;
    const mask = size - 1;

    for (let i = 0; i < 4200; i++) {
      const px0 = Math.floor(rng() * size);
      const py0 = Math.floor(rng() * size);
      const span = rng() > 0.5 ? 2 : 1;
      const pick = rng();
      let sr, sg, sb, alpha, rv;
      if (pick < 0.14) {
        sr = 196; sg = 164; sb = 96; alpha = 0.55; rv = 12;
      } else if (pick < 0.45) {
        sr = 130; sg = 134; sb = 140; alpha = 0.35; rv = 20;
      } else {
        sr = 42; sg = 44; sb = 48; alpha = 0.45; rv = 45;
      }
      const inv = 1 - alpha;
      for (let dy = 0; dy < span; dy++) {
        const y = (py0 + dy) & mask;
        for (let dx = 0; dx < span; dx++) {
          const x = (px0 + dx) & mask;
          const idx = (y * size + x) * 4;
          dA[idx] = Math.round(dA[idx] * inv + sr * alpha);
          dA[idx + 1] = Math.round(dA[idx + 1] * inv + sg * alpha);
          dA[idx + 2] = Math.round(dA[idx + 2] * inv + sb * alpha);
          dR[idx] = rv; dR[idx + 1] = rv; dR[idx + 2] = rv;
        }
      }
    }
    ctxA.putImageData(imgA, 0, 0);
    ctxR.putImageData(imgR, 0, 0);

    return {
      map: this._toTexture(cAlb, { isColor: true }),
      roughnessMap: this._toTexture(cRough, { isColor: false }),
      bumpMap: null
    };
  }

  _buildPlaster({ seed, baseRGB, grain, rough }) {
    const rng = createRng(seed);
    const { canvas: cAlb, ctx: ctxA, size } = this._makeCanvas(512);
    const { canvas: cRough, ctx: ctxR } = this._makeCanvas(512);
    const { canvas: cBump, ctx: ctxB } = this._makeCanvas(512);

    ctxA.fillStyle = `rgb(${baseRGB.join(',')})`;
    ctxA.fillRect(0, 0, size, size);
    ctxR.fillStyle = `rgb(${rough},${rough},${rough})`;
    ctxR.fillRect(0, 0, size, size);
    ctxB.fillStyle = 'rgb(132,132,132)';
    ctxB.fillRect(0, 0, size, size);

    // Soft trowel clouding + micro sand texture (tiling safe via wrap draws)
    for (let i = 0; i < 480; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const rad = 10 + rng() * 28;
      const dv = Math.round((rng() - 0.5) * grain);
      ctxA.fillStyle = `rgba(${clampByte(baseRGB[0] + dv)},${clampByte(baseRGB[1] + dv)},${clampByte(baseRGB[2] + dv)},0.14)`;
      const oxList = [0];
      if (x - rad < 0) oxList.push(size);
      if (x + rad > size) oxList.push(-size);
      const oyList = [0];
      if (y - rad < 0) oyList.push(size);
      if (y + rad > size) oyList.push(-size);
      for (const ox of oxList) {
        for (const oy of oyList) {
          ctxA.beginPath(); ctxA.arc(x + ox, y + oy, rad, 0, Math.PI * 2); ctxA.fill();
        }
      }
    }

    const imgB = ctxB.getImageData(0, 0, size, size);
    const dB = imgB.data;
    const mask = size - 1;
    for (let i = 0; i < 5000; i++) {
      const px0 = Math.floor(rng() * size);
      const py0 = Math.floor(rng() * size);
      const shade = rng() > 0.5 ? 168 : 96;
      const blended = Math.round(132 * 0.65 + shade * 0.35);
      for (let dy = 0; dy < 2; dy++) {
        const py = (py0 + dy) & mask;
        for (let dx = 0; dx < 2; dx++) {
          const px = (px0 + dx) & mask;
          const idx = (py * size + px) * 4;
          dB[idx] = blended; dB[idx + 1] = blended; dB[idx + 2] = blended;
        }
      }
    }
    ctxB.putImageData(imgB, 0, 0);

    return {
      map: this._toTexture(cAlb, { isColor: true }),
      roughnessMap: this._toTexture(cRough, { isColor: false }),
      bumpMap: this._toTexture(cBump, { isColor: false, isBump: true })
    };
  }

  _buildWood({ seed, baseRGB, darkRGB, roughBase = 115 }) {
    const rng = createRng(seed);
    const { canvas: cAlb, ctx: ctxA, size } = this._makeCanvas(512);
    const { canvas: cRough, ctx: ctxR } = this._makeCanvas(512);
    const { canvas: cBump, ctx: ctxB } = this._makeCanvas(512);

    ctxA.fillStyle = `rgb(${baseRGB.join(',')})`;
    ctxA.fillRect(0, 0, size, size);
    ctxR.fillStyle = `rgb(${roughBase},${roughBase},${roughBase})`;
    ctxR.fillRect(0, 0, size, size);
    ctxB.fillStyle = 'rgb(140,140,140)';
    ctxB.fillRect(0, 0, size, size);

    for (let i = 0; i < 190; i++) {
      const x = (i / 190) * size + (rng() - 0.5) * 4;
      const alpha = 0.08 + rng() * 0.24;
      ctxA.strokeStyle = `rgba(${darkRGB.join(',')},${alpha})`;
      ctxA.lineWidth = 1 + rng() * 2.5;
      ctxA.beginPath();
      ctxA.moveTo(x, 0);
      const sway = (rng() - 0.5) * 18;
      ctxA.bezierCurveTo(x + sway, size * 0.33, x - sway, size * 0.66, x, size);
      ctxA.stroke();

      ctxB.strokeStyle = `rgba(75,75,75,${alpha * 0.8})`;
      ctxB.lineWidth = 1;
      ctxB.beginPath();
      ctxB.moveTo(x, 0);
      ctxB.lineTo(x + sway * 0.25, size);
      ctxB.stroke();

      const rv = clampByte(roughBase + (rng() - 0.5) * 35);
      ctxR.strokeStyle = `rgba(${rv},${rv},${rv},0.35)`;
      ctxR.beginPath(); ctxR.moveTo(x, 0); ctxR.lineTo(x, size); ctxR.stroke();
    }

    return {
      map: this._toTexture(cAlb, { isColor: true }),
      roughnessMap: this._toTexture(cRough, { isColor: false }),
      bumpMap: this._toTexture(cBump, { isColor: false, isBump: true })
    };
  }

  _buildFabric({ seed, baseRGB, accentRGB }) {
    const rng = createRng(seed);
    const { canvas: cAlb, ctx: ctxA, size } = this._makeCanvas(256);
    const { canvas: cBump, ctx: ctxB } = this._makeCanvas(256);

    ctxA.fillStyle = `rgb(${baseRGB.join(',')})`;
    ctxA.fillRect(0, 0, size, size);
    ctxB.fillStyle = 'rgb(128,128,128)';
    ctxB.fillRect(0, 0, size, size);

    // Subtle ultra-fine micro-slub cotton weave
    for (let y = 0; y < size; y += 2) {
      ctxA.fillStyle = `rgba(${accentRGB.join(',')},${0.04 + rng() * 0.05})`;
      ctxA.fillRect(0, y, size, 1);
      ctxB.fillStyle = 'rgba(155,155,155,0.28)';
      ctxB.fillRect(0, y, size, 1);
    }
    for (let x = 0; x < size; x += 2) {
      ctxA.fillStyle = `rgba(${accentRGB.join(',')},${0.03 + rng() * 0.05})`;
      ctxA.fillRect(x, 0, 1, size);
      ctxB.fillStyle = 'rgba(102,102,102,0.24)';
      ctxB.fillRect(x, 0, 1, size);
    }

    return {
      map: this._toTexture(cAlb, { isColor: true }),
      roughnessMap: null,
      bumpMap: this._toTexture(cBump, { isColor: false, isBump: true })
    };
  }

  _buildMirrorSheen() {
    const { canvas, ctx, size } = this._makeCanvas(256);
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0.0, '#cfe3ee');
    grad.addColorStop(0.28, '#e8f4fa');
    grad.addColorStop(0.36, '#ffffff');
    grad.addColorStop(0.46, '#c5dae6');
    grad.addColorStop(0.76, '#dbeaf2');
    grad.addColorStop(0.84, '#f4fbff');
    grad.addColorStop(1.0, '#bfd4df');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    return {
      map: this._toTexture(canvas, { isColor: true, clamp: true }),
      roughnessMap: null,
      bumpMap: null
    };
  }

  _buildJaipuriQuilt(seed) {
    const rng = createRng(seed);
    const { canvas: cAlb, ctx, size } = this._makeCanvas(512);
    const { canvas: cBump, ctx: ctxB } = this._makeCanvas(512);

    ctx.fillStyle = '#f3ebda';
    ctx.fillRect(0, 0, size, size);
    ctxB.fillStyle = 'rgb(140,140,140)';
    ctxB.fillRect(0, 0, size, size);

    // Subtle quilted stitch diamonds + delicate Sanganeri block motifs
    const step = 64;
    ctx.strokeStyle = 'rgba(182, 164, 140, 0.35)';
    ctxB.strokeStyle = 'rgb(75,75,75)';
    ctx.lineWidth = 1.5;
    ctxB.lineWidth = 2;
    for (let i = -size; i < size * 2; i += step) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + size, size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(i + size, 0); ctx.lineTo(i, size); ctx.stroke();
      ctxB.beginPath(); ctxB.moveTo(i, 0); ctxB.lineTo(i + size, size); ctxB.stroke();
      ctxB.beginPath(); ctxB.moveTo(i + size, 0); ctxB.lineTo(i, size); ctxB.stroke();
    }

    for (let y = 32; y < size; y += 64) {
      for (let x = 32; x < size; x += 64) {
        ctx.fillStyle = rng() > 0.45 ? 'rgba(176, 86, 54, 0.48)' : 'rgba(54, 108, 102, 0.44)';
        for (let p = 0; p < 5; p++) {
          const ang = (p * Math.PI * 2) / 5;
          ctx.beginPath();
          ctx.arc(x + Math.cos(ang) * 7, y + Math.sin(ang) * 7, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = 'rgba(202, 146, 52, 0.65)';
        ctx.beginPath(); ctx.arc(x, y, 2.8, 0, Math.PI * 2); ctx.fill();
      }
    }

    return {
      map: this._toTexture(cAlb, { isColor: true }),
      roughnessMap: null,
      bumpMap: this._toTexture(cBump, { isColor: false, isBump: true })
    };
  }

  _buildDhurrieRug(seed) {
    const rng = createRng(seed);
    const { canvas: cAlb, ctx, size } = this._makeCanvas(512);
    const { canvas: cBump, ctx: ctxB } = this._makeCanvas(512);

    ctx.fillStyle = '#dfd1b6';
    ctx.fillRect(0, 0, size, size);
    ctxB.fillStyle = 'rgb(135,135,135)';
    ctxB.fillRect(0, 0, size, size);

    // Outer terracotta + indigo geometric frame
    ctx.strokeStyle = '#9b442b';
    ctx.lineWidth = 26;
    ctx.strokeRect(20, 20, size - 40, size - 40);

    ctx.strokeStyle = '#294861';
    ctx.lineWidth = 10;
    ctx.strokeRect(46, 46, size - 92, size - 92);

    ctx.strokeStyle = '#c89232';
    ctx.lineWidth = 5;
    ctx.strokeRect(62, 62, size - 124, size - 124);

    // Central woven medallions
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const cx = 128 + c * 128;
        const cy = 128 + r * 128;
        ctx.fillStyle = (r + c) % 2 === 0 ? '#a84f34' : '#2f536e';
        ctx.beginPath();
        ctx.moveTo(cx, cy - 36);
        ctx.lineTo(cx + 36, cy);
        ctx.lineTo(cx, cy + 36);
        ctx.lineTo(cx - 36, cy);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Subtle slub weft lines
    for (let y = 0; y < size; y += 3) {
      ctx.fillStyle = `rgba(60,40,25,${0.04 + rng() * 0.05})`;
      ctx.fillRect(0, y, size, 1);
      ctxB.fillStyle = y % 6 === 0 ? 'rgba(180,180,180,0.4)' : 'rgba(95,95,95,0.4)';
      ctxB.fillRect(0, y, size, 1.5);
    }

    return {
      map: this._toTexture(cAlb, { isColor: true, clamp: true }),
      roughnessMap: null,
      bumpMap: this._toTexture(cBump, { isColor: false, isBump: true })
    };
  }

  _buildMandirAsan(seed) {
    const { canvas: cAlb, ctx, size } = this._makeCanvas(512);
    ctx.fillStyle = '#8b1e24';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = '#dca942';
    ctx.lineWidth = 24;
    ctx.strokeRect(18, 18, size - 36, size - 36);

    ctx.strokeStyle = '#f2cf72';
    ctx.lineWidth = 6;
    ctx.strokeRect(42, 42, size - 84, size - 84);

    // Golden lotus motif center
    const cx = size / 2;
    const cy = size / 2;
    for (let p = 0; p < 12; p++) {
      const a = (p * Math.PI * 2) / 12;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      ctx.fillStyle = 'rgba(232, 184, 72, 0.72)';
      ctx.beginPath();
      ctx.ellipse(0, -68, 16, 44, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#e8b848';
    ctx.beginPath(); ctx.arc(cx, cy, 24, 0, Math.PI * 2); ctx.fill();

    // Fine carpet nap
    const rng = createRng(seed);
    for (let i = 0; i < 2000; i++) {
      ctx.fillStyle = 'rgba(0,0,0,0.08)';
      ctx.fillRect(rng() * size, rng() * size, 2, 2);
    }

    return {
      map: this._toTexture(cAlb, { isColor: true, clamp: true }),
      roughnessMap: null,
      bumpMap: null
    };
  }

  _buildGrass(seed) {
    const rng = createRng(seed);
    const { canvas: cAlb, ctx: ctxA, size } = this._makeCanvas(512);
    const { canvas: cBump, ctx: ctxB } = this._makeCanvas(512);

    ctxA.fillStyle = '#3f6a29';
    ctxA.fillRect(0, 0, size, size);
    ctxB.fillStyle = 'rgb(110,110,110)';
    ctxB.fillRect(0, 0, size, size);

    for (let i = 0; i < 6500; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const g = clampByte(95 + rng() * 52);
      const r = clampByte(45 + rng() * 36);
      const b = clampByte(25 + rng() * 24);
      const len = 3 + rng() * 6;
      const dx = (rng() - 0.5) * 4;
      const bh = clampByte(150 + rng() * 80);

      ctxA.strokeStyle = `rgba(${r},${g},${b},0.65)`;
      ctxA.lineWidth = 1.2;
      ctxB.strokeStyle = `rgb(${bh},${bh},${bh})`;
      ctxB.lineWidth = 1.2;

      const oxList = x + dx < 0 ? [0, size] : (x + dx > size ? [0, -size] : [0]);
      const oyList = y - len < 0 ? [0, size] : [0];
      for (const ox of oxList) {
        for (const oy of oyList) {
          ctxA.beginPath();
          ctxA.moveTo(x + ox, y + oy);
          ctxA.lineTo(x + dx + ox, y - len + oy);
          ctxA.stroke();

          ctxB.beginPath();
          ctxB.moveTo(x + ox, y + oy);
          ctxB.lineTo(x + dx + ox, y - len + oy);
          ctxB.stroke();
        }
      }
    }

    return {
      map: this._toTexture(cAlb, { isColor: true }),
      roughnessMap: null,
      bumpMap: this._toTexture(cBump, { isColor: false, isBump: true })
    };
  }

  _buildBrushedMetal(seed) {
    const rng = createRng(seed);
    const { canvas: cAlb, ctx: ctxA, size } = this._makeCanvas(256);
    const { canvas: cRough, ctx: ctxR } = this._makeCanvas(256);

    ctxA.fillStyle = '#c4c8cc';
    ctxA.fillRect(0, 0, size, size);
    ctxR.fillStyle = 'rgb(76,76,76)';
    ctxR.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y++) {
      const dv = Math.round((rng() - 0.5) * 26);
      const lum = clampByte(196 + dv);
      ctxA.fillStyle = `rgb(${lum},${lum},${clampByte(lum + 3)})`;
      ctxA.fillRect(0, y, size, 1);
      const rv = clampByte(72 + dv);
      ctxR.fillStyle = `rgb(${rv},${rv},${rv})`;
      ctxR.fillRect(0, y, size, 1);
    }

    return {
      map: this._toTexture(cAlb, { isColor: true }),
      roughnessMap: this._toTexture(cRough, { isColor: false }),
      bumpMap: null
    };
  }

  _buildAsphalt(seed) {
    const rng = createRng(seed);
    const { canvas: cAlb, ctx: ctxA, size } = this._makeCanvas(512);
    const { canvas: cBump, ctx: ctxB } = this._makeCanvas(512);

    ctxA.fillStyle = '#3c3e42';
    ctxA.fillRect(0, 0, size, size);
    ctxB.fillStyle = 'rgb(120,120,120)';
    ctxB.fillRect(0, 0, size, size);

    for (let i = 0; i < 8000; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const lum = clampByte(42 + rng() * 48);
      ctxA.fillStyle = `rgb(${lum},${lum},${clampByte(lum + 4)})`;
      ctxA.fillRect(x, y, 1.5, 1.5);
      const b = clampByte(90 + rng() * 110);
      ctxB.fillStyle = `rgb(${b},${b},${b})`;
      ctxB.fillRect(x, y, 1.5, 1.5);
    }

    return {
      map: this._toTexture(cAlb, { isColor: true }),
      roughnessMap: null,
      bumpMap: this._toTexture(cBump, { isColor: false, isBump: true })
    };
  }

  _buildCobblePaver(seed) {
    const rng = createRng(seed);
    const { canvas: cAlb, ctx: ctxA, size } = this._makeCanvas(512);
    const { canvas: cBump, ctx: ctxB } = this._makeCanvas(512);

    ctxA.fillStyle = '#6f6a63';
    ctxA.fillRect(0, 0, size, size);
    ctxB.fillStyle = 'rgb(65,65,65)';
    ctxB.fillRect(0, 0, size, size);

    const rows = 8;
    const cols = 4;
    const w = size / cols;
    const h = size / rows;
    const palette = [[182, 132, 108], [164, 158, 148], [192, 166, 134], [148, 142, 132]];

    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (w * 0.5);
      for (let c = 0; c < cols; c++) {
        const x = c * w + off + 3;
        const y = r * h + 3;
        const bw = w - 6;
        const bh = h - 6;
        const col = palette[Math.floor(rng() * palette.length)];
        const dv = Math.round((rng() - 0.5) * 14);
        const fill = `rgb(${clampByte(col[0] + dv)},${clampByte(col[1] + dv)},${clampByte(col[2] + dv)})`;
        const xOffsets = x + bw > size ? [0, -size] : (x < 0 ? [0, size] : [0]);
        for (const dx of xOffsets) {
          ctxA.fillStyle = fill;
          ctxA.fillRect(x + dx, y, bw, bh);
          ctxB.fillStyle = 'rgb(200,200,200)';
          ctxB.fillRect(x + dx, y, bw, bh);
        }
      }
    }

    return {
      map: this._toTexture(cAlb, { isColor: true }),
      roughnessMap: null,
      bumpMap: this._toTexture(cBump, { isColor: false, isBump: true })
    };
  }

  _buildTireTread(seed) {
    const { canvas: cBump, ctx, size } = this._makeCanvas(256);
    ctx.fillStyle = 'rgb(75,75,75)';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = 'rgb(220,220,220)';
    for (let y = 0; y < size; y += 24) {
      ctx.fillRect(22, y + 3, 48, 16);
      ctx.fillRect(96, y + 6, 64, 14);
      ctx.fillRect(184, y + 3, 48, 16);
    }
    return {
      map: null,
      roughnessMap: null,
      bumpMap: this._toTexture(cBump, { isColor: false, isBump: true })
    };
  }

  /**
   * Procedurally paints an authentic framed Indian wall art canvas (cached by variant).
   */
  getArtworkTexture(variant = 0) {
    if (!this.supported) return null;
    const key = `artwork_${variant}`;
    if (this.cache.has(key)) return this.cache.get(key);

    const { canvas, ctx, size } = this._makeCanvas(256);
    ctx.fillStyle = '#f4ebd9';
    ctx.fillRect(0, 0, size, size);

    if (variant % 3 === 0) {
      // Warm Madhubani stylized lotus sun & botanical stems
      ctx.fillStyle = '#e5a93c';
      ctx.beginPath(); ctx.arc(128, 86, 42, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#a33827';
      ctx.lineWidth = 4;
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI * 2) / 16;
        ctx.beginPath();
        ctx.moveTo(128 + Math.cos(a) * 46, 86 + Math.sin(a) * 46);
        ctx.lineTo(128 + Math.cos(a) * 60, 86 + Math.sin(a) * 60);
        ctx.stroke();
      }
      ctx.fillStyle = '#2d5c4e';
      ctx.beginPath(); ctx.ellipse(128, 198, 56, 30, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#73311f';
      ctx.lineWidth = 6;
      ctx.strokeRect(10, 10, size - 20, size - 20);
    } else if (variant % 3 === 1) {
      // Modern Indian warm terracotta archways composition
      ctx.fillStyle = '#efe4cf';
      ctx.fillRect(16, 16, size - 32, size - 32);
      ctx.fillStyle = '#b95835';
      ctx.beginPath(); ctx.arc(128, 128, 58, Math.PI, 0); ctx.lineTo(186, 226); ctx.lineTo(70, 226); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#df9a3c';
      ctx.beginPath(); ctx.arc(165, 62, 20, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#335952';
      ctx.beginPath(); ctx.arc(110, 168, 28, Math.PI, 0); ctx.lineTo(138, 226); ctx.lineTo(82, 226); ctx.closePath(); ctx.fill();
    } else {
      // Sacred Peepal / Botanical gold-leaf study on deep teal
      ctx.fillStyle = '#1f4946';
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = '#d9b15f';
      ctx.lineWidth = 4;
      ctx.strokeRect(14, 14, size - 28, size - 28);
      ctx.fillStyle = '#d9b15f';
      ctx.beginPath(); ctx.ellipse(128, 128, 38, 72, -0.25, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#1f4946';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(114, 62); ctx.lineTo(142, 196); ctx.stroke();
    }

    const tex = this._toTexture(canvas, { isColor: true, clamp: true });
    this.cache.set(key, tex);
    return tex;
  }

  /**
   * Embossed Indian RTO License Plate texture (e.g. "UP 65 HG 2026" — Varanasi RTO).
   */
  getLicensePlateTexture(plateText = 'UP 65 HG 2026') {
    if (!this.supported) return null;
    const key = `plate_${plateText}`;
    if (this.cache.has(key)) return this.cache.get(key);

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#f4f6f8';
    ctx.fillRect(0, 0, 512, 128);
    // HSRP blue India strip on left
    ctx.fillStyle = '#184b96';
    ctx.fillRect(8, 8, 52, 112);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('IND', 34, 96);
    // Chakra mark
    ctx.strokeStyle = '#8ec5ff';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(34, 44, 14, 0, Math.PI * 2); ctx.stroke();

    ctx.strokeStyle = '#1d2228';
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, 504, 120);

    ctx.fillStyle = '#161a1f';
    ctx.font = 'bold 54px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(plateText, 286, 68);

    const tex = this._toTexture(canvas, { isColor: true, clamp: true });
    this.cache.set(key, tex);
    return tex;
  }

  /**
   * High-clarity digital instrument & infotainment screen texture for Luxury SUV cockpit.
   */
  getCarDashboardTexture(mode = 'cluster') {
    if (!this.supported) return null;
    const key = `dash_${mode}`;
    if (this.cache.has(key)) return this.cache.get(key);

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, 512, 256);

    if (mode === 'cluster') {
      // Left speedo & right tach rings
      [130, 382].forEach((cx, idx) => {
        ctx.strokeStyle = '#1b4f8a';
        ctx.lineWidth = 8;
        ctx.beginPath(); ctx.arc(cx, 134, 78, Math.PI * 0.75, Math.PI * 2.25); ctx.stroke();
        ctx.strokeStyle = idx === 0 ? '#38bdf8' : '#f59e0b';
        ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(cx, 134, 78, Math.PI * 0.75, Math.PI * 1.45); ctx.stroke();
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 42px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(idx === 0 ? '0' : '0.8', cx, 142);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '18px sans-serif';
        ctx.fillText(idx === 0 ? 'KM/H' : 'x1000 RPM', cx, 174);
      });
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('P  •  KASHI NAV', 256, 64);
    } else {
      // Infotainment GPS map UI
      ctx.strokeStyle = '#1f3654';
      ctx.lineWidth = 2;
      for (let i = 0; i < 512; i += 44) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
      }
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(80, 220); ctx.quadraticCurveTo(220, 150, 310, 42);
      ctx.stroke();
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath(); ctx.arc(215, 152, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(12, 18, 30, 0.85)';
      ctx.fillRect(14, 14, 180, 74);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('24°C • FM 93.5', 26, 44);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '16px sans-serif';
      ctx.fillText('Varanasi Home', 26, 70);
    }

    const tex = this._toTexture(canvas, { isColor: true, clamp: true });
    this.cache.set(key, tex);
    return tex;
  }

  /**
   * Neutral ashlar Chunar sandstone texture (tintable into buff, warm ochre, or dark plinth).
   */
  _buildChunarSandstone(seed) {
    const rng = createRng(seed);
    const { canvas: cAlb, ctx: ctxA, size } = this._makeCanvas(512);
    const { canvas: cRough, ctx: ctxR } = this._makeCanvas(512);
    const { canvas: cBump, ctx: ctxB } = this._makeCanvas(512);

    // Mortar base
    ctxA.fillStyle = 'rgb(165,156,144)';
    ctxA.fillRect(0, 0, size, size);
    ctxR.fillStyle = 'rgb(238,238,238)';
    ctxR.fillRect(0, 0, size, size);
    ctxB.fillStyle = 'rgb(64,64,64)';
    ctxB.fillRect(0, 0, size, size);

    const rows = 8;
    const rowH = size / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rowH + 2;
      const h = rowH - 4;
      const shift = (r % 2) * 58 + Math.round((rng() - 0.5) * 20);
      let x = -shift;
      while (x < size) {
        const bw = Math.round(92 + rng() * 68);
        const dv = Math.round((rng() - 0.5) * 18);
        const lum = clampByte(234 + dv);
        const warm = clampByte(226 + dv);
        const cool = clampByte(212 + dv);
        const rv = clampByte(208 + (rng() - 0.5) * 22);
        const bv = clampByte(178 + (rng() - 0.5) * 28);

        for (const ox of [0, size, -size]) {
          if (x + bw + ox <= 0 || x + ox >= size) continue;
          ctxA.fillStyle = `rgb(${lum},${warm},${cool})`;
          ctxA.fillRect(x + ox + 2, y, bw - 4, h);
          ctxR.fillStyle = `rgb(${rv},${rv},${rv})`;
          ctxR.fillRect(x + ox + 2, y, bw - 4, h);
          ctxB.fillStyle = `rgb(${bv},${bv},${bv})`;
          ctxB.fillRect(x + ox + 2, y, bw - 4, h);
        }
        x += bw;
      }
    }

    // Subtle mineral grain across blocks
    for (let i = 0; i < 3600; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const d = rng() > 0.5 ? 250 : 178;
      ctxA.fillStyle = `rgba(${d},${d},${clampByte(d - 8)},0.16)`;
      ctxA.fillRect(x, y, 2, 2);
      const b = clampByte(140 + (rng() - 0.5) * 80);
      ctxB.fillStyle = `rgba(${b},${b},${b},0.30)`;
      ctxB.fillRect(x, y, 2, 2);
    }

    return {
      map: this._toTexture(cAlb, { isColor: true }),
      roughnessMap: this._toTexture(cRough, { isColor: false }),
      bumpMap: this._toTexture(cBump, { isColor: false, isBump: true })
    };
  }

  /**
   * Neutral lime-washed surkhi plaster with soft trowel clouding & age fissures
   * designed for clean color tinting across 7 Banaras haveli facade hues.
   */
  _buildBanarasLimeWall(seed) {
    const rng = createRng(seed);
    const { canvas: cAlb, ctx: ctxA, size } = this._makeCanvas(512);
    const { canvas: cRough, ctx: ctxR } = this._makeCanvas(512);
    const { canvas: cBump, ctx: ctxB } = this._makeCanvas(512);

    ctxA.fillStyle = 'rgb(245,242,235)';
    ctxA.fillRect(0, 0, size, size);
    ctxR.fillStyle = 'rgb(228,228,228)';
    ctxR.fillRect(0, 0, size, size);
    ctxB.fillStyle = 'rgb(138,138,138)';
    ctxB.fillRect(0, 0, size, size);

    // Patina patches (tiling safe)
    for (let i = 0; i < 360; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const rad = 12 + rng() * 34;
      const shade = clampByte(228 + (rng() - 0.5) * 26);
      ctxA.fillStyle = `rgba(${shade},${shade},${clampByte(shade - 6)},0.14)`;
      const oxList = x - rad < 0 ? [0, size] : (x + rad > size ? [0, -size] : [0]);
      const oyList = y - rad < 0 ? [0, size] : (y + rad > size ? [0, -size] : [0]);
      for (const ox of oxList) {
        for (const oy of oyList) {
          ctxA.beginPath();
          ctxA.arc(x + ox, y + oy, rad, 0, Math.PI * 2);
          ctxA.fill();
        }
      }
    }

    // Fine hairline stucco cracks & weathered lime flecks
    ctxA.strokeStyle = 'rgba(135,128,118,0.22)';
    ctxA.lineWidth = 1.1;
    ctxB.strokeStyle = 'rgba(85,85,85,0.45)';
    ctxB.lineWidth = 1.2;
    for (let i = 0; i < 42; i++) {
      let x = rng() * size;
      let y = rng() * size;
      ctxA.beginPath(); ctxA.moveTo(x, y);
      ctxB.beginPath(); ctxB.moveTo(x, y);
      for (let s = 0; s < 4; s++) {
        x += (rng() - 0.5) * 32;
        y += (rng() - 0.35) * 30;
        ctxA.lineTo(x, y);
        ctxB.lineTo(x, y);
      }
      ctxA.stroke();
      ctxB.stroke();
    }

    return {
      map: this._toTexture(cAlb, { isColor: true }),
      roughnessMap: this._toTexture(cRough, { isColor: false }),
      bumpMap: this._toTexture(cBump, { isColor: false, isBump: true })
    };
  }

  /**
   * Staggered Varanasi Chunar flagstone street slabs with foot-worn stone sheen.
   */
  _buildGaliFlagstone(seed) {
    const rng = createRng(seed);
    const { canvas: cAlb, ctx: ctxA, size } = this._makeCanvas(512);
    const { canvas: cRough, ctx: ctxR } = this._makeCanvas(512);
    const { canvas: cBump, ctx: ctxB } = this._makeCanvas(512);

    ctxA.fillStyle = 'rgb(112,106,96)';
    ctxA.fillRect(0, 0, size, size);
    ctxR.fillStyle = 'rgb(242,242,242)';
    ctxR.fillRect(0, 0, size, size);
    ctxB.fillStyle = 'rgb(52,52,52)';
    ctxB.fillRect(0, 0, size, size);

    const rows = 5;
    const rowH = size / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rowH + 3;
      const h = rowH - 6;
      const shift = (r % 2) * 80;
      let x = -shift;
      while (x < size) {
        const bw = Math.round(118 + rng() * 88);
        const dv = Math.round((rng() - 0.5) * 24);
        const cr = clampByte(226 + dv);
        const cg = clampByte(219 + dv);
        const cb = clampByte(206 + dv);
        const rv = clampByte(168 + (rng() - 0.5) * 36);
        const bv = clampByte(188 + (rng() - 0.5) * 26);

        for (const ox of [0, size, -size]) {
          if (x + bw + ox <= 0 || x + ox >= size) continue;
          ctxA.fillStyle = `rgb(${cr},${cg},${cb})`;
          ctxA.fillRect(x + ox + 3, y, bw - 6, h);
          ctxR.fillStyle = `rgb(${rv},${rv},${rv})`;
          ctxR.fillRect(x + ox + 3, y, bw - 6, h);
          ctxB.fillStyle = `rgb(${bv},${bv},${bv})`;
          ctxB.fillRect(x + ox + 3, y, bw - 6, h);
        }
        x += bw;
      }
    }

    for (let i = 0; i < 2400; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const c = rng() > 0.5 ? 245 : 155;
      ctxA.fillStyle = `rgba(${c},${c},${clampByte(c - 8)},0.15)`;
      ctxA.fillRect(x, y, 2.5, 2.5);
    }

    return {
      map: this._toTexture(cAlb, { isColor: true }),
      roughnessMap: this._toTexture(cRough, { isColor: false }),
      bumpMap: this._toTexture(cBump, { isColor: false, isBump: true })
    };
  }

  /**
   * Neutral carved timber panels + diamond lattice jaali relief (tintable to teak or painted teal).
   */
  _buildCarvedTimberJaali(seed) {
    const rng = createRng(seed);
    const { canvas: cAlb, ctx: ctxA, size } = this._makeCanvas(512);
    const { canvas: cRough, ctx: ctxR } = this._makeCanvas(512);
    const { canvas: cBump, ctx: ctxB } = this._makeCanvas(512);

    ctxA.fillStyle = 'rgb(218,212,202)';
    ctxA.fillRect(0, 0, size, size);
    ctxR.fillStyle = 'rgb(162,162,162)';
    ctxR.fillRect(0, 0, size, size);
    ctxB.fillStyle = 'rgb(165,165,165)';
    ctxB.fillRect(0, 0, size, size);

    // Subtle vertical wood grain
    for (let x = 0; x < size; x += 3) {
      const dv = Math.round((rng() - 0.5) * 24);
      const lum = clampByte(216 + dv);
      ctxA.fillStyle = `rgb(${lum},${lum},${clampByte(lum - 4)})`;
      ctxA.fillRect(x, 0, 2, size);
    }

    // Carved outer frame molding
    ctxA.strokeStyle = 'rgb(122,116,108)';
    ctxA.lineWidth = 18;
    ctxA.strokeRect(18, 18, size - 36, size - 36);
    ctxB.strokeStyle = 'rgb(225,225,225)';
    ctxB.lineWidth = 14;
    ctxB.strokeRect(20, 20, size - 40, size - 40);

    // Deeply carved diamond jaali lattice motif in center
    ctxA.fillStyle = 'rgb(88,82,76)';
    ctxB.fillStyle = 'rgb(52,52,52)';
    ctxR.fillStyle = 'rgb(215,215,215)';
    const step = 48;
    for (let y = 64; y < size - 64; y += step) {
      for (let x = 64; x < size - 64; x += step) {
        const cx = x + step * 0.5;
        const cy = y + step * 0.5;
        const r = 13;
        for (const ctx of [ctxA, ctxB, ctxR]) {
          ctx.beginPath();
          ctx.moveTo(cx, cy - r);
          ctx.lineTo(cx + r, cy);
          ctx.lineTo(cx, cy + r);
          ctx.lineTo(cx - r, cy);
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    return {
      map: this._toTexture(cAlb, { isColor: true }),
      roughnessMap: this._toTexture(cRough, { isColor: false }),
      bumpMap: this._toTexture(cBump, { isColor: false, isBump: true })
    };
  }
}
