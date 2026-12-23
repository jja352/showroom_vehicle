import { CLIPS, CLIP_DECODE_ORDER } from '../data/showroom';

export interface DecodedClip {
  index: number;
  status: 'idle' | 'loading' | 'ready' | 'error';
  progress: number;
  blobs: Blob[];
  frameCount: number;
  bitmaps: Map<number, ImageBitmap>;
  pendingBitmaps: Set<number>;
  lru: number[];
}

const BITMAP_CACHE_MAX = 40;
const LOOKAHEAD = 7;

export function supportsVideoDecode(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return false;
  }
  return (
    typeof (window as unknown as { VideoDecoder?: unknown }).VideoDecoder === 'function' &&
    typeof (window as unknown as { OffscreenCanvas?: unknown }).OffscreenCanvas === 'function' &&
    typeof Worker === 'function' &&
    typeof createImageBitmap === 'function'
  );
}

function buildWorkerSource(): string {
  return `
    importScripts('https://unpkg.com/mp4box@0.5.2/dist/mp4box.all.min.js');

    self.onmessage = async function(ev) {
      const { index, url, dropFrames, targetW, targetH } = ev.data;
      const dropSet = new Set(dropFrames || []);
      try {
        const res = await fetch(url, { mode: 'cors' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const contentLength = Number(res.headers.get('content-length')) || 0;
        const reader = res.body.getReader();
        const chunks = [];
        let received = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          received += value.byteLength;
          if (contentLength > 0) {
            self.postMessage({ type: 'progress', index, progress: (received / contentLength) * 0.45 });
          }
        }
        const total = chunks.reduce((s, c) => s + c.byteLength, 0);
        const buf = new Uint8Array(total);
        let offset = 0;
        for (const c of chunks) {
          buf.set(c, offset);
          offset += c.byteLength;
        }
        const arrayBuf = buf.buffer;
        arrayBuf.fileStart = 0;

        self.postMessage({ type: 'progress', index, progress: 0.48 });

        const mp4boxfile = MP4Box.createFile();
        let track = null;
        const samples = [];

        await new Promise((resolve, reject) => {
          mp4boxfile.onError = (e) => reject(new Error(String(e)));
          mp4boxfile.onReady = (info) => {
            track = info.videoTracks[0];
            if (!track) {
              reject(new Error('No video track'));
              return;
            }
            mp4boxfile.setExtractionOptions(track.id, null, { nbSamples: 10000 });
            mp4boxfile.start();
          };
          mp4boxfile.onSamples = (_id, _user, smp) => {
            for (const s of smp) samples.push(s);
          };
          mp4boxfile.appendBuffer(arrayBuf);
          mp4boxfile.flush();
          setTimeout(() => {
            if (track && samples.length > 0) resolve();
            else reject(new Error('MP4 parse produced no samples'));
          }, 30);
        });

        // Build AVCC description box for VideoDecoder
        const trak = mp4boxfile.getTrackById(track.id);
        let description;
        for (const entry of trak.mdia.minf.stbl.stsd.entries) {
          const box = entry.avcC || entry.hvcC || entry.vpcC || entry.av1C;
          if (box) {
            const stream = new DataStream(undefined, 0, DataStream.BIG_ENDIAN);
            box.write(stream);
            description = new Uint8Array(stream.buffer, 8);
            break;
          }
        }

        const config = {
          codec: track.codec.startsWith('vp08') ? 'vp8' : track.codec,
          codedWidth: track.video.width,
          codedHeight: track.video.height,
        };
        if (description) config.description = description;

        const canvas = new OffscreenCanvas(targetW, targetH);
        const ctx = canvas.getContext('2d', { alpha: false });
        const decodedEntries = [];
        const totalSamples = samples.length;
        let decodedCount = 0;

        const convertPromises = [];
        let decoderError = null;

        const decoder = new VideoDecoder({
          output: (frame) => {
            const ts = frame.timestamp;
            const localIdx = decodedCount++;
            // Draw synchronously and close VideoFrame immediately to avoid memory pressure
            ctx.drawImage(frame, 0, 0, targetW, targetH);
            frame.close();
            const p = canvas.convertToBlob({ type: 'image/jpeg', quality: 0.87 }).then((blob) => {
              decodedEntries.push({ ts, blob });
              if (localIdx % 6 === 0 || localIdx === totalSamples - 1) {
                self.postMessage({
                  type: 'progress',
                  index,
                  progress: 0.48 + (localIdx / Math.max(1, totalSamples)) * 0.50,
                });
              }
            });
            convertPromises.push(p);
          },
          error: (e) => {
            decoderError = e;
          },
        });

        decoder.configure(config);
        for (const sample of samples) {
          if (decoderError) throw decoderError;
          const chunk = new EncodedVideoChunk({
            type: sample.is_sync ? 'key' : 'delta',
            timestamp: (1e6 * sample.cts) / sample.timescale,
            duration: (1e6 * sample.duration) / sample.timescale,
            data: sample.data,
          });
          decoder.decode(chunk);
        }
        await decoder.flush();
        if (decoderError) throw decoderError;
        decoder.close();
        await Promise.all(convertPromises);

        // Sort by timestamp and remove duplicate frames listed in spec
        decodedEntries.sort((a, b) => a.ts - b.ts);
        const filtered = [];
        for (let i = 0; i < decodedEntries.length; i++) {
          if (!dropSet.has(i)) {
            filtered.push(decodedEntries[i].blob);
          }
        }

        self.postMessage({ type: 'done', index, blobs: filtered });
      } catch (err) {
        self.postMessage({ type: 'error', index, error: err && err.message ? err.message : String(err) });
      }
    };
  `;
}

