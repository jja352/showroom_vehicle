export type SwitchKey = 'lights' | 'turntable' | 'chargers' | 'cover' | 'doors';

export interface SwitchDef {
  key: SwitchKey;
  label: string;
}

export const ALL_SWITCHES: SwitchDef[] = [
  { key: 'lights', label: 'Spotlights' },
  { key: 'turntable', label: 'Turntable' },
  { key: 'chargers', label: 'Chargers' },
  { key: 'cover', label: 'Car cover' },
  { key: 'doors', label: 'Front doors' },
];

export function resizedUrl(rawUrl: string, width: number): string {
  return `https://images.higgs.ai/?default=1&output=webp&url=${encodeURIComponent(rawUrl)}&w=${width}&q=86`;
}

export function getPhotoWidth(): number {
  const shortSide = Math.min(window.innerWidth, window.innerHeight);
  return shortSide < 700 ? 1920 : 3072;
}

export interface NodePhotos {
  base: string;
  lights?: string;
  turntable?: string;
  chargers?: string;
  cover?: string;
  doors?: string;
  lightsCombo?: string;
}

export const NODE_PHOTOS: NodePhotos[] = [
  // Node 0: Plan
  {
    base: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261222_092208_95ec2954-2892-46bf-872b-3d286b9a001b.png',
  },
  // Node 1: Showroom model
  {
    base: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261222_092019_fe4578da-1b19-49fb-856f-7c1f065d81ea.75391817d4d8952cf43067f174568c2fbe3667c723609e70a8f066d1e329271a.png',
    lights: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261222_092212_81eee771-8a02-4579-ba26-5b8f9188e963.fa1cf6b56b2a8fbf01084b0b994f2ce11a0755e8ce1c2fe395e58ffe72d03aaa.png',
    turntable: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261222_092214_e1d39ff8-1497-487d-9ff8-8e7ebe880df7.2fbd93d73a949025d95e30e177493f859dd6325c41aaad813acab04ac989f8ab.png',
    chargers: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261222_092309_8f6a73cc-cdcd-43f8-808b-939a77ac330d.24d704aa9ab2c132d30574b27f1b1998a17fc81e4b2d32e85f5d1182d3de2bc8.png',
    cover: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261222_092323_2bd9d4e1-601d-42c7-8e16-a3e87aaca5de.8989d3b69d419c35238777caa8e1867b109b467c771f027190fe7a0361cbdaaa.png',
    doors: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261222_092336_3f9cc4f0-be67-4566-99c8-8e6e90a48bad.f967cf28818d44bd280353ff3585c408abf021967c4efd55c1ee95d382ba9526.png',
    lightsCombo: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261222_093340_a1a0a82b-ef80-4eb0-923b-777c65d04ffe.e43f90e76bcfd1971ccc4d23afd8248f976e35c2574e296f652f1dca1bb335fb.png',
  },
  // Node 2: Forecourt
  {
    base: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261222_092024_0b5b25f8-1250-4167-8b80-7254850dbdeb.png',
    lights: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261222_092344_d743d4f3-be7d-4015-96f3-1788377f519a.2249d6e2d5141d11b309fda1e2b6eb9ba1d74cf86fd02f63ce072934e9d79c40.png',
    chargers: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261222_092340_c5d157a1-5844-4acf-991d-4f319e0e903a.731acb9ace078ca347bbb078715de6ca18f366253bb8826ec5b5edf22c4cac36.png',
    doors: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261222_092343_869abbfa-19c7-4756-9603-ebe206a8cbef.b00a2194b8ad7af37018453ae9c5899268dee14a33e54afb4f995db9d33d2a7a.png',
    lightsCombo: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261222_092633_cf090ffd-d31e-4ecb-9474-e800c76b53b1.2ffb9539639996215baadebf27d13333f03414326ef5bdec655b93fd27618919.png',
  },
  // Node 3: Showroom
  {
    base: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261222_092024_0f0030c2-c0b7-4d55-bb4c-fa2a4e4aa973.png',
    lights: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261222_092344_65c9e7b5-e1e5-4981-9f26-4acfb2c58951.646cb59f57c18f898f854c16c93c02b285c8295ba9e08f998aacdbf59bd0d332.png',
    turntable: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261222_092347_6e930c84-4932-4747-8f15-cd7173b96ba7.1dc0054c74c5fa29912e8ff84bbfd4303711594954800110973fb16897f640d2.png',
  },
  // Node 4: Spec bar
  {
    base: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261222_092026_6d33bae4-abce-4a1b-a66a-d46576479b5f.png',
    lights: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261222_092413_af7097a0-af8c-4694-ad51-a1b49847fbe5.66b6653b084b3ad6b535f491e329b81adafab8b168dc8f67db97d96ad5002bce.png',
  },
  // Node 5: Workshop
  {
    base: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261222_092021_ed6028cb-36c0-4ad9-965d-edfe4702f73a.png',
    lights: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261222_092418_a7140a69-e610-4e16-bd20-d02c35a97622.f9501cc929d523e81b88345b1bb119e5c8fc22ada560624620f6dca7e69e61b9.png',
  },
  // Node 6: Handover bay
  {
    base: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261222_092022_14d97fed-499d-40c8-9214-a0a5ddcf969c.png',
    lights: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261222_092422_7f1218d3-1571-404b-8c46-e4be37c77f49.0559cdc8eeeb78e93a212e5d2343d42c03f18c559bb6883fba7ce60ed2e0a63b.png',
    cover: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261222_092446_d549f739-7755-4a12-abc1-d2020e541c32.8048ae0066293417ce4264025721a04d370ec1a7aec8a12a3b3a1d1c264f0d25.png',
    lightsCombo: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261222_092627_2362b78d-67df-4f39-b884-7af7ad5d0bc0.c46c6c86d89883be57366b0f1839e4dc4e5ac81630b8869ffda3a4142b85ec88.png',
  },
];

