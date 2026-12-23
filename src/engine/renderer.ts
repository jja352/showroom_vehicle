import { DOORS_RECTS, NODE_PHOTOS, SwitchKey, getPhotoWidth, resizedUrl } from '../data/showroom';

const VERT_SRC = `
attribute vec2 aPos;
varying vec2 vScreen;
void main() {
  vScreen = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

// Photo shader: blends base photo with switch overlays + edge extension to paper backdrop
const PHOTO_FRAG_SRC = `
precision mediump float;
varying vec2 vScreen;

uniform sampler2D uBase;
uniform sampler2D uLights;
uniform sampler2D uTurntable;
uniform sampler2D uChargers;
uniform sampler2D uCover;
uniform sampler2D uDoors;
uniform sampler2D uLightsCombo;

uniform float uHasLights;
uniform float uHasTurntable;
uniform float uHasChargers;
uniform float uHasCover;
uniform float uHasDoors;
uniform float uHasCombo;

uniform float uWLights;
uniform float uWTurntable;
uniform float uWChargers;
uniform float uWCover;
uniform float uWDoors;

uniform vec4 uDoorsRect;   // x0, y0, x1, y1 in photo UV
uniform vec4 uFrameUv;     // frame rect in photo UV (x0, y0, w, h)
uniform vec2 uViewport;    // W, H in CSS px
uniform vec2 uFrameSize;   // frameW, frameH in CSS px
uniform vec2 uFrameOffset; // centerOffsetX, centerOffsetY in frame fractions
uniform vec2 uParallax;    // parallax offset in frame fractions
uniform float uTilt;       // subtle horizontal skew on model drag
uniform float uAlpha;

float rectMask(vec2 uv, vec4 r, float feather) {
  float lx = smoothstep(r.x - feather, r.x + feather, uv.x);
  float rx = 1.0 - smoothstep(r.z - feather, r.z + feather, uv.x);
  float ty = smoothstep(r.y - feather, r.y + feather, uv.y);
  float by = 1.0 - smoothstep(r.w - feather, r.w + feather, uv.y);
  return lx * rx * ty * by;
}

vec3 sampleCombined(vec2 uv) {
  vec3 b = texture2D(uBase, uv).rgb;
  vec3 q = b;

  float doorMask = uHasDoors > 0.5 ? rectMask(uv, uDoorsRect, 0.006) : 0.0;
  float wDoors = uWDoors * doorMask;
  float wCover = uWCover * (1.0 - doorMask);

  if (uHasDoors > 0.5 && wDoors > 0.001) {
    vec3 dCol = texture2D(uDoors, uv).rgb;
    q = mix(q, dCol, wDoors);
  }
  if (uHasCover > 0.5 && wCover > 0.001) {
    vec3 cCol = texture2D(uCover, uv).rgb;
    q = mix(q, cCol, wCover);
  }

  float replaced = clamp(wDoors + wCover, 0.0, 1.0);
  if (uHasLights > 0.5 && uWLights > 0.001) {
    vec3 lCol = texture2D(uLights, uv).rgb;
    vec3 targetL = lCol;
    if (uHasCombo > 0.5 && replaced > 0.001) {
      vec3 lcCol = texture2D(uLightsCombo, uv).rgb;
      targetL = mix(lCol, lcCol, replaced);
    }
    q = mix(q, targetL, uWLights);
  }

  float mulFade = 1.0 - wDoors;
  if (uHasTurntable > 0.5 && uWTurntable > 0.001) {
    vec3 tCol = texture2D(uTurntable, uv).rgb;
    vec3 ratio = clamp((tCol + 0.012) / (b + 0.012), 0.0, 4.0);
    q = mix(q, q * ratio, uWTurntable * mulFade);
  }
  if (uHasChargers > 0.5 && uWChargers > 0.001) {
    vec3 chCol = texture2D(uChargers, uv).rgb;
    vec3 ratio = clamp((chCol + 0.012) / (b + 0.012), 0.0, 4.0);
    q = mix(q, q * ratio, uWChargers * mulFade);
  }
  return q;
}

