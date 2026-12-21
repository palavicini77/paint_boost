import * as THREE from 'three';

function makeRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Acantilado orgánico esculpido: mantiene la cara superior plana para apoyar
 * arquitectura con limpieza y sin Z-fighting, mientras desplaza los costados
 * con estratos rocosos deterministas.
 */
export function createSculptedCliffGeometry(
  width: number,
  height: number,
  depth: number,
  seed: number,
): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(width, height, depth, 14, 7, 14);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const halfW = width / 2;
  const halfH = height / 2;
  const halfD = depth / 2;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    const onTop = y > halfH - 0.01;
    const onBottom = y < -halfH + 0.01;
    if (onTop) {
      // Leve redondeo en borde superior, centro perfectamente plano.
      continue;
    }

    const yn = (y + halfH) / Math.max(0.01, height); // 0 abajo, 1 arriba
    const sx = Math.abs(x) / Math.max(0.01, halfW);
    const sz = Math.abs(z) / Math.max(0.01, halfD);
    const edgeFactor = Math.max(sx, sz);

    if (edgeFactor > 0.72) {
      const n1 = Math.sin(x * 1.45 + seed * 3.1 + y * 2.4) * Math.cos(z * 1.35 - seed * 1.7);
      const n2 = Math.sin(z * 2.7 + y * 4.8 + seed) * 0.5;
      const strata = Math.sin(yn * Math.PI * 3.5 + seed * 0.8) * 0.06;
      const flare = (1 - yn) * 0.18;
      const push = (n1 * 0.12 + n2 * 0.07 + strata + flare) * (onBottom ? 1.1 : 1.0);

      let nx = x;
      let nz = z;
      if (sx > 0.72) nx += Math.sign(x) * push;
      if (sz > 0.72) nz += Math.sign(z) * push;
      pos.setXYZ(i, nx, y, nz);
    }
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Casco curvo mediterráneo (proa afilada, arrufo elegante y espejo de popa limpio)
 * construido por secciones transversales.
 */
export function createCurvedBoatHullGeometry(
  length = 1.65,
  beam = 0.64,
  depth = 0.34,
): THREE.BufferGeometry {
  const segsZ = 14;
  const segsU = 10;
  const vertices: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iz = 0; iz <= segsZ; iz++) {
    const tz = iz / segsZ; // 0 popa -> 1 proa
    const z = (tz - 0.5) * length;
    // Anchura: popa redondeada, centro ancho, proa afilada
    const widthProfile =
      tz < 0.5
        ? 0.58 + 0.42 * Math.sin((tz / 0.5) * (Math.PI / 2))
        : Math.cos(((tz - 0.5) / 0.5) * (Math.PI / 2)) ** 0.78;
    const halfW = Math.max(0.015, (beam * 0.5) * widthProfile);
    // Arrufo: borda ligeramente más alta en proa y popa
    const sheer = Math.pow((tz - 0.48) * 2, 2) * depth * 0.32;
    const keelLift = tz > 0.7 ? Math.pow((tz - 0.7) / 0.3, 1.8) * depth * 0.45 : 0;

    for (let iu = 0; iu <= segsU; iu++) {
      const tu = iu / segsU; // 0 babor arriba -> 0.5 quilla -> 1 estribor arriba
      const angle = (tu - 0.5) * Math.PI; // -pi/2 .. pi/2
      const x = Math.sin(angle) * halfW;
      const y = (1 - Math.cos(angle)) * (depth - keelLift + sheer) + keelLift;
      vertices.push(x, y, z);
      uvs.push(tu, tz);
    }
  }

  const row = segsU + 1;
  for (let iz = 0; iz < segsZ; iz++) {
    for (let iu = 0; iu < segsU; iu++) {
      const a = iz * row + iu;
      const b = (iz + 1) * row + iu;
      const c = (iz + 1) * row + iu + 1;
      const d = iz * row + iu + 1;
      indices.push(a, d, b, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Maceta mediterránea torneada con base, panza y labio grueso superior.
 */
export function createLathePotGeometry(radius = 0.22, height = 0.34): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(radius * 0.58, 0.0),
    new THREE.Vector2(radius * 0.64, height * 0.14),
    new THREE.Vector2(radius * 0.86, height * 0.66),
    new THREE.Vector2(radius * 0.92, height * 0.82),
    new THREE.Vector2(radius * 1.06, height * 0.84),
    new THREE.Vector2(radius * 1.06, height * 0.98),
    new THREE.Vector2(radius * 0.96, height),
    new THREE.Vector2(radius * 0.78, height * 0.96),
    new THREE.Vector2(radius * 0.74, height * 0.76),
    new THREE.Vector2(0.0, height * 0.76),
  ];
  const geo = new THREE.LatheGeometry(pts, 18);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Ánfora griega torneada con pie, vientre redondeado, cuello fino y boca.
 */
export function createLatheAmphoraGeometry(scale = 1): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.08 * scale, 0.0),
    new THREE.Vector2(0.07 * scale, 0.07 * scale),
    new THREE.Vector2(0.16 * scale, 0.22 * scale),
    new THREE.Vector2(0.175 * scale, 0.36 * scale),
    new THREE.Vector2(0.11 * scale, 0.5 * scale),
    new THREE.Vector2(0.068 * scale, 0.56 * scale),
    new THREE.Vector2(0.072 * scale, 0.67 * scale),
    new THREE.Vector2(0.1 * scale, 0.72 * scale),
    new THREE.Vector2(0.065 * scale, 0.72 * scale),
  ];
  const geo = new THREE.LatheGeometry(pts, 16);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Cúpula cicládica torneada suave con perfil peraltado.
 */