// Doors rectangles in photo UV coords (x0, y0, x1, y1)
export const DOORS_RECTS: Record<number, [number, number, number, number]> = {
  1: [0.345, 0.60, 0.475, 0.80],
  2: [0.34, 0.20, 0.635, 0.72],
};

export interface ClipDef {
  url: string;
  table: number[];
  dropFrames: number[];
}

export const CLIPS: ClipDef[] = [
  // Clip 0: Plan -> Showroom model
  {
    url: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261222_092611_196133b9-464c-45be-b366-22aab9d3295e.mp4',
    table: [0.0, 0.0543, 0.1087, 0.163, 0.2166, 0.2706, 0.3258, 0.3805, 0.4345, 0.4892, 0.5452, 0.6016, 0.6591, 0.7201, 0.7864, 0.866, 1.0],
    dropFrames: [24, 49, 74, 99, 129],
  },
  // Clip 1: Showroom model -> Forecourt
  {
    url: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261222_092215_d044ca90-8b48-47bb-93ab-e86e3245a420.mp4',
    table: [0.0, 0.0911, 0.1603, 0.2242, 0.2861, 0.346, 0.4039, 0.4606, 0.5141, 0.5655, 0.6153, 0.664, 0.7129, 0.7632, 0.8165, 0.8772, 1.0],
    dropFrames: [24, 49, 99, 129],
  },
  // Clip 2: Forecourt -> Showroom
  {
    url: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261222_092214_24341cbd-03b6-49ce-a481-d0839fee86c8.mp4',
    table: [0.0, 0.0555, 0.1111, 0.1675, 0.224, 0.2796, 0.334, 0.3879, 0.4419, 0.4955, 0.5492, 0.6044, 0.6642, 0.7276, 0.7941, 0.871, 1.0],
    dropFrames: [24, 49, 74, 129],
  },
  // Clip 3: Showroom -> Spec bar
  {
    url: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261222_092215_a33a134e-234d-43e6-9b41-0e1a9918cfa1.mp4',
    table: [0.0, 0.0668, 0.1257, 0.1811, 0.2349, 0.2881, 0.3413, 0.395, 0.4494, 0.5049, 0.5609, 0.6169, 0.6735, 0.732, 0.7938, 0.8626, 1.0],
    dropFrames: [24, 49, 74, 99, 129],
  },
  // Clip 4: Spec bar -> Workshop
  {
    url: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261222_092217_47821b36-aa4e-4619-9b78-b7fa8e36c001.mp4',
    table: [0.0, 0.0518, 0.1047, 0.1586, 0.2134, 0.2696, 0.3274, 0.3864, 0.4472, 0.5105, 0.5732, 0.6331, 0.6924, 0.7535, 0.8168, 0.8853, 1.0],
    dropFrames: [24, 74, 129],
  },
  // Clip 5: Workshop -> Handover bay
  {
    url: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261222_092212_8ad2c376-bcb5-4b40-ab8a-7ac3e903847c.mp4',
    table: [0.0, 0.07, 0.1271, 0.1818, 0.2352, 0.2875, 0.3402, 0.3937, 0.4479, 0.503, 0.5603, 0.6197, 0.6794, 0.7405, 0.8042, 0.8758, 1.0],
    dropFrames: [129],
  },
];

