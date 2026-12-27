"use strict";

/** Geometry: which sentence sits where on the flower, and the floating sentences. */

const PART = { PETAL: 0, SEPAL: 1, LEAF: 2, STEM: 3 };

const TOTAL_SENTENCES = 22186;
const PETAL_COUNT = 34;
const SENTENCES_PER_SEPAL = 130;
const SENTENCES_PER_LEAF = 700;
const SENTENCES_ON_STEM = 1500;
const STRIP_SEGMENTS = 5;

/** Seeded random numbers, so the rose looks the same every time. */
function createRandom(seed) {
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  next.range = (a, b) => a + next() * (b - a);
  return next;
}

function createParts(random) {
  const parts = [];
  for (let i = 0; i < PETAL_COUNT; i++) {
    const k = Math.pow(i / (PETAL_COUNT - 1), 0.9); // 0 = inner petal, 1 = outer
    parts.push({ type: PART.PETAL, azimuth: i * 2.39996, k, seed: random(), weight: 0.45 + k });
  }
  for (let i = 0; i < 5; i++) parts.push({ type: PART.SEPAL, azimuth: i * 1.2566 + 0.3, k: 1, seed: random() });
  for (const [t, azimuth, length] of [[0.3, 0.5, 0.85], [0.52, 3.5, 1.0], [0.74, 1.6, 0.9]]) {
    parts.push({ type: PART.LEAF, t, azimuth, length, seed: random() });
  }
  parts.push({ type: PART.STEM, seed: 0 });

  // Share the sentences so that the total is exactly TOTAL_SENTENCES.
  const petals = parts.filter((p) => p.type === PART.PETAL);
  const totalWeight = petals.reduce((sum, p) => sum + p.weight, 0);
  const onPetals = TOTAL_SENTENCES - 5 * SENTENCES_PER_SEPAL - 3 * SENTENCES_PER_LEAF - SENTENCES_ON_STEM;
  let used = 0;
  petals.forEach((p, i) => {
    p.count = i === petals.length - 1 ? onPetals - used : Math.round((onPetals * p.weight) / totalWeight);
    used += p.count;
  });
  const fixed = { [PART.SEPAL]: SENTENCES_PER_SEPAL, [PART.LEAF]: SENTENCES_PER_LEAF, [PART.STEM]: SENTENCES_ON_STEM };
  parts.filter((p) => p.type !== PART.PETAL).forEach((p) => (p.count = fixed[p.type]));
  return parts;
}

/**
 * Where one sentence sits on its surface, in (u: across, v: along) coordinates.
 * `along` turns the sentence to run lengthwise, `rim` brightens it.
 */
function placeSentence(part, aspect, random) {
  const { range } = random;
  let u, v, du, dv, delay, along = 0, rim = 0;

  if (part.type === PART.PETAL) {
    const style = random();
    if (style < 0.11) { // petal edge
      const h = 0.03, side = random();
      du = clamp((h * aspect) / 0.8, 0.06, 0.5);
      dv = h;
      if (side < 0.7) {
        u = range(-1 + du / 2, 1 - du / 2);
        v = 0.985;
      } else {
        along = 1;
        u = side < 0.85 ? -0.98 : 0.98;
        v = range(0.2, 0.9);
        du = 0.05;
        dv = clamp((h * aspect) / 1.2, 0.06, 0.4);
      }
      rim = range(0.45, 0.85);
    } else if (style < 0.3) { // veins
      const h = range(0.022, 0.034);
      along = 1;
      u = range(-0.95, 0.95);
      v = range(0.12, 0.88);
      du = h * 1.3;
      dv = clamp((h * aspect) / 1.2, 0.07, 0.5);
    } else if (style < 0.37) { // larger, readable sentences
      const h = range(0.07, 0.095);
      du = clamp((h * aspect) / 0.75, 0.2, 1.3);
      dv = h * 0.8;
      u = range(-1 + du / 2, 1 - du / 2);
      v = range(0.3, 0.9);
      rim = 0.62;
    } else { // rows across the petal
      const h = range(0.026, 0.044);
      du = clamp((h * aspect) / 0.75, 0.07, 0.9);
      dv = h * 0.85;
      u = range(-1 + du / 2, 1 - du / 2);
      v = Math.pow(random(), 0.7) * 0.95 + 0.02;
    }
    delay = random() * 3.6 + part.k * 0.5;
  } else if (part.type === PART.SEPAL) {
    const h = range(0.025, 0.038);
    along = 1;
    u = range(-0.9, 0.9);
    v = range(0.05, 0.9);
    du = h * 3.2;
    dv = clamp(h * aspect, 0.08, 0.5);
    delay = 1.2 + random() * 3;
  } else if (part.type === PART.LEAF) {
    const h = range(0.022, 0.034);
    if (random() < 0.22) { // outline and midrib
      along = 1;
      u = random() < 0.5 ? (random() < 0.5 ? -0.97 : 0.97) : 0;
      v = range(0.05, 0.93);
      du = 0.07;
      dv = clamp(((h * aspect) / part.length) * 0.8, 0.08, 0.4);
      rim = 0.6;
    } else {
      du = clamp((h * aspect) / (part.length * 0.55), 0.15, 1.1);
      dv = h / part.length;
      u = range(-1 + du / 2, 1 - du / 2);
      v = range(0.04, 0.95);
    }
    delay = 2.5 - part.t * 1.2 + random() * 3.2;
  } else { // stem grows from the bottom up
    const h = range(0.022, 0.032);
    along = 1;
    u = range(-1, 1);
    v = random();
    du = h * 4;
    dv = (h * aspect) / 4.1;
    delay = (1 - v) * 2.8 + random() * 1.6;
  }
  return { u, v, du, dv, delay, along, rim };
}

