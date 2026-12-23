import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ALL_SWITCHES,
  CLIPS,
  NODE_COPY,
  NODE_PHOTOS,
  PINS,
  PinDef,
  ROOM_CHIPS,
  SwitchKey,
  formatEuro,
  remapProgress,
  resizedUrl,
  sampleMinimap,
} from './data/showroom';
import { ClipManager } from './engine/clipDecoder';
import { ShowroomRenderer, computeFrameLayout, frameToScreen } from './engine/renderer';

const MINIMAP_PLAN_URL = resizedUrl(NODE_PHOTOS[0].base, 900);
const VIEW_CONE_PATH = 'M0 0 L-26 -46 A53 53 0 0 1 26 -46Z';

interface SpecItem {
  id: string;
  title: string;
  price: number;
  qty: number;
}

interface TripState {
  active: boolean;
  phase: 'prep' | 'wait' | 'move';
  prepTimer: number;
  startPos: number;
  targetPos: number;
  elapsed: number;
  duration: number;
}

function quadInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function easeTrip(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return quadInOut(c) * 0.45 + smoothstep(c) * 0.55;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pinDomRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const minimapGroupRef = useRef<SVGGElement | null>(null);
  const chipRefs = useRef<Map<number, HTMLButtonElement>>(new Map());

  const rendererRef = useRef<ShowroomRenderer | null>(null);
  const clipsRef = useRef<ClipManager | null>(null);
  const dirtyRef = useRef<boolean>(true);

  // Live continuous state (kept in ref for 120Hz silky animation without React re-renders)
  const simRef = useRef({
    pos: 1,
    vel: 0,
    look: 0,
    lookTarget: 0,
    tilt: 0,
    tiltTarget: 0,
    parallaxX: 0,
    parallaxY: 0,
    parallaxTargetX: 0,
    parallaxTargetY: 0,
    handover: 1, // 0 = film, 1 = sharp photo
    lastClip: -1,
    lastClipFrac: 0,
    wasWalking: false,
    dragging: false,
    dragMoved: false,
    dragStartX: 0,
    dragStartY: 0,
    dragStartLook: 0,
    keys: new Set<string>(),
    lastBay: 2,
    weights: {
      lights: 0,
      turntable: 0,
      chargers: 0,
      cover: 0,
      doors: 0,
    } as Record<SwitchKey, number>,
    targets: {
      lights: 0,
      turntable: 0,
      chargers: 0,
      cover: 0,
      doors: 0,
    } as Record<SwitchKey, number>,
    trip: {
      active: false,
      phase: 'prep',
      prepTimer: 0,
      startPos: 1,
      targetPos: 1,
      elapsed: 0,
      duration: 3.5,
    } as TripState,
    settledNode: 1 as number | null,
    waitingClip: -1,
    waitingPct: 0,
  });

  // UI state mirrored from simulation when discrete boundaries change
  const [loadPct, setLoadPct] = useState(0.08);
  const [loaded, setLoaded] = useState(false);
  const [activeNode, setActiveNode] = useState(1);
  const [settledNode, setSettledNode] = useState<number | null>(1);
  const [isWalk, setIsWalk] = useState(false);
  const [grabbing, setGrabbing] = useState(false);
  const [switchOn, setSwitchOn] = useState<Record<SwitchKey, boolean>>({
    lights: true,
    turntable: true,
    chargers: true,
    cover: true,
    doors: true,
  });
  const [openPinId, setOpenPinId] = useState<string | null>(null);
  const [addedPinId, setAddedPinId] = useState<string | null>(null);
  const [specOpen, setSpecOpen] = useState(false);
  const [specSent, setSpecSent] = useState(false);
  const [specItems, setSpecItems] = useState<SpecItem[]>([]);
  const [badgePopKey, setBadgePopKey] = useState(0);
  const [interactions, setInteractions] = useState(0);
  const [loadingClipPct, setLoadingClipPct] = useState<number | null>(null);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 820 : false,
  );

  const openPinRef = useRef<string | null>(null);
  openPinRef.current = openPinId;
  const specOpenRef = useRef(false);
  specOpenRef.current = specOpen;
  const isMobileRef = useRef(isMobile);
  isMobileRef.current = isMobile;
  const addedTimerRef = useRef<number | null>(null);
  const interactionCountRef = useRef(0);

  const recordInteraction = useCallback(() => {
    interactionCountRef.current += 1;
    setInteractions(interactionCountRef.current);
  }, []);

  const setSwitchState = useCallback((key: SwitchKey, on: boolean) => {
    simRef.current.targets[key] = on ? 0 : 1;
    setSwitchOn((prev) => (prev[key] === on ? prev : { ...prev, [key]: on }));
    dirtyRef.current = true;
  }, []);

  const toggleSwitch = useCallback(
    (key: SwitchKey) => {
      const next = simRef.current.targets[key] > 0.5; // currently off -> turn on
      setSwitchState(key, next);
      recordInteraction();
    },
    [setSwitchState, recordInteraction],
  );

  const goTo = useCallback(
    (target: number) => {
      const s = simRef.current;
      const clampedTarget = clamp(Math.round(target), 0, 6);
      setOpenPinId(null);
      setSpecOpen(false);
      setSpecSent(false);
      if (clampedTarget >= 2) {
        s.lastBay = clampedTarget;
      }
      // Make sure target node's photos are preloading
      rendererRef.current?.preloadNode(clampedTarget);

      if (Math.abs(s.pos - clampedTarget) < 0.005 && !s.trip.active) {
        return;
      }

      // If no video decode support or reduced motion, cut straight to target
      if (!clipsRef.current || !clipsRef.current.enabled) {
        s.pos = clampedTarget;
        s.vel = 0;
        s.look = 0;
        s.lookTarget = 0;
        s.tilt = 0;
        s.tiltTarget = 0;
        s.handover = 1;
        s.trip.active = false;
        s.settledNode = clampedTarget;
        if (clampedTarget >= 2) s.lastBay = clampedTarget;
        setActiveNode(clampedTarget);
        setSettledNode(clampedTarget);
        const nowWalk = clampedTarget > 1.3;
        setIsWalk(nowWalk);
        document.body.classList.toggle('walk', nowWalk);
        dirtyRef.current = true;
        return;
      }

      // Ease doors/cover/turntable/chargers back to default ON (keep spotlights as user set them)
      const needsPrep =
        Math.abs(s.look) > 0.005 ||
        Math.abs(s.lookTarget) > 0.005 ||
        s.targets.doors > 0.5 ||
        s.targets.cover > 0.5 ||
        s.targets.turntable > 0.5 ||
        s.targets.chargers > 0.5;

      if (needsPrep) {
        s.lookTarget = 0;
        setSwitchState('doors', true);
        setSwitchState('cover', true);
        setSwitchState('turntable', true);
        setSwitchState('chargers', true);
      }

      const hops = Math.abs(clampedTarget - s.pos);
      const duration = hops <= 1.01 ? 3.5 * Math.max(0.25, hops) : Math.min(6.5, 2.1 * hops + 0.9);

      // Prioritize first clip in direction of travel
      const dir = clampedTarget > s.pos ? 1 : -1;
      const firstClip = dir > 0 ? Math.floor(s.pos) : Math.ceil(s.pos) - 1;
      clipsRef.current.prioritize(clamp(firstClip, 0, CLIPS.length - 1));

      s.vel = 0;
      s.trip = {
        active: true,
        phase: needsPrep ? 'prep' : 'move',
        prepTimer: 0,
        startPos: s.pos,
        targetPos: clampedTarget,
        elapsed: 0,
        duration,
      };
      s.settledNode = null;
      setSettledNode(null);
      dirtyRef.current = true;
    },
    [setSwitchState],
  );

  const handleAddToSpec = useCallback((pin: PinDef) => {
    if (pin.price == null) return;
    setSpecSent(false);
    setSpecItems((prev) => {
      const existing = prev.find((it) => it.id === pin.id);
      if (existing) {
        return prev.map((it) => (it.id === pin.id ? { ...it, qty: it.qty + 1 } : it));
      }
      return [...prev, { id: pin.id, title: pin.title, price: pin.price!, qty: 1 }];
    });
    setBadgePopKey((k) => k + 1);
    setAddedPinId(pin.id);
    if (addedTimerRef.current !== null) window.clearTimeout(addedTimerRef.current);
    addedTimerRef.current = window.setTimeout(() => {
      setAddedPinId((curr) => (curr === pin.id ? null : curr));
    }, 900);
  }, []);

  const updateItemQty = useCallback((id: string, delta: number) => {
    setSpecItems((prev) =>
      prev
        .map((it) => (it.id === id ? { ...it, qty: it.qty + delta } : it))
        .filter((it) => it.qty > 0),
    );
  }, []);

  const handleSendToWorkshop = useCallback(() => {
    setSpecItems([]);
    setSpecSent(true);
  }, []);

  const totalCount = useMemo(() => specItems.reduce((s, it) => s + it.qty, 0), [specItems]);
  const totalPrice = useMemo(
    () => specItems.reduce((s, it) => s + it.price * it.qty, 0),
    [specItems],
  );

  const currentCopy = NODE_COPY[activeNode] || NODE_COPY[1];
  const visibleSwitches = useMemo(
    () => ALL_SWITCHES.filter((sw) => currentCopy.switches.includes(sw.key)),
    [currentCopy],
  );

  // Sync CSS var --sw-count for heading placement above switch panel on desktop
  useEffect(() => {
    document.documentElement.style.setProperty('--sw-count', String(visibleSwitches.length));
  }, [visibleSwitches.length]);

  // Reposition newly mounted pins immediately when settled node changes
  useEffect(() => {
    dirtyRef.current = true;
  }, [settledNode, openPinId]);

  // Center active room chip on mobile horizontal scroll bar
  useEffect(() => {
    if (!isMobile || activeNode < 2) return;
    const el = chipRefs.current.get(activeNode);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [activeNode, isMobile]);

  // Main WebGL + worker + animation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let disposed = false;
    const renderer = new ShowroomRenderer(canvas, () => {
      dirtyRef.current = true;
    });
    rendererRef.current = renderer;

    const clips = new ClipManager(() => {
      dirtyRef.current = true;
    });
    clipsRef.current = clips;

    // Loader sequence: wait for node 1 base photo + fonts
    let photoDone = false;
    let fontsDone = false;
    let fakeProgress = 0.08;
    const loaderTimer = window.setInterval(() => {
      fakeProgress = Math.min(photoDone ? 0.9 : 0.72, fakeProgress + 0.06);
      setLoadPct((prev) => Math.max(prev, fakeProgress));
    }, 90);

    const checkFinishLoad = () => {
      if (disposed) return;
      if (photoDone && fontsDone) {
        window.clearInterval(loaderTimer);
        setLoadPct(1);
        window.setTimeout(() => {
          if (!disposed) setLoaded(true);
        }, 120);
        // Background load remaining node photos and clips
        for (let n = 0; n <= 6; n++) {
          renderer.preloadNode(n);
        }
        clips.start();
      }
    };

    renderer.preloadNodeBase(1).then(() => {
      photoDone = true;
      setLoadPct((prev) => Math.max(prev, 0.78));
      renderer.uploadOnePending(1);
      dirtyRef.current = true;
      checkFinishLoad();
    });

    const fontsPromise =
      document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    fontsPromise.then(() => {
      fontsDone = true;
      checkFinishLoad();
    });

    // Resize listener
    const handleResize = () => {
      const W = window.innerWidth;
      const H = window.innerHeight;
      setIsMobile(W <= 820);
      renderer.resize(W, H);
      dirtyRef.current = true;
    };
    handleResize();
    window.addEventListener('resize', handleResize);

    // Pointer interactions
    const onPointerDown = (e: PointerEvent) => {
      const s = simRef.current;
      s.dragging = true;
      s.dragMoved = false;
      s.dragStartX = e.clientX;
      s.dragStartY = e.clientY;
      s.dragStartLook = s.lookTarget;
      setGrabbing(true);
      canvas.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      const s = simRef.current;
      const W = window.innerWidth;
      const H = window.innerHeight;

      if (e.pointerType === 'mouse' && !s.dragging) {
        const nx = e.clientX / Math.max(1, W) - 0.5;
        const ny = e.clientY / Math.max(1, H) - 0.5;
        s.parallaxTargetX = nx * 0.012;
        s.parallaxTargetY = ny * 0.008;
        dirtyRef.current = true;
      }

      if (!s.dragging) return;
      const dx = e.clientX - s.dragStartX;
      const dy = e.clientY - s.dragStartY;
      if (!s.dragMoved && Math.hypot(dx, dy) > 4) {
        s.dragMoved = true;
        setOpenPinId(null);
      }

      const layout = computeFrameLayout(W, H, s.pos, s.look);
      if (s.pos >= 1.5) {
        const nextLook = s.dragStartLook - (dx / layout.frameW) * 1.15;
        s.lookTarget = clamp(nextLook, -layout.maxLook, layout.maxLook);
      } else {
        s.tiltTarget = clamp((dx / layout.frameW) * 0.085, -0.04, 0.04);
      }
      dirtyRef.current = true;
    };

    const onPointerUp = (e: PointerEvent) => {
      const s = simRef.current;
      if (!s.dragging) return;
      s.dragging = false;
      setGrabbing(false);
      if (canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
      s.tiltTarget = 0;
      if (s.dragMoved) {
        recordInteraction();
      } else {
        if (openPinRef.current) setOpenPinId(null);
        if (specOpenRef.current) setSpecOpen(false);
      }
      dirtyRef.current = true;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const s = simRef.current;
      if (s.trip.active) {
        s.trip.active = false;
      }
      const delta = clamp(e.deltaY * 0.0011, -0.42, 0.42);
      s.vel = clamp(s.vel + delta, -0.42, 0.42);
      if (Math.abs(s.vel) > 0.02) {
        setOpenPinId(null);
        recordInteraction();
      }
      dirtyRef.current = true;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (specOpenRef.current) {
          setSpecOpen(false);
          return;
        }
        if (openPinRef.current) {
          setOpenPinId(null);
          return;
        }
        goTo(1);
        return;
      }

      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        const s = simRef.current;
        if (!s.keys.has(k)) {
          s.keys.add(k);
          if (k === 'w' || k === 's' || k === 'arrowup' || k === 'arrowdown') {
            if (s.trip.active) s.trip.active = false;
            setOpenPinId(null);
          }
          recordInteraction();
        }
        dirtyRef.current = true;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      simRef.current.keys.delete(e.key.toLowerCase());
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // Main animation frame loop
    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      if (disposed) return;
      rafId = requestAnimationFrame(frame);

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const s = simRef.current;
      const W = window.innerWidth;
      const H = window.innerHeight;
      let changed = dirtyRef.current;

      // 1. Switch weight easing (rate 7 in toward off=1, 9 out toward on=0)
      for (const sw of ALL_SWITCHES) {
        const k = sw.key;
        const curr = s.weights[k];
        const tgt = s.targets[k];
        if (Math.abs(curr - tgt) > 0.0005) {
          const rate = tgt > curr ? 7 : 9;
          s.weights[k] = curr + (tgt - curr) * (1 - Math.exp(-rate * dt));
          if (Math.abs(s.weights[k] - tgt) < 0.001) s.weights[k] = tgt;
          changed = true;
        }
      }

      // 2. Trip / walk movement
      let desiredWaitClip = -1;
      const prevPos = s.pos;

      if (s.trip.active) {
        const tr = s.trip;
        if (tr.phase === 'prep') {
          tr.prepTimer += dt;
          const swSettled =
            s.weights.doors < 0.03 &&
            s.weights.cover < 0.03 &&
            s.weights.turntable < 0.03 &&
            s.weights.chargers < 0.03 &&
            Math.abs(s.look) < 0.015;
          if (swSettled || tr.prepTimer >= 0.45) {
            tr.phase = 'move';
            tr.elapsed = 0;
            tr.startPos = s.pos;
            const hops = Math.abs(tr.targetPos - tr.startPos);
            tr.duration = hops <= 1.01 ? 3.5 * Math.max(0.25, hops) : Math.min(6.5, 2.1 * hops + 0.9);
          }
          changed = true;
        } else {
          const nextElapsed = tr.elapsed + dt;
          const u = clamp(nextElapsed / Math.max(0.01, tr.duration), 0, 1);
          const nextPos = tr.startPos + (tr.targetPos - tr.startPos) * easeTrip(u);
          const clipNeeded =
            nextPos > s.pos
              ? clamp(Math.floor(Math.min(5.999, nextPos)), 0, 5)
              : clamp(Math.ceil(Math.max(0.001, nextPos)) - 1, 0, 5);

          if (clips.enabled && !clips.isReady(clipNeeded) && clips.clips[clipNeeded].status !== 'error') {
            clips.prioritize(clipNeeded);
            desiredWaitClip = clipNeeded;
            tr.phase = 'wait';
          } else {
            tr.phase = 'move';
            tr.elapsed = nextElapsed;
            s.pos = nextPos;
            s.vel = (nextPos - prevPos) / dt;
            if (u >= 1) {
              s.pos = tr.targetPos;
              s.vel = 0;
              tr.active = false;
              s.handover = 0; // start .2s handover from film to sharp photo
            }
          }
          changed = true;
        }
      } else {
        // Free keyboard/wheel walking
        const fwd = (s.keys.has('w') || s.keys.has('arrowup') ? 1 : 0) -
          (s.keys.has('s') || s.keys.has('arrowdown') ? 1 : 0);
        if (fwd !== 0) {
          const targetVel = fwd * 0.34;
          s.vel += (targetVel - s.vel) * (1 - Math.exp(-8 * dt));
          changed = true;
        } else if (Math.abs(s.vel) > 0.0005) {
          s.vel *= Math.exp(-5 * dt);
          if (Math.abs(s.vel) < 0.001) s.vel = 0;
          changed = true;
        }

        if (Math.abs(s.vel) > 0.0001) {
          const candidate = clamp(s.pos + s.vel * dt, 0, 6);
          const clipNeeded =
            candidate >= s.pos
              ? clamp(Math.floor(Math.min(5.999, candidate)), 0, 5)
              : clamp(Math.ceil(Math.max(0.001, candidate)) - 1, 0, 5);

          if (Math.abs(candidate - Math.round(candidate)) > 0.001 && clips.enabled && !clips.isReady(clipNeeded) && clips.clips[clipNeeded].status !== 'error') {
            clips.prioritize(clipNeeded);
            desiredWaitClip = clipNeeded;
          } else if (!clips.enabled && fwd !== 0) {
            // Fallback without VideoDecoder: jump to next/prev stop
            const nextStop = clamp(Math.round(s.pos) + fwd, 0, 6);
            s.pos = nextStop;
            s.vel = 0;
          } else {
            s.pos = candidate;
            if (candidate <= 0 || candidate >= 6) s.vel = 0;
          }
          changed = true;
        } else if (Math.abs(s.pos - Math.round(s.pos)) > 0.0005 && Math.abs(s.pos - Math.round(s.pos)) <= 0.16) {
          // Glide into nearest stop when within 0.16
          const nearest = Math.round(s.pos);
          s.pos += (nearest - s.pos) * (1 - Math.exp(-7 * dt));
          if (Math.abs(s.pos - nearest) < 0.0015) {
            s.pos = nearest;
            s.handover = 0;
          }
          changed = true;
        }
      }

      // Passing between forecourt (2) and showroom (3) opens front doors automatically
      if (
        (prevPos < 2.5 && s.pos >= 2.5) ||
        (prevPos > 2.5 && s.pos <= 2.5)
      ) {
        if (s.targets.doors > 0.5) {
          setSwitchState('doors', true);
        }
      }

      // Look A/D / Left/Right
      const lookDir =
        (s.keys.has('d') || s.keys.has('arrowright') ? 1 : 0) -
        (s.keys.has('a') || s.keys.has('arrowleft') ? 1 : 0);
      const layoutForLook = computeFrameLayout(W, H, s.pos, s.look);
      if (lookDir !== 0 && s.pos >= 1.5) {
        s.lookTarget = clamp(
          s.lookTarget + lookDir * 0.42 * dt,
          -layoutForLook.maxLook,
          layoutForLook.maxLook,
        );
        changed = true;
      }

      // Clamp look when zooming back out
      s.lookTarget = clamp(s.lookTarget, -layoutForLook.maxLook, layoutForLook.maxLook);
      if (Math.abs(s.look - s.lookTarget) > 0.0002) {
        s.look += (s.lookTarget - s.look) * (1 - Math.exp(-7 * dt));
        if (Math.abs(s.look - s.lookTarget) < 0.0004) s.look = s.lookTarget;
        changed = true;
      }

      // Model tilt spring back
      if (Math.abs(s.tilt - s.tiltTarget) > 0.0001) {
        s.tilt += (s.tiltTarget - s.tilt) * (1 - Math.exp(-9 * dt));
        if (Math.abs(s.tilt - s.tiltTarget) < 0.0002) s.tilt = s.tiltTarget;
        changed = true;
      }

      // Subtle mouse parallax when settled
      const nearestStop = Math.round(s.pos);
      const isSettled = !s.trip.active && Math.abs(s.pos - nearestStop) < 0.003 && Math.abs(s.vel) < 0.01;
      const ptx = isSettled ? s.parallaxTargetX : 0;
      const pty = isSettled ? s.parallaxTargetY : 0;
      if (Math.abs(s.parallaxX - ptx) > 0.00005 || Math.abs(s.parallaxY - pty) > 0.00005) {
        s.parallaxX += (ptx - s.parallaxX) * (1 - Math.exp(-6 * dt));
        s.parallaxY += (pty - s.parallaxY) * (1 - Math.exp(-6 * dt));
        changed = true;
      }

      // Waiting clip hint status
      if (desiredWaitClip !== -1) {
        const pct = Math.round(clips.getProgress(desiredWaitClip) * 100);
        if (s.waitingClip !== desiredWaitClip || s.waitingPct !== pct) {
          s.waitingClip = desiredWaitClip;
          s.waitingPct = pct;
          setLoadingClipPct(pct);
        }
      } else if (s.waitingClip !== -1) {
        s.waitingClip = -1;
        setLoadingClipPct(null);
      }

      // Update body.walk and discrete activeNode / settledNode
      const nowWalk = s.pos > 1.3;
      if (nowWalk !== s.wasWalking) {
        s.wasWalking = nowWalk;
        document.body.classList.toggle('walk', nowWalk);
        setIsWalk(nowWalk);
      }

      const displayNode = clamp(Math.round(s.pos), 0, 6);
      setActiveNode((prev) => {
        if (prev !== displayNode) {
          if (displayNode >= 2) s.lastBay = displayNode;
          return displayNode;
        }
        return prev;
      });

      const nextSettled = isSettled ? nearestStop : null;
      if (nextSettled !== s.settledNode) {
        s.settledNode = nextSettled;
        setSettledNode(nextSettled);
      }

      // Handover fade from film to sharp photo over .2s
      if (isSettled && s.handover < 1) {
        s.handover = Math.min(1, s.handover + dt / 0.2);
        changed = true;
      } else if (!isSettled && Math.abs(s.pos - nearestStop) > 0.003) {
        s.handover = 0;
      }

      // Upload at most one pending photo texture while standing still
      if (isSettled) {
        if (renderer.uploadOnePending(nearestStop)) {
          changed = true;
        }
      }

      // Skip draw if nothing changed
      if (!changed) return;
      dirtyRef.current = false;

      const layout = computeFrameLayout(W, H, s.pos, s.look);

      // Determine whether to render film, photo, or handover blend
      const distToStop = Math.abs(s.pos - nearestStop);
      const useFilm =
        clips.enabled &&
        (distToStop > 0.003 || (isSettled && s.handover < 1 && s.lastClip >= 0));

      let renderedFilm = false;
      if (useFilm) {
        let clipIdx: number;
        let rawT: number;
        if (distToStop > 0.003) {
          clipIdx = clamp(Math.floor(Math.min(5.999, s.pos)), 0, 5);
          rawT = s.pos - clipIdx;
          s.lastClip = clipIdx;
          s.lastClipFrac = rawT;
        } else {
          clipIdx = s.lastClip;
          rawT = s.lastClipFrac;
        }

        if (clips.isReady(clipIdx)) {
          const clip = clips.clips[clipIdx];
          const table = CLIPS[clipIdx].table;
          const remapped = remapProgress(table, rawT);
          const fPos = remapped * Math.max(0, clip.frameCount - 1);
          const fA = Math.floor(fPos);
          const fB = Math.min(clip.frameCount - 1, fA + 1);
          const mix = fPos - fA;
          const dir = s.trip.active
            ? s.trip.targetPos >= s.trip.startPos
              ? 1
              : -1
            : s.vel >= 0
              ? 1
              : -1;
          clips.prepareAround(clipIdx, fA, dir);

          const bmA = clips.getBitmap(clipIdx, fA);
          const bmB = clips.getBitmap(clipIdx, fB);
          if (bmA && bmB) {
            const darkFade = s.weights.lights * clamp(s.pos - 1, 0, 1);
            renderer.drawFilm({
              clipIndex: clipIdx,
              frameA: fA,
              frameB: fB,
              bitmapA: bmA,
              bitmapB: bmB,
              mix,
              dark: darkFade,
              cssW: W,
              cssH: H,
              layout,
              parallaxX: s.parallaxX,
              parallaxY: s.parallaxY,
              tilt: s.tilt,
            });
            renderedFilm = true;
          }
        }
      }

      if (renderedFilm) {
        if (isSettled && s.handover > 0 && renderer.isNodeBaseUploaded(nearestStop)) {
          renderer.drawPhoto({
            nodeIndex: nearestStop,
            cssW: W,
            cssH: H,
            layout,
            weights: s.weights,
            parallaxX: s.parallaxX,
            parallaxY: s.parallaxY,
            tilt: s.tilt,
            alpha: s.handover,
            blend: true,
          });
        }
      } else {
        // Photo mode (or fallback while film decodes)
        const drawn = renderer.drawPhoto({
          nodeIndex: nearestStop,
          cssW: W,
          cssH: H,
          layout,
          weights: s.weights,
          parallaxX: s.parallaxX,
          parallaxY: s.parallaxY,
          tilt: s.tilt,
          alpha: 1,
          blend: false,
        });
        if (!drawn) {
          renderer.clear();
          // Ensure base image is queued
          renderer.preloadNodeBase(nearestStop);
          renderer.uploadOnePending(nearestStop);
          dirtyRef.current = true;
        }
      }

      // Position active pins directly in DOM (zero React overhead)
      if (isSettled) {
        for (const pin of PINS) {
          if (pin.node !== nearestStop) continue;
          const el = pinDomRefs.current.get(pin.id);
          if (!el) continue;
          const pt = frameToScreen(
            pin.x,
            pin.y,
            W,
            H,
            layout,
            s.parallaxX,
            s.parallaxY,
            s.tilt,
          );
          el.style.transform = `translate3d(${pt.x.toFixed(1)}px, ${pt.y.toFixed(1)}px, 0)`;
        }
      }

      // Update minimap dot & view cone transform
      if (minimapGroupRef.current && nowWalk) {
        const mm = sampleMinimap(s.pos, s.look);
        minimapGroupRef.current.setAttribute(
          'transform',
          `translate(${mm.x.toFixed(1)} ${mm.y.toFixed(1)}) rotate(${mm.deg.toFixed(1)})`,
        );
      }
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.clearInterval(loaderTimer);
      window.removeEventListener('resize', handleResize);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      clips.dispose();
      renderer.dispose();
      document.body.classList.remove('walk');
    };
  }, [recordInteraction, setSwitchState, goTo]);

  const handlePinDotClick = (pin: PinDef) => {
    recordInteraction();
    if (openPinId === pin.id) {
      setOpenPinId(null);
      return;
    }
    setOpenPinId(pin.id);
    if (isMobile) {
      const s = simRef.current;
      const layout = computeFrameLayout(window.innerWidth, window.innerHeight, s.pos, s.look);
      s.lookTarget = clamp(pin.x - 0.5, -layout.maxLook, layout.maxLook);
      dirtyRef.current = true;
    }
  };

  const activeTab: '3d' | 'walk' | 'plan' =
    activeNode === 0 ? 'plan' : activeNode === 1 ? '3d' : 'walk';

  const showHint =
    loadingClipPct !== null || (isWalk && interactions < 3 && settledNode !== null);

  const activePins = useMemo(
    () => (settledNode === null ? [] : PINS.filter((p) => p.node === settledNode)),
    [settledNode],
  );

  return (
    <>
      <canvas
        ref={canvasRef}
        className={`vh-canvas${grabbing ? ' grabbing' : ''}`}
        aria-label="Volta Haus interactive showroom"
      />

      {/* Pins layer (z 4; open pin z 8) */}
      <div className={`pins-layer${settledNode === null ? ' hidden' : ''}`}>
        {activePins.map((pin) => {
          const isOpen = openPinId === pin.id;
          const flipX = pin.x > 0.62;
          const flipY = pin.y < 0.36;
          return (
            <div
              key={pin.id}
              ref={(el) => {
                if (el) pinDomRefs.current.set(pin.id, el);
                else pinDomRefs.current.delete(pin.id);
              }}
              className={`pin-wrap${isOpen ? ' open' : ''}`}
            >
              {pin.type === 'tag' ? (
                <button
                  type="button"
                  className="room-tag l"
                  onClick={() => pin.targetNode !== undefined && goTo(pin.targetNode)}
                >
                  {pin.title}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="dot-btn"
                    aria-label={pin.title}
                    aria-expanded={isOpen}
                    onClick={() => handlePinDotClick(pin)}
                  >
                    <span className="dot-ring">
                      <span className="dot-core" />
                    </span>
                  </button>
                  {isOpen && (
                    <div
                      className={`pop-card${flipX ? ' flip-x' : ''}${flipY ? ' flip-y' : ''}`}
                      role="dialog"
                      aria-label={pin.title}
                    >
                      <h3 className="pop-title d">{pin.title}</h3>
                      <p className="pop-text">{pin.text}</p>
                      {pin.price !== undefined && (
                        <div className="pop-row">
                          <span className="pop-price">{formatEuro(pin.price)}</span>
                          <button
                            type="button"
                            className={`pop-add l${addedPinId === pin.id ? ' added' : ''}`}
                            onClick={() => handleAddToSpec(pin)}
                          >
                            {addedPinId === pin.id ? 'Added' : 'Add to spec'}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* Interface layer (z 5) */}
      <div className="ui-layer">
        <button
          type="button"
          className="logo d"
          onClick={() => goTo(1)}
          aria-label="Volta Haus, return to 3D view"
        >
          Volta Haus
        </button>

        <nav className="view-tabs" aria-label="View mode">
          <button
            type="button"
            className={`view-tab l${activeTab === '3d' ? ' active' : ''}`}
            aria-pressed={activeTab === '3d'}
            onClick={() => goTo(1)}
          >
            3D view
          </button>
          <button
            type="button"
            className={`view-tab l${activeTab === 'walk' ? ' active' : ''}`}
            aria-pressed={activeTab === 'walk'}
            onClick={() => goTo(simRef.current.lastBay)}
          >
            Walk
          </button>
          <button
            type="button"
            className={`view-tab l${activeTab === 'plan' ? ' active' : ''}`}
            aria-pressed={activeTab === 'plan'}
            onClick={() => goTo(0)}
          >
            Plan
          </button>
        </nav>

        <button
          type="button"
          className="spec-btn l"
          aria-expanded={specOpen}
          onClick={() => {
            setSpecOpen((v) => !v);
            setOpenPinId(null);
          }}
        >
          <span>Your spec</span>
          <span
            key={badgePopKey}
            className={`spec-badge${badgePopKey > 0 ? ' pop' : ''}`}
          >
            {totalCount}
          </span>
        </button>

        <div className="heading" aria-live="polite" key={activeNode}>
          <h1 className="d">{currentCopy.heading}</h1>
          <p>{currentCopy.paragraph}</p>
        </div>

        <div
          className={`switch-panel${visibleSwitches.length === 0 ? ' empty' : ''}`}
          role="group"
          aria-label="Showroom switches"
        >
          {visibleSwitches.map((sw) => {
            const checked = switchOn[sw.key];
            return (
              <div className="switch-row" key={sw.key}>
                <span className="switch-label l">{sw.label}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={checked}
                  aria-label={sw.label}
                  className="switch-btn"
                  onClick={() => toggleSwitch(sw.key)}
                >
                  <span className="switch-knob" />
                </button>
              </div>
            );
          })}
        </div>

        <nav className="room-chips" aria-label="Showroom bays">
          {ROOM_CHIPS.map((chip) => {
            const active = activeNode === chip.node;
            return (
              <button
                key={chip.node}
                ref={(el) => {
                  if (el) chipRefs.current.set(chip.node, el);
                  else chipRefs.current.delete(chip.node);
                }}
                type="button"
                className={`room-chip l${active ? ' active' : ''}`}
                aria-current={active ? 'location' : undefined}
                onClick={() => goTo(chip.node)}
              >
                {chip.label}
              </button>
            );
          })}
        </nav>

        <div className={`hint-pill${showHint ? ' show' : ''}`} aria-hidden={!showHint}>
          {loadingClipPct !== null ? (
            <span>Opening the way {loadingClipPct}%</span>
          ) : isMobile ? (
            <span>Drag to look around</span>
          ) : (
            <>
              <span className="hint-key">WASD</span>
              <span>to walk. Drag to look around.</span>
            </>
          )}
        </div>

        <button
          type="button"
          className="minimap"
          aria-label="Open floor plan"
          onClick={() => goTo(0)}
        >
          <img
            src={MINIMAP_PLAN_URL}
            alt=""
            className="minimap-img"
            crossOrigin="anonymous"
            draggable={false}
          />
          <svg
            className="minimap-svg"
            viewBox="0 0 300 200"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <g ref={minimapGroupRef} transform="translate(141 198) rotate(0)">
              <path d={VIEW_CONE_PATH} fill="#F6F7F9" fillOpacity="0.85" />
              <circle
                cx="0"
                cy="0"
                r="8.5"
                fill="#1463FF"
                stroke="#F6F7F9"
                strokeWidth="3.5"
              />
            </g>
          </svg>
        </button>
      </div>

      {/* Spec panel (z 12) */}
      <aside
        className={`spec-panel${specOpen ? ' open' : ''}`}
        aria-label="Your spec"
        aria-hidden={!specOpen}
      >
        {specSent ? (
          <>
            <h2 className="d">See you at handover.</h2>
            <p className="spec-empty-text">
              Your spec is with the workshop. The cover comes off in bay five. This is a demo, so
              nothing was ordered.
            </p>
            <button
              type="button"
              className="spec-cta l"
              onClick={() => {
                setSpecSent(false);
                setSpecOpen(false);
              }}
            >
              Back to the showroom
            </button>
          </>
        ) : specItems.length === 0 ? (
          <>
            <h2 className="d">Still empty.</h2>
            <p className="spec-empty-text">
              Walk to the spec bar and tap a dot on anything you want on the car.
            </p>
            <button type="button" className="spec-cta l" onClick={() => goTo(4)}>
              Go to the spec bar
            </button>
          </>
        ) : (
          <>
            <h2 className="d">Your spec</h2>
            <div className="spec-list">
              {specItems.map((item) => (
                <div className="spec-row" key={item.id}>
                  <span className="spec-name">{item.title}</span>
                  <span className="spec-qty">
                    <button
                      type="button"
                      className="qty-btn"
                      aria-label={`Remove one ${item.title}`}
                      onClick={() => updateItemQty(item.id, -1)}
                    >
                      −
                    </button>
                    <span>{item.qty}</span>
                    <button
                      type="button"
                      className="qty-btn"
                      aria-label={`Add one ${item.title}`}
                      onClick={() => updateItemQty(item.id, 1)}
                    >
                      +
                    </button>
                  </span>
                  <span className="spec-line-total">{formatEuro(item.price * item.qty)}</span>
                </div>
              ))}
            </div>
            <div className="spec-total-row">
              <span className="l">Total</span>
              <span>{formatEuro(totalPrice)}</span>
            </div>
            <button type="button" className="spec-cta l" onClick={handleSendToWorkshop}>
              Send to the workshop
            </button>
          </>
        )}
      </aside>

      {/* Loader (z 30) */}
      <div className={`loader${loaded ? ' done' : ''}`} aria-hidden={loaded}>
        <div className="loader-word d">
          Volta Haus
          <span
            className="loader-fill d"
            style={{ clipPath: `inset(0 ${Math.max(0, 100 - loadPct * 100).toFixed(1)}% 0 0)` }}
          >
            Volta Haus
          </span>
        </div>
      </div>
    </>
  );
}