export const CLIP_DECODE_ORDER = [1, 2, 3, 4, 5, 0];

export function remapProgress(table: number[], t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  const maxIdx = table.length - 1;
  const scaled = clamped * maxIdx;
  const i = Math.min(maxIdx - 1, Math.floor(scaled));
  const frac = scaled - i;
  return table[i] + (table[i + 1] - table[i]) * frac;
}

export interface NodeCopy {
  heading: string;
  paragraph: string;
  switches: SwitchKey[];
  roomLabel?: string;
}

export const NODE_COPY: NodeCopy[] = [
  {
    heading: 'The plan',
    paragraph: 'One glass front, four bays. Pick one and walk in.',
    switches: [],
  },
  {
    heading: 'The showroom',
    paragraph: 'Roof off, cars charged. Flip a switch, or pick a bay and walk in.',
    switches: ['lights', 'turntable', 'chargers', 'cover', 'doors'],
  },
  {
    heading: 'Forecourt',
    paragraph: 'Doors open at ten. The lights stay on for the cars.',
    switches: ['lights', 'chargers', 'doors'],
    roomLabel: 'Forecourt',
  },
  {
    heading: 'Showroom',
    paragraph: 'Two on the floor, yours to configure. Tap a dot to build your spec.',
    switches: ['lights', 'turntable'],
    roomLabel: 'Showroom',
  },
  {
    heading: 'Spec bar',
    paragraph: 'Sixteen paints, six leathers, one stool with your name on it.',
    switches: ['lights'],
    roomLabel: 'Spec bar',
  },
  {
    heading: 'Workshop',
    paragraph: 'Every car goes up on the lift before it goes out of the door.',
    switches: ['lights'],
    roomLabel: 'Workshop',
  },
  {
    heading: 'Handover bay',
    paragraph: 'One car, one cover, one key card. Flip the cover switch.',
    switches: ['lights', 'cover'],
    roomLabel: 'Handover bay',
  },
];

export const ROOM_CHIPS = [
  { node: 2, label: 'Forecourt' },
  { node: 3, label: 'Showroom' },
  { node: 4, label: 'Spec bar' },
  { node: 5, label: 'Workshop' },
  { node: 6, label: 'Handover bay' },
];

export interface PinDef {
  id: string;
  node: number;
  type: 'tag' | 'dot';
  x: number;
  y: number;
  title: string;
  text: string;
  targetNode?: number;
  price?: number;
}

