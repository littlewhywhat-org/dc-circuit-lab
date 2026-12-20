import * as THREE from 'three';

/**
 * Shared benchtop coordinates so Power Supply, Glass Conduits, Charge Spheres,
 * Analog Gauges, and Load Station lock together with zero gaps.
 */
export const BENCH_LAYOUT = {
  tubeY: 0.68,
  psuRightX: -2.05,
  loadCenterX: 3.15,
  highZ: -1.55,
  returnZ: 1.55,
  postZ: 1.0, // +/- 1.0 for binding posts and load terminals
  cornerRadius: 0.42,
} as const;

export type LoopZone = 'high' | 'load' | 'return' | 'psu';

export interface LoopSampleInfo {
  zone: LoopZone;
  /** 0..1 progress within the current zone */
  localT: number;
  /** 1 on high-potential rail, linearly dropping 1 -> 0 across the load, 0 on return rail */
  potentialFraction: number;
}

/**
 * Helper to create a smooth rounded-corner CurvePath from a sequence of 3D waypoints.
 * Every interior corner gets a true quadratic Bezier fillet of radius `r`, giving crisp
 * machined laboratory tubing instead of wobbly splines.
 */
function buildFilletedPath(points: THREE.Vector3[], radius: number): THREE.CurvePath<THREE.Vector3> {
  const path = new THREE.CurvePath<THREE.Vector3>();
  if (points.length < 2) return path;

  let cursor = points[0].clone();

  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const next = points[i + 1];

    const vIn = new THREE.Vector3().subVectors(curr, prev);
    const vOut = new THREE.Vector3().subVectors(next, curr);
    const lenIn = vIn.length();
    const lenOut = vOut.length();
    const r = Math.min(radius, lenIn * 0.45, lenOut * 0.45);

    const pStartCorner = curr.clone().addScaledVector(vIn.normalize(), -r);
    const pEndCorner = curr.clone().addScaledVector(vOut.normalize(), r);

    if (cursor.distanceToSquared(pStartCorner) > 1e-6) {
      path.add(new THREE.LineCurve3(cursor.clone(), pStartCorner));
    }
    path.add(new THREE.QuadraticBezierCurve3(pStartCorner, curr.clone(), pEndCorner));
    cursor = pEndCorner;
  }

  const last = points[points.length - 1];
  if (cursor.distanceToSquared(last) > 1e-6) {
    path.add(new THREE.LineCurve3(cursor.clone(), last.clone()));
  }

  return path;
}

export interface ConduitGeometryData {
  highRailCurve: THREE.CurvePath<THREE.Vector3>;
  loadSegmentCurve: THREE.CurvePath<THREE.Vector3>;
  returnRailCurve: THREE.CurvePath<THREE.Vector3>;
  psuReturnCurve: THREE.CurvePath<THREE.Vector3>;
  fullLoopCurve: THREE.CurvePath<THREE.Vector3>;
  totalLength: number;
  zoneBounds: {
    highEnd: number;
    loadEnd: number;
    returnEnd: number;
  };
  classifyU: (u: number) => LoopSampleInfo;
}

let cachedConduits: ConduitGeometryData | null = null;

export function getConduitPaths(): ConduitGeometryData {
  if (cachedConduits) return cachedConduits;

  const { tubeY: y, psuRightX, loadCenterX, highZ, returnZ, postZ, cornerRadius } = BENCH_LAYOUT;

  // 1. High-potential supply rail: PSU (+) post -> back glass tube -> Load (+) terminal
  const highWaypoints = [
    new THREE.Vector3(psuRightX, y, -postZ),
    new THREE.Vector3(psuRightX + 0.45, y, -postZ),
    new THREE.Vector3(psuRightX + 0.45, y, highZ),
    new THREE.Vector3(loadCenterX, y, highZ),
    new THREE.Vector3(loadCenterX, y, -postZ),
  ];

  // 2. Load segment: Load (+) terminal straight through load station center -> Load (-) terminal
  const loadWaypoints = [
    new THREE.Vector3(loadCenterX, y, -postZ),
    new THREE.Vector3(loadCenterX, y, postZ),
  ];

  // 3. Return rail: Load (-) terminal -> front glass tube -> PSU (-) post
  const returnWaypoints = [
    new THREE.Vector3(loadCenterX, y, postZ),
    new THREE.Vector3(loadCenterX, y, returnZ),
    new THREE.Vector3(psuRightX + 0.45, y, returnZ),
    new THREE.Vector3(psuRightX + 0.45, y, postZ),
    new THREE.Vector3(psuRightX, y, postZ),
  ];

  // 4. Internal PSU return path (concealed inside PSU chassis to conserve closed-loop charges)
  const psuWaypoints = [
    new THREE.Vector3(psuRightX, y, postZ),
    new THREE.Vector3(psuRightX - 0.55, y, postZ),
    new THREE.Vector3(psuRightX - 0.55, y, -postZ),
    new THREE.Vector3(psuRightX, y, -postZ),
  ];

  const highRailCurve = buildFilletedPath(highWaypoints, cornerRadius);
  const loadSegmentCurve = buildFilletedPath(loadWaypoints, 0.05);
  const returnRailCurve = buildFilletedPath(returnWaypoints, cornerRadius);
  const psuReturnCurve = buildFilletedPath(psuWaypoints, 0.28);

  const fullLoopCurve = new THREE.CurvePath<THREE.Vector3>();
  for (const c of highRailCurve.curves) fullLoopCurve.add(c);
  for (const c of loadSegmentCurve.curves) fullLoopCurve.add(c);
  for (const c of returnRailCurve.curves) fullLoopCurve.add(c);
  for (const c of psuReturnCurve.curves) fullLoopCurve.add(c);

  const lHigh = highRailCurve.getLength();
  const lLoad = loadSegmentCurve.getLength();
  const lReturn = returnRailCurve.getLength();
  const lPsu = psuReturnCurve.getLength();
  const totalLength = lHigh + lLoad + lReturn + lPsu;

  const highEnd = lHigh / totalLength;
  const loadEnd = (lHigh + lLoad) / totalLength;
  const returnEnd = (lHigh + lLoad + lReturn) / totalLength;

  const classifyU = (rawU: number): LoopSampleInfo => {
    const u = ((rawU % 1) + 1) % 1;
    if (u < highEnd) {
      return { zone: 'high', localT: u / highEnd, potentialFraction: 1 };
    }
    if (u < loadEnd) {
      const localT = (u - highEnd) / (loadEnd - highEnd);
      return { zone: 'load', localT, potentialFraction: 1 - localT };
    }
    if (u < returnEnd) {
      const localT = (u - loadEnd) / (returnEnd - loadEnd);
      return { zone: 'return', localT, potentialFraction: 0 };
    }
    const localT = (u - returnEnd) / (1 - returnEnd);
    return { zone: 'psu', localT, potentialFraction: localT };
  };

  cachedConduits = {
    highRailCurve,
    loadSegmentCurve,
    returnRailCurve,
    psuReturnCurve,
    fullLoopCurve,
    totalLength,
    zoneBounds: { highEnd, loadEnd, returnEnd },
    classifyU,
  };

  return cachedConduits;
}