/** Builds every part of the flower with its sentences as GPU instances. */
function buildRose(gl, rects) {
  const random = createRandom(7);
  const strip = createQuadStrip(gl, STRIP_SEGMENTS);
  const parts = createParts(random);

  for (const part of parts) {
    const data = [];
    for (let i = 0; i < part.count; i++) {
      const rect = rects[(i * 7 + Math.floor(random() * rects.length)) % rects.length];
      const s = placeSentence(part, rect[4], random);
      // Start position: a wide cloud of sentences.
      const y = random.range(-4.5, 3.6);
      data.push(
        s.u, s.v, s.du, s.dv,
        rect[0], rect[1], rect[2], rect[3],
        random.range(-5.5, 5.5) + (random() - 0.5) * 2, y, random.range(-3.5, 2.2), s.delay,
        s.along, random(), s.rim,
      );
    }
    part.words = createInstances(gl, strip, data, [4, 4, 4, 3]);
  }
  return { parts, vertexCount: (STRIP_SEGMENTS + 1) * 2 };
}

/** Grid used for the soft underlay of every surface. */
function buildSurfaceGrid(gl) {
  const COLUMNS = 22, ROWS = 18, points = [], indices = [];
  for (let j = 0; j <= ROWS; j++)
    for (let i = 0; i <= COLUMNS; i++) points.push((i / COLUMNS) * 2 - 1, j / ROWS);
  for (let j = 0; j < ROWS; j++) {
    for (let i = 0; i < COLUMNS; i++) {
      const a = j * (COLUMNS + 1) + i, b = a + 1, c = a + COLUMNS + 1, d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  createBuffer(gl, new Float32Array(points));
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  createBuffer(gl, new Uint16Array(indices), gl.ELEMENT_ARRAY_BUFFER);
  gl.bindVertexArray(null);
  return { vao, count: indices.length };
}

/** Approximate centre of a part, used to draw from far to near. */
function partCenter(part, bloom) {
  const { azimuth, k } = part;
  if (part.type === PART.STEM) return [0, -1.8, 0];
  if (part.type === PART.LEAF) {
    const r = part.length * 0.55;
    return [Math.cos(azimuth) * r, -4.1 * part.t + 0.15, Math.sin(azimuth) * r];
  }
  if (part.type === PART.SEPAL) return [Math.cos(azimuth) * 0.5, -0.25 - 0.3 * bloom, Math.sin(azimuth) * 0.5];

  const length = 0.95 + 0.6 * k;
  const a = (1 - bloom) * (0.75 + 0.53 * k) + bloom * (0.62 + 1.06 * k);
  const b = (1 - bloom) * (-1.5 - 0.28 * k) + bloom * (-1.05 + 0.43 * k);
  const r = 0.05 + 0.07 * k + (length * (Math.cos(a) - Math.cos(a + b * 0.6))) / b;
  const y = (length * (Math.sin(a + b * 0.6) - Math.sin(a))) / b - 0.13 * k;
  return [Math.cos(azimuth) * r, y, Math.sin(azimuth) * r];
}

/** Sentences that keep drifting around the rose during the whole film. */
function buildFloatingWords(gl, strip, rects) {
  const random = createRandom(23);
  const data = [];
  for (let i = 0; i < 70; i++) {
    const rect = rects[(i * 5) % rects.length];
    data.push(
      0, 0, 0, 0,
      rect[0], rect[1], rect[2], rect[3],
      i * 2.39996, random.range(1.8, 3.4), random.range(-3.4, 2.4), random.range(0.085, 0.15),
      0, random(),
    );
  }
  return createInstances(gl, strip, data, [4, 4, 4, 2]);
}

/** The readable wall of languages the camera dives into, laid out for this screen. */
function buildLanguageWall(gl, strip, rects, aspect) {
  const random = createRandom(911);
  const camera = getCamera(14.5, aspect);
  const narrow = clamp(aspect / 0.7, 0.7, 1);
  const featured = [2, 10, 1]; // Egyptian Arabic, Portuguese, Arabic first
  const order = [
    ...featured,
    ...rects.map((_, i) => i).filter((i) => !featured.includes(i)).sort(() => random() - 0.5),
  ];

  const data = [];
  let next = 0;
  for (const row of [6, 5, 7, 4, 8, 3, 9, 2, 10, 1, 11, 0, 12]) { // centre rows first
    const depth = 1.45 + ((row % 3) - 1) * 0.1 + random() * 0.06;
    const halfHeight = TAN_HALF_FOV * depth;
    const halfWidth = halfHeight * aspect;
    const big = row >= 4 && row <= 8;
    const size = halfHeight * narrow * (big ? random.range(0.13, 0.17) : random.range(0.085, 0.11));

    let x = -halfWidth * random.range(1.05, 1.3);
    while (x < halfWidth * 1.05) {
      const rect = rects[order[next++ % order.length]]; // wide screens repeat the list
      const width = size * rect[4];
      const px = x + width / 2;
      const py = ((row - 6) / 6.6) * halfHeight + (random() - 0.5) * size * 0.25;
      x += width + size * 0.35;

      const to = vec.add(
        camera.eye,
        vec.scale(camera.forward, depth),
        vec.scale(camera.right, px),
        vec.scale(camera.up, py),
      );
      const angle = random() * 6.283, radius = random.range(0.5, 1.2);
      data.push(
        Math.cos(angle) * radius, random.range(0, 0.8), Math.sin(angle) * radius, random(),
        rect[0], rect[1], rect[2], rect[3],
        to[0], to[1], to[2], size,
        !big && random() < 0.2 ? random.range(-0.3, 0.3) : 0, random(),
      );
    }
  }
  return createInstances(gl, strip, data, [4, 4, 4, 2]);
}