void main() {
  vec2 px = vec2(vScreen.x * uViewport.x, (1.0 - vScreen.y) * uViewport.y);
  vec2 centered = (px - uViewport * 0.5) / uFrameSize;
  centered.x += (centered.y * uTilt);
  vec2 frameUv = centered + 0.5 + uFrameOffset + uParallax;

  // Convert frame UV (16:9 space) into photo UV
  vec2 photoUv = uFrameUv.xy + frameUv * uFrameUv.zw;
  vec2 clampedUv = clamp(photoUv, vec2(0.001), vec2(0.999));

  // Distance outside the photo edge in frame fractions
  vec2 outDelta = max(vec2(0.0), max(vec2(0.0) - photoUv, photoUv - vec2(1.0))) / uFrameUv.zw;
  float outside = max(outDelta.x, outDelta.y);

  vec3 col = sampleCombined(clampedUv);
  vec3 bg = vec3(0.875, 0.882, 0.902);
  float edgeMix = smoothstep(0.0, 0.14, outside);
  col = mix(col, bg, edgeMix);

  gl_FragColor = vec4(col, uAlpha);
}
`;

// Film shader: blends two neighboring video frames + lights-off color matrix preserving electric blue
const FILM_FRAG_SRC = `
precision mediump float;
varying vec2 vScreen;

uniform sampler2D uFrameA;
uniform sampler2D uFrameB;
uniform float uMix;
uniform float uDark; // lights-off weight faded in from node 1 to 2

uniform vec2 uViewport;
uniform vec2 uFrameSize;
uniform vec2 uFrameOffset;
uniform vec2 uParallax;
uniform float uTilt;