export const PINS: PinDef[] = [
  // Plan (node 0)
  { id: 'p0-fore', node: 0, type: 'tag', x: 0.480, y: 0.865, title: 'Forecourt', text: 'walks to that room', targetNode: 2 },
  { id: 'p0-show', node: 0, type: 'tag', x: 0.400, y: 0.560, title: 'Showroom', text: 'walks to that room', targetNode: 3 },
  { id: 'p0-spec', node: 0, type: 'tag', x: 0.630, y: 0.600, title: 'Spec bar', text: 'walks to that room', targetNode: 4 },
  { id: 'p0-work', node: 0, type: 'tag', x: 0.390, y: 0.215, title: 'Workshop', text: 'walks to that room', targetNode: 5 },
  { id: 'p0-hand', node: 0, type: 'tag', x: 0.620, y: 0.200, title: 'Handover bay', text: 'walks to that room', targetNode: 6 },

  // Showroom model (node 1)
  { id: 'p1-fore', node: 1, type: 'tag', x: 0.405, y: 0.745, title: 'Forecourt', text: 'walks to that room', targetNode: 2 },
  { id: 'p1-show', node: 1, type: 'tag', x: 0.400, y: 0.505, title: 'Showroom', text: 'walks to that room', targetNode: 3 },
  { id: 'p1-spec', node: 1, type: 'tag', x: 0.600, y: 0.585, title: 'Spec bar', text: 'walks to that room', targetNode: 4 },
  { id: 'p1-work', node: 1, type: 'tag', x: 0.455, y: 0.290, title: 'Workshop', text: 'walks to that room', targetNode: 5 },
  { id: 'p1-hand', node: 1, type: 'tag', x: 0.660, y: 0.375, title: 'Handover bay', text: 'walks to that room', targetNode: 6 },

  // Forecourt (node 2)
  { id: 'p2-show', node: 2, type: 'tag', x: 0.486, y: 0.522, title: 'Showroom', text: 'walks to that room', targetNode: 3 },
  { id: 'p2-tonight', node: 2, type: 'dot', x: 0.150, y: 0.576, title: 'On the floor tonight', text: 'Two cars inside, both charged, both unlocked. Sit in them.' },
  { id: 'p2-charge', node: 2, type: 'dot', x: 1.036, y: 0.565, title: 'Charge while you look', text: 'Two 150 kW posts on the forecourt. Ten to eighty percent in twenty minutes.' },

  // Showroom (node 3)
  { id: 'p3-one', node: 3, type: 'dot', x: 0.500, y: 0.609, title: 'Volta One', text: 'The saloon on the turntable. 510 km on a charge, zero to a hundred in 4.6 seconds.', price: 48900 },
  { id: 'p3-launch', node: 3, type: 'dot', x: 0.057, y: 0.609, title: 'Volta One Launch', text: 'Dual motors, panoramic roof and the first hundred build numbers.', price: 56400 },
  { id: 'p3-ring', node: 3, type: 'dot', x: 0.500, y: 0.080, title: 'The ring', text: 'Forty spotlights on one circle, so the paint shows the way it will in daylight.' },
  { id: 'p3-work', node: 3, type: 'tag', x: 0.407, y: 0.331, title: 'Workshop', text: 'walks to that room', targetNode: 5 },
  { id: 'p3-spec', node: 3, type: 'tag', x: 0.950, y: 0.500, title: 'Spec bar', text: 'walks to that room', targetNode: 4 },

  // Spec bar (node 4)
  { id: 'p4-blue', node: 4, type: 'dot', x: 0.486, y: 0.375, title: 'Deep blue paint', text: 'Three coats and a pearl layer. Looks black until the sun finds it.', price: 1200 },
  { id: 'p4-red', node: 4, type: 'dot', x: 0.571, y: 0.358, title: 'Signal red paint', text: 'A solid, old-fashioned red with no metallic in it.', price: 1400 },
  { id: 'p4-leather', node: 4, type: 'dot', x: 0.893, y: 0.631, title: 'Tan leather', text: 'Full-grain hides, perforated on the seat centres.', price: 2300 },
  { id: 'p4-conf', node: 4, type: 'dot', x: 0.521, y: 0.571, title: 'The configurator', text: 'Everything you tap here turns up on the screen behind the bar.' },
  { id: 'p4-back', node: 4, type: 'dot', x: -0.021, y: 0.522, title: 'Back to the car', text: 'The turntable is ten steps behind you.' },

  // Workshop (node 5)
  { id: 'p5-floor', node: 5, type: 'dot', x: 0.500, y: 0.326, title: 'Flat underbody', text: 'One sealed floor from nose to tail. That is where the range comes from.' },
  { id: 'p5-wheels', node: 5, type: 'dot', x: 0.007, y: 0.424, title: '21-inch aero wheels', text: 'Forged, diamond-cut, with a closed face for less drag.', price: 1900 },
  { id: 'p5-health', node: 5, type: 'dot', x: 0.150, y: 0.527, title: 'Health check', text: 'Battery, brakes and software read in four minutes.' },
  { id: 'p5-hand', node: 5, type: 'tag', x: 0.993, y: 0.315, title: 'Handover bay', text: 'walks to that room', targetNode: 6 },

  // Handover bay (node 6)
  { id: 'p6-yours', node: 6, type: 'dot', x: 0.500, y: 0.500, title: 'Yours', text: 'Built to your spec and checked twice. The cover comes off when you say so.' },
  { id: 'p6-jacket', node: 6, type: 'dot', x: -0.050, y: 0.413, title: 'Driving jacket', text: 'Tan leather, cut short so it sits right in the seat.', price: 420 },
  { id: 'p6-key', node: 6, type: 'dot', x: 1.079, y: 0.702, title: 'Key card', text: 'Two cards and a phone key. One card lives in the glovebox.' },
];