export class ClipManager {
  enabled: boolean;
  clips: DecodedClip[];
  private queue: number[];
  private activeWorkers: Map<number, Worker> = new Map();
  private workerUrl: string | null = null;
  private maxWorkers = 2;
  private onUpdate: () => void;

  constructor(onUpdate: () => void) {
    this.onUpdate = onUpdate;
    this.enabled = supportsVideoDecode();
    this.clips = CLIPS.map((_, index) => ({
      index,
      status: 'idle',
      progress: 0,
      blobs: [],
      frameCount: 0,
      bitmaps: new Map(),
      pendingBitmaps: new Set(),
      lru: [],
    }));
    this.queue = this.enabled ? [...CLIP_DECODE_ORDER] : [];
  }

  start(): void {
    if (!this.enabled) return;
    if (!this.workerUrl) {
      const blob = new Blob([buildWorkerSource()], { type: 'application/javascript' });
      this.workerUrl = URL.createObjectURL(blob);
    }
    this.pump();
  }

  prioritize(clipIndex: number): void {
    if (!this.enabled) return;
    if (clipIndex < 0 || clipIndex >= this.clips.length) return;
    const clip = this.clips[clipIndex];
    if (clip.status !== 'idle') return;
    const pos = this.queue.indexOf(clipIndex);
    if (pos > 0) {
      this.queue.splice(pos, 1);
      this.queue.unshift(clipIndex);
    } else if (pos === -1 && !this.activeWorkers.has(clipIndex)) {
      this.queue.unshift(clipIndex);
    }
    this.pump();
  }

  getProgress(clipIndex: number): number {
    const clip = this.clips[clipIndex];
    if (!clip) return 0;
    if (clip.status === 'ready') return 1;
    return clip.progress;
  }

  isReady(clipIndex: number): boolean {
    const clip = this.clips[clipIndex];
    return Boolean(clip && clip.status === 'ready' && clip.frameCount > 0);
  }

  private pump(): void {
    if (!this.workerUrl) return;
    while (this.activeWorkers.size < this.maxWorkers && this.queue.length > 0) {
      const nextIdx = this.queue.shift()!;
      const clip = this.clips[nextIdx];
      if (clip.status !== 'idle') continue;
      this.spawn(nextIdx);
    }
  }