void main() {
  vec2 px = vec2(vScreen.x * uViewport.x, (1.0 - vScreen.y) * uViewport.y);
  vec2 centered = (px - uViewport * 0.5) / uFrameSize;
  centered.x += (centered.y * uTilt);
  vec2 frameUv = centered + 0.5 + uFrameOffset + uParallax;

  vec2 clampedUv = clamp(frameUv, vec2(0.001), vec2(0.999));
  vec2 outDelta = max(vec2(0.0), max(vec2(0.0) - frameUv, frameUv - vec2(1.0)));
  float outside = max(outDelta.x, outDelta.y);

  vec3 colA = texture2D(uFrameA, clampedUv).rgb;
  vec3 colB = texture2D(uFrameB, clampedUv).rgb;
  vec3 col = mix(colA, colB, uMix);

  if (uDark > 0.001) {
    // Column-major matrix M fitted to spotlights-off photos
    vec3 transformed =
      col.r * vec3(0.596, -0.130, -0.153) +
      col.g * vec3(-0.099, 0.632, -0.064) +
      col.b * vec3(0.189, 0.256, 1.031) +
      vec3(-0.030, -0.022, -0.007);
    transformed = clamp(transformed, 0.0, 1.0);
    // Leave strongly blue pixels alone so blue light lines keep glowing
    float blueLead = col.b - col.r;
    float keepBlue = smoothstep(0.30, 0.48, blueLead);
    vec3 darkCol = mix(transformed, col, keepBlue);
    col = mix(col, darkCol, uDark);
  }

  vec3 bg = vec3(0.875, 0.882, 0.902);
  float edgeMix = smoothstep(0.0, 0.14, outside);
  col = mix(col, bg, edgeMix);

  gl_FragColor = vec4(col, 1.0);
}
`;

export interface FrameLayout {
  frameW: number;
  frameH: number;
  centerOffsetX: number;
  maxLook: number;
  isMobile: boolean;
}

export function computeFrameLayout(
  W: number,
  H: number,
  pos: number,
  look: number,
): FrameLayout {
  const isMobile = W <= 820;
  const cover = Math.max(W, H * (16 / 9));

  // Model scale shrinks on tall/narrow windows so whole model fits
  const narrowCap = isMobile ? W / 0.66 : W / 0.8;
  const planW = Math.min(cover * 0.9, narrowCap);
  const modelW = Math.min(cover, narrowCap);
  const walkW = cover;

  let frameW: number;
  if (pos <= 1) {
    const t = Math.max(0, Math.min(1, pos));
    frameW = planW + (modelW - planW) * t;
  } else if (pos <= 2) {
    const t = Math.max(0, Math.min(1, pos - 1));
    frameW = modelW + (walkW - modelW) * t;
  } else {
    frameW = walkW;
  }

  const frameH = frameW * (9 / 16);

  // Desktop model views shift right to clear the left UI
  let baseShift = 0;
  if (!isMobile) {
    if (pos <= 1) {
      const t = Math.max(0, Math.min(1, pos));
      baseShift = -0.05 + (-0.045 - -0.05) * t;
    } else if (pos <= 2) {
      const t = Math.max(0, Math.min(1, pos - 1));
      baseShift = -0.045 * (1 - t);
    }
  }

  // Wide room photos span x: [-0.15/0.70, 1 + 0.15/0.70] = total width 1/0.70 in 16:9 frame coords
  const maxLook = pos >= 1.5 ? Math.max(0, (1 / 0.7 - W / frameW) * 0.5) : 0;
  const clampedLook = pos >= 1.5 ? Math.max(-maxLook, Math.min(maxLook, look)) : 0;
  const centerOffsetX = baseShift + clampedLook;

  return { frameW, frameH, centerOffsetX, maxLook, isMobile };
}

export function frameToScreen(
  fx: number,
  fy: number,
  W: number,
  H: number,
  layout: FrameLayout,
  parallaxX: number,
  parallaxY: number,
  tilt: number,
): { x: number; y: number } {
  const cy = fy - 0.5 - parallaxY;
  const cx = fx - 0.5 - layout.centerOffsetX - parallaxX - cy * tilt;
  return {
    x: W * 0.5 + cx * layout.frameW,
    y: H * 0.5 + cy * layout.frameH,
  };
}

interface PhotoCacheEntry {
  img: HTMLImageElement | null;
  loading: boolean;
  tex: WebGLTexture | null;
}

interface FilmTexSlot {
  tex: WebGLTexture;
  clipIndex: number;
  frameIndex: number;
  lastUsed: number;
}

export class ShowroomRenderer {
  private gl: WebGLRenderingContext;
  private photoProg: WebGLProgram;
  private filmProg: WebGLProgram;
  private vbo: WebGLBuffer;
  private dummyTex: WebGLTexture;
  private photoEntries: Map<string, PhotoCacheEntry> = new Map();
  private filmPool: FilmTexSlot[] = [];
  private tickCounter = 0;

  private photoLocs: Record<string, WebGLUniformLocation | null> = {};
  private filmLocs: Record<string, WebGLUniformLocation | null> = {};
  private photoAttrPos: number;
  private filmAttrPos: number;

  private photoW: number;
  private onAssetLoaded: () => void;

  constructor(canvas: HTMLCanvasElement, onAssetLoaded: () => void) {
    this.onAssetLoaded = onAssetLoaded;
    this.photoW = getPhotoWidth();
    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
    });
    if (!gl) {
      throw new Error('WebGL 1 not supported');
    }
    this.gl = gl;

    this.photoProg = this.createProgram(VERT_SRC, PHOTO_FRAG_SRC);
    this.filmProg = this.createProgram(VERT_SRC, FILM_FRAG_SRC);

    // Full-screen single triangle covering clip space
    const vbo = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.vbo = vbo;

    this.photoAttrPos = gl.getAttribLocation(this.photoProg, 'aPos');
    this.filmAttrPos = gl.getAttribLocation(this.filmProg, 'aPos');

    for (const name of [
      'uBase', 'uLights', 'uTurntable', 'uChargers', 'uCover', 'uDoors', 'uLightsCombo',
      'uHasLights', 'uHasTurntable', 'uHasChargers', 'uHasCover', 'uHasDoors', 'uHasCombo',
      'uWLights', 'uWTurntable', 'uWChargers', 'uWCover', 'uWDoors',
      'uDoorsRect', 'uFrameUv', 'uViewport', 'uFrameSize', 'uFrameOffset', 'uParallax', 'uTilt', 'uAlpha',
    ]) {
      this.photoLocs[name] = gl.getUniformLocation(this.photoProg, name);
    }

    for (const name of [
      'uFrameA', 'uFrameB', 'uMix', 'uDark',
      'uViewport', 'uFrameSize', 'uFrameOffset', 'uParallax', 'uTilt',
    ]) {
      this.filmLocs[name] = gl.getUniformLocation(this.filmProg, name);
    }

    this.dummyTex = this.createTex();
    gl.texImage2D(
      gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE,
      new Uint8Array([223, 225, 230, 255]),
    );

    // 6 reusable film frame textures
    for (let i = 0; i < 6; i++) {
      this.filmPool.push({
        tex: this.createTex(),
        clipIndex: -1,
        frameIndex: -1,
        lastUsed: 0,
      });
    }

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  private createTex(): WebGLTexture {
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return tex;
  }

  private createProgram(vsSrc: string, fsSrc: string): WebGLProgram {
    const gl = this.gl;
    const vs = gl.createShader(gl.VERTEX_SHADER)!;
    gl.shaderSource(vs, vsSrc);
    gl.compileShader(vs);
    if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) {
      throw new Error('VS error: ' + gl.getShaderInfoLog(vs));
    }

    const fs = gl.createShader(gl.FRAGMENT_SHADER)!;
    gl.shaderSource(fs, fsSrc);
    gl.compileShader(fs);
    if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
      throw new Error('FS error: ' + gl.getShaderInfoLog(fs));
    }

    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error('Link error: ' + gl.getProgramInfoLog(prog));
    }
    return prog;
  }

  private getEntry(rawUrl: string): PhotoCacheEntry {
    let entry = this.photoEntries.get(rawUrl);
    if (!entry) {
      entry = { img: null, loading: false, tex: null };
      this.photoEntries.set(rawUrl, entry);
    }
    return entry;
  }

  fetchPhoto(rawUrl: string): Promise<void> {
    const entry = this.getEntry(rawUrl);
    if (entry.img) return Promise.resolve();
    if (entry.loading) {
      return new Promise((resolve) => {
        const poll = () => {
          if (entry.img || !entry.loading) resolve();
          else setTimeout(poll, 40);
        };
        poll();
      });
    }
    entry.loading = true;
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      img.onload = () => {
        entry.img = img;
        entry.loading = false;
        this.onAssetLoaded();
        resolve();
      };
      img.onerror = () => {
        entry.loading = false;
        resolve();
      };
      img.src = resizedUrl(rawUrl, this.photoW);
    });
  }

  preloadNode(nodeIndex: number): Promise<void[]> {
    const photos = NODE_PHOTOS[nodeIndex];
    if (!photos) return Promise.resolve([]);
    const urls = Object.values(photos).filter((u): u is string => Boolean(u));
    return Promise.all(urls.map((u) => this.fetchPhoto(u)));
  }

  preloadNodeBase(nodeIndex: number): Promise<void> {
    const photos = NODE_PHOTOS[nodeIndex];
    if (!photos) return Promise.resolve();
    return this.fetchPhoto(photos.base);
  }

  // Upload at most ONE pending photo texture per call, only while standing still
  uploadOnePending(nodeIndex: number): boolean {
    const photos = NODE_PHOTOS[nodeIndex];
    if (!photos) return false;
    const keys: (keyof typeof photos)[] = ['base', 'lights', 'turntable', 'chargers', 'cover', 'doors', 'lightsCombo'];
    for (const k of keys) {
      const url = photos[k];
      if (!url) continue;
      const entry = this.getEntry(url);
      if (entry.img && !entry.tex) {
        const gl = this.gl;
        const tex = this.createTex();
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, entry.img);
        entry.tex = tex;
        return true;
      }
    }
    return false;
  }

  isNodeBaseUploaded(nodeIndex: number): boolean {
    const photos = NODE_PHOTOS[nodeIndex];
    if (!photos) return false;
    const entry = this.getEntry(photos.base);
    return Boolean(entry.tex);
  }

  private getFilmTex(clipIndex: number, frameIndex: number, bitmap: ImageBitmap): WebGLTexture {
    this.tickCounter++;
    // Reuse existing slot if already uploaded
    for (const slot of this.filmPool) {
      if (slot.clipIndex === clipIndex && slot.frameIndex === frameIndex) {
        slot.lastUsed = this.tickCounter;
        return slot.tex;
      }
    }
    // Otherwise evict oldest slot
    let oldest = this.filmPool[0];
    for (const slot of this.filmPool) {
      if (slot.lastUsed < oldest.lastUsed) oldest = slot;
    }
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, oldest.tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
    oldest.clipIndex = clipIndex;
    oldest.frameIndex = frameIndex;
    oldest.lastUsed = this.tickCounter;
    return oldest.tex;
  }

  resize(cssW: number, cssH: number): void {
    const isSmall = cssW <= 820;
    const dpr = Math.min(window.devicePixelRatio || 1, isSmall ? 2 : 1.5);
    const pw = Math.max(1, Math.round(cssW * dpr));
    const ph = Math.max(1, Math.round(cssH * dpr));
    const canvas = this.gl.canvas as HTMLCanvasElement;
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    this.gl.viewport(0, 0, pw, ph);
  }

  clear(): void {
    const gl = this.gl;
    gl.clearColor(0.875, 0.882, 0.902, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  drawPhoto(params: {
    nodeIndex: number;
    cssW: number;
    cssH: number;
    layout: FrameLayout;
    weights: Record<SwitchKey, number>;
    parallaxX: number;
    parallaxY: number;
    tilt: number;
    alpha: number;
    blend: boolean;
  }): boolean {
    const photos = NODE_PHOTOS[params.nodeIndex];
    if (!photos) return false;
    const baseEntry = this.getEntry(photos.base);
    if (!baseEntry.tex) return false;

    const gl = this.gl;
    gl.useProgram(this.photoProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.enableVertexAttribArray(this.photoAttrPos);
    gl.vertexAttribPointer(this.photoAttrPos, 2, gl.FLOAT, false, 0, 0);

    if (params.blend) {
      gl.enable(gl.BLEND);
    } else {
      gl.disable(gl.BLEND);
    }

    const bindTex = (unit: number, url: string | undefined, uniform: string, hasUniform?: string) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      let tex = this.dummyTex;
      let has = 0;
      if (url) {
        const e = this.getEntry(url);
        if (e.tex) {
          tex = e.tex;
          has = 1;
        }
      }
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(this.photoLocs[uniform], unit);
      if (hasUniform) gl.uniform1f(this.photoLocs[hasUniform], has);
    };

    bindTex(0, photos.base, 'uBase');
    bindTex(1, photos.lights, 'uLights', 'uHasLights');
    bindTex(2, photos.turntable, 'uTurntable', 'uHasTurntable');
    bindTex(3, photos.chargers, 'uChargers', 'uHasChargers');
    bindTex(4, photos.cover, 'uCover', 'uHasCover');
    bindTex(5, photos.doors, 'uDoors', 'uHasDoors');
    bindTex(6, photos.lightsCombo, 'uLightsCombo', 'uHasCombo');

    gl.uniform1f(this.photoLocs.uWLights, params.weights.lights);
    gl.uniform1f(this.photoLocs.uWTurntable, params.weights.turntable);
    gl.uniform1f(this.photoLocs.uWChargers, params.weights.chargers);
    gl.uniform1f(this.photoLocs.uWCover, params.weights.cover);
    gl.uniform1f(this.photoLocs.uWDoors, params.weights.doors);

    const rect = DOORS_RECTS[params.nodeIndex] || [0, 0, 0, 0];
    gl.uniform4f(this.photoLocs.uDoorsRect, rect[0], rect[1], rect[2], rect[3]);

    // Nodes 0 & 1 fill photo exactly; nodes 2..6 contain 16:9 frame as centered crop
    if (params.nodeIndex <= 1) {
      gl.uniform4f(this.photoLocs.uFrameUv, 0.0, 0.0, 1.0, 1.0);
    } else {
      gl.uniform4f(this.photoLocs.uFrameUv, 0.15, 0.04126, 0.70, 0.9175);
    }

    gl.uniform2f(this.photoLocs.uViewport, params.cssW, params.cssH);
    gl.uniform2f(this.photoLocs.uFrameSize, params.layout.frameW, params.layout.frameH);
    gl.uniform2f(this.photoLocs.uFrameOffset, params.layout.centerOffsetX, 0);
    gl.uniform2f(this.photoLocs.uParallax, params.parallaxX, params.parallaxY);
    gl.uniform1f(this.photoLocs.uTilt, params.tilt);
    gl.uniform1f(this.photoLocs.uAlpha, params.alpha);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  }

  drawFilm(params: {
    clipIndex: number;
    frameA: number;
    frameB: number;
    bitmapA: ImageBitmap;
    bitmapB: ImageBitmap;
    mix: number;
    dark: number;
    cssW: number;
    cssH: number;
    layout: FrameLayout;
    parallaxX: number;
    parallaxY: number;
    tilt: number;
  }): void {
    const gl = this.gl;
    gl.disable(gl.BLEND);
    gl.useProgram(this.filmProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.enableVertexAttribArray(this.filmAttrPos);
    gl.vertexAttribPointer(this.filmAttrPos, 2, gl.FLOAT, false, 0, 0);

    const texA = this.getFilmTex(params.clipIndex, params.frameA, params.bitmapA);
    const texB = this.getFilmTex(params.clipIndex, params.frameB, params.bitmapB);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texA);
    gl.uniform1i(this.filmLocs.uFrameA, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, texB);
    gl.uniform1i(this.filmLocs.uFrameB, 1);

    gl.uniform1f(this.filmLocs.uMix, params.mix);
    gl.uniform1f(this.filmLocs.uDark, params.dark);
    gl.uniform2f(this.filmLocs.uViewport, params.cssW, params.cssH);
    gl.uniform2f(this.filmLocs.uFrameSize, params.layout.frameW, params.layout.frameH);
    gl.uniform2f(this.filmLocs.uFrameOffset, params.layout.centerOffsetX, 0);
    gl.uniform2f(this.filmLocs.uParallax, params.parallaxX, params.parallaxY);
    gl.uniform1f(this.filmLocs.uTilt, params.tilt);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose(): void {
    const gl = this.gl;
    for (const entry of this.photoEntries.values()) {
      if (entry.tex) gl.deleteTexture(entry.tex);
    }
    this.photoEntries.clear();
    for (const slot of this.filmPool) {
      gl.deleteTexture(slot.tex);
    }
    gl.deleteTexture(this.dummyTex);
    gl.deleteBuffer(this.vbo);
    gl.deleteProgram(this.photoProg);
    gl.deleteProgram(this.filmProg);
  }
}