export function createLatheDomeGeometry(
  radius = 0.86,
  height = 0.88,
  segments = 32,
): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0 base -> 1 ápice
    const angle = t * (Math.PI / 2);
    const r = Math.cos(angle) * radius * (1 + 0.03 * Math.sin(t * Math.PI));
    const y = Math.sin(angle) * height;
    pts.push(new THREE.Vector2(Math.max(0.002, r), y));
  }
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Vela triangular suavemente inflada por la brisa marina.
 */
export function createBillowedSailGeometry(
  width: number,
  height: number,
  billow = 0.14,
): THREE.BufferGeometry {
  const segsU = 8;
  const segsV = 10;
  const verts: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segsV; iv++) {
    const v = iv / segsV;
    const rowWidth = Math.max(0.01, width * (1 - v * 0.94));
    for (let iu = 0; iu <= segsU; iu++) {
      const u = iu / segsU;
      const z = u * rowWidth;
      const y = v * height + (1 - u) * 0.04;
      const belly = Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * billow;
      verts.push(belly, y, z);
      uvs.push(u, v);
    }
  }
  const row = segsU + 1;
  for (let iv = 0; iv < segsV; iv++) {
    for (let iu = 0; iu < segsU; iu++) {
      const a = iv * row + iu;
      const b = (iv + 1) * row + iu;
      const c = (iv + 1) * row + iu + 1;
      const d = iv * row + iu + 1;
      indices.push(a, d, b, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Copa frondosa compuesta por múltiples racimos orgánicos variados.
 */
export function createClusteredCanopy(options: {
  readonly count: number;
  readonly spreadX: number;
  readonly spreadY: number;
  readonly spreadZ: number;
  readonly minR: number;
  readonly maxR: number;
  readonly materials: ReadonlyArray<THREE.Material>;
  readonly seed: number;
  readonly trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
}): THREE.Group {
  const rand = makeRand(options.seed);
  const group = new THREE.Group();
  const baseGeo = options.trackGeo(new THREE.IcosahedronGeometry(1, 1));
  for (let i = 0; i < options.count; i++) {
    const mat = options.materials[i % options.materials.length]!;
    const mesh = new THREE.Mesh(baseGeo, mat);
    const r = options.minR + rand() * (options.maxR - options.minR);
    mesh.scale.set(
      r * (0.9 + rand() * 0.3),
      r * (0.72 + rand() * 0.35),
      r * (0.9 + rand() * 0.3),
    );
    mesh.position.set(
      (rand() - 0.5) * 2 * options.spreadX,
      (rand() - 0.5) * 2 * options.spreadY,
      (rand() - 0.5) * 2 * options.spreadZ,
    );
    mesh.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

/**
 * Toldo mediterráneo inclinado con franjas y faldón decorativo.
 */
export function createStripedAwningGroup(
  width: number,
  depth: number,
  awningMat: THREE.Material,
  frameMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
): THREE.Group {
  const group = new THREE.Group();
  const canopy = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(width, 0.045, depth)), awningMat);
  canopy.rotation.x = 0.34;
  canopy.position.set(0, 0, depth * 0.44);
  group.add(canopy);

  const valance = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(width, 0.14, 0.035)), awningMat);
  valance.position.set(0, -depth * 0.18 - 0.06, depth * 0.87);
  group.add(valance);

  // Soportes laterales finos
  const strutGeo = trackGeo(new THREE.CylinderGeometry(0.018, 0.018, depth * 0.72, 6));
  for (const sx of [-width * 0.46, width * 0.46]) {
    const strut = new THREE.Mesh(strutGeo, frameMat);
    strut.rotation.x = Math.PI / 2 - 0.1;
    strut.position.set(sx, -depth * 0.22, depth * 0.36);
    group.add(strut);
  }
  return group;
}
