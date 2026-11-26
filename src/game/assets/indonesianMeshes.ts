import * as THREE from 'three';
import { BuildingId } from '../../types/game';
import { getPaperGrainTexture } from './pencilTextures';

/**
 * Hand-drawn Indonesian 3D asset builder with cached prototypes,
 * matte colored-pencil materials, and crisp dark sepia ink EdgesGeometry outlines.
 */
const INK_COLOR = 0x2a2118;
const inkMaterial = new THREE.LineBasicMaterial({ color: INK_COLOR });
const materialCache = new Map<string, THREE.MeshStandardMaterial>();
const prototypeCache = new Map<BuildingId, THREE.Group>();

function mat(hex: string, roughness = 0.92): THREE.MeshStandardMaterial {
  const key = `${hex}_${roughness}`;
  const existing = materialCache.get(key);
  if (existing) return existing;
  const m = new THREE.MeshStandardMaterial({
    color: new THREE.Color(hex),
    map: getPaperGrainTexture(),
    roughness,
    metalness: 0.02,
  });
  materialCache.set(key, m);
  return m;
}

function addOutlined(
  group: THREE.Group,
  geometry: THREE.BufferGeometry,
  colorHex: string,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
  outlineThreshold = 22,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, mat(colorHex));
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  if (outlineThreshold > 0) {
    const edges = new THREE.EdgesGeometry(geometry, outlineThreshold);
    const lines = new THREE.LineSegments(edges, inkMaterial);
    mesh.add(lines);
  }
  group.add(mesh);
  return mesh;
}

function addBox(
  g: THREE.Group,
  w: number,
  h: number,
  d: number,
  color: string,
  x: number,
  y: number,
  z: number,
  ry = 0,
): THREE.Mesh {
  return addOutlined(g, new THREE.BoxGeometry(w, h, d), color, x, y, z, 0, ry, 0, 24);
}

function addPyramidRoof(
  g: THREE.Group,
  radius: number,
  height: number,
  color: string,
  x: number,
  y: number,
  z: number,
  sides = 4,
  ry = Math.PI / 4,
): THREE.Mesh {
  return addOutlined(g, new THREE.ConeGeometry(radius, height, sides), color, x, y, z, 0, ry, 0, 20);
}

function addCylinder(
  g: THREE.Group,
  rt: number,
  rb: number,
  h: number,
  color: string,
  x: number,
  y: number,
  z: number,
  segs = 10,
): THREE.Mesh {
  return addOutlined(g, new THREE.CylinderGeometry(rt, rb, h, segs), color, x, y, z, 0, 0, 0, 28);
}

