import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import { DIORAMA_ATMOSPHERES, createCraftMaterials } from '../materials';
import {
  createBillowedSailGeometry,
  createClusteredCanopy,
  createCurvedBoatHullGeometry,
  createLatheAmphoraGeometry,
  createLatheDomeGeometry,
  createLathePotGeometry,
  createSculptedCliffGeometry,
  createStripedAwningGroup,
} from '../meshUtils';
import type {
  AssemblyPieceDef,
  AssemblyStageMeta,
  BuiltAssemblyDiorama,
  DioramaAtmospherePreset,
  DioramaAwakeKey,
} from '../types';

export const TERRAZA_STAGES: ReadonlyArray<AssemblyStageMeta> = [
  {
    id: 1,
    title: 'La Isla y el Puerto',
    subtitle: 'Coloca el mar Egeo vivo, los acantilados esculpidos y el muelle.',
    awakeKey: 'sea',
    awakeToast: 'Etapa 1 lista · El mar Egeo abraza la isla',
  },
  {
    id: 2,
    title: 'La Terraza y el Gran Arco',
    subtitle: 'Levanta el arco moldurado, la escalera, la fuente y el rincón de café.',
    awakeKey: 'terrace',
    awakeToast: 'Etapa 2 lista · La terraza sobre el Egeo toma forma',
  },
  {
    id: 3,
    title: 'El Pueblo y la Capilla',
    subtitle: 'Ensambla la capilla de cúpulas torneadas y las casas con toldos.',
    awakeKey: 'village',
    awakeToast: 'Etapa 3 lista · Las aves sobrevuelan la capilla',
  },
  {
    id: 4,
    title: 'El Molino y Carpintería',
    subtitle: 'Corona el molino con aspas de entramado y añade puertas y ventanas.',
    awakeKey: 'windmill',
    awakeToast: 'Etapa 4 lista · La brisa hace girar el molino',
  },
  {
    id: 5,
    title: 'Vida Mediterránea',
    subtitle: 'Añade olivo ramificado, buganvillas, veleros curvos y faroles forjados.',
    awakeKey: 'life',
    awakeToast: '¡Maqueta completada! Disfruta tu Terraza sobre el Egeo',
  },
];

function createArchGeo(
  outerWidth: number,
  totalHeight: number,
  archRadius: number,
  depth: number,
): THREE.ExtrudeGeometry {
  const halfW = outerWidth / 2;
  const springY = totalHeight - archRadius - 0.36;
  const shape = new THREE.Shape();
  shape.moveTo(-halfW, 0);
  shape.lineTo(halfW, 0);
  shape.lineTo(halfW, totalHeight);
  shape.lineTo(-halfW, totalHeight);
  shape.closePath();

  const hole = new THREE.Path();
  hole.moveTo(-archRadius, 0);
  hole.lineTo(-archRadius, springY);
  hole.absarc(0, springY, archRadius, Math.PI, 0, true);
  hole.lineTo(archRadius, 0);
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 3,
    curveSegments: 28,
  });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  return geo;
}

function createBellGableGeo(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.48, 0);
  shape.lineTo(0.48, 0);
  shape.lineTo(0.48, 0.22);
  shape.lineTo(0.42, 0.26);
  shape.lineTo(0.42, 0.78);
  shape.absarc(0, 0.78, 0.42, 0, Math.PI, false);
  shape.lineTo(-0.42, 0.26);
  shape.lineTo(-0.48, 0.22);
  shape.closePath();

  const hole = new THREE.Path();
  hole.moveTo(-0.18, 0.14);
  hole.lineTo(-0.18, 0.56);
  hole.absarc(0, 0.56, 0.18, Math.PI, 0, true);
  hole.lineTo(0.18, 0.14);
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.015,
    bevelSegments: 2,
    curveSegments: 22,
  });
  geo.translate(0, 0, -0.11);
  geo.computeVertexNormals();
  return geo;
}

function shadowAll(group: THREE.Group, cast = true, receive = true): THREE.Group {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = cast;
      obj.receiveShadow = receive;
    }
  });
  return group;
}

/**
 * Kit constructivo de alto detalle "Terraza sobre el Egeo" (Opción A + C):
 * mismos 5 capítulos y 49 `pieceId` compatibles con `v2`, pero con escultura
 * orgánica, biseles, geometría torneada, PBR 512px, agua viva y micro-detalles.
 */
