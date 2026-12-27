"use strict";

/** Timeline of the film and the camera that follows it. */

const DURATION = 40; // seconds, then it loops

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

const vec = {
  add: (...v) => v.reduce((a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]),
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  scale: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  normalize: (a) => vec.scale(a, 1 / Math.hypot(...a)),
};

const TAN_HALF_FOV = Math.tan((20 * Math.PI) / 180);

// time, distance, azimuth, elevation, target height, half-width to keep on screen (0 = close-up)
const KEYFRAMES = [
  [0,    10.6, -0.25,  0.06, -0.9,  1.6],
  [3.5,   8.4,  0.2,   0.08, -0.7,  1.5],
  [6.5,   6.0,  0.75,  0.16,  0.25, 1.1],
  [9,     5.3,  1.35,  0.72,  0.3,  1.4],
  [11.5,  4.5,  1.9,   1.17,  0.2,  1.45],
  [13.4,  3.1,  2.25,  0.85,  0.3,  0.6],
  [15.8,  2.7,  2.5,   0.68,  0.3,  0.6],
  [17.8,  3.5,  2.95, -0.42, -0.35, 1.1],
  [20,    4.9,  3.6,   0.2,   0.15, 1.55],
  [23.5,  4.7,  4.9,   0.5,   0.1,  1.55],
  [27.5, 11.0,  5.75,  0.14, -1.7,  1.9],
  [33,   11.3,  6.35,  0.14, -1.7,  1.9],
  [40,   11.5,  7.1,   0.12, -1.7,  1.9],
];

/** Catmull-Rom interpolation of the keyframes, so the camera never stops abruptly. */
function sampleKeyframes(t) {
  let i = 0;
  while (i < KEYFRAMES.length - 2 && t > KEYFRAMES[i + 1][0]) i++;
  const p0 = KEYFRAMES[Math.max(i - 1, 0)];
  const p1 = KEYFRAMES[i];
  const p2 = KEYFRAMES[i + 1];
  const p3 = KEYFRAMES[Math.min(i + 2, KEYFRAMES.length - 1)];

  const span = p2[0] - p1[0];
  const s = clamp((t - p1[0]) / span, 0, 1);
  const s2 = s * s;
  const s3 = s2 * s;

  return [1, 2, 3, 4, 5].map((c) => {
    const m1 = ((p2[c] - p0[c]) / (p2[0] - p0[0])) * span;
    const m2 = ((p3[c] - p1[c]) / (p3[0] - p1[0])) * span;
    return (2 * s3 - 3 * s2 + 1) * p1[c] + (s3 - 2 * s2 + s) * m1 + (-2 * s3 + 3 * s2) * p2[c] + (s3 - s2) * m2;
  });
}

/** Camera basis and view-projection matrix at time t, for any screen shape. */
function getCamera(t, aspect) {
  const [distance, azimuth, elevation, height, fit] = sampleKeyframes(t);
  // Narrow (phone) screens: step back far enough to keep the rose in the frame.
  const d = Math.pow(distance ** 4 + (fit / (TAN_HALF_FOV * aspect)) ** 4, 0.25);

  const target = [0, height, 0];
  const eye = vec.add(target, [
    d * Math.cos(elevation) * Math.sin(azimuth),
    d * Math.sin(elevation),
    d * Math.cos(elevation) * Math.cos(azimuth),
  ]);
  const forward = vec.normalize(vec.sub(target, eye));
  const right = vec.normalize(vec.cross(forward, [0, 1, 0]));
  const up = vec.cross(right, forward);

  const f = 1 / TAN_HALF_FOV, near = 0.05, far = 60, nf = 1 / (near - far);
  const view = [
    right[0], up[0], -forward[0], 0,
    right[1], up[1], -forward[1], 0,
    right[2], up[2], -forward[2], 0,
    -vec.dot(right, eye), -vec.dot(up, eye), vec.dot(forward, eye), 1,
  ];
  const projection = [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];

  const viewProjection = new Float32Array(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      for (let k = 0; k < 4; k++) viewProjection[c * 4 + r] += projection[k * 4 + r] * view[c * 4 + k];

  return { eye, right, up, forward, viewProjection };
}