export interface MinimapPoint {
  pos: number;
  x: number;
  y: number;
  heading: number;
}

export const MINIMAP_PATH: MinimapPoint[] = [
  { pos: 1.3, x: 0.48, y: 0.99, heading: 0 },
  { pos: 2.0, x: 0.48, y: 0.93, heading: 0 },
  { pos: 2.5, x: 0.48, y: 0.83, heading: 0 },
  { pos: 3.0, x: 0.46, y: 0.74, heading: 0 },
  { pos: 3.5, x: 0.54, y: 0.72, heading: 60 },
  { pos: 4.0, x: 0.62, y: 0.7, heading: 0 },
  { pos: 4.3, x: 0.55, y: 0.62, heading: -80 },
  { pos: 4.7, x: 0.42, y: 0.45, heading: -20 },
  { pos: 5.0, x: 0.39, y: 0.37, heading: 0 },
  { pos: 5.5, x: 0.5, y: 0.36, heading: 85 },
  { pos: 6.0, x: 0.62, y: 0.36, heading: 0 },
];

// Crop rectangle of the plan photo used by the minimap
export const MINIMAP_CROP = {
  x: 0.133,
  y: 0.065,
  w: 0.734,
  h: 0.87,
};

export function sampleMinimap(pos: number, look: number): { x: number; y: number; deg: number } {
  const pts = MINIMAP_PATH;
  const clamped = Math.max(pts[0].pos, Math.min(pts[pts.length - 1].pos, pos));
  let i = 0;
  while (i < pts.length - 2 && clamped > pts[i + 1].pos) {
    i++;
  }
  const a = pts[i];
  const b = pts[i + 1];
  const t = b.pos === a.pos ? 0 : (clamped - a.pos) / (b.pos - a.pos);
  const px = a.x + (b.x - a.x) * t;
  const py = a.y + (b.y - a.y) * t;
  const heading = a.heading + (b.heading - a.heading) * t + look * 110;

  // Map from plan photo coordinates to minimap SVG 300x200 viewBox
  const sx = ((px - MINIMAP_CROP.x) / MINIMAP_CROP.w) * 300;
  const sy = ((py - MINIMAP_CROP.y) / MINIMAP_CROP.h) * 200;
  return { x: sx, y: sy, deg: heading };
}

export function formatEuro(amount: number): string {
  return '€' + Math.round(amount).toLocaleString('en-US');
}