export function buildTerrazaEgeoAssembly(): BuiltAssemblyDiorama {
  const root = new THREE.Group();
  root.name = 'terraza-egeo-assembly';

  const mats = createCraftMaterials();
  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedExtraMats: THREE.Material[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedExtraMats.push(m);
    return m;
  };

  // =========================================================================
  // PEDESTAL DE COLECCIÓN (nogal biselado + marco travertino + placa de latón)
  // =========================================================================
  const pedestal = new THREE.Group();
  const pedCore = new THREE.Mesh(
    track(new RoundedBoxGeometry(12.25, 0.48, 12.25, 3, 0.06)),
    mats.pedestal,
  );
  pedCore.position.set(0, -0.24, 0);
  pedCore.receiveShadow = true;
  pedCore.castShadow = true;

  const pedSkirt = new THREE.Mesh(
    track(new RoundedBoxGeometry(12.68, 0.18, 12.68, 3, 0.045)),
    mats.walnut,
  );
  pedSkirt.position.set(0, -0.52, 0);
  pedSkirt.receiveShadow = true;
  pedSkirt.castShadow = true;

  // Moldura interior de travertino y lecho marino base
  const pedRim = new THREE.Mesh(
    track(new RoundedBoxGeometry(11.68, 0.09, 11.68, 2, 0.025)),
    mats.plasterTrim,
  );
  pedRim.position.set(0, -0.015, 0);
  pedRim.receiveShadow = true;

  const pedBed = new THREE.Mesh(track(new THREE.BoxGeometry(11.44, 0.06, 11.44)), mats.stoneDark);
  pedBed.position.set(0, 0.015, 0);
  pedBed.receiveShadow = true;

  // Placa frontal de latón dorado
  const plaque = new THREE.Mesh(
    track(new RoundedBoxGeometry(1.75, 0.22, 0.06, 2, 0.015)),
    mats.gold,
  );
  plaque.position.set(0, -0.24, 6.13);

  // Pequeña guía circular sutil en el lecho marino
  const inlayMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#9B8F7C', roughness: 0.96, metalness: 0 }),
  );
  const inlay = new THREE.Mesh(track(new THREE.RingGeometry(4.45, 4.58, 64)), inlayMat);
  inlay.rotation.x = -Math.PI / 2;
  inlay.position.set(0, 0.048, 0);
  inlay.receiveShadow = true;

  pedestal.add(pedCore, pedSkirt, pedRim, pedBed, plaque, inlay);
  root.add(pedestal);

  // =========================================================================
  // HELPERS DE PIEZAS COMPUESTAS DE ALTO DETALLE
  // =========================================================================
  const buildDoor = (): THREE.Group => {
    const g = new THREE.Group();
    const outerFrame = new THREE.Mesh(
      track(new RoundedBoxGeometry(0.64, 0.96, 0.12, 2, 0.02)),
      mats.plasterTrim,
    );
    outerFrame.position.set(0, 0.48, 0);

    // Dintel moldurado superior
    const lintel = new THREE.Mesh(
      track(new RoundedBoxGeometry(0.74, 0.09, 0.18, 2, 0.018)),
      mats.plasterTrim,
    );
    lintel.position.set(0, 0.98, 0.03);

    // Hoja turquesa con 2 tableros en relieve
    const leaf = new THREE.Mesh(
      track(new RoundedBoxGeometry(0.46, 0.84, 0.11, 2, 0.015)),
      mats.turquoise,
    );
    leaf.position.set(0, 0.44, 0.02);

    const panelTop = new THREE.Mesh(
      track(new RoundedBoxGeometry(0.32, 0.28, 0.04, 2, 0.01)),
      mats.turquoise,
    );
    panelTop.position.set(0, 0.62, 0.075);
    const panelBot = new THREE.Mesh(
      track(new RoundedBoxGeometry(0.32, 0.28, 0.04, 2, 0.01)),
      mats.turquoise,
    );
    panelBot.position.set(0, 0.26, 0.075);

    // Bisagras de hierro y pomo dorado
    for (const hy of [0.24, 0.68]) {
      const hinge = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.032, 0.03)), mats.ironDark);
      hinge.position.set(-0.18, hy, 0.085);
      g.add(hinge);
    }
    const knob = new THREE.Mesh(track(new THREE.SphereGeometry(0.038, 12, 10)), mats.gold);
    knob.position.set(0.15, 0.42, 0.095);

    // Peldaño de piedra biselado
    const step = new THREE.Mesh(
      track(new RoundedBoxGeometry(0.74, 0.085, 0.26, 2, 0.02)),
      mats.stone,
    );
    step.position.set(0, 0.042, 0.09);

    g.add(outerFrame, lintel, leaf, panelTop, panelBot, knob, step);
    return shadowAll(g);
  };

  const buildWindow = (): THREE.Group => {
    const g = new THREE.Group();
    const frame = new THREE.Mesh(
      track(new RoundedBoxGeometry(0.46, 0.52, 0.1, 2, 0.018)),
      mats.plasterTrim,
    );
    const glass = new THREE.Mesh(track(new THREE.BoxGeometry(0.34, 0.38, 0.11)), mats.lanternGlow);
    glass.position.z = 0.008;

    // Cuarterones de madera (cruz)
    const mullionV = new THREE.Mesh(track(new THREE.BoxGeometry(0.032, 0.4, 0.03)), mats.plasterTrim);
    mullionV.position.z = 0.068;
    const mullionH = new THREE.Mesh(track(new THREE.BoxGeometry(0.36, 0.032, 0.03)), mats.plasterTrim);
    mullionH.position.z = 0.068;

    // Contraventanas turquesa con lamas en relieve
    for (const sx of [-0.29, 0.29]) {
      const shut = new THREE.Mesh(
        track(new RoundedBoxGeometry(0.13, 0.46, 0.055, 1, 0.01)),
        mats.turquoise,
      );
      shut.position.set(sx, 0, 0.045);
      g.add(shut);
      for (const ly of [-0.14, -0.04, 0.06, 0.16]) {
        const louver = new THREE.Mesh(track(new THREE.BoxGeometry(0.095, 0.022, 0.02)), mats.plasterTrim);
        louver.position.set(sx, ly, 0.075);
        g.add(louver);
      }
    }

    // Alféizar de piedra + jardinera de terracota con flores
    const sill = new THREE.Mesh(
      track(new RoundedBoxGeometry(0.58, 0.07, 0.2, 2, 0.015)),
      mats.stone,
    );
    sill.position.set(0, -0.26, 0.06);

    const flowerBox = new THREE.Mesh(
      track(new RoundedBoxGeometry(0.38, 0.1, 0.13, 2, 0.016)),
      mats.terracotta,
    );
    flowerBox.position.set(0, -0.19, 0.1);
    const leaves = createClusteredCanopy({
      count: 6,
      spreadX: 0.14,
      spreadY: 0.03,
      spreadZ: 0.03,
      minR: 0.045,
      maxR: 0.065,
      materials: [mats.olive, mats.bougainvillea, mats.bougainvilleaLight],
      seed: 912,
      trackGeo: track,
    });
    leaves.position.set(0, -0.11, 0.1);

    g.add(frame, glass, mullionV, mullionH, sill, flowerBox, leaves);
    return shadowAll(g);
  };

  const buildCypress = (): THREE.Group => {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(track(new THREE.CylinderGeometry(0.075, 0.115, 0.52, 10)), mats.wood);
    trunk.position.y = 0.26;
    g.add(trunk);

    const tiers: ReadonlyArray<[number, number, number, THREE.Material]> = [
      [0.4, 0.72, 0.74, mats.cypress],
      [0.36, 0.78, 1.12, mats.olive],
      [0.3, 0.76, 1.48, mats.cypress],
      [0.22, 0.68, 1.82, mats.olive],
      [0.14, 0.56, 2.12, mats.cypress],
    ];
    for (let i = 0; i < tiers.length; i++) {
      const [r, h, y, m] = tiers[i]!;
      const cone = new THREE.Mesh(track(new THREE.ConeGeometry(r, h, 9)), m);
      cone.position.y = y;
      cone.rotation.y = i * 0.55;
      g.add(cone);
    }
    return shadowAll(g);
  };

  const buildPlanter = (): THREE.Group => {
    const g = new THREE.Group();
    const pot = new THREE.Mesh(track(createLathePotGeometry(0.22, 0.34)), mats.terracotta);
    const soil = new THREE.Mesh(track(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 14)), mats.soil);
    soil.position.y = 0.27;
    const canopy = createClusteredCanopy({
      count: 10,
      spreadX: 0.14,
      spreadY: 0.1,
      spreadZ: 0.14,
      minR: 0.075,
      maxR: 0.12,
      materials: [mats.olive, mats.cypress, mats.olive, mats.bougainvilleaLight],
      seed: 445,
      trackGeo: track,
    });
    canopy.position.y = 0.44;
    g.add(pot, soil, canopy);
    return shadowAll(g);
  };

  const buildLantern = (): THREE.Group => {
    const g = new THREE.Group();
    const base = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.12, 0.1, 10)), mats.ironDark);
    base.position.y = 0.05;
    const collar = new THREE.Mesh(track(new THREE.TorusGeometry(0.072, 0.018, 6, 12)), mats.gold);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.11;
    const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.032, 0.044, 0.64, 10)), mats.ironDark);
    post.position.y = 0.41;

    // Soporte de jaula
    const pan = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.06, 0.05, 6)), mats.ironDark);
    pan.position.y = 0.72;
    const glass = new THREE.Mesh(track(new THREE.CylinderGeometry(0.088, 0.076, 0.22, 6)), mats.lanternGlow);
    glass.position.y = 0.85;

    // 4 barrotes de hierro forjado
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const bar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.01, 0.01, 0.24, 5)), mats.ironDark);
      bar.position.set(Math.cos(a) * 0.092, 0.85, Math.sin(a) * 0.092);
      g.add(bar);
    }

    const cap = new THREE.Mesh(track(new THREE.ConeGeometry(0.16, 0.13, 6)), mats.ironDark);
    cap.position.y = 1.02;
    const finial = new THREE.Mesh(track(new THREE.SphereGeometry(0.035, 10, 8)), mats.gold);
    finial.position.y = 1.1;

    g.add(base, collar, post, pan, glass, cap, finial);
    return shadowAll(g);
  };

  const buildBoat = (scale: number): THREE.Group => {
    const g = new THREE.Group();
    // Casco curvo mediterráneo real
    const hull = new THREE.Mesh(
      track(createCurvedBoatHullGeometry(1.75, 0.68, 0.34)),
      mats.wood,
    );
    hull.position.y = 0.0;

    // Borda superior / regala + cubierta interior
    const deck = new THREE.Mesh(track(new THREE.BoxGeometry(0.48, 0.04, 1.05)), mats.woodDark);
    deck.position.set(0, 0.28, -0.06);
    const bench1 = new THREE.Mesh(track(new THREE.BoxGeometry(0.5, 0.05, 0.14)), mats.wood);
    bench1.position.set(0, 0.32, -0.25);
    const bench2 = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.05, 0.14)), mats.wood);
    bench2.position.set(0, 0.32, 0.18);

    // Franja decorativa turquesa en ambos costados
    const stripe = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.67, 0.055, 0.92)),
      mats.turquoise,
    );
    stripe.position.set(0, 0.21, -0.02);

    // Mástil, botavara y obenques
    const mast = new THREE.Mesh(track(new THREE.CylinderGeometry(0.028, 0.038, 1.72, 10)), mats.woodDark);
    mast.position.set(0, 1.1, 0.06);
    const boom = new THREE.Mesh(track(new THREE.CylinderGeometry(0.02, 0.022, 0.85, 8)), mats.woodDark);
    boom.rotation.x = Math.PI / 2;
    boom.position.set(0.04, 0.44, -0.34);

    // Velas infladas por la brisa marina
    const mainSail = new THREE.Mesh(
      track(createBillowedSailGeometry(0.84, 1.48, 0.16)),
      mats.sailCloth,
    );
    mainSail.position.set(0.02, 0.46, 0.06);
    mainSail.rotation.y = Math.PI;
    const jibSail = new THREE.Mesh(
      track(createBillowedSailGeometry(0.56, 1.1, 0.12)),
      mats.sailCloth,
    );
    jibSail.position.set(0.02, 0.44, 0.16);

    // Banderín dorado en tope de mástil
    const pennant = new THREE.Mesh(track(new THREE.BoxGeometry(0.02, 0.08, 0.2)), mats.gold);
    pennant.position.set(0, 1.92, -0.08);

    g.add(hull, deck, bench1, bench2, stripe, mast, boom, mainSail, jibSail, pennant);
    g.scale.setScalar(scale);
    return shadowAll(g);
  };

  // =========================================================================
  // 5 ETAPAS · 49 PIEZAS COMPUESTAS DE ALTO DETALLE
  // =========================================================================
  const pieces: AssemblyPieceDef[] = [
    // -----------------------------------------------------------------------
    // ETAPA 1 — LA ISLA Y EL PUERTO (8 piezas)
    // -----------------------------------------------------------------------
    {
      id: 'sea-main',
      groupKey: 'sea-main',
      name: 'Bahía del Egeo',
      stage: 1,
      soundMaterial: 'water',
      targetPosition: [0, 0.13, 0],
      targetRotationY: 0,
      rotationSymmetric: true,
      idealViewDir: [0.55, 0.65, 0.7],
      focusDistance: 17.5,
      buildMesh: () => {
        const g = new THREE.Group();
        const water = new THREE.Mesh(track(new THREE.BoxGeometry(11.4, 0.24, 11.4)), mats.water);
        g.add(water);
        return shadowAll(g, false, true);
      },
    },
    {
      id: 'cliff-base',
      groupKey: 'cliff-base',
      name: 'Acantilado base',
      stage: 1,
      soundMaterial: 'stone',
      targetPosition: [0.1, 0.52, -1.55],
      targetRotationY: 0,
      rotationSymmetric: false,
      idealViewDir: [0.6, 0.52, 0.7],
      focusDistance: 13.5,
      buildMesh: () => {
        const g = new THREE.Group();
        const rock = new THREE.Mesh(track(createSculptedCliffGeometry(8.2, 0.68, 6.8, 1.2)), mats.stone);
        const cap = new THREE.Mesh(
          track(new RoundedBoxGeometry(8.16, 0.1, 6.76, 2, 0.03)),
          mats.plaster,
        );
        cap.position.y = 0.31;
        g.add(rock, cap);
        return shadowAll(g);
      },
    },
    {
      id: 'cliff-west',
      groupKey: 'cliff-west',
      name: 'Saliente oeste',
      stage: 1,
      soundMaterial: 'stone',
      targetPosition: [-2.35, 0.49, 1.55],
      targetRotationY: 0,
      rotationSymmetric: false,
      idealViewDir: [-0.72, 0.5, 0.65],
      focusDistance: 11.2,
      buildMesh: () => {
        const g = new THREE.Group();
        const rock = new THREE.Mesh(track(createSculptedCliffGeometry(3.4, 0.62, 2.6, 2.7)), mats.stone);
        const cap = new THREE.Mesh(
          track(new RoundedBoxGeometry(3.48, 0.09, 2.68, 2, 0.025)),
          mats.plaster,
        );
        cap.position.y = 0.3;
        g.add(rock, cap);
        return shadowAll(g);
      },
    },
    {
      id: 'harbor-quay',
      groupKey: 'harbor-quay',
      name: 'Andén del puerto',
      stage: 1,
      soundMaterial: 'stone',
      targetPosition: [0.55, 0.47, 2.25],
      targetRotationY: 0,
      rotationSymmetric: false,
      idealViewDir: [0.5, 0.55, 0.8],
      focusDistance: 10.2,
      buildMesh: () => {
        const g = new THREE.Group();
        const base = new THREE.Mesh(
          track(new RoundedBoxGeometry(2.6, 0.46, 1.65, 2, 0.04)),
          mats.stone,
        );
        const coping = new THREE.Mesh(
          track(new RoundedBoxGeometry(2.74, 0.09, 1.78, 2, 0.02)),
          mats.plasterTrim,
        );
        coping.position.y = 0.23;
        // Argollas de bronce de amarre
        for (const bx of [-0.8, 0.8]) {
          const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.06, 0.015, 6, 12)), mats.gold);
          ring.position.set(bx, 0.08, 0.84);
          g.add(ring);
        }
        g.add(base, coping);
        return shadowAll(g);
      },
    },
    {
      id: 'pier-deck',
      groupKey: 'pier-deck',
      name: 'Muelle de cedro',
      stage: 1,
      soundMaterial: 'wood',
      targetPosition: [0.85, 0.56, 3.85],
      targetRotationY: 0,
      rotationSymmetric: false,
      idealViewDir: [0.48, 0.52, 0.85],
      focusDistance: 9.2,
      buildMesh: () => {
        const g = new THREE.Group();
        // Traviesas inferiores
        for (const sx of [-0.42, 0.42]) {
          const beam = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.12, 1.98)), mats.woodDark);
          beam.position.set(sx, -0.02, 0);
          g.add(beam);
        }
        // Tablones individuales separados
        for (let i = 0; i < 8; i++) {
          const plank = new THREE.Mesh(
            track(new RoundedBoxGeometry(1.22, 0.065, 0.21, 1, 0.012)),
            i % 2 === 0 ? mats.wood : mats.woodDark,
          );
          plank.position.set(0, 0.065, -0.84 + i * 0.24);
          g.add(plank);
        }
        // Pilotes + bolardos con aro metálico
        for (const [bx, bz] of [
          [-0.48, 0.82],
          [0.48, 0.82],
          [-0.48, -0.1],
          [0.48, -0.1],
        ] as const) {
          const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.095, 0.92, 10)), mats.woodDark);
          post.position.set(bx, -0.05, bz);
          const cap = new THREE.Mesh(track(new THREE.TorusGeometry(0.082, 0.014, 6, 12)), mats.ironDark);
          cap.rotation.x = Math.PI / 2;
          cap.position.set(bx, 0.32, bz);
          g.add(post, cap);
        }
        // Cuerda enrollada decorativa
        const rope = new THREE.Mesh(track(new THREE.TorusGeometry(0.11, 0.032, 6, 14)), mats.sailCloth);
        rope.rotation.x = Math.PI / 2;
        rope.position.set(0.28, 0.12, 0.45);
        g.add(rope);
        return shadowAll(g);
      },
    },
    {
      id: 'cliff-mid',
      groupKey: 'cliff-mid',
      name: 'Zócalo del pueblo',
      stage: 1,
      soundMaterial: 'stone',
      targetPosition: [0.05, 1.4, -1.7],
      targetRotationY: 0,
      rotationSymmetric: false,
      idealViewDir: [0.75, 0.45, 0.5],
      focusDistance: 12.6,
      buildMesh: () => {
        const g = new THREE.Group();
        const rock = new THREE.Mesh(track(createSculptedCliffGeometry(7.2, 1.15, 5.2, 3.9)), mats.stone);
        const cap = new THREE.Mesh(
          track(new RoundedBoxGeometry(7.24, 0.1, 5.24, 2, 0.025)),
          mats.plasterTrim,
        );
        cap.position.y = 0.54;
        g.add(rock, cap);
        return shadowAll(g);
      },
    },
    {
      id: 'cliff-upper',
      groupKey: 'cliff-upper',
      name: 'Cumbre de la capilla',
      stage: 1,
      soundMaterial: 'stone',
      targetPosition: [-1.65, 2.52, -2.05],
      targetRotationY: 0,
      rotationSymmetric: false,
      idealViewDir: [-0.72, 0.48, 0.5],
      focusDistance: 10.8,
      buildMesh: () => {
        const g = new THREE.Group();
        const rock = new THREE.Mesh(track(createSculptedCliffGeometry(3.8, 1.15, 3.6, 5.3)), mats.stone);
        const cap = new THREE.Mesh(
          track(new RoundedBoxGeometry(3.88, 0.1, 3.68, 2, 0.025)),
          mats.plasterTrim,
        );
        cap.position.y = 0.55;
        g.add(rock, cap);
        return shadowAll(g);
      },
    },
    {
      id: 'rocks-group',
      groupKey: 'rocks-group',
      name: 'Escollos costeros',
      stage: 1,
      soundMaterial: 'stone',
      targetPosition: [4.0, 0.36, 1.0],
      targetRotationY: 0,
      rotationSymmetric: true,
      idealViewDir: [0.85, 0.45, 0.55],
      focusDistance: 8.8,
      buildMesh: () => {
        const g = new THREE.Group();
        const r1 = new THREE.Mesh(track(new THREE.DodecahedronGeometry(0.62, 1)), mats.stoneDark);
        r1.scale.set(1.15, 0.82, 0.96);
        r1.position.set(0, 0.1, 0);
        r1.rotation.set(0.2, 0.5, 0.1);
        const r2 = new THREE.Mesh(track(new THREE.DodecahedronGeometry(0.42, 1)), mats.stone);
        r2.scale.set(1.0, 0.72, 1.12);
        r2.position.set(0.52, -0.02, 0.62);
        const r3 = new THREE.Mesh(track(new THREE.DodecahedronGeometry(0.32, 1)), mats.stoneDark);
        r3.position.set(-0.56, -0.06, 0.44);
        g.add(r1, r2, r3);
        return shadowAll(g);
      },
    },

    // -----------------------------------------------------------------------
    // ETAPA 2 — LA TERRAZA Y EL GRAN ARCO (8 piezas)
    // -----------------------------------------------------------------------
    {
      id: 'terrace-floor',
      groupKey: 'terrace-floor',
      name: 'Piso de terracota',
      stage: 2,
      soundMaterial: 'stone',
      targetPosition: [-1.8, 0.9, 1.4],
      targetRotationY: 0,
      rotationSymmetric: false,
      idealViewDir: [-0.45, 0.72, 0.68],
      focusDistance: 9.5,
      buildMesh: () => {
        const g = new THREE.Group();
        const tiles = new THREE.Mesh(
          track(new RoundedBoxGeometry(3.22, 0.14, 2.38, 2, 0.02)),
          mats.terracottaTile,
        );
        g.add(tiles);
        return shadowAll(g);
      },
    },
    {
      id: 'terrace-walls',
      groupKey: 'terrace-walls',
      name: 'Muretes de la terraza',
      stage: 2,
      soundMaterial: 'plaster',
      targetPosition: [-1.8, 1.15, 1.42],
      targetRotationY: 0,
      rotationSymmetric: false,
      idealViewDir: [-0.5, 0.52, 0.78],
      focusDistance: 9.4,
      buildMesh: () => {
        const g = new THREE.Group();
        const front = new THREE.Mesh(
          track(new RoundedBoxGeometry(3.2, 0.44, 0.22, 2, 0.03)),
          mats.plaster,
        );
        front.position.set(0, 0, 1.06);
        const frontCap = new THREE.Mesh(
          track(new RoundedBoxGeometry(3.32, 0.09, 0.3, 2, 0.02)),
          mats.plasterTrim,
        );
        frontCap.position.set(0, 0.24, 1.06);
        const west = new THREE.Mesh(
          track(new RoundedBoxGeometry(0.22, 0.44, 2.15, 2, 0.03)),
          mats.plaster,
        );
        west.position.set(-1.49, 0, -0.02);
        const westCap = new THREE.Mesh(
          track(new RoundedBoxGeometry(0.3, 0.09, 2.24, 2, 0.02)),
          mats.plasterTrim,
        );
        westCap.position.set(-1.49, 0.24, -0.02);
        g.add(front, frontCap, west, westCap);
        return shadowAll(g);
      },
    },
    {
      id: 'grand-stairs',
      groupKey: 'grand-stairs',
      name: 'Gran escalera',
      stage: 2,
      soundMaterial: 'stone',
      targetPosition: [-0.25, 0.65, 1.55],
      targetRotationY: 0,
      rotationSymmetric: false,
      idealViewDir: [0.32, 0.52, 0.85],
      focusDistance: 8.6,
      buildMesh: () => {
        const g = new THREE.Group();
        for (let i = 0; i < 4; i++) {
          const step = new THREE.Mesh(
            track(new RoundedBoxGeometry(1.14, 0.19, 0.42, 2, 0.025)),
            i % 2 === 0 ? mats.stone : mats.plasterTrim,
          );
          step.position.set(0, (3 - i) * 0.18 - 0.26, i * 0.36 - 0.52);
          g.add(step);
        }
        const rail = new THREE.Mesh(
          track(new RoundedBoxGeometry(0.22, 0.62, 1.54, 2, 0.03)),
          mats.plaster,
        );
        rail.position.set(0.62, 0.06, 0.05);
        const railCap = new THREE.Mesh(
          track(new RoundedBoxGeometry(0.28, 0.08, 1.62, 2, 0.02)),
          mats.plasterTrim,
        );
        railCap.position.set(0.62, 0.39, 0.05);

        // Pequeño gato canela dormido al sol en el segundo escalón
        const catBody = new THREE.Mesh(track(new THREE.SphereGeometry(0.11, 10, 8)), mats.catFur);
        catBody.scale.set(1.25, 0.68, 0.88);
        catBody.position.set(-0.28, 0.24, -0.14);
        const catHead = new THREE.Mesh(track(new THREE.SphereGeometry(0.068, 10, 8)), mats.catFur);
        catHead.position.set(-0.15, 0.28, -0.11);
        const earGeo = track(new THREE.ConeGeometry(0.024, 0.055, 5));
        const e1 = new THREE.Mesh(earGeo, mats.catFur);
        e1.position.set(-0.16, 0.34, -0.14);
        const e2 = new THREE.Mesh(earGeo, mats.catFur);
        e2.position.set(-0.12, 0.34, -0.09);

        g.add(rail, railCap, catBody, catHead, e1, e2);
        return shadowAll(g);
      },
    },
    {
      id: 'hero-arch',
      groupKey: 'hero-arch',
      name: 'Gran arco blanco',
      stage: 2,
      soundMaterial: 'plaster',
      targetPosition: [-2.05, 0.96, 1.05],
      targetRotationY: 0,
      rotationSymmetric: false,
      idealViewDir: [-0.42, 0.38, 0.86],
      focusDistance: 9.0,
      anchorOffset: [0, 1.2, 0],
      buildMesh: () => {
        const g = new THREE.Group();
        const arch = new THREE.Mesh(track(createArchGeo(2.6, 2.36, 0.86, 0.44)), mats.plaster);
        // Doble cornisa moldurada superior
        const corniceLow = new THREE.Mesh(
          track(new RoundedBoxGeometry(2.74, 0.09, 0.56, 2, 0.02)),
          mats.plasterTrim,
        );
        corniceLow.position.y = 2.34;
        const corniceHigh = new THREE.Mesh(
          track(new RoundedBoxGeometry(2.86, 0.08, 0.64, 2, 0.02)),
          mats.plasterTrim,
        );
        corniceHigh.position.y = 2.43;
        // Impostas en arranque del arco
        for (const sx of [-1.06, 1.06]) {
          const imp = new THREE.Mesh(
            track(new RoundedBoxGeometry(0.56, 0.09, 0.58, 2, 0.02)),
            mats.plasterTrim,
          );
          imp.position.set(sx, 1.14, 0);
          g.add(imp);
        }
        // Clave ornamental central
        const keystone = new THREE.Mesh(
          track(new RoundedBoxGeometry(0.22, 0.32, 0.56, 2, 0.02)),
          mats.plasterTrim,
        );
        keystone.position.set(0, 2.08, 0);
        g.add(arch, corniceLow, corniceHigh, keystone);
        return shadowAll(g);
      },
    },
    {
      id: 'pergola-beams',
      groupKey: 'pergola-beams',
      name: 'Pérgola de cedro',
      stage: 2,
      soundMaterial: 'wood',
      targetPosition: [-2.02, 3.24, 0.55],
      targetRotationY: 0,
      rotationSymmetric: false,
      idealViewDir: [-0.45, 0.62, 0.78],
      focusDistance: 8.6,
      buildMesh: () => {
        const g = new THREE.Group();
        for (let i = 0; i < 6; i++) {
          const beam = new THREE.Mesh(
            track(new RoundedBoxGeometry(0.09, 0.12, 1.56, 2, 0.015)),
            mats.wood,
          );
          beam.position.set(-0.95 + i * 0.38, 0, 0);
          g.add(beam);
        }
        for (const cz of [-0.48, 0.42]) {
          const cross = new THREE.Mesh(
            track(new RoundedBoxGeometry(2.26, 0.09, 0.1, 2, 0.015)),
            mats.woodDark,
          );
          cross.position.set(0, 0.09, cz);
          g.add(cross);
        }
        return shadowAll(g);
      },
    },
    {
      id: 'terrace-fountain',
      groupKey: 'terrace-fountain',
      name: 'Fuente cerámica',
      stage: 2,
      soundMaterial: 'ceramic',
      targetPosition: [-1.1, 0.96, 1.65],
      targetRotationY: 0,
      rotationSymmetric: true,
      idealViewDir: [-0.25, 0.62, 0.8],
      focusDistance: 7.4,
      buildMesh: () => {
        const g = new THREE.Group();
        const plinth = new THREE.Mesh(track(new THREE.CylinderGeometry(0.48, 0.52, 0.07, 18)), mats.stone);
        plinth.position.y = 0.035;
        const basin = new THREE.Mesh(track(createLathePotGeometry(0.42, 0.34)), mats.terracotta);
        basin.position.y = 0.06;
        const water = new THREE.Mesh(track(new THREE.CylinderGeometry(0.36, 0.36, 0.06, 20)), mats.turquoise);
        water.position.y = 0.32;
        const pedestalCol = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.11, 0.3, 12)), mats.plasterTrim);
        pedestalCol.position.y = 0.42;
        const spout = new THREE.Mesh(track(new THREE.SphereGeometry(0.085, 12, 10)), mats.gold);
        spout.position.y = 0.58;
        g.add(plinth, basin, water, pedestalCol, spout);
        return shadowAll(g);
      },
    },
    {
      id: 'terrace-bench',
      groupKey: 'terrace-bench',
      name: 'Rincón de café',
      stage: 2,
      soundMaterial: 'wood',
      targetPosition: [-2.68, 0.96, 1.85],
      targetRotationY: 0,
      rotationSymmetric: false,
      idealViewDir: [-0.65, 0.56, 0.72],
      focusDistance: 7.2,
      buildMesh: () => {
        const g = new THREE.Group();
        // Banco con tablones y respaldo
        const seat = new THREE.Mesh(
          track(new RoundedBoxGeometry(0.92, 0.065, 0.34, 2, 0.014)),
          mats.wood,
        );
        seat.position.set(0, 0.22, 0);
        const back = new THREE.Mesh(
          track(new RoundedBoxGeometry(0.92, 0.22, 0.05, 2, 0.012)),
          mats.wood,
        );
        back.position.set(0, 0.42, 0.14);
        for (const lx of [-0.36, 0.36]) {
          const leg = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.24, 0.28)), mats.ironDark);
          leg.position.set(lx, 0.12, 0);
          const arm = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 0.22, 0.04)), mats.ironDark);
          arm.position.set(lx, 0.34, 0.14);
          g.add(leg, arm);
        }
        // Mesita redonda de café + jarra azul + ánfora apoyada
        const tablePed = new THREE.Mesh(track(new THREE.CylinderGeometry(0.035, 0.09, 0.32, 8)), mats.ironDark);
        tablePed.position.set(0.68, 0.16, -0.32);
        const tableTop = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.23, 0.04, 16)), mats.plasterTrim);
        tableTop.position.set(0.68, 0.33, -0.32);
        const pitcher = new THREE.Mesh(track(createLatheAmphoraGeometry(0.26)), mats.cobalt);
        pitcher.position.set(0.64, 0.35, -0.32);
        const amphora = new THREE.Mesh(track(createLatheAmphoraGeometry(0.62)), mats.terracotta);
        amphora.position.set(-0.56, 0.0, -0.22);
        g.add(seat, back, tablePed, tableTop, pitcher, amphora);
        return shadowAll(g);
      },
    },
    {
      id: 'mid-patio',
      groupKey: 'mid-patio',
      name: 'Patio superior',
      stage: 2,
      soundMaterial: 'stone',
      targetPosition: [0.95, 2.02, -0.35],
      targetRotationY: 0,
      rotationSymmetric: false,
      idealViewDir: [0.55, 0.65, 0.65],
      focusDistance: 10.4,
      buildMesh: () => {
        const g = new THREE.Group();
        const tiles = new THREE.Mesh(
          track(new RoundedBoxGeometry(4.42, 0.12, 2.58, 2, 0.02)),
          mats.terracottaTile,
        );
        g.add(tiles);
        return shadowAll(g);
      },
    },

    // -----------------------------------------------------------------------
    // ETAPA 3 — EL PUEBLO Y LA CAPILLA (9 piezas)
    // -----------------------------------------------------------------------
    {
      id: 'chapel-nave',
      groupKey: 'chapel-nave',
      name: 'Nave de la capilla',
      stage: 3,
      soundMaterial: 'plaster',
      targetPosition: [-1.7, 3.09, -2.1],
      targetRotationY: 0,
      rotationSymmetric: false,
      idealViewDir: [-0.55, 0.42, 0.78],
      focusDistance: 10.4,
      anchorOffset: [0, 0.85, 0],
      buildMesh: () => {
        const g = new THREE.Group();
        const plinth = new THREE.Mesh(
          track(new RoundedBoxGeometry(2.24, 0.22, 2.14, 2, 0.03)),
          mats.stone,
        );
        plinth.position.y = 0.11;
        const nave = new THREE.Mesh(
          track(new RoundedBoxGeometry(2.16, 1.56, 2.06, 3, 0.055)),
          mats.plaster,
        );
        nave.position.y = 0.9;
        const cornice1 = new THREE.Mesh(
          track(new RoundedBoxGeometry(2.28, 0.08, 2.18, 2, 0.02)),
          mats.plasterTrim,
        );
        cornice1.position.y = 1.66;
        const annex = new THREE.Mesh(
          track(new RoundedBoxGeometry(1.16, 1.18, 1.26, 3, 0.05)),
          mats.plaster,
        );
        annex.position.set(-1.15, 0.59, 0.4);
        const annexTrim = new THREE.Mesh(
          track(new RoundedBoxGeometry(1.26, 0.08, 1.36, 2, 0.02)),
          mats.plasterTrim,
        );
        annexTrim.position.set(-1.15, 1.18, 0.4);
        g.add(plinth, nave, cornice1, annex, annexTrim);
        return shadowAll(g);
      },
    },
    {
      id: 'chapel-dome-main',
      groupKey: 'chapel-dome-main',
      name: 'Cúpula cobalto mayor',
      stage: 3,
      soundMaterial: 'ceramic',
      targetPosition: [-1.7, 4.76, -2.1],
      targetRotationY: 0,
      rotationSymmetric: true,
      idealViewDir: [-0.48, 0.58, 0.72],
      focusDistance: 9.0,
      anchorOffset: [0, 0.85, 0],
      buildMesh: () => {
        const g = new THREE.Group();
        const drum = new THREE.Mesh(track(new THREE.CylinderGeometry(0.82, 0.88, 0.68, 28)), mats.plaster);
        drum.position.y = 0.34;
        // 6 ventanitas arqueadas alrededor del tambor
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + 0.3;
          const win = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.24, 0.08)), mats.lanternGlow);
          win.position.set(Math.sin(a) * 0.83, 0.36, Math.cos(a) * 0.83);
          win.rotation.y = a;
          const wFrame = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.3, 0.05)), mats.plasterTrim);
          wFrame.position.set(Math.sin(a) * 0.81, 0.36, Math.cos(a) * 0.81);
          wFrame.rotation.y = a;
          g.add(wFrame, win);
        }
        const collarLow = new THREE.Mesh(track(new THREE.TorusGeometry(0.86, 0.045, 8, 30)), mats.plasterTrim);
        collarLow.rotation.x = Math.PI / 2;
        collarLow.position.y = 0.66;
        // Cúpula torneada suave
        const dome = new THREE.Mesh(track(createLatheDomeGeometry(0.87, 0.9, 32)), mats.cobalt);
        dome.position.y = 0.66;
        const baseCross = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.13, 0.16, 12)), mats.plasterTrim);
        baseCross.position.y = 1.56;
        const crossV = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.36, 0.06)), mats.gold);
        crossV.position.y = 1.76;
        const crossH = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.055, 0.055)), mats.gold);
        crossH.position.y = 1.8;
        g.add(drum, collarLow, dome, baseCross, crossV, crossH);
        return shadowAll(g);
      },
    },
    {
      id: 'chapel-dome-side',
      groupKey: 'chapel-dome-side',
      name: 'Cúpula lateral',
      stage: 3,
      soundMaterial: 'ceramic',
      targetPosition: [-2.85, 4.28, -1.7],
      targetRotationY: 0,
      rotationSymmetric: true,
      idealViewDir: [-0.82, 0.52, 0.42],
      focusDistance: 7.8,
      anchorOffset: [0, 0.3, 0],
      buildMesh: () => {
        const g = new THREE.Group();
        const collar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.55, 0.59, 0.1, 24)), mats.plasterTrim);
        collar.position.y = 0.05;
        const dome = new THREE.Mesh(track(createLatheDomeGeometry(0.56, 0.58, 28)), mats.cobalt);
        dome.position.y = 0.08;
        const finial = new THREE.Mesh(track(new THREE.SphereGeometry(0.08, 12, 10)), mats.gold);
        finial.position.y = 0.69;
        g.add(collar, dome, finial);
        return shadowAll(g);
      },
    },
    {
      id: 'chapel-bell-gable',
      groupKey: 'chapel-bell-gable',
      name: 'Campanario blanco',
      stage: 3,
      soundMaterial: 'metal',
      targetPosition: [-0.68, 4.74, -1.2],
      targetRotationY: 0,
      rotationSymmetric: false,
      idealViewDir: [0.35, 0.46, 0.85],
      focusDistance: 8.2,
      anchorOffset: [0, 0.55, 0],
      buildMesh: () => {
        const g = new THREE.Group();
        const gable = new THREE.Mesh(track(createBellGableGeo()), mats.plaster);
        const bell = new THREE.Mesh(track(new THREE.ConeGeometry(0.13, 0.25, 14)), mats.gold);
        bell.position.set(0, 0.44, 0);
        const bar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.025, 0.025, 0.4, 8)), mats.ironDark);
        bar.rotation.z = Math.PI / 2;
        bar.position.set(0, 0.58, 0);
        const crossV = new THREE.Mesh(track(new THREE.BoxGeometry(0.045, 0.24, 0.045)), mats.gold);
        crossV.position.set(0, 1.32, 0);
        const crossH = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.042, 0.042)), mats.gold);
        crossH.position.set(0, 1.36, 0);
        g.add(gable, bell, bar, crossV, crossH);
        return shadowAll(g);
      },
    },
    {
      id: 'villa-a-body',
      groupKey: 'villa-a-body',
      name: 'Casa del Mirador',
      stage: 3,
      soundMaterial: 'plaster',
      targetPosition: [1.95, 2.08, -0.5],
      targetRotationY: 0,
      rotationSymmetric: false,
      idealViewDir: [0.78, 0.44, 0.52],
      focusDistance: 9.8,
      anchorOffset: [0, 0.78, 0],
      buildMesh: () => {
        const g = new THREE.Group();
        const body = new THREE.Mesh(
          track(new RoundedBoxGeometry(1.96, 1.56, 1.86, 3, 0.05)),
          mats.plaster,
        );
        body.position.y = 0.78;
        const trim = new THREE.Mesh(
          track(new RoundedBoxGeometry(2.08, 0.1, 1.98, 2, 0.02)),
          mats.plasterTrim,
        );
        trim.position.y = 1.55;
        // Balcón de cedro con barrotes verticales y ménsulas
        const deck = new THREE.Mesh(
          track(new RoundedBoxGeometry(1.24, 0.1, 0.48, 2, 0.016)),
          mats.wood,
        );
        deck.position.set(0.28, 0.62, 1.14);
        const rail = new THREE.Mesh(track(new THREE.BoxGeometry(1.24, 0.05, 0.06)), mats.woodDark);
        rail.position.set(0.28, 0.94, 1.35);
        for (let i = 0; i < 7; i++) {
          const bal = new THREE.Mesh(track(new THREE.BoxGeometry(0.032, 0.28, 0.032)), mats.ironDark);
          bal.position.set(-0.28 + i * 0.186, 0.79, 1.35);
          g.add(bal);
        }
        // Toldo a rayas azul/crema sobre la entrada
        const awning = createStripedAwningGroup(0.92, 0.52, mats.awningStripe, mats.ironDark, track);
        awning.position.set(-0.36, 1.24, 0.94);
        g.add(body, trim, deck, rail, awning);
        return shadowAll(g);
      },
    },
    {
      id: 'villa-a-roof',
      groupKey: 'villa-a-roof',
      name: 'Tejado del Mirador',
      stage: 3,
      soundMaterial: 'stone',
      targetPosition: [1.95, 3.66, -0.5],
      targetRotationY: 0,
      rotationSymmetric: true,
      idealViewDir: [0.65, 0.6, 0.55],
      focusDistance: 8.6,
      anchorOffset: [0, 0.35, 0],
      buildMesh: () => {
        const g = new THREE.Group();
        const roof = new THREE.Mesh(track(new THREE.ConeGeometry(1.72, 0.72, 4)), mats.terracottaRoof);
        roof.rotation.y = Math.PI / 4;
        roof.position.y = 0.36;
        // Cabezales de vigas de madera bajo el alero
        for (let i = 0; i < 4; i++) {
          const tail = new THREE.Mesh(track(new THREE.BoxGeometry(0.07, 0.07, 0.24)), mats.woodDark);
          tail.position.set(-0.72 + i * 0.48, 0.02, 1.06);
          g.add(tail);
        }
        // Remate de cumbrera
        const finial = new THREE.Mesh(track(new THREE.SphereGeometry(0.08, 10, 8)), mats.terracotta);
        finial.position.y = 0.73;
        g.add(roof, finial);
        return shadowAll(g);
      },
    },
    {
      id: 'villa-b-house',
      groupKey: 'villa-b-house',
      name: 'Casita del Puerto',
      stage: 3,
      soundMaterial: 'plaster',
      targetPosition: [1.55, 0.85, 1.45],
      targetRotationY: 0,
      rotationSymmetric: false,
      idealViewDir: [0.68, 0.42, 0.68],
      focusDistance: 9.2,
      anchorOffset: [0, 0.65, 0],
      buildMesh: () => {
        const g = new THREE.Group();
        const body = new THREE.Mesh(
          track(new RoundedBoxGeometry(1.66, 1.26, 1.56, 3, 0.05)),
          mats.plaster,
        );
        body.position.y = 0.63;
        const roof = new THREE.Mesh(
          track(new RoundedBoxGeometry(1.86, 0.16, 1.76, 2, 0.025)),
          mats.terracottaTile,
        );
        roof.position.y = 1.32;
        const awning = createStripedAwningGroup(0.88, 0.5, mats.awningStripe, mats.ironDark, track);
        awning.position.set(-0.2, 1.02, 0.79);
        g.add(body, roof, awning);
        return shadowAll(g);
      },
    },
    {
      id: 'villa-c-tower',
      groupKey: 'villa-c-tower',
      name: 'Casa del Callejón',
      stage: 3,
      soundMaterial: 'plaster',
      targetPosition: [0.45, 2.04, -2.55],
      targetRotationY: 0,
      rotationSymmetric: false,
      idealViewDir: [0.22, 0.48, -0.86],
      focusDistance: 10.0,
      anchorOffset: [0, 1.0, 0],
      buildMesh: () => {
        const g = new THREE.Group();
        const body = new THREE.Mesh(
          track(new RoundedBoxGeometry(1.76, 2.06, 1.62, 3, 0.05)),
          mats.plaster,
        );
        body.position.y = 1.03;
        const roof = new THREE.Mesh(
          track(new RoundedBoxGeometry(1.94, 0.2, 1.78, 2, 0.025)),
          mats.terracottaTile,
        );
        roof.position.y = 2.12;
        const chim = new THREE.Mesh(track(new THREE.CylinderGeometry(0.12, 0.17, 0.58, 12)), mats.plasterTrim);
        chim.position.set(0.5, 2.5, -0.3);
        const chimCap = new THREE.Mesh(track(new THREE.ConeGeometry(0.2, 0.12, 12)), mats.terracottaRoof);
        chimCap.position.set(0.5, 2.84, -0.3);
        g.add(body, roof, chim, chimCap);
        return shadowAll(g);
      },
    },
    {
      id: 'patio-dome',
      groupKey: 'patio-dome',
      name: 'Cúpula del patio',
      stage: 3,
      soundMaterial: 'ceramic',
      targetPosition: [0.15, 4.25, -2.35],
      targetRotationY: 0,
      rotationSymmetric: true,
      idealViewDir: [0.25, 0.62, -0.74],
      focusDistance: 8.2,
      buildMesh: () => {
        const g = new THREE.Group();
        const rim = new THREE.Mesh(track(new THREE.CylinderGeometry(0.49, 0.53, 0.09, 22)), mats.plasterTrim);
        rim.position.y = 0.045;
        const dome = new THREE.Mesh(track(createLatheDomeGeometry(0.5, 0.52, 26)), mats.cobalt);
        dome.position.y = 0.07;
        const finial = new THREE.Mesh(track(new THREE.SphereGeometry(0.06, 10, 8)), mats.gold);
        finial.position.y = 0.61;
        g.add(rim, dome, finial);
        return shadowAll(g);
      },
    },

    // -----------------------------------------------------------------------
    // ETAPA 4 — EL MOLINO Y CARPINTERÍA (10 piezas)
    // -----------------------------------------------------------------------
    {
      id: 'windmill-tower',
      groupKey: 'windmill-tower',
      name: 'Torre del molino',
      stage: 4,
      soundMaterial: 'plaster',
      targetPosition: [2.75, 2.04, -2.35],
      targetRotationY: 0,
      rotationSymmetric: true,
      idealViewDir: [0.76, 0.42, -0.42],
      focusDistance: 9.8,
      anchorOffset: [0, 1.4, 0],
      buildMesh: () => {
        const g = new THREE.Group();
        const base = new THREE.Mesh(track(new THREE.CylinderGeometry(0.9, 0.94, 0.28, 24)), mats.stone);
        base.position.y = 0.14;
        const tower = new THREE.Mesh(track(new THREE.CylinderGeometry(0.68, 0.89, 2.18, 26)), mats.plaster);
        tower.position.y = 1.32;
        const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.7, 0.055, 8, 24)), mats.wood);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 2.38;
        const roof = new THREE.Mesh(track(new THREE.ConeGeometry(0.92, 0.92, 24)), mats.terracottaRoof);
        roof.position.y = 2.84;
        const finial = new THREE.Mesh(track(new THREE.SphereGeometry(0.11, 12, 10)), mats.gold);
        finial.position.y = 3.33;
        // Pequeños escalones envolviendo la base
        for (let i = 0; i < 4; i++) {
          const a = -0.35 + i * 0.28;
          const st = new THREE.Mesh(track(new RoundedBoxGeometry(0.32, 0.11, 0.24, 1, 0.015)), mats.stone);
          st.position.set(Math.sin(a) * 0.96, 0.1 + i * 0.11, Math.cos(a) * 0.96);
          st.rotation.y = a;
          g.add(st);
        }
        g.add(base, tower, ring, roof, finial);
        return shadowAll(g);
      },
    },
    {
      id: 'windmill-sails',
      groupKey: 'windmill-sails',
      name: 'Aspas del molino',
      stage: 4,
      soundMaterial: 'wood',
      targetPosition: [2.75, 3.85, -1.56],
      targetRotationY: 0,
      rotationSymmetric: true,
      idealViewDir: [0.42, 0.34, 0.86],
      focusDistance: 8.6,
      buildMesh: () => {
        const g = new THREE.Group();
        const hub = new THREE.Mesh(track(new THREE.CylinderGeometry(0.12, 0.14, 0.32, 14)), mats.ironDark);
        hub.rotation.x = Math.PI / 2;
        const cap = new THREE.Mesh(track(new THREE.SphereGeometry(0.1, 10, 8)), mats.gold);
        cap.position.z = 0.16;
        g.add(hub, cap);

        for (let i = 0; i < 4; i++) {
          const arm = new THREE.Group();
          arm.rotation.z = (i * Math.PI) / 2 + 0.35;
          const spar = new THREE.Mesh(track(new THREE.BoxGeometry(0.075, 1.48, 0.065)), mats.wood);
          spar.position.set(0, 0.74, 0.07);
          arm.add(spar);
          // Entramado de listones de madera
          for (let j = 0; j < 4; j++) {
            const rung = new THREE.Mesh(track(new THREE.BoxGeometry(0.36, 0.032, 0.03)), mats.woodDark);
            rung.position.set(0.18, 0.48 + j * 0.28, 0.09);
            arm.add(rung);
          }
          const sail = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.96, 0.02)), mats.sailCloth);
          sail.position.set(0.19, 0.88, 0.1);
          sail.rotation.y = 0.1;
          arm.add(sail);
          g.add(arm);
        }
        return shadowAll(g);
      },
    },
    { id: 'door-chapel', groupKey: 'door-turquoise', name: 'Puerta turquesa', stage: 4, soundMaterial: 'ceramic', targetPosition: [-1.7, 3.1, -1.04], targetRotationY: 0, rotationSymmetric: false, idealViewDir: [-0.35, 0.32, 0.9], focusDistance: 7.4, anchorOffset: [0, 0.45, 0], buildMesh: buildDoor },
    { id: 'door-villa-a', groupKey: 'door-turquoise', name: 'Puerta turquesa', stage: 4, soundMaterial: 'ceramic', targetPosition: [1.58, 2.08, 0.45], targetRotationY: 0, rotationSymmetric: false, idealViewDir: [0.45, 0.32, 0.86], focusDistance: 7.6, anchorOffset: [0, 0.45, 0], buildMesh: buildDoor },
    { id: 'door-villa-b', groupKey: 'door-turquoise', name: 'Puerta turquesa', stage: 4, soundMaterial: 'ceramic', targetPosition: [1.35, 0.86, 2.24], targetRotationY: 0, rotationSymmetric: false, idealViewDir: [0.42, 0.32, 0.88], focusDistance: 7.2, anchorOffset: [0, 0.45, 0], buildMesh: buildDoor },
    { id: 'door-windmill', groupKey: 'door-turquoise', name: 'Puerta turquesa', stage: 4, soundMaterial: 'ceramic', targetPosition: [2.75, 2.05, -1.5], targetRotationY: 0, rotationSymmetric: false, idealViewDir: [0.58, 0.32, 0.78], focusDistance: 7.8, anchorOffset: [0, 0.45, 0], buildMesh: buildDoor },
    { id: 'win-chapel', groupKey: 'window-warm', name: 'Ventana cálida', stage: 4, soundMaterial: 'ceramic', targetPosition: [-2.28, 4.18, -1.04], targetRotationY: 0, rotationSymmetric: false, idealViewDir: [-0.4, 0.36, 0.86], focusDistance: 7.2, buildMesh: buildWindow },
    { id: 'win-villa-a', groupKey: 'window-warm', name: 'Ventana cálida', stage: 4, soundMaterial: 'ceramic', targetPosition: [2.95, 2.86, -0.52], targetRotationY: Math.PI / 2, rotationSymmetric: false, idealViewDir: [0.92, 0.34, 0.25], focusDistance: 7.4, buildMesh: buildWindow },
    { id: 'win-villa-b', groupKey: 'window-warm', name: 'Ventana cálida', stage: 4, soundMaterial: 'ceramic', targetPosition: [2.04, 1.56, 2.25], targetRotationY: 0, rotationSymmetric: false, idealViewDir: [0.46, 0.34, 0.84], focusDistance: 7.2, buildMesh: buildWindow },
    { id: 'win-villa-c', groupKey: 'window-warm', name: 'Ventana cálida', stage: 4, soundMaterial: 'ceramic', targetPosition: [0.45, 3.36, -3.38], targetRotationY: Math.PI, rotationSymmetric: false, idealViewDir: [0.15, 0.38, -0.92], focusDistance: 7.8, buildMesh: buildWindow },

    // -----------------------------------------------------------------------
    // ETAPA 5 — VIDA MEDITERRÁNEA (14 piezas)
    // -----------------------------------------------------------------------
    {
      id: 'olive-tree',
      groupKey: 'olive-tree',
      name: 'Olivo centenario',
      stage: 5,
      soundMaterial: 'foliage',
      targetPosition: [-0.22, 2.02, -0.2],
      targetRotationY: 0,
      rotationSymmetric: true,
      idealViewDir: [0.18, 0.48, 0.85],
      focusDistance: 8.2,
      anchorOffset: [0, 1.0, 0],
      buildMesh: () => {
        const g = new THREE.Group();
        const trunk = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.2, 0.92, 10)), mats.wood);
        trunk.position.y = 0.46;
        trunk.rotation.z = 0.08;
        // 3 ramas principales bifurcadas
        for (const [rx, rz, x, y, z] of [
          [0.32, 0.48, -0.24, 0.96, 0.14],
          [-0.28, -0.46, 0.24, 1.0, -0.1],
          [0.14, 0.12, -0.04, 1.08, -0.12],
        ] as const) {
          const br = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.085, 0.62, 8)), mats.wood);
          br.position.set(x, y, z);
          br.rotation.set(rx, 0, rz);
          g.add(br);
        }
        const canopy = createClusteredCanopy({
          count: 16,
          spreadX: 0.68,
          spreadY: 0.34,
          spreadZ: 0.62,
          minR: 0.22,
          maxR: 0.38,
          materials: [mats.olive, mats.cypress, mats.olive],
          seed: 777,
          trackGeo: track,
        });
        canopy.position.y = 1.38;
        g.add(trunk, canopy);
        return shadowAll(g);
      },
    },
    { id: 'cypress-1', groupKey: 'cypress', name: 'Ciprés mediterráneo', stage: 5, soundMaterial: 'foliage', targetPosition: [-3.28, 3.08, -2.95], targetRotationY: 0, rotationSymmetric: true, idealViewDir: [-0.72, 0.42, -0.35], focusDistance: 8.4, anchorOffset: [0, 1.0, 0], buildMesh: buildCypress },
    { id: 'cypress-2', groupKey: 'cypress', name: 'Ciprés mediterráneo', stage: 5, soundMaterial: 'foliage', targetPosition: [3.55, 1.98, -1.35], targetRotationY: 0, rotationSymmetric: true, idealViewDir: [0.88, 0.42, 0.15], focusDistance: 8.4, anchorOffset: [0, 1.0, 0], buildMesh: buildCypress },
    {
      id: 'boug-arch',
      groupKey: 'boug-arch',
      name: 'Cascada de buganvilla',
      stage: 5,
      soundMaterial: 'foliage',
      targetPosition: [-2.85, 3.12, 1.12],
      targetRotationY: 0,
      rotationSymmetric: false,
      idealViewDir: [-0.52, 0.42, 0.82],
      focusDistance: 7.8,
      buildMesh: () =>
        createClusteredCanopy({
          count: 22,
          spreadX: 0.42,
          spreadY: 0.56,
          spreadZ: 0.28,
          minR: 0.12,
          maxR: 0.24,
          materials: [mats.bougainvillea, mats.bougainvilleaLight, mats.olive, mats.bougainvillea],
          seed: 801,
          trackGeo: track,
        }),
    },
    {
      id: 'boug-pergola',
      groupKey: 'boug-pergola',
      name: 'Enredadera en flor',
      stage: 5,
      soundMaterial: 'foliage',
      targetPosition: [-1.42, 3.25, 0.72],
      targetRotationY: 0,
      rotationSymmetric: true,
      idealViewDir: [-0.25, 0.56, 0.8],
      focusDistance: 7.8,
      buildMesh: () =>
        createClusteredCanopy({
          count: 18,
          spreadX: 0.72,
          spreadY: 0.18,
          spreadZ: 0.48,
          minR: 0.11,
          maxR: 0.22,
          materials: [mats.bougainvilleaLight, mats.olive, mats.bougainvillea],
          seed: 809,
          trackGeo: track,
        }),
    },
    { id: 'pot-1', groupKey: 'planter', name: 'Maceta en flor', stage: 5, soundMaterial: 'ceramic', targetPosition: [-0.72, 0.96, 2.25], targetRotationY: 0, rotationSymmetric: true, idealViewDir: [-0.22, 0.52, 0.88], focusDistance: 7.0, buildMesh: buildPlanter },
    { id: 'pot-2', groupKey: 'planter', name: 'Maceta en flor', stage: 5, soundMaterial: 'ceramic', targetPosition: [2.15, 0.72, 2.45], targetRotationY: 0, rotationSymmetric: true, idealViewDir: [0.55, 0.5, 0.8], focusDistance: 7.0, buildMesh: buildPlanter },
    { id: 'pot-3', groupKey: 'planter', name: 'Maceta en flor', stage: 5, soundMaterial: 'ceramic', targetPosition: [-0.95, 3.09, -0.78], targetRotationY: 0, rotationSymmetric: true, idealViewDir: [-0.3, 0.5, 0.82], focusDistance: 7.0, buildMesh: buildPlanter },
    { id: 'boat-main', groupKey: 'boat-main', name: 'Velero del Egeo', stage: 5, soundMaterial: 'wood', targetPosition: [2.95, 0.18, 3.55], targetRotationY: -0.45, rotationSymmetric: false, idealViewDir: [0.68, 0.42, 0.72], focusDistance: 8.6, anchorOffset: [0, 0.65, 0], buildMesh: () => buildBoat(1.0) },
    { id: 'boat-west', groupKey: 'boat-west', name: 'Bote costero', stage: 5, soundMaterial: 'wood', targetPosition: [-3.75, 0.18, 4.15], targetRotationY: 0.68, rotationSymmetric: false, idealViewDir: [-0.68, 0.42, 0.72], focusDistance: 8.2, anchorOffset: [0, 0.48, 0], buildMesh: () => buildBoat(0.74) },
    { id: 'lantern-pier', groupKey: 'lantern', name: 'Farol costero', stage: 5, soundMaterial: 'metal', targetPosition: [0.37, 0.7, 4.67], targetRotationY: 0, rotationSymmetric: true, idealViewDir: [0.22, 0.46, 0.9], focusDistance: 7.0, anchorOffset: [0, 0.55, 0], buildMesh: buildLantern },
    { id: 'lantern-terrace', groupKey: 'lantern', name: 'Farol costero', stage: 5, soundMaterial: 'metal', targetPosition: [-1.15, 1.38, 2.48], targetRotationY: 0, rotationSymmetric: true, idealViewDir: [-0.35, 0.46, 0.86], focusDistance: 7.2, anchorOffset: [0, 0.55, 0], buildMesh: buildLantern },
    { id: 'lantern-chapel', groupKey: 'lantern', name: 'Farol costero', stage: 5, soundMaterial: 'metal', targetPosition: [-1.15, 3.09, -0.95], targetRotationY: 0, rotationSymmetric: true, idealViewDir: [-0.28, 0.46, 0.88], focusDistance: 7.4, anchorOffset: [0, 0.55, 0], buildMesh: buildLantern },
    { id: 'lantern-mirador', groupKey: 'lantern', name: 'Farol costero', stage: 5, soundMaterial: 'metal', targetPosition: [2.72, 2.08, 0.62], targetRotationY: 0, rotationSymmetric: true, idealViewDir: [0.76, 0.44, 0.58], focusDistance: 7.4, anchorOffset: [0, 0.55, 0], buildMesh: buildLantern },
  ];

  const pieceById = new Map<string, AssemblyPieceDef>(pieces.map((p) => [p.id, p]));

  // Luces puntuales reales + halos aditivos cálidos para faroles
  const lanternLights: Array<{ light: THREE.PointLight; halo: THREE.Sprite; pieceId: string }> = [];
  for (const p of pieces) {
    if (p.groupKey !== 'lantern') continue;
    const light = new THREE.PointLight('#FFCA70', 0, 6.8, 1.5);
    light.position.set(p.targetPosition[0], p.targetPosition[1] + 0.9, p.targetPosition[2]);
    root.add(light);

    const haloMat = trackMat(
      new THREE.SpriteMaterial({
        map: mats.lanternHaloTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    const halo = new THREE.Sprite(haloMat);
    halo.position.set(p.targetPosition[0], p.targetPosition[1] + 0.86, p.targetPosition[2]);
    halo.scale.set(1.5, 1.5, 1);
    root.add(halo);
    lanternLights.push({ light, halo, pieceId: p.id });
  }

  // Aves minimalistas orbitando la capilla
  const birdsGroup = new THREE.Group();
  birdsGroup.visible = false;
  const birdItems: Array<{ group: THREE.Group; radius: number; height: number; speed: number; phase: number }> = [];
  const wingGeo = track(new THREE.BoxGeometry(0.32, 0.024, 0.085));
  for (let i = 0; i < 3; i++) {
    const bird = new THREE.Group();
    const wl = new THREE.Mesh(wingGeo, mats.bird);
    wl.position.set(-0.14, 0.02, 0);
    wl.rotation.z = 0.24;
    const wr = new THREE.Mesh(wingGeo, mats.bird);
    wr.position.set(0.14, 0.02, 0);
    wr.rotation.z = -0.24;
    bird.add(wl, wr);
    birdsGroup.add(bird);
    birdItems.push({ group: bird, radius: 4.3 + i * 0.7, height: 6.5 + i * 0.45, speed: 0.26 + i * 0.04, phase: i * 2.1 });
  }
  root.add(birdsGroup);

  // Motas doradas flotantes sobre la terraza
  const moteCount = 34;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 8.6;
    motePos[i * 3 + 1] = 1.2 + Math.random() * 4.5;
    motePos[i * 3 + 2] = (Math.random() - 0.5) * 7.6;
  }
  const moteGeo = track(new THREE.BufferGeometry());
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = trackMat(
    new THREE.PointsMaterial({
      color: new THREE.Color('#FFD982'),
      size: 0.12,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  const motes = new THREE.Points(moteGeo, moteMat);
  root.add(motes);

  mats.pedestal.color.set(DIORAMA_ATMOSPHERES.noon.pedestalHex);

  const updateAmbient = (
    timeSec: number,
    dtSec: number,
    placedIds: ReadonlySet<string>,
    awakeKeys: ReadonlySet<DioramaAwakeKey>,
    reducedMotion: boolean,
    atmosphere: DioramaAtmospherePreset,
    pieceGroups: ReadonlyMap<string, THREE.Group>,
  ): void => {
    const ms = reducedMotion ? 0.16 : 1.0;

    // Actualizar shader del mar Egeo vivo + tinte por atmósfera
    mats.waterTimeUniform.value = timeSec * ms;
    const targetTint =
      atmosphere.id === 'night'
        ? '#45598B'
        : atmosphere.id === 'sunset'
          ? '#D8A28E'
          : atmosphere.id === 'dawn'
            ? '#E6D2DF'
            : '#FFFFFF';
    mats.waterTintUniform.value.lerp(new THREE.Color(targetTint), Math.min(1, dtSec * 3.5));

    const sails = pieceGroups.get('windmill-sails');
    if (sails && placedIds.has('windmill-sails') && awakeKeys.has('windmill')) {
      sails.rotation.z -= dtSec * 0.65 * ms;
    }

    const b1 = pieceGroups.get('boat-main');
    if (b1 && placedIds.has('boat-main')) {
      b1.position.y = 0.18 + Math.sin(timeSec * 1.4) * 0.042 * ms;
      b1.rotation.z = Math.sin(timeSec * 1.1) * 0.05 * ms;
    }
    const b2 = pieceGroups.get('boat-west');
    if (b2 && placedIds.has('boat-west')) {
      b2.position.y = 0.18 + Math.sin(timeSec * 1.65 + 1.4) * 0.036 * ms;
      b2.rotation.z = Math.cos(timeSec * 1.3 + 0.6) * 0.048 * ms;
    }

    for (const [id, phase, amp] of [
      ['olive-tree', 0.4, 0.028],
      ['cypress-1', 1.5, 0.034],
      ['cypress-2', 2.8, 0.03],
    ] as const) {
      const grp = pieceGroups.get(id);
      if (grp && placedIds.has(id) && awakeKeys.has('life')) {
        grp.rotation.z = Math.sin(timeSec * 1.25 + phase) * amp * ms;
      }
    }

    if (awakeKeys.has('village')) {
      birdsGroup.visible = true;
      for (const item of birdItems) {
        const a = timeSec * item.speed * ms + item.phase;
        item.group.position.set(
          Math.cos(a) * item.radius,
          item.height + Math.sin(timeSec * 2.1 + item.phase) * 0.16 * ms,
          Math.sin(a) * item.radius - 0.6,
        );
        item.group.rotation.y = -a;
      }
    } else {
      birdsGroup.visible = false;
    }

    const targetMotes =
      atmosphere.id === 'night' ? 0.72 : awakeKeys.has('life') ? 0.28 : 0.0;
    moteMat.opacity = THREE.MathUtils.lerp(
      moteMat.opacity,
      targetMotes,
      Math.min(1, dtSec * (targetMotes === 0 ? 7.5 : 2.5)),
    );
    motes.visible = moteMat.opacity > 0.015;
    if (motes.visible) {
      motes.rotation.y = timeSec * 0.04 * ms;
      motes.position.y = Math.sin(timeSec * 0.6) * 0.12 * ms;
    }
  };

  return {
    id: 'terraza-egeo-3d',
    stages: TERRAZA_STAGES,
    pieces,
    pieceById,
    root,
    pedestalMaterial: mats.pedestal,
    lanternGlowMaterial: mats.lanternGlow,
    lanternLights,
    updateWaterTime: (timeSec) => {
      mats.waterTimeUniform.value = timeSec;
    },
    updateAmbient,
    dispose: () => {
      for (const g of ownedGeos) g.dispose();
      for (const m of ownedExtraMats) m.dispose();
      mats.dispose();
    },
  };
}