  private spawn(index: number): void {
    if (!this.workerUrl) return;
    const clip = this.clips[index];
    clip.status = 'loading';
    clip.progress = 0.01;
    const isSmall = Math.min(window.innerWidth, window.innerHeight) < 700 || window.innerWidth <= 820;
    const targetW = isSmall ? 1120 : 1600;
    const targetH = isSmall ? 630 : 900;

    const worker = new Worker(this.workerUrl);
    this.activeWorkers.set(index, worker);

    worker.onmessage = (ev) => {
      const msg = ev.data;
      if (msg.type === 'progress') {
        clip.progress = Math.max(clip.progress, Math.min(0.99, msg.progress));
        this.onUpdate();
      } else if (msg.type === 'done') {
        clip.blobs = msg.blobs;
        clip.frameCount = msg.blobs.length;
        clip.progress = 1;
        clip.status = clip.frameCount > 0 ? 'ready' : 'error';
        worker.terminate();
        this.activeWorkers.delete(index);
        // Warm first & last frame bitmaps so handovers are instant
        if (clip.frameCount > 0) {
          this.ensureBitmap(index, 0);
          this.ensureBitmap(index, clip.frameCount - 1);
        }
        this.onUpdate();
        this.pump();
      } else if (msg.type === 'error') {
        clip.status = 'error';
        clip.progress = 0;
        worker.terminate();
        this.activeWorkers.delete(index);
        this.onUpdate();
        this.pump();
      }
    };

    worker.onerror = () => {
      clip.status = 'error';
      clip.progress = 0;
      worker.terminate();
      this.activeWorkers.delete(index);
      this.onUpdate();
      this.pump();
    };

    worker.postMessage({
      index,
      url: CLIPS[index].url,
      dropFrames: CLIPS[index].dropFrames,
      targetW,
      targetH,
    });
  }

  prepareAround(clipIndex: number, frameIdx: number, direction: number): void {
    const clip = this.clips[clipIndex];
    if (!clip || clip.status !== 'ready' || clip.frameCount === 0) return;
    const dir = direction >= 0 ? 1 : -1;
    this.ensureBitmap(clipIndex, frameIdx);
    this.ensureBitmap(clipIndex, frameIdx + dir);
    for (let k = 1; k <= LOOKAHEAD; k++) {
      this.ensureBitmap(clipIndex, frameIdx + dir * k);
    }
    this.ensureBitmap(clipIndex, frameIdx - dir);
  }

  getBitmap(clipIndex: number, frameIdx: number): ImageBitmap | null {
    const clip = this.clips[clipIndex];
    if (!clip || clip.status !== 'ready' || clip.frameCount === 0) return null;
    const i = Math.max(0, Math.min(clip.frameCount - 1, Math.round(frameIdx)));
    const bm = clip.bitmaps.get(i);
    if (bm) {
      // Refresh LRU
      const idx = clip.lru.indexOf(i);
      if (idx >= 0) clip.lru.splice(idx, 1);
      clip.lru.push(i);
      return bm;
    }
    this.ensureBitmap(clipIndex, i);
    // Return nearest cached bitmap as a smooth fallback while decoding the exact one
    let bestDist = Infinity;
    let bestBm: ImageBitmap | null = null;
    for (const [k, v] of clip.bitmaps) {
      const d = Math.abs(k - i);
      if (d < bestDist) {
        bestDist = d;
        bestBm = v;
      }
    }
    return bestBm;
  }

  private ensureBitmap(clipIndex: number, frameIdx: number): void {
    const clip = this.clips[clipIndex];
    if (!clip || clip.status !== 'ready' || clip.frameCount === 0) return;
    const i = Math.max(0, Math.min(clip.frameCount - 1, Math.round(frameIdx)));
    if (clip.bitmaps.has(i) || clip.pendingBitmaps.has(i)) return;
    const blob = clip.blobs[i];
    if (!blob) return;
    clip.pendingBitmaps.add(i);
    createImageBitmap(blob)
      .then((bm) => {
        clip.pendingBitmaps.delete(i);
        if (clip.bitmaps.has(i)) {
          bm.close();
          return;
        }
        clip.bitmaps.set(i, bm);
        clip.lru.push(i);
        while (clip.lru.length > BITMAP_CACHE_MAX) {
          const evict = clip.lru.shift()!;
          const old = clip.bitmaps.get(evict);
          if (old) {
            old.close();
            clip.bitmaps.delete(evict);
          }
        }
        this.onUpdate();
      })
      .catch(() => {
        clip.pendingBitmaps.delete(i);
      });
  }

  dispose(): void {
    for (const worker of this.activeWorkers.values()) {
      worker.terminate();
    }
    this.activeWorkers.clear();
    if (this.workerUrl) {
      URL.revokeObjectURL(this.workerUrl);
      this.workerUrl = null;
    }
    for (const clip of this.clips) {
      for (const bm of clip.bitmaps.values()) {
        bm.close();
      }
      clip.bitmaps.clear();
      clip.blobs = [];
    }
  }
}
