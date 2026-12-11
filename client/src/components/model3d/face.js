import * as THREE from "three";
import { gridGeometry, lerp, mergeAll, tubeGeometry } from "./geometry";

function eyeFrame(head, sg) {
  const s = head.s;
  const x = sg * 0.033 * s;
  const y = 0.002 * s;
  const R = 0.0118 * s;
  const [cx, cy, cz] = head.center;
  const z = head.frontZ(x, y) + 0.0015 * s;
  return { c: [x + cx, y + cy, z + cz], R, s };
}

/** Eyeballs, irises, lids and lashes (world coords). */
export function buildEyes(body) {
  const head = body.head;
  const female = body.female;
  const sclera = [];
  const iris = [];
  const lids = [];
  const lashes = [];
  for (const sg of [1, -1]) {
    const { c, R, s } = eyeFrame(head, sg);
    const ball = new THREE.SphereGeometry(R, 24, 16);
    ball.translate(...c);
    sclera.push(ball);

    // A cap that follows the eyeball just outside it: a flat disk inside the sphere loses its middle (the pupil) to the sclera.
    const capAngle = Math.asin(0.52);
    const rIris = R * 1.004;
    const cap = new THREE.SphereGeometry(rIris, 32, 10, 0, Math.PI * 2, 0, capAngle);
    cap.rotateX(Math.PI / 2);
    const pos = cap.attributes.position;
    const uv = cap.attributes.uv;
    const rc = rIris * Math.sin(capAngle);
    for (let k = 0; k < pos.count; k++) uv.setXY(k, 0.5 + pos.getX(k) / (2 * rc), 0.5 + pos.getY(k) / (2 * rc));
    cap.rotateX(0.05);
    cap.translate(...c);
    iris.push(cap);

    // Lid edges sit higher at the centre than at the corners, which gives the almond shape;
    // stretching the lids sideways keeps their outline from reading as a round disc.
    const upperTheta = 1.5;
    const tilt = female ? -0.4 : -0.33;
    const wide = [female ? 1.2 : 1.16, 0.97, 1];
    const upper = new THREE.SphereGeometry(R * 1.07, 32, 12, Math.PI * 0.02, Math.PI * 0.96, 0, upperTheta);
    upper.rotateX(tilt);
    upper.scale(...wide);
    upper.translate(...c);
    lids.push(upper);
    const lower = new THREE.SphereGeometry(R * 1.05, 32, 8, Math.PI * 0.04, Math.PI * 0.92, Math.PI - 1.52, 1.52);
    lower.rotateX(0.47);
    lower.scale(...wide);
    lower.translate(...c);
    lids.push(lower);

    const edge = [];
    const m = new THREE.Matrix4().makeRotationX(tilt).premultiply(new THREE.Matrix4().makeScale(...wide));
    for (let k = 0; k <= 10; k++) {
      const phi = Math.PI * lerp(0.1, 0.9, k / 10);
      const v = new THREE.Vector3(-Math.cos(phi) * Math.sin(upperTheta), Math.cos(upperTheta), Math.sin(phi) * Math.sin(upperTheta)).multiplyScalar(R * 1.075);
      v.applyMatrix4(m);
      edge.push([v.x + c[0], v.y + c[1], v.z + c[2]]);
    }
    const w = (female ? 0.0013 : 0.0008) * s;
    lashes.push(tubeGeometry(edge, (t) => w * (0.5 + 0.8 * Math.sin(Math.PI * t)), { radial: 6, squash: 0.6 }));
  }
  return { sclera: mergeAll(sclera), iris: mergeAll(iris), lids: mergeAll(lids), lashes: mergeAll(lashes) };
}

export function buildBrows(body) {
  const head = body.head;
  const s = head.s;
  const female = body.female;
  const [cx, cy, cz] = head.center;
  const geos = [];
  for (const sg of [1, -1]) {
    geos.push(gridGeometry(6, 18, (i, j) => {
      const f = j / 18;
      const v = (i / 6) * 2 - 1;
      const x = sg * lerp(0.011, 0.054, f) * s;
      const arch = (female ? 0.009 : 0.0055) * Math.sin(Math.PI * f ** (female ? 0.75 : 0.9));
      const yc = head.browY + (arch - 0.005 * f) * s;
      const half = (female ? 0.0024 : 0.0037) * s * (1.05 - 0.55 * f ** 1.4) * (f < 0.1 ? 0.55 + 4.5 * f : 1);
      const y = yc + v * half;
      return [x + cx, y + cy, head.frontZ(x, y) + (0.0006 + 0.0011 * (1 - v * v)) * s + cz];
    }, { inside: head.center }));
  }
  return mergeAll(geos);
}

/** Iris texture: radial fibres, dark limbal ring and pupil. */
export function irisTexture(hex = "#4a2e1e") {
  const n = 128;
  const c = document.createElement("canvas");
  c.width = c.height = n;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(n / 2, n / 2, n * 0.12, n / 2, n / 2, n / 2);
  const base = new THREE.Color(hex);
  const lighter = base.clone().lerp(new THREE.Color("#d9b78a"), 0.35);
  g.addColorStop(0, `#${lighter.getHexString()}`);
  g.addColorStop(0.75, hex);
  g.addColorStop(0.93, "#140c08");
  g.addColorStop(1, "#140c08");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, n, n);
  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  for (let k = 0; k < 60; k++) {
    const a = (k / 60) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(n / 2 + Math.cos(a) * n * 0.14, n / 2 + Math.sin(a) * n * 0.14);
    ctx.lineTo(n / 2 + Math.cos(a) * n * 0.42, n / 2 + Math.sin(a) * n * 0.42);
    ctx.stroke();
  }
  ctx.fillStyle = "#050404";
  ctx.beginPath();
  ctx.arc(n / 2, n / 2, n * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.beginPath();
  ctx.arc(n * 0.6, n * 0.38, n * 0.06, 0, Math.PI * 2);
  ctx.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