function buildPrototype(id: BuildingId): THREE.Group {
  const g = new THREE.Group();
  // Base yard plinth
  const addYard = (color = '#d9cfb8', h = 0.06, w = 1.68, d = 1.68) => {
    addBox(g, w, h, d, color, 0, h / 2, 0);
  };

  switch (id) {
    case 'rumah_kampung': {
      addYard('#d3cca8', 0.05);
      addBox(g, 0.96, 0.52, 0.88, '#f5ebd6', 0, 0.31, -0.05);
      addPyramidRoof(g, 0.78, 0.42, '#c85c3f', 0, 0.78, -0.05, 4);
      // Teras & door
      addBox(g, 0.56, 0.24, 0.22, '#e3d3b4', 0, 0.17, 0.44);
      addBox(g, 0.2, 0.34, 0.04, '#6f482b', -0.15, 0.22, 0.41);
      addBox(g, 0.22, 0.18, 0.04, '#79a6b8', 0.2, 0.34, 0.41);
      break;
    }
    case 'rumah_joglo': {
      addYard('#cbbd96', 0.06);
      // Stone pendopo base
      addBox(g, 1.24, 0.12, 1.2, '#b9ab8f', 0, 0.12, 0);
      addBox(g, 1.02, 0.48, 0.96, '#efe0c2', 0, 0.42, 0);
      // Lower eave Joglo roof
      addPyramidRoof(g, 0.94, 0.28, '#ba5538', 0, 0.8, 0, 4);
      // Upper crown Joglo roof (brunjung)
      addPyramidRoof(g, 0.52, 0.44, '#d16443', 0, 1.08, 0, 4);
      // Pillars
      for (const px of [-0.46, 0.46]) {
        addBox(g, 0.08, 0.46, 0.08, '#6e4528', px, 0.41, 0.52);
      }
      break;
    }
    case 'rusun_asri': {
      addYard('#cbc3ae', 0.06);
      addBox(g, 1.26, 1.48, 1.08, '#f2e6cf', 0, 0.8, 0);
      addBox(g, 1.32, 0.12, 1.14, '#c75a3e', 0, 1.6, 0);
      // Balconies & windows
      for (const fl of [0.46, 0.92, 1.34]) {
        addBox(g, 1.3, 0.07, 0.16, '#8ab069', 0, fl - 0.12, 0.56);
        addBox(g, 0.26, 0.2, 0.04, '#6e9eb3', -0.34, fl, 0.55);
        addBox(g, 0.26, 0.2, 0.04, '#6e9eb3', 0.34, fl, 0.55);
      }
      break;
    }
    case 'warung_kelontong': {
      addYard('#d2c8b0', 0.05);
      addBox(g, 0.98, 0.54, 0.86, '#f2e4c8', 0, 0.32, -0.06);
      addPyramidRoof(g, 0.76, 0.3, '#5796bf', 0, 0.72, -0.06, 4);
      // Tenda warung merah-putih/biru
      addBox(g, 0.96, 0.08, 0.34, '#d45a46', 0, 0.46, 0.48);
      addBox(g, 0.72, 0.18, 0.18, '#8a5d3b', 0, 0.16, 0.46);
      break;
    }
    case 'ruko_nusantara': {
      addYard('#cbc2ad', 0.06);
      addBox(g, 1.22, 1.04, 1.04, '#f5ead6', 0, 0.58, 0);
      addBox(g, 1.28, 0.12, 1.1, '#4c88b3', 0, 1.15, 0);
      addBox(g, 1.26, 0.08, 0.24, '#d98845', 0, 0.54, 0.56);
      addBox(g, 0.82, 0.32, 0.05, '#6892a8', 0, 0.24, 0.53);
      addBox(g, 0.34, 0.24, 0.05, '#6892a8', -0.3, 0.84, 0.53);
      addBox(g, 0.34, 0.24, 0.05, '#6892a8', 0.3, 0.84, 0.53);
      break;
    }
    case 'plaza_kota': {
      addYard('#c7c0b0', 0.06);
      addBox(g, 1.38, 1.56, 1.24, '#e6edf2', 0, 0.84, 0);
      addBox(g, 1.44, 0.16, 1.3, '#4c82ab', 0, 1.66, 0);
      addBox(g, 1.42, 0.08, 1.28, '#e3b554', 0, 0.78, 0);
      addBox(g, 0.68, 0.36, 0.28, '#538db8', 0, 1.9, 0);
      break;
    }
    case 'kebun_ukm': {
      addYard('#c8be9e', 0.05);
      addBox(g, 1.06, 0.48, 0.82, '#e3cfa9', -0.1, 0.29, -0.08);
      addOutlined(g, new THREE.BoxGeometry(1.14, 0.1, 0.9), '#b5723e', -0.1, 0.58, -0.08, 0.14, 0, 0);
      // Stacked crates
      addBox(g, 0.26, 0.24, 0.26, '#9c6e44', 0.54, 0.17, 0.32);
      addBox(g, 0.22, 0.2, 0.22, '#b88554', 0.54, 0.39, 0.32);
      break;
    }
    case 'pabrik_batik': {
      addYard('#c5bcab', 0.06);
      addBox(g, 1.34, 0.74, 1.1, '#ebd9be', 0, 0.43, 0);
      // Sawtooth industrial roof
      addOutlined(g, new THREE.ConeGeometry(0.45, 0.35, 3), '#b9653b', -0.3, 0.96, 0, 0, 0, 0);
      addOutlined(g, new THREE.ConeGeometry(0.45, 0.35, 3), '#b9653b', 0.3, 0.96, 0, 0, 0, 0);
      // Chimney
      addCylinder(g, 0.09, 0.12, 0.85, '#99533c', 0.48, 0.98, -0.34);
      break;
    }
    case 'industri_maju': {
      addYard('#bdb7aa', 0.06);
      addBox(g, 1.44, 0.92, 1.24, '#dfd8cc', 0, 0.52, 0);
      addBox(g, 1.48, 0.12, 1.28, '#8a623c', 0, 1.02, 0);
      addCylinder(g, 0.1, 0.14, 1.15, '#a1583f', -0.45, 1.45, -0.35);
      addCylinder(g, 0.1, 0.14, 1.15, '#a1583f', 0.45, 1.45, -0.35);
      break;
    }
    case 'kantor_lokal': {
      addYard('#cfc8b6', 0.06);
      addBox(g, 1.08, 0.88, 0.96, '#f4efe3', 0, 0.5, 0);
      addBox(g, 1.14, 0.12, 1.02, '#7d63a8', 0, 0.98, 0);
      addBox(g, 0.72, 0.22, 0.04, '#6f9cb5', 0, 0.68, 0.49);
      break;
    }
    case 'gedung_jasa': {
      addYard('#cbc6b8', 0.06);
      addBox(g, 1.22, 1.54, 1.08, '#efeae0', 0, 0.83, 0);
      addBox(g, 1.28, 0.12, 1.14, '#70559c', 0, 1.64, 0);
      for (const fy of [0.5, 0.9, 1.3]) {
        addBox(g, 0.94, 0.18, 0.04, '#6ea1ba', 0, fy, 0.55);
      }
      break;
    }
    case 'menara_bisnis': {
      addYard('#c4c0b6', 0.06);
      addBox(g, 1.32, 0.6, 1.2, '#ebe5d8', 0, 0.36, 0);
      addBox(g, 0.98, 2.2, 0.98, '#dce8ef', 0, 1.42, 0);
      addBox(g, 1.04, 0.16, 1.04, '#634791', 0, 2.55, 0);
      addCylinder(g, 0.04, 0.06, 0.55, '#d4a342', 0, 2.86, 0, 6);
      break;
    }
    case 'plts_surya': {
      addYard('#d2ccb6', 0.05);
      addBox(g, 0.5, 0.44, 0.5, '#f2e8d4', -0.42, 0.27, -0.35);
      for (const px of [-0.3, 0.35]) {
        for (const pz of [-0.25, 0.35]) {
          addOutlined(g, new THREE.BoxGeometry(0.56, 0.06, 0.44), '#396891', px, 0.28, pz, 0.42, 0, 0);
        }
      }
      break;
    }
    case 'pltu_kota': {
      addYard('#bdb6a4', 0.07);
      addBox(g, 1.32, 0.86, 0.88, '#ded5c5', -0.1, 0.5, 0.16);
      addCylinder(g, 0.24, 0.34, 1.15, '#c9c2b2', 0.42, 0.64, -0.34, 12);
      addCylinder(g, 0.11, 0.15, 1.55, '#c45b42', -0.45, 0.84, -0.38, 10);
      break;
    }
    case 'menara_air': {
      addYard('#cec6b0', 0.06);
      for (const lx of [-0.3, 0.3]) {
        for (const lz of [-0.3, 0.3]) {
          addBox(g, 0.09, 0.9, 0.09, '#7a5c42', lx, 0.51, lz);
        }
      }
      addCylinder(g, 0.46, 0.46, 0.56, '#6cb0c7', 0, 1.22, 0, 12);
      addPyramidRoof(g, 0.5, 0.26, '#4888a1', 0, 1.62, 0, 12, 0);
      break;
    }
    case 'pompa_sungai': {
      addYard('#c9c4b4', 0.06);
      addBox(g, 0.96, 0.56, 0.86, '#ebe3d3', -0.16, 0.34, 0);
      addCylinder(g, 0.3, 0.3, 0.72, '#579ab5', 0.44, 0.42, -0.15, 10);
      addBox(g, 0.2, 0.16, 0.65, '#467d96', 0.44, 0.16, 0.35);
      break;
    }
    case 'bank_sampah': {
      addYard('#c9c5b2', 0.06);
      addBox(g, 1.26, 0.48, 0.86, '#e6decb', 0, 0.3, -0.18);
      addBox(g, 1.32, 0.1, 0.92, '#6d9b65', 0, 0.59, -0.18);
      // 3 sorting bins
      addBox(g, 0.28, 0.26, 0.28, '#6da859', -0.42, 0.19, 0.42);
      addBox(g, 0.28, 0.26, 0.28, '#e0b145', 0, 0.19, 0.42);
      addBox(g, 0.28, 0.26, 0.28, '#cf5c4c', 0.42, 0.19, 0.42);
      break;
    }
    case 'sawah_padi': {
      addYard('#886d48', 0.05);
      // Irrigated paddy terraces
      addBox(g, 0.74, 0.07, 1.5, '#72b09a', -0.4, 0.08, 0);
      addBox(g, 0.74, 0.07, 1.5, '#8ebd5b', 0.4, 0.08, 0);
      // Rice tufts
      for (const rz of [-0.45, 0, 0.45]) {
        addBox(g, 0.52, 0.12, 0.18, '#a4c95b', -0.4, 0.16, rz);
        addBox(g, 0.52, 0.14, 0.18, '#b8cf55', 0.4, 0.17, rz);
      }
      // Small wooden farmer hut (Saung)
      addBox(g, 0.34, 0.24, 0.34, '#8c5e38', 0.46, 0.2, 0.46);
      addPyramidRoof(g, 0.34, 0.22, '#c48f4d', 0.46, 0.42, 0.46, 4);
      break;
    }
    case 'pasar_rakyat': {
      addYard('#d2c7ae', 0.06);
      addBox(g, 1.44, 0.52, 1.24, '#f2e4c8', 0, 0.32, 0);
      addPyramidRoof(g, 0.92, 0.34, '#d97e4a', -0.26, 0.74, 0, 4);
      addPyramidRoof(g, 0.92, 0.34, '#4c8cb8', 0.26, 0.74, 0, 4);
      addBox(g, 1.2, 0.14, 0.22, '#73a65d', 0, 0.22, 0.65);
      break;
    }
    case 'puskesmas': {
      addYard('#d8d3c6', 0.06);
      addBox(g, 1.32, 0.68, 1.06, '#faf6ee', 0, 0.4, 0);
      addPyramidRoof(g, 0.98, 0.3, '#cf534a', 0, 0.88, 0, 4);
      // Red cross sign on front
      addBox(g, 0.3, 0.1, 0.05, '#d6453d', 0, 0.5, 0.54);
      addBox(g, 0.1, 0.3, 0.05, '#d6453d', 0, 0.5, 0.54);
      break;
    }
    case 'sekolah': {
      addYard('#d4ccb5', 0.06);
      addBox(g, 1.46, 0.58, 0.56, '#faf2e1', 0, 0.35, -0.32);
      addBox(g, 0.48, 0.58, 0.84, '#faf2e1', -0.49, 0.35, 0.22);
      addBox(g, 0.48, 0.58, 0.84, '#faf2e1', 0.49, 0.35, 0.22);
      addBox(g, 1.52, 0.14, 0.62, '#c85b3d', 0, 0.71, -0.32);
      // Tiang Bendera Merah Putih
      addCylinder(g, 0.02, 0.025, 0.9, '#e0d9cc', 0, 0.5, 0.45, 6);
      addBox(g, 0.22, 0.08, 0.02, '#d63e36', 0.12, 0.88, 0.45);
      addBox(g, 0.22, 0.08, 0.02, '#faf6ee', 0.12, 0.8, 0.45);
      break;
    }
    case 'pos_damkar': {
      addYard('#d1c8b4', 0.06);
      addBox(g, 1.24, 0.64, 0.98, '#f5e8d4', -0.08, 0.38, 0);
      addBox(g, 1.3, 0.14, 1.04, '#cf483c', -0.08, 0.76, 0);
      addBox(g, 0.42, 0.4, 0.05, '#c94338', -0.26, 0.28, 0.5);
      addBox(g, 0.36, 1.15, 0.36, '#e6b253', 0.46, 0.63, -0.24);
      break;
    }
    case 'masjid': {
      addYard('#dce0cf', 0.07);
      addBox(g, 1.22, 0.62, 1.22, '#faf5e8', 0, 0.38, 0);
      addBox(g, 1.28, 0.1, 1.28, '#559674', 0, 0.74, 0);
      // Dome
      addOutlined(
        g,
        new THREE.SphereGeometry(0.42, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
        '#4c9470',
        0,
        0.82,
        0,
        0,
        0,
        0,
        28,
      );
      // Minaret
      addCylinder(g, 0.11, 0.14, 1.38, '#f5eedc', 0.56, 0.75, 0.56, 8);
      addPyramidRoof(g, 0.16, 0.25, '#d9a441', 0.56, 1.56, 0.56, 8, 0);
      break;
    }
    case 'balai_kota': {
      addYard('#d6ceb8', 0.07, 1.78, 1.78);
      // Stone steps & grand Pendopo terrace
      addBox(g, 1.48, 0.14, 1.36, '#c7bea6', 0, 0.14, 0);
      // Main colonial-Nusantara City Hall body
      addBox(g, 1.32, 0.62, 0.92, '#fbf5e6', 0, 0.52, -0.06);
      // Front portico pillars
      for (const px of [-0.42, -0.14, 0.14, 0.42]) {
        addBox(g, 0.08, 0.54, 0.08, '#efe4cc', px, 0.48, 0.48);
      }
      addBox(g, 1.04, 0.1, 0.34, '#e8dcc2', 0, 0.78, 0.44);
      // Grand stepped terracotta Joglo roof
      addPyramidRoof(g, 1.04, 0.34, '#c85c3f', 0, 1.0, -0.04, 4);
      addPyramidRoof(g, 0.54, 0.42, '#d96d4c', 0, 1.28, -0.04, 4);
      // Red-White Indonesian flag at front plaza
      addCylinder(g, 0.02, 0.026, 0.95, '#e5dfd2', 0.64, 0.55, 0.58, 6);
      addBox(g, 0.24, 0.08, 0.02, '#d63e36', 0.76, 0.96, 0.58);
      addBox(g, 0.24, 0.08, 0.02, '#faf6ee', 0.76, 0.88, 0.58);
      break;
    }
    case 'halte_bus': {
      addYard('#cfc8b8', 0.05);
      addBox(g, 1.32, 0.1, 0.54, '#4c86b5', 0, 0.52, 0.15);
      addBox(g, 0.08, 0.46, 0.08, '#5a534c', -0.52, 0.26, 0.15);
      addBox(g, 0.08, 0.46, 0.08, '#5a534c', 0.52, 0.26, 0.15);
      addBox(g, 0.14, 0.72, 0.14, '#e0a943', -0.68, 0.41, 0.32);
      break;
    }
    case 'terminal': {
      addYard('#c7c2b6', 0.06);
      addBox(g, 1.52, 0.46, 0.66, '#efe5d0', 0, 0.29, -0.34);
      addBox(g, 1.58, 0.12, 1.18, '#3f76a3', 0, 0.66, -0.05);
      addBox(g, 0.32, 0.22, 0.6, '#d98e3b', -0.4, 0.17, 0.38);
      addBox(g, 0.32, 0.22, 0.6, '#4fa3bd', 0.35, 0.17, 0.38);
      break;
    }
    case 'alun_alun': {
      addYard('#9ac27b', 0.06);
      addBox(g, 1.32, 0.08, 1.32, '#d9cfb6', 0, 0.08, 0);
      addBox(g, 0.96, 0.09, 0.96, '#7cb063', 0, 0.1, 0);
      // Center Banyan tree
      addCylinder(g, 0.12, 0.18, 0.45, '#785032', 0, 0.34, 0, 8);
      addOutlined(g, new THREE.DodecahedronGeometry(0.46, 0), '#4e8544', 0, 0.72, 0);
      break;
    }
    case 'taman_kota': {
      addYard('#8cb86f', 0.06);
      // Pendopo gazebo
      addBox(g, 0.66, 0.1, 0.66, '#b5a284', 0, 0.1, 0);
      addBox(g, 0.06, 0.36, 0.06, '#70472a', -0.24, 0.32, -0.24);
      addBox(g, 0.06, 0.36, 0.06, '#70472a', 0.24, 0.32, -0.24);
      addBox(g, 0.06, 0.36, 0.06, '#70472a', -0.24, 0.32, 0.24);
      addBox(g, 0.06, 0.36, 0.06, '#70472a', 0.24, 0.32, 0.24);
      addPyramidRoof(g, 0.56, 0.3, '#c96244', 0, 0.64, 0, 4);
      addOutlined(g, new THREE.DodecahedronGeometry(0.22, 0), '#568d4b', -0.55, 0.24, 0.48);
      addOutlined(g, new THREE.DodecahedronGeometry(0.18, 0), '#d96b6b', 0.56, 0.2, -0.45);
      break;
    }
    case 'tugu_nusantara': {
      addYard('#d8ceb8', 0.07);
      addBox(g, 1.1, 0.22, 1.1, '#ebe2cf', 0, 0.18, 0);
      addBox(g, 0.72, 0.24, 0.72, '#f5eedc', 0, 0.4, 0);
      addCylinder(g, 0.13, 0.22, 1.55, '#faf4e6', 0, 1.28, 0, 4);
      addPyramidRoof(g, 0.16, 0.36, '#e5b13e', 0, 2.22, 0, 6, 0);
      break;
    }
    case 'drainase': {
      addYard('#c2baa6', 0.06);
      // Concrete canal basin + sluice gate + water pump
      addBox(g, 1.46, 0.28, 1.32, '#b8b2a4', 0, 0.18, 0);
      addBox(g, 1.06, 0.12, 0.92, '#5c9cb3', 0, 0.29, 0);
      addBox(g, 0.36, 0.56, 0.44, '#e6dcc8', -0.45, 0.36, -0.35);
      addBox(g, 1.2, 0.18, 0.16, '#7a756c', 0, 0.42, 0.22);
      break;
    }
    case 'stasiun_kereta': {
      addYard('#d2c9b4', 0.06);
      // Colonial-Nusantara heritage station hall + arched canopy
      addBox(g, 1.48, 0.58, 0.78, '#f5ecd9', 0, 0.35, -0.22);
      addPyramidRoof(g, 1.12, 0.38, '#c85c3f', 0, 0.82, -0.22, 4);
      // Platform canopy
      addBox(g, 1.56, 0.09, 0.58, '#5382a6', 0, 0.56, 0.38);
      addBox(g, 0.08, 0.45, 0.08, '#594c3f', -0.55, 0.29, 0.48);
      addBox(g, 0.08, 0.45, 0.08, '#594c3f', 0.55, 0.29, 0.48);
      // Station clock tower
      addBox(g, 0.34, 0.92, 0.34, '#ede0c7', 0.48, 0.52, -0.24);
      addPyramidRoof(g, 0.28, 0.28, '#c85c3f', 0.48, 1.12, -0.24, 4);
      break;
    }
    case 'pelabuhan': {
      // Wooden harbor pier + warehouse + cargo crane
      addBox(g, 1.66, 0.14, 1.66, '#b88f5d', 0, 0.16, 0);
      addBox(g, 0.78, 0.48, 0.72, '#efe3cb', -0.36, 0.47, -0.28);
      addPyramidRoof(g, 0.62, 0.26, '#3f76a3', -0.36, 0.84, -0.28, 4);
      // Cargo containers & crane mast
      addBox(g, 0.44, 0.24, 0.24, '#d46348', 0.38, 0.35, -0.3);
      addBox(g, 0.44, 0.24, 0.24, '#5694b8', 0.38, 0.35, 0.05);
      addCylinder(g, 0.05, 0.07, 0.95, '#d9a441', 0.45, 0.66, 0.45, 6);
      addBox(g, 0.6, 0.07, 0.07, '#d9a441', 0.2, 1.08, 0.45);
      break;
    }
    case 'candi_nusantara': {
      addYard('#c9c5ad', 0.06);
      // Stepped volcanic-stone Nusantara temple (Prambanan/Borobudur inspired)
      addBox(g, 1.38, 0.22, 1.38, '#9f998c', 0, 0.17, 0);
      addBox(g, 1.04, 0.28, 1.04, '#8d877b', 0, 0.42, 0);
      addBox(g, 0.72, 0.34, 0.72, '#7d776c', 0, 0.72, 0);
      addPyramidRoof(g, 0.48, 0.68, '#6e685e', 0, 1.22, 0, 4);
      // Corner mini stupas
      for (const sx of [-0.52, 0.52]) {
        for (const sz of [-0.52, 0.52]) {
          addPyramidRoof(g, 0.14, 0.28, '#7a7468', sx, 0.42, sz, 6);
        }
      }
      break;
    }
    case 'pantai_wisata': {
      // Wooden boardwalk + thatched beach gazebo + umbrella
      addBox(g, 1.56, 0.12, 1.42, '#c89e69', 0, 0.14, 0);
      addBox(g, 0.07, 0.42, 0.07, '#70472a', -0.4, 0.4, -0.35);
      addBox(g, 0.07, 0.42, 0.07, '#70472a', 0.15, 0.4, -0.35);
      addBox(g, 0.07, 0.42, 0.07, '#70472a', -0.4, 0.4, 0.2);
      addBox(g, 0.07, 0.42, 0.07, '#70472a', 0.15, 0.4, 0.2);
      addPyramidRoof(g, 0.52, 0.32, '#d49d4c', -0.12, 0.75, -0.08, 4);
      // Parasol umbrella
      addCylinder(g, 0.03, 0.03, 0.52, '#f5eedc', 0.44, 0.44, 0.32, 5);
      addPyramidRoof(g, 0.34, 0.18, '#d95d4a', 0.44, 0.72, 0.32, 8);
      break;
    }
  }

  return g;
}

export function getBuildingInstance(id: BuildingId): THREE.Group {
  let proto = prototypeCache.get(id);
  if (!proto) {
    proto = buildPrototype(id);
    prototypeCache.set(id, proto);
  }
  return proto.clone(true);
}
