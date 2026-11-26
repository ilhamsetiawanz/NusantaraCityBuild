import * as THREE from 'three';
import {
  ActiveTool,
  CityState,
  OverlayMode,
  QualityPreset,
  TileData,
  TreeType,
  VisualStyle,
} from '../../types/game';
import { BIOME_CATALOG, BUILDING_CATALOG } from '../catalog';
import { computeLPath, getRailMask, getRoadMask, getTile, isWater } from '../simulation';
import { getBuildingInstance } from '../assets/indonesianMeshes';
import {
  getCityNameBannerTexture,
  getPaperGrainTexture,
  getRailTexture,
  getRoadTexture,
  getRoundaboutCornerTexture,
  getTerrainSketchTexture,
  getWaterSketchTexture,
  getZoneTexture,
} from '../assets/pencilTextures';

export const TILE_SIZE = 2.0;

interface MoveAgent {
  x: number;
  z: number;
  dir: 0 | 1 | 2 | 3;
  progress: number;
  speed: number;
  kind: 0 | 1 | 2;
  colorHex: number;
}

interface BuildingAnimEntry {
  mesh: THREE.Group;
  age: number;
}

export interface SceneCallbacks {
  onApplyTiles: (tiles: Array<{ x: number; z: number }>) => void;
  onSelectTile: (tile: TileData | null) => void;
}

const DIR_VEC: Array<[number, number]> = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

export class CitySceneManager {
  private container: HTMLElement;
  private callbacks: SceneCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private waterTex: THREE.CanvasTexture;

  private terrainGroup = new THREE.Group();
  private roadGroup = new THREE.Group();
  private railGroup = new THREE.Group();
  private zoneGroup = new THREE.Group();
  private buildingGroup = new THREE.Group();
  private treeGroup = new THREE.Group();
  private propGroup = new THREE.Group();
  private previewGroup = new THREE.Group();

  private buildingMeshes = new Map<number, BuildingAnimEntry>();
  private roadMeshes = new Map<number, { key: string; obj: THREE.Object3D }>();
  private railMeshes = new Map<number, { key: string; mesh: THREE.Mesh }>();
  private zoneMeshes = new Map<number, { zone: string; mesh: THREE.Mesh }>();

  // Pooled Instanced Vehicles, Trains, Boats, Overlays, Hazards
  private vehicleMesh: THREE.InstancedMesh;
  private vehicleRoofMesh: THREE.InstancedMesh;
  private vehicles: MoveAgent[] = [];
  private maxVehicles = 96;

  private trainMesh: THREE.InstancedMesh;
  private trains: MoveAgent[] = [];
  private maxTrains = 12;

  private boatMesh: THREE.InstancedMesh;
  private boats: MoveAgent[] = [];
  private maxBoats = 10;

  private overlayMesh: THREE.InstancedMesh;
  private overlayMode: OverlayMode = 'none';

  private floodOverlayMesh: THREE.InstancedMesh;
  private fireHazardMesh: THREE.InstancedMesh;
  private firePositions: Array<{ x: number; y: number; z: number }> = [];

  // Visual Style (Watercolor vs Architect Blueprint)
  private visualStyle: VisualStyle = 'watercolor';
  private terrainMatRef: THREE.MeshStandardMaterial | null = null;
  private blueprintGrid: THREE.GridHelper | null = null;

  // Mini City Life: Pedestrians, Clouds, Festivals & Kites (all single InstancedMesh)
  private pedestrianMesh: THREE.InstancedMesh;
  private pedestrians: Array<{ wx: number; wz: number; y: number; phase: number; dx: number; dz: number; color: number }> = [];
  private cloudMesh: THREE.InstancedMesh;
  private clouds: Array<{ x: number; y: number; z: number; sx: number; sz: number; speed: number }> = [];
  private festivalPropsMesh: THREE.InstancedMesh;
  private kiteMesh: THREE.InstancedMesh;
  private kiteAnchors: Array<{ x: number; y: number; z: number; phase: number; color: number }> = [];

  // Hand-drawn pencil rain (1 draw call, pre-allocated buffer)
  private rainLines: THREE.LineSegments;
  private rainPositions: Float32Array;
  private maxRainDrops = 280;

  private planeGeo = new THREE.PlaneGeometry(TILE_SIZE, TILE_SIZE);
  private previewTileGeo = new THREE.PlaneGeometry(TILE_SIZE * 0.94, TILE_SIZE * 0.94);
  private previewMatOk = new THREE.MeshBasicMaterial({
    color: 0x5c9e56,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  private previewMatBad = new THREE.MeshBasicMaterial({
    color: 0xc94a3f,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  private previewOutlineMat = new THREE.LineBasicMaterial({ color: 0x261d15 });

  // Camera state (exponentially damped)
  private targetPos = new THREE.Vector3(0, 0, 0);
  private currentPos = new THREE.Vector3(0, 0, 0);
  private targetZoom = 1.28;
  private currentZoom = 1.28;
  private targetYawIdx = 0;
  private currentYaw = Math.PI / 4;
  private frustumSize = 25;

  private activeTool: ActiveTool = { kind: 'inspect' };
  private stateRef: CityState | null = null;
  private lastSyncedVersion = -1;
  private lastGridSize = 0;
  private lastBiome = '';

  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.18);
  private hitPoint = new THREE.Vector3();

  private activePointers = new Map<number, { x: number; y: number }>();
  private isPanning = false;
  private panLastX = 0;
  private panLastY = 0;
  private isPainting = false;
  private paintStartTile: { x: number; z: number } | null = null;
  private hoverTile: { x: number; z: number } | null = null;
  private pinchStartDist = 0;
  private pinchStartZoom = 1;
  private pinchLastCenter = { x: 0, y: 0 };

  private keysHeld = new Set<string>();
  private quality: QualityPreset = 'standar';
  private lastFrameMs = 0;
  private disposed = false;

  private tmpObj = new THREE.Object3D();
  private tmpColor = new THREE.Color();
  private tmpForward = new THREE.Vector3();
  private tmpRight = new THREE.Vector3();
  private tmpDayColor = new THREE.Color();
  private tmpSkyColor = new THREE.Color();

  constructor(container: HTMLElement, callbacks: SceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.innerWidth < 768;
    this.quality = isMobile ? 'hemat' : 'standar';

    this.renderer = new THREE.WebGLRenderer({
      antialias: !isMobile,
      powerPreference: 'high-performance',
    });
    this.applyQualitySettings();
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xf1e5cf);
    this.scene.fog = new THREE.Fog(0xf1e5cf, 80, 170);

    const aspect = container.clientWidth / Math.max(1, container.clientHeight);
    this.camera = new THREE.OrthographicCamera(
      (-this.frustumSize * aspect) / 2,
      (this.frustumSize * aspect) / 2,
      this.frustumSize / 2,
      -this.frustumSize / 2,
      0.5,
      220,
    );

    this.hemiLight = new THREE.HemisphereLight(0xfff9ec, 0x99886c, 1.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff5dc, 2.25);
    this.sunLight.position.set(28, 42, 22);
    this.sunLight.castShadow = true;
    const sc = this.sunLight.shadow.camera;
    sc.near = 2;
    sc.far = 140;
    sc.left = -45;
    sc.right = 45;
    sc.top = 45;
    sc.bottom = -45;
    this.sunLight.shadow.bias = -0.0008;
    this.sunLight.shadow.normalBias = 0.04;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.waterTex = getWaterSketchTexture();

    this.scene.add(
      this.terrainGroup,
      this.roadGroup,
      this.railGroup,
      this.zoneGroup,
      this.buildingGroup,
      this.treeGroup,
      this.propGroup,
      this.previewGroup,
    );

    const paper = getPaperGrainTexture();

    // Instanced Cars
    const carBodyGeo = new THREE.BoxGeometry(0.42, 0.2, 0.78);
    const carRoofGeo = new THREE.BoxGeometry(0.34, 0.15, 0.42);
    const carMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, map: paper });
    this.vehicleMesh = new THREE.InstancedMesh(carBodyGeo, carMat, this.maxVehicles);
    this.vehicleMesh.count = 0;
    this.vehicleMesh.receiveShadow = true;
    this.vehicleRoofMesh = new THREE.InstancedMesh(carRoofGeo, carMat, this.maxVehicles);
    this.vehicleRoofMesh.count = 0;
    this.scene.add(this.vehicleMesh, this.vehicleRoofMesh);

    // Instanced KRL Commuter Trains
    this.trainMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.56, 0.36, 1.58),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, map: paper }),
      this.maxTrains,
    );
    this.trainMesh.count = 0;
    this.scene.add(this.trainMesh);

    // Instanced Nusantara Boats
    this.boatMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.46, 0.18, 0.96),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, map: paper }),
      this.maxBoats,
    );
    this.boatMesh.count = 0;
    this.scene.add(this.boatMesh);

    // Instanced Info-View Heatmap Overlay (up to 52x52 = 2704 tiles)
    const maxTiles = 52 * 52;
    const ovGeo = new THREE.PlaneGeometry(TILE_SIZE * 0.96, TILE_SIZE * 0.96);
    ovGeo.rotateX(-Math.PI / 2);
    this.overlayMesh = new THREE.InstancedMesh(
      ovGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.54,
        depthWrite: false,
      }),
      maxTiles,
    );
    this.overlayMesh.count = 0;
    this.scene.add(this.overlayMesh);

    // Pooled Flood & Fire Markers
    this.floodOverlayMesh = new THREE.InstancedMesh(
      ovGeo,
      new THREE.MeshBasicMaterial({
        color: 0x4b93ba,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
      }),
      maxTiles,
    );
    this.floodOverlayMesh.count = 0;
    this.fireHazardMesh = new THREE.InstancedMesh(
      new THREE.ConeGeometry(0.32, 0.85, 5),
      new THREE.MeshBasicMaterial({ color: 0xe66235 }),
      64,
    );
    this.fireHazardMesh.count = 0;
    this.scene.add(this.floodOverlayMesh, this.fireHazardMesh);

    // Sidewalk Pedestrians (up to 64 tiny colorful sketch figures)
    this.pedestrianMesh = new THREE.InstancedMesh(
      new THREE.CapsuleGeometry(0.07, 0.14, 3, 5),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, map: paper }),
      64,
    );
    this.pedestrianMesh.count = 0;
    this.scene.add(this.pedestrianMesh);

    // Drifting Sketch Paper Clouds
    this.cloudMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(3.6, 0.42, 2.1),
      new THREE.MeshStandardMaterial({
        color: 0xfffaf0,
        transparent: true,
        opacity: 0.88,
        roughness: 0.95,
      }),
      10,
    );
    this.cloudMesh.castShadow = false;
    for (let i = 0; i < 10; i++) {
      this.clouds.push({
        x: (i - 5) * 9,
        y: 14.5 + (i % 3) * 1.4,
        z: ((i * 17) % 50) - 25,
        sx: 0.8 + (i % 4) * 0.25,
        sz: 0.8 + ((i + 2) % 3) * 0.25,
        speed: 0.45 + (i % 3) * 0.2,
      });
    }
    this.cloudMesh.count = 10;
    this.scene.add(this.cloudMesh);

    // Festival Tents & Flying Kites
    this.festivalPropsMesh = new THREE.InstancedMesh(
      new THREE.ConeGeometry(0.28, 0.36, 4),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, map: paper }),
      48,
    );
    this.festivalPropsMesh.count = 0;
    this.kiteMesh = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.26, 0),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      16,
    );
    this.kiteMesh.count = 0;
    this.scene.add(this.festivalPropsMesh, this.kiteMesh);

    // Pencil Rain LineSegments
    this.rainPositions = new Float32Array(this.maxRainDrops * 6);
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rainLines = new THREE.LineSegments(
      rainGeo,
      new THREE.LineBasicMaterial({ color: 0x4b6a82, transparent: true, opacity: 0.45 }),
    );
    this.rainLines.visible = false;
    this.rainLines.frustumCulled = false;
    this.scene.add(this.rainLines);

    this.initRainDrops();
    this.bindEvents();
    this.updateCameraTransform();

    if (typeof window !== 'undefined') {
      Object.assign(window, { renderer: this.renderer, scene: this.scene });
    }

    this.lastFrameMs = performance.now();
    this.renderer.setAnimationLoop(this.onFrame);
  }

  private initRainDrops(): void {
    for (let i = 0; i < this.maxRainDrops; i++) {
      const rx = (Math.random() - 0.5) * 34;
      const ry = Math.random() * 18;
      const rz = (Math.random() - 0.5) * 34;
      const base = i * 6;
      this.rainPositions[base] = rx;
      this.rainPositions[base + 1] = ry;
      this.rainPositions[base + 2] = rz;
      this.rainPositions[base + 3] = rx - 0.25;
      this.rainPositions[base + 4] = ry - 0.85;
      this.rainPositions[base + 5] = rz + 0.12;
    }
  }

  public setQuality(preset: QualityPreset): void {
    this.quality = preset;
    this.applyQualitySettings();
  }

  public setOverlayMode(mode: OverlayMode): void {
    this.overlayMode = mode;
    if (this.stateRef) {
      this.rebuildOverlayInstances(this.stateRef);
    }
  }

  public setVisualStyle(style: VisualStyle): void {
    this.visualStyle = style;
    if (this.terrainMatRef) {
      if (style === 'blueprint') {
        this.terrainMatRef.color.setHex(0xb4cde6);
        this.terrainMatRef.vertexColors = false;
      } else {
        this.terrainMatRef.color.setHex(0xffffff);
        this.terrainMatRef.vertexColors = true;
      }
      this.terrainMatRef.needsUpdate = true;
    }
    if (this.blueprintGrid) {
      this.blueprintGrid.visible = style === 'blueprint';
    }
  }

  private applyQualitySettings(): void {
    const dpr = window.devicePixelRatio || 1;
    if (this.quality === 'hemat') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.0));
      this.renderer.shadowMap.enabled = false;
    } else if (this.quality === 'standar') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.35));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      if (this.sunLight) {
        this.sunLight.shadow.mapSize.set(1024, 1024);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
    } else {
      this.renderer.setPixelRatio(Math.min(dpr, 1.75));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      if (this.sunLight) {
        this.sunLight.shadow.mapSize.set(2048, 2048);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
    }
  }

  public setTool(tool: ActiveTool): void {
    this.activeTool = tool;
    this.paintStartTile = null;
    this.rebuildPreview();
  }

  public rotateCamera(deltaDir: -1 | 1): void {
    this.targetYawIdx = (this.targetYawIdx + deltaDir + 4) % 4;
  }

  public zoomBy(factor: number): void {
    this.targetZoom = THREE.MathUtils.clamp(this.targetZoom * factor, 0.5, 2.7);
  }

  public focusCenter(state?: CityState): void {
    const s = state ?? this.stateRef;
    if (s) {
      const n = s.config.gridSize;
      const [wx, wz] = this.tileToWorld(n, Math.floor(n * 0.34), Math.floor(n * 0.52));
      this.targetPos.set(wx, 0, wz);
      this.currentPos.set(wx, 0, wz);
    } else {
      this.targetPos.set(0, 0, 0);
    }
    this.targetZoom = 1.28;
  }

  /**
   * Captures a high-res Sketchbook Postcard PNG without requiring preserveDrawingBuffer.
   */
  public capturePostcardDataUrl(state: CityState): string {
    this.renderer.render(this.scene, this.camera);
    const glCanvas = this.renderer.domElement;
    const out = document.createElement('canvas');
    const pad = 34;
    const footerH = 74;
    out.width = glCanvas.width + pad * 2;
    out.height = glCanvas.height + pad + footerH;
    const ctx = out.getContext('2d')!;

    // Cream postcard paper frame
    ctx.fillStyle = '#fbf3e2';
    ctx.fillRect(0, 0, out.width, out.height);

    ctx.drawImage(glCanvas, pad, pad);

    // Hand-drawn ink border around photo & outer card
    ctx.strokeStyle = '#2b221a';
    ctx.lineWidth = 4;
    ctx.strokeRect(pad, pad, glCanvas.width, glCanvas.height);
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, out.width - 16, out.height - 16);

    // Postcard caption & stamp
    ctx.fillStyle = '#2b221a';
    ctx.font = 'bold 24px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(
      `Salam dari ${state.config.cityName} (${state.config.districtName})`,
      pad + 6,
      glCanvas.height + pad + 34,
    );
    ctx.fillStyle = '#635343';
    ctx.font = 'bold 16px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(
      `NusaSketsa • Seed: ${state.config.seed} • ${state.metrics.population} Warga • Hari ke-${state.day}`,
      pad + 6,
      glCanvas.height + pad + 58,
    );

    return out.toDataURL('image/png');
  }

  public syncState(state: CityState): void {
    this.stateRef = state;
    const needsFullTerrain =
      state.config.gridSize !== this.lastGridSize ||
      state.config.resolvedBiome !== this.lastBiome ||
      this.terrainGroup.children.length === 0;

    if (needsFullTerrain) {
      this.lastGridSize = state.config.gridSize;
      this.lastBiome = state.config.resolvedBiome;
      this.clearDynamicLayers();
      this.buildTerrainMesh(state);
      this.buildTreeInstances(state);
      this.focusCenter(state);
    }

    if (state.version !== this.lastSyncedVersion || needsFullTerrain) {
      this.lastSyncedVersion = state.version;
      this.syncRoadsZonesBuildings(state);
      this.rebuildTreeInstances(state);
      this.rebuildStreetLampInstances(state);
      this.rebuildOverlayInstances(state);
      this.rebuildHazardInstances(state);
      this.rebuildFestivalAndPedestrians(state);
      this.syncVehiclesPool(state);
      this.syncTrainsAndBoatsPool(state);
    }
  }

  private clearDynamicLayers(): void {
    this.terrainGroup.clear();
    this.roadGroup.clear();
    this.railGroup.clear();
    this.zoneGroup.clear();
    this.buildingGroup.clear();
    this.treeGroup.clear();
    this.propGroup.clear();
    this.buildingMeshes.clear();
    this.roadMeshes.clear();
    this.railMeshes.clear();
    this.zoneMeshes.clear();
  }

  private tileToWorld(n: number, tx: number, tz: number): [number, number] {
    const half = ((n - 1) * TILE_SIZE) / 2;
    return [tx * TILE_SIZE - half, tz * TILE_SIZE - half];
  }

  private worldToTile(n: number, wx: number, wz: number): { x: number; z: number } | null {
    const half = ((n - 1) * TILE_SIZE) / 2;
    const tx = Math.round((wx + half) / TILE_SIZE);
    const tz = Math.round((wz + half) / TILE_SIZE);
    if (tx < 0 || tz < 0 || tx >= n || tz >= n) return null;
    return { x: tx, z: tz };
  }

  private buildTerrainMesh(state: CityState): void {
    const n = state.config.gridSize;
    const biome = BIOME_CATALOG[state.config.resolvedBiome];

    const cGrass = new THREE.Color(biome.grassColor);
    const cFertile = new THREE.Color(biome.fertileColor);
    const cHill = new THREE.Color(biome.hillColor);
    const cMountain = new THREE.Color('#959287');
    const cSand = new THREE.Color('#e2d2ad');
    const cBed = new THREE.Color('#86a49a');

    const cornerH = new Float32Array((n + 1) * (n + 1));
    const cornerC = new Array<THREE.Color>((n + 1) * (n + 1));

    const tileBaseColor = (t: TileData): THREE.Color => {
      if (t.terrain === 'deep_water' || t.terrain === 'water') return cBed;
      if (t.terrain === 'sand') return cSand;
      if (t.terrain === 'fertile') return cFertile;
      if (t.terrain === 'hill') return cHill;
      if (t.terrain === 'mountain') return cMountain;
      return cGrass;
    };

    for (let cz = 0; cz <= n; cz++) {
      for (let cx = 0; cx <= n; cx++) {
        let sumH = 0;
        let count = 0;
        let r = 0;
        let g = 0;
        let b = 0;
        let hasRoadNeighbor = false;

        for (const [ox, oz] of [
          [-1, -1],
          [0, -1],
          [-1, 0],
          [0, 0],
        ]) {
          const t = getTile(state, cx + ox, cz + oz);
          if (t) {
            sumH += t.elevation;
            const col = tileBaseColor(t);
            r += col.r;
            g += col.g;
            b += col.b;
            count++;
            if (t.road || t.hasRail) hasRoadNeighbor = true;
          }
        }
        const idx = cz * (n + 1) + cx;
        cornerH[idx] = hasRoadNeighbor ? 0.2 : sumH / Math.max(1, count);
        const avgCol = new THREE.Color(r / count, g / count, b / count);
        const organic = Math.sin(cx * 0.35 + cz * 0.22) * 0.015;
        avgCol.offsetHSL(0, 0, organic);
        cornerC[idx] = avgCol;
      }
    }

    const positions: number[] = [];
    const colors: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    const half = ((n - 1) * TILE_SIZE) / 2 + TILE_SIZE * 0.5;
    for (let cz = 0; cz <= n; cz++) {
      for (let cx = 0; cx <= n; cx++) {
        const wx = cx * TILE_SIZE - half;
        const wz = cz * TILE_SIZE - half;
        const idx = cz * (n + 1) + cx;
        positions.push(wx, cornerH[idx], wz);
        const col = cornerC[idx];
        colors.push(col.r, col.g, col.b);
        uvs.push(wx * 0.085, wz * 0.085);
      }
    }

    for (let z = 0; z < n; z++) {
      for (let x = 0; x < n; x++) {
        const a = z * (n + 1) + x;
        const b = a + 1;
        const c = (z + 1) * (n + 1) + x;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.visualStyle === 'blueprint' ? 0xb4cde6 : 0xffffff),
      vertexColors: this.visualStyle !== 'blueprint',
      map: getTerrainSketchTexture(),
      roughness: 0.96,
      metalness: 0.0,
    });
    this.terrainMatRef = terrainMat;

    const terrainMesh = new THREE.Mesh(geo, terrainMat);
    terrainMesh.receiveShadow = true;
    this.terrainGroup.add(terrainMesh);

    const gridHelper = new THREE.GridHelper(n * TILE_SIZE, n, 0x244970, 0x3b6591);
    gridHelper.position.y = 0.23;
    gridHelper.visible = this.visualStyle === 'blueprint';
    this.blueprintGrid = gridHelper;
    this.terrainGroup.add(gridHelper);

    const shorePoints: number[] = [];
    const hs = TILE_SIZE * 0.5;
    for (let z = 0; z < n; z++) {
      for (let x = 0; x < n; x++) {
        const t = state.grid[z * n + x];
        if (!isWater(t)) continue;
        const [wx, wz] = this.tileToWorld(n, x, z);
        const nbN = getTile(state, x, z - 1);
        const nbS = getTile(state, x, z + 1);
        const nbW = getTile(state, x - 1, z);
        const nbE = getTile(state, x + 1, z);
        if (nbN && !isWater(nbN)) shorePoints.push(wx - hs, 0.03, wz - hs, wx + hs, 0.03, wz - hs);
        if (nbS && !isWater(nbS)) shorePoints.push(wx - hs, 0.03, wz + hs, wx + hs, 0.03, wz + hs);
        if (nbW && !isWater(nbW)) shorePoints.push(wx - hs, 0.03, wz - hs, wx - hs, 0.03, wz + hs);
        if (nbE && !isWater(nbE)) shorePoints.push(wx + hs, 0.03, wz - hs, wx + hs, 0.03, wz + hs);
      }
    }
    if (shorePoints.length > 0) {
      const shoreGeo = new THREE.BufferGeometry();
      shoreGeo.setAttribute('position', new THREE.Float32BufferAttribute(shorePoints, 3));
      this.terrainGroup.add(
        new THREE.LineSegments(
          shoreGeo,
          new THREE.LineBasicMaterial({ color: 0x3b352a, transparent: true, opacity: 0.55 }),
        ),
      );
    }

    const mapSpan = n * TILE_SIZE;
    const inset = mapSpan * 0.44;
    const borderPts = [
      new THREE.Vector3(-inset, 0.24, -inset),
      new THREE.Vector3(inset, 0.24, -inset),
      new THREE.Vector3(inset, 0.24, inset),
      new THREE.Vector3(-inset, 0.24, inset),
      new THREE.Vector3(-inset, 0.24, -inset),
    ];
    const borderGeo = new THREE.BufferGeometry().setFromPoints(borderPts);
    const borderLine = new THREE.Line(
      borderGeo,
      new THREE.LineDashedMaterial({
        color: 0x332b22,
        dashSize: 1.1,
        gapSize: 0.7,
        transparent: true,
        opacity: 0.48,
      }),
    );
    borderLine.computeLineDistances();
    this.terrainGroup.add(borderLine);

    const baseBox = new THREE.Mesh(
      new THREE.BoxGeometry(mapSpan + 0.5, 0.8, mapSpan + 0.5),
      new THREE.MeshStandardMaterial({
        color: 0xc2a984,
        map: getPaperGrainTexture(),
        roughness: 0.95,
      }),
    );
    baseBox.position.set(0, -0.78, 0);
    baseBox.receiveShadow = true;
    this.terrainGroup.add(baseBox);

    const waterGeo = new THREE.PlaneGeometry(mapSpan - 0.1, mapSpan - 0.1);
    const waterMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(biome.waterColor),
      map: this.waterTex,
      transparent: true,
      opacity: 0.85,
      roughness: 0.35,
      metalness: 0.05,
    });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.y = -0.01;
    water.receiveShadow = true;
    this.terrainGroup.add(water);
  }

  private treeTrunks: Record<TreeType, THREE.InstancedMesh | null> = {
    kelapa: null,
    beringin: null,
    cemara: null,
  };
  private treeCrowns: Record<TreeType, THREE.InstancedMesh | null> = {
    kelapa: null,
    beringin: null,
    cemara: null,
  };
  private treeOutlines: Record<TreeType, THREE.InstancedMesh | null> = {
    kelapa: null,
    beringin: null,
    cemara: null,
  };
  private lampPoles: THREE.InstancedMesh | null = null;
  private lampHeads: THREE.InstancedMesh | null = null;

  private buildTreeInstances(state: CityState): void {
    this.treeGroup.clear();
    this.propGroup.clear();
    const maxTrees = state.grid.length * 2;
    const paper = getPaperGrainTexture();
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x714b30, map: paper, roughness: 0.95 });
    const inkOutlineMat = new THREE.MeshBasicMaterial({
      color: 0x241d15,
      side: THREE.BackSide,
    });

    const kTrunkGeo = new THREE.CylinderGeometry(0.06, 0.1, 1.0, 5);
    const kCrownGeo = new THREE.ConeGeometry(0.52, 0.35, 6);
    const bTrunkGeo = new THREE.CylinderGeometry(0.09, 0.13, 0.45, 5);
    const bCrownGeo = new THREE.DodecahedronGeometry(0.48, 0);
    const cTrunkGeo = new THREE.CylinderGeometry(0.06, 0.09, 0.36, 5);
    const cCrownGeo = new THREE.ConeGeometry(0.38, 1.08, 6);

    const kTrunk = new THREE.InstancedMesh(kTrunkGeo, trunkMat, maxTrees);
    const kCrown = new THREE.InstancedMesh(
      kCrownGeo,
      new THREE.MeshStandardMaterial({ color: 0xffffff, map: paper, roughness: 0.9 }),
      maxTrees,
    );
    const kOut = new THREE.InstancedMesh(kCrownGeo, inkOutlineMat, maxTrees);

    const bTrunk = new THREE.InstancedMesh(bTrunkGeo, trunkMat, maxTrees);
    const bCrown = new THREE.InstancedMesh(
      bCrownGeo,
      new THREE.MeshStandardMaterial({ color: 0xffffff, map: paper, roughness: 0.92 }),
      maxTrees,
    );
    const bOut = new THREE.InstancedMesh(bCrownGeo, inkOutlineMat, maxTrees);

    const cTrunk = new THREE.InstancedMesh(cTrunkGeo, trunkMat, maxTrees);
    const cCrown = new THREE.InstancedMesh(
      cCrownGeo,
      new THREE.MeshStandardMaterial({ color: 0xffffff, map: paper, roughness: 0.92 }),
      maxTrees,
    );
    const cOut = new THREE.InstancedMesh(cCrownGeo, inkOutlineMat, maxTrees);

    for (const m of [kTrunk, kCrown, bTrunk, bCrown, cTrunk, cCrown]) {
      m.castShadow = true;
      m.receiveShadow = true;
      m.count = 0;
      this.treeGroup.add(m);
    }
    for (const m of [kOut, bOut, cOut]) {
      m.count = 0;
      this.treeGroup.add(m);
    }

    this.treeTrunks = { kelapa: kTrunk, beringin: bTrunk, cemara: cTrunk };
    this.treeCrowns = { kelapa: kCrown, beringin: bCrown, cemara: cCrown };
    this.treeOutlines = { kelapa: kOut, beringin: bOut, cemara: cOut };

    const maxLamps = state.grid.length;
    this.lampPoles = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.025, 0.032, 0.7, 5),
      new THREE.MeshStandardMaterial({ color: 0x3b332b, roughness: 0.8 }),
      maxLamps,
    );
    this.lampHeads = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.11, 0.06, 0.11),
      new THREE.MeshStandardMaterial({ color: 0xf7df94, emissive: 0x6b5220, roughness: 0.5 }),
      maxLamps,
    );
    this.lampPoles.count = 0;
    this.lampHeads.count = 0;
    this.propGroup.add(this.lampPoles, this.lampHeads);

    this.rebuildTreeInstances(state);
    this.rebuildStreetLampInstances(state);
  }

  private rebuildTreeInstances(state: CityState): void {
    const n = state.config.gridSize;
    const counts: Record<TreeType, number> = { kelapa: 0, beringin: 0, cemara: 0 };

    const pineShades = [0x447144, 0x3a633b, 0x4f7d49];
    const leafShades = [0x6f9e4c, 0x89b057, 0x9bbd5f, 0x5c8c46];
    const accentShades = [0xd66b43, 0xdf8e9c];

    for (let i = 0; i < state.grid.length; i++) {
      const tile = state.grid[i];
      if (!tile.tree || tile.road || tile.hasRail || tile.building || tile.zone) continue;

      const [wx, wz] = this.tileToWorld(n, tile.x, tile.z);
      const subCount = tile.tree === 'kelapa' ? 1 : 2;

      for (let sub = 0; sub < subCount; sub++) {
        const idx = counts[tile.tree]++;
        if (idx >= state.grid.length * 2) continue;

        const hash = tile.x * 53 + tile.z * 19 + sub * 71;
        const jitterX = ((hash % 13) - 6) * 0.095;
        const jitterZ = (((tile.x * 29 + tile.z * 67 + sub * 43) % 13) - 6) * 0.095;
        const scale = 0.8 + ((hash % 9) * 0.065);
        const yaw = (hash % 12) * 0.52;

        const trunk = this.treeTrunks[tile.tree]!;
        const crown = this.treeCrowns[tile.tree]!;
        const outline = this.treeOutlines[tile.tree]!;

        const groundY = tile.elevation;

        if (tile.tree === 'kelapa') {
          this.tmpObj.position.set(wx + jitterX, groundY + 0.45 * scale, wz + jitterZ);
          this.tmpObj.rotation.set(0.08, yaw, 0.06);
          this.tmpObj.scale.setScalar(scale);
          this.tmpObj.updateMatrix();
          trunk.setMatrixAt(idx, this.tmpObj.matrix);

          this.tmpObj.position.set(wx + jitterX + 0.04, groundY + 0.92 * scale, wz + jitterZ + 0.03);
          this.tmpObj.rotation.set(0, yaw, 0);
          this.tmpObj.scale.setScalar(scale);
          this.tmpObj.updateMatrix();
          crown.setMatrixAt(idx, this.tmpObj.matrix);
          this.tmpColor.setHex(0x649f4f);
          crown.setColorAt(idx, this.tmpColor);

          this.tmpObj.scale.setScalar(scale * 1.09);
          this.tmpObj.updateMatrix();
          outline.setMatrixAt(idx, this.tmpObj.matrix);
        } else if (tile.tree === 'beringin') {
          this.tmpObj.position.set(wx + jitterX, groundY + 0.2 * scale, wz + jitterZ);
          this.tmpObj.rotation.set(0, yaw, 0);
          this.tmpObj.scale.setScalar(scale);
          this.tmpObj.updateMatrix();
          trunk.setMatrixAt(idx, this.tmpObj.matrix);

          this.tmpObj.position.set(wx + jitterX, groundY + 0.54 * scale, wz + jitterZ);
          this.tmpObj.scale.set(scale * 1.15, scale * 0.9, scale * 1.15);
          this.tmpObj.updateMatrix();
          crown.setMatrixAt(idx, this.tmpObj.matrix);

          const isAccent = hash % 19 === 0;
          const colHex = isAccent
            ? accentShades[hash % accentShades.length]
            : leafShades[hash % leafShades.length];
          this.tmpColor.setHex(colHex);
          crown.setColorAt(idx, this.tmpColor);

          this.tmpObj.scale.set(scale * 1.25, scale * 0.99, scale * 1.25);
          this.tmpObj.updateMatrix();
          outline.setMatrixAt(idx, this.tmpObj.matrix);
        } else {
          this.tmpObj.position.set(wx + jitterX, groundY + 0.16 * scale, wz + jitterZ);
          this.tmpObj.rotation.set(0, yaw, 0);
          this.tmpObj.scale.setScalar(scale);
          this.tmpObj.updateMatrix();
          trunk.setMatrixAt(idx, this.tmpObj.matrix);

          this.tmpObj.position.set(wx + jitterX, groundY + 0.68 * scale, wz + jitterZ);
          this.tmpObj.scale.setScalar(scale);
          this.tmpObj.updateMatrix();
          crown.setMatrixAt(idx, this.tmpObj.matrix);
          this.tmpColor.setHex(pineShades[hash % pineShades.length]);
          crown.setColorAt(idx, this.tmpColor);

          this.tmpObj.scale.setScalar(scale * 1.09);
          this.tmpObj.updateMatrix();
          outline.setMatrixAt(idx, this.tmpObj.matrix);
        }
      }
    }

    (['kelapa', 'beringin', 'cemara'] as TreeType[]).forEach((k) => {
      const t = this.treeTrunks[k];
      const c = this.treeCrowns[k];
      const o = this.treeOutlines[k];
      if (t && c && o) {
        t.count = counts[k];
        c.count = counts[k];
        o.count = counts[k];
        t.instanceMatrix.needsUpdate = true;
        c.instanceMatrix.needsUpdate = true;
        o.instanceMatrix.needsUpdate = true;
        if (c.instanceColor) c.instanceColor.needsUpdate = true;
      }
    });
  }

  private rebuildStreetLampInstances(state: CityState): void {
    if (!this.lampPoles || !this.lampHeads) return;
    const n = state.config.gridSize;
    let count = 0;

    for (let i = 0; i < state.grid.length; i++) {
      const tile = state.grid[i];
      if (!tile.road || tile.road === 'kampung') continue;
      if ((tile.x + tile.z) % 2 !== 0) continue;
      if (count >= state.grid.length) break;

      const [wx, wz] = this.tileToWorld(n, tile.x, tile.z);
      const lx = wx + 0.82;
      const lz = wz - 0.82;

      this.tmpObj.position.set(lx, tile.elevation + 0.35, lz);
      this.tmpObj.rotation.set(0, 0, 0);
      this.tmpObj.scale.set(1, 1, 1);
      this.tmpObj.updateMatrix();
      this.lampPoles.setMatrixAt(count, this.tmpObj.matrix);

      this.tmpObj.position.set(lx, tile.elevation + 0.72, lz);
      this.tmpObj.updateMatrix();
      this.lampHeads.setMatrixAt(count, this.tmpObj.matrix);
      count++;
    }

    this.lampPoles.count = count;
    this.lampHeads.count = count;
    this.lampPoles.instanceMatrix.needsUpdate = true;
    this.lampHeads.instanceMatrix.needsUpdate = true;
  }

  private rebuildOverlayInstances(state: CityState): void {
    if (this.overlayMode === 'none') {
      this.overlayMesh.count = 0;
      return;
    }

    const n = state.config.gridSize;
    let count = 0;

    for (let i = 0; i < state.grid.length && count < 52 * 52; i++) {
      const t = state.grid[i];
      if (isWater(t)) continue;

      let show = false;
      if (this.overlayMode === 'traffic') {
        if (t.road) {
          show = true;
          if (t.trafficLoad < 0.38) this.tmpColor.setHex(0x57a852);
          else if (t.trafficLoad < 0.72) this.tmpColor.setHex(0xe5af3c);
          else this.tmpColor.setHex(0xd4463c);
        }
      } else if (this.overlayMode === 'land_value') {
        show = true;
        const f = THREE.MathUtils.clamp((t.landValue - 35) / 60, 0, 1);
        this.tmpColor.setRGB(1 - f * 0.65, 0.45 + f * 0.42, 0.3);
      } else if (this.overlayMode === 'services') {
        show = true;
        const f = THREE.MathUtils.clamp(t.serviceScore / 100, 0, 1);
        this.tmpColor.setRGB(0.82 - f * 0.55, 0.45 + f * 0.35, 0.4 + f * 0.55);
      } else if (this.overlayMode === 'utilities') {
        if (t.building || t.zone) {
          show = true;
          if (t.powered && t.watered) this.tmpColor.setHex(0x57a852);
          else if (t.powered || t.watered) this.tmpColor.setHex(0xe29b3b);
          else this.tmpColor.setHex(0xd4463c);
        }
      }

      if (!show) continue;
      const [wx, wz] = this.tileToWorld(n, t.x, t.z);
      this.tmpObj.position.set(wx, t.elevation + 0.055, wz);
      this.tmpObj.rotation.set(0, 0, 0);
      this.tmpObj.scale.set(1, 1, 1);
      this.tmpObj.updateMatrix();
      this.overlayMesh.setMatrixAt(count, this.tmpObj.matrix);
      this.overlayMesh.setColorAt(count, this.tmpColor);
      count++;
    }

    this.overlayMesh.count = count;
    this.overlayMesh.instanceMatrix.needsUpdate = true;
    if (this.overlayMesh.instanceColor) this.overlayMesh.instanceColor.needsUpdate = true;
  }

  private rebuildHazardInstances(state: CityState): void {
    const n = state.config.gridSize;
    let floodCount = 0;
    this.firePositions = [];

    for (let i = 0; i < state.grid.length; i++) {
      const t = state.grid[i];
      if (t.flooded && floodCount < 52 * 52) {
        const [wx, wz] = this.tileToWorld(n, t.x, t.z);
        this.tmpObj.position.set(wx, t.elevation + 0.045, wz);
        this.tmpObj.rotation.set(0, 0, 0);
        this.tmpObj.scale.set(1, 1, 1);
        this.tmpObj.updateMatrix();
        this.floodOverlayMesh.setMatrixAt(floodCount++, this.tmpObj.matrix);
      }
      if (t.building?.onFire && this.firePositions.length < 64) {
        const [wx, wz] = this.tileToWorld(n, t.x, t.z);
        this.firePositions.push({ x: wx, y: t.elevation + 1.25, z: wz });
      }
    }

    this.floodOverlayMesh.count = floodCount;
    this.floodOverlayMesh.instanceMatrix.needsUpdate = true;
    if (this.firePositions.length === 0) {
      this.fireHazardMesh.count = 0;
    }
  }

  private syncRoadsZonesBuildings(state: CityState): void {
    const n = state.config.gridSize;
    const seenRoads = new Set<number>();
    const seenRails = new Set<number>();
    const seenZones = new Set<number>();
    const seenBuildings = new Set<number>();

    for (let i = 0; i < state.grid.length; i++) {
      const tile = state.grid[i];
      const [wx, wz] = this.tileToWorld(n, tile.x, tile.z);

      if (tile.road) {
        seenRoads.add(i);
        const mask = getRoadMask(state, tile.x, tile.z);
        const rCorner = tile.roundaboutCorner ?? -1;
        const key = `${tile.road}:${mask}:${rCorner}:${tile.isBridge ? 1 : 0}:${tile.elevation.toFixed(2)}`;
        const existing = this.roadMeshes.get(i);
        if (!existing || existing.key !== key) {
          if (existing) this.roadGroup.remove(existing.obj);
          const holder = new THREE.Group();
          holder.position.set(wx, tile.elevation + 0.025, wz);

          const tex =
            tile.roundaboutCorner !== null && tile.roundaboutCorner !== undefined
              ? getRoundaboutCornerTexture(tile.roundaboutCorner)
              : getRoadTexture(tile.road, mask, tile.isBridge);
          const roadMat = new THREE.MeshStandardMaterial({
            map: tex,
            roughness: 0.94,
            metalness: 0.0,
          });
          const quad = new THREE.Mesh(this.planeGeo, roadMat);
          quad.rotation.x = -Math.PI / 2;
          quad.receiveShadow = true;
          holder.add(quad);

          // Central roundabout monument / fountain anchored on NW corner (0)
          if (tile.roundaboutCorner === 0) {
            const fountainBase = new THREE.Mesh(
              new THREE.CylinderGeometry(0.45, 0.52, 0.24, 10),
              new THREE.MeshStandardMaterial({ color: 0xe8dec9, roughness: 0.9 }),
            );
            fountainBase.position.set(TILE_SIZE * 0.5, 0.14, TILE_SIZE * 0.5);
            const fountainWater = new THREE.Mesh(
              new THREE.CylinderGeometry(0.32, 0.32, 0.28, 10),
              new THREE.MeshStandardMaterial({ color: 0x62adc4, roughness: 0.4 }),
            );
            fountainWater.position.set(TILE_SIZE * 0.5, 0.18, TILE_SIZE * 0.5);
            const spire = new THREE.Mesh(
              new THREE.ConeGeometry(0.14, 0.65, 6),
              new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.8 }),
            );
            spire.position.set(TILE_SIZE * 0.5, 0.58, TILE_SIZE * 0.5);
            holder.add(fountainBase, fountainWater, spire);
          }

          if (tile.isBridge) {
            const deck = new THREE.Mesh(
              new THREE.BoxGeometry(TILE_SIZE, 0.14, TILE_SIZE),
              new THREE.MeshStandardMaterial({ color: 0xb59164, roughness: 0.95 }),
            );
            deck.position.y = -0.075;
            deck.castShadow = true;
            holder.add(deck);
          }

          this.roadGroup.add(holder);
          this.roadMeshes.set(i, { key, obj: holder });
        }
      }

      if (tile.hasRail) {
        seenRails.add(i);
        const mask = getRailMask(state, tile.x, tile.z);
        const overRoad = !!tile.road;
        const key = `${mask}:${overRoad ? 1 : 0}:${tile.isBridge ? 1 : 0}`;
        const existing = this.railMeshes.get(i);
        if (!existing || existing.key !== key) {
          if (existing) this.railGroup.remove(existing.mesh);
          const tex = getRailTexture(mask, overRoad, tile.isBridge);
          const railMat = new THREE.MeshStandardMaterial({
            map: tex,
            transparent: overRoad,
            roughness: 0.92,
            metalness: 0.08,
          });
          const mesh = new THREE.Mesh(this.planeGeo, railMat);
          mesh.rotation.x = -Math.PI / 2;
          mesh.position.set(wx, tile.elevation + (overRoad ? 0.036 : 0.026), wz);
          mesh.receiveShadow = true;
          this.railGroup.add(mesh);
          this.railMeshes.set(i, { key, mesh });
        }
      }

      if (tile.zone && !tile.building && !tile.road && !tile.hasRail) {
        seenZones.add(i);
        const existing = this.zoneMeshes.get(i);
        if (!existing || existing.zone !== tile.zone) {
          if (existing) this.zoneGroup.remove(existing.mesh);
          const mat = new THREE.MeshBasicMaterial({
            map: getZoneTexture(tile.zone),
            transparent: true,
            depthWrite: false,
          });
          const mesh = new THREE.Mesh(this.planeGeo, mat);
          mesh.rotation.x = -Math.PI / 2;
          mesh.position.set(wx, tile.elevation + 0.028, wz);
          this.zoneGroup.add(mesh);
          this.zoneMeshes.set(i, { zone: tile.zone, mesh });
        }
      }

      if (tile.building) {
        seenBuildings.add(i);
        const isCityHall = tile.building.id === 'balai_kota';
        const bKey = `${tile.building.id}:${tile.building.rotation}:${isCityHall ? state.config.cityName : ''}`;
        const existing = this.buildingMeshes.get(i);
        if (!existing || existing.mesh.userData.bKey !== bKey) {
          if (existing) this.buildingGroup.remove(existing.mesh);
          const mesh = getBuildingInstance(tile.building.id);
          mesh.userData.bKey = bKey;
          mesh.position.set(wx, tile.elevation, wz);
          const rotMap = [Math.PI, Math.PI / 2, 0, -Math.PI / 2];
          mesh.rotation.y = rotMap[tile.building.rotation];
          mesh.scale.set(1, 0.05, 1);

          if (isCityHall) {
            const bannerMat = new THREE.SpriteMaterial({
              map: getCityNameBannerTexture(state.config.cityName),
              transparent: true,
              depthTest: false,
            });
            const sprite = new THREE.Sprite(bannerMat);
            sprite.position.set(0, 2.35, 0);
            sprite.scale.set(3.2, 0.92, 1);
            sprite.renderOrder = 25;
            mesh.add(sprite);
          }

          this.buildingGroup.add(mesh);
          this.buildingMeshes.set(i, { mesh, age: 0 });
        }
      }
    }

    for (const [idx, entry] of this.roadMeshes) {
      if (!seenRoads.has(idx)) {
        this.roadGroup.remove(entry.obj);
        this.roadMeshes.delete(idx);
      }
    }
    for (const [idx, entry] of this.railMeshes) {
      if (!seenRails.has(idx)) {
        this.railGroup.remove(entry.mesh);
        this.railMeshes.delete(idx);
      }
    }
    for (const [idx, entry] of this.zoneMeshes) {
      if (!seenZones.has(idx)) {
        this.zoneGroup.remove(entry.mesh);
        this.zoneMeshes.delete(idx);
      }
    }
    for (const [idx, entry] of this.buildingMeshes) {
      if (!seenBuildings.has(idx)) {
        this.buildingGroup.remove(entry.mesh);
        this.buildingMeshes.delete(idx);
      }
    }
  }

  private syncVehiclesPool(state: CityState): void {
    const roadTiles: TileData[] = [];
    for (let i = 0; i < state.grid.length; i++) {
      const t = state.grid[i];
      if (t.road && t.roadConnected) roadTiles.push(t);
    }
    if (roadTiles.length === 0) {
      this.vehicles = [];
      return;
    }

    const targetCount = Math.min(
      this.maxVehicles,
      Math.max(2, Math.min(Math.ceil(roadTiles.length * 0.45), 6 + Math.floor(state.metrics.population / 8))),
    );

    const palette = [0xd95f4b, 0x4b8ec2, 0xe2b144, 0xf2ebe0, 0x5c9c6b];
    while (this.vehicles.length < targetCount) {
      const pick = roadTiles[(this.vehicles.length * 5) % roadTiles.length];
      const kind = (this.vehicles.length % 3) as 0 | 1 | 2;
      this.vehicles.push({
        x: pick.x,
        z: pick.z,
        dir: (this.vehicles.length % 4) as 0 | 1 | 2 | 3,
        progress: (this.vehicles.length * 0.37) % 1,
        speed: kind === 2 ? 0.65 : kind === 1 ? 0.85 : 1.05,
        kind,
        colorHex: kind === 1 ? 0x3b8bc2 : kind === 2 ? 0xd9873b : palette[this.vehicles.length % palette.length],
      });
    }
    if (this.vehicles.length > targetCount) {
      this.vehicles.length = targetCount;
    }
  }

  private syncTrainsAndBoatsPool(state: CityState): void {
    const railTiles: TileData[] = [];
    const waterTiles: TileData[] = [];
    let hasHarbor = false;

    for (let i = 0; i < state.grid.length; i++) {
      const t = state.grid[i];
      if (t.hasRail) railTiles.push(t);
      if (isWater(t) && !t.road) waterTiles.push(t);
      if (t.building?.id === 'pelabuhan' || t.building?.id === 'pantai_wisata') hasHarbor = true;
    }

    if (railTiles.length >= 2) {
      const wantTrains = Math.min(this.maxTrains, Math.max(1, Math.floor(railTiles.length / 6)));
      while (this.trains.length < wantTrains) {
        const pick = railTiles[(this.trains.length * 7) % railTiles.length];
        this.trains.push({
          x: pick.x,
          z: pick.z,
          dir: 1,
          progress: (this.trains.length * 0.3) % 1,
          speed: 1.35,
          kind: 0,
          colorHex: this.trains.length % 2 === 0 ? 0xc84a3c : 0xf2e7d0,
        });
      }
      if (this.trains.length > wantTrains) this.trains.length = wantTrains;
    } else {
      this.trains = [];
    }

    if (waterTiles.length >= 6) {
      const wantBoats = Math.min(this.maxBoats, hasHarbor ? 6 : 2);
      while (this.boats.length < wantBoats) {
        const pick = waterTiles[(this.boats.length * 13) % waterTiles.length];
        this.boats.push({
          x: pick.x,
          z: pick.z,
          dir: (this.boats.length % 4) as 0 | 1 | 2 | 3,
          progress: 0.5,
          speed: 0.42,
          kind: 0,
          colorHex: this.boats.length % 2 === 0 ? 0x9c683c : 0xf4ede0,
        });
      }
      if (this.boats.length > wantBoats) this.boats.length = wantBoats;
    } else {
      this.boats = [];
    }
  }

  private updateVehicles(dt: number): void {
    const state = this.stateRef;
    if (!state || state.speed === 0) return;

    const n = state.config.gridSize;
    const speedMult = state.speed === 1 ? 1 : state.speed === 2 ? 1.8 : 2.8;

    // 1. Road vehicles
    if (this.vehicles.length > 0) {
      let visible = 0;
      for (let i = 0; i < this.vehicles.length; i++) {
        const v = this.vehicles[i];
        const curTile = getTile(state, v.x, v.z);
        if (!curTile || !curTile.road) {
          const fallback = state.grid.find((t) => t.road && t.roadConnected);
          if (!fallback) continue;
          v.x = fallback.x;
          v.z = fallback.z;
          v.progress = 0;
        }

        v.progress += dt * v.speed * speedMult;
        if (v.progress >= 1) {
          v.progress -= 1;
          const candidates: Array<0 | 1 | 2 | 3> = [
            v.dir,
            ((v.dir + 1) % 4) as 0 | 1 | 2 | 3,
            ((v.dir + 3) % 4) as 0 | 1 | 2 | 3,
          ];
          const valid = candidates.filter((d) => {
            const nb = getTile(state, v.x + DIR_VEC[d][0], v.z + DIR_VEC[d][1]);
            return !!(nb && nb.road);
          });
          if (valid.length > 0) {
            const chosen =
              valid.includes(v.dir) && Math.random() < 0.65
                ? v.dir
                : valid[Math.floor(Math.random() * valid.length)];
            v.dir = chosen;
            v.x += DIR_VEC[chosen][0];
            v.z += DIR_VEC[chosen][1];
          } else {
            const rev = ((v.dir + 2) % 4) as 0 | 1 | 2 | 3;
            const nbRev = getTile(state, v.x + DIR_VEC[rev][0], v.z + DIR_VEC[rev][1]);
            if (nbRev && nbRev.road) {
              v.dir = rev;
              v.x += DIR_VEC[rev][0];
              v.z += DIR_VEC[rev][1];
            }
          }
        }

        const tile = getTile(state, v.x, v.z);
        if (!tile) continue;
        const [wx, wz] = this.tileToWorld(n, v.x, v.z);
        const dx = DIR_VEC[v.dir][0];
        const dz = DIR_VEC[v.dir][1];
        const leftX = dz;
        const leftZ = -dx;
        const laneOffset = 0.24;
        const along = (v.progress - 0.5) * TILE_SIZE;
        const px = wx + dx * along + leftX * laneOffset;
        const pz = wz + dz * along + leftZ * laneOffset;
        const py = tile.elevation + 0.14;

        const yaw = Math.atan2(dx, dz);
        this.tmpObj.position.set(px, py, pz);
        this.tmpObj.rotation.set(0, yaw, 0);
        this.tmpObj.scale.set(
          v.kind === 2 ? 1.1 : 0.95,
          v.kind === 1 ? 1.15 : v.kind === 2 ? 1.2 : 0.95,
          v.kind === 1 ? 1.22 : v.kind === 2 ? 1.28 : 1.0,
        );
        this.tmpObj.updateMatrix();
        this.vehicleMesh.setMatrixAt(visible, this.tmpObj.matrix);
        this.tmpColor.setHex(v.colorHex);
        this.vehicleMesh.setColorAt(visible, this.tmpColor);

        this.tmpObj.position.set(px, py + 0.15, pz);
        this.tmpObj.updateMatrix();
        this.vehicleRoofMesh.setMatrixAt(visible, this.tmpObj.matrix);
        this.tmpColor.setHex(v.kind === 2 ? 0xf2ece1 : v.colorHex);
        this.vehicleRoofMesh.setColorAt(visible, this.tmpColor);
        visible++;
      }

      this.vehicleMesh.count = visible;
      this.vehicleRoofMesh.count = visible;
      this.vehicleMesh.instanceMatrix.needsUpdate = true;
      this.vehicleRoofMesh.instanceMatrix.needsUpdate = true;
      if (this.vehicleMesh.instanceColor) this.vehicleMesh.instanceColor.needsUpdate = true;
      if (this.vehicleRoofMesh.instanceColor) this.vehicleRoofMesh.instanceColor.needsUpdate = true;
    } else {
      this.vehicleMesh.count = 0;
      this.vehicleRoofMesh.count = 0;
    }

    // 2. KRL Trains
    if (this.trains.length > 0) {
      let tCount = 0;
      for (let i = 0; i < this.trains.length; i++) {
        const tr = this.trains[i];
        const cur = getTile(state, tr.x, tr.z);
        if (!cur || !cur.hasRail) continue;

        tr.progress += dt * tr.speed * speedMult;
        if (tr.progress >= 1) {
          tr.progress -= 1;
          const candidates: Array<0 | 1 | 2 | 3> = [
            tr.dir,
            ((tr.dir + 1) % 4) as 0 | 1 | 2 | 3,
            ((tr.dir + 3) % 4) as 0 | 1 | 2 | 3,
          ];
          const valid = candidates.filter((d) => {
            const nb = getTile(state, tr.x + DIR_VEC[d][0], tr.z + DIR_VEC[d][1]);
            return !!(nb && nb.hasRail);
          });
          if (valid.length > 0) {
            const chosen = valid.includes(tr.dir) ? tr.dir : valid[0];
            tr.dir = chosen;
            tr.x += DIR_VEC[chosen][0];
            tr.z += DIR_VEC[chosen][1];
          } else {
            const rev = ((tr.dir + 2) % 4) as 0 | 1 | 2 | 3;
            const nbRev = getTile(state, tr.x + DIR_VEC[rev][0], tr.z + DIR_VEC[rev][1]);
            if (nbRev && nbRev.hasRail) {
              tr.dir = rev;
              tr.x += DIR_VEC[rev][0];
              tr.z += DIR_VEC[rev][1];
            }
          }
        }

        const tile = getTile(state, tr.x, tr.z);
        if (!tile) continue;
        const [wx, wz] = this.tileToWorld(n, tr.x, tr.z);
        const dx = DIR_VEC[tr.dir][0];
        const dz = DIR_VEC[tr.dir][1];
        const along = (tr.progress - 0.5) * TILE_SIZE;
        this.tmpObj.position.set(wx + dx * along, tile.elevation + 0.22, wz + dz * along);
        this.tmpObj.rotation.set(0, Math.atan2(dx, dz), 0);
        this.tmpObj.scale.set(1, 1, 1);
        this.tmpObj.updateMatrix();
        this.trainMesh.setMatrixAt(tCount, this.tmpObj.matrix);
        this.tmpColor.setHex(tr.colorHex);
        this.trainMesh.setColorAt(tCount, this.tmpColor);
        tCount++;
      }
      this.trainMesh.count = tCount;
      this.trainMesh.instanceMatrix.needsUpdate = true;
      if (this.trainMesh.instanceColor) this.trainMesh.instanceColor.needsUpdate = true;
    } else {
      this.trainMesh.count = 0;
    }

    // 3. Nusantara Boats
    if (this.boats.length > 0) {
      let bCount = 0;
      for (let i = 0; i < this.boats.length; i++) {
        const bt = this.boats[i];
        bt.progress += dt * bt.speed * speedMult;
        if (bt.progress >= 1) {
          bt.progress -= 1;
          const candidates: Array<0 | 1 | 2 | 3> = [
            bt.dir,
            ((bt.dir + 1) % 4) as 0 | 1 | 2 | 3,
            ((bt.dir + 3) % 4) as 0 | 1 | 2 | 3,
          ];
          const valid = candidates.filter((d) => {
            const nb = getTile(state, bt.x + DIR_VEC[d][0], bt.z + DIR_VEC[d][1]);
            return !!(nb && isWater(nb) && !nb.road && !nb.hasRail);
          });
          if (valid.length > 0) {
            const chosen = valid.includes(bt.dir) && Math.random() < 0.7 ? bt.dir : valid[Math.floor(Math.random() * valid.length)];
            bt.dir = chosen;
            bt.x += DIR_VEC[chosen][0];
            bt.z += DIR_VEC[chosen][1];
          } else {
            bt.dir = ((bt.dir + 2) % 4) as 0 | 1 | 2 | 3;
          }
        }
        const tile = getTile(state, bt.x, bt.z);
        if (!tile) continue;
        const [wx, wz] = this.tileToWorld(n, bt.x, bt.z);
        const dx = DIR_VEC[bt.dir][0];
        const dz = DIR_VEC[bt.dir][1];
        const along = (bt.progress - 0.5) * TILE_SIZE;
        this.tmpObj.position.set(wx + dx * along, 0.08, wz + dz * along);
        this.tmpObj.rotation.set(0, Math.atan2(dx, dz), 0);
        this.tmpObj.scale.set(1, 1, 1);
        this.tmpObj.updateMatrix();
        this.boatMesh.setMatrixAt(bCount, this.tmpObj.matrix);
        this.tmpColor.setHex(bt.colorHex);
        this.boatMesh.setColorAt(bCount, this.tmpColor);
        bCount++;
      }
      this.boatMesh.count = bCount;
      this.boatMesh.instanceMatrix.needsUpdate = true;
      if (this.boatMesh.instanceColor) this.boatMesh.instanceColor.needsUpdate = true;
    } else {
      this.boatMesh.count = 0;
    }
  }

  private updateLightingAndWeather(state: CityState, dt: number, nowMs: number): void {
    let hour = state.hour;
    if (state.timeMode === 'pagi') hour = 7.5;
    else if (state.timeMode === 'siang') hour = 12.5;
    else if (state.timeMode === 'senja') hour = 17.5;
    else if (state.timeMode === 'malam') hour = 22;

    if (hour >= 6 && hour < 9) {
      this.tmpSkyColor.setHex(0xf5e8cf);
      this.tmpDayColor.setHex(0xffe7bd);
      this.sunLight.intensity = 2.05;
      this.hemiLight.intensity = 1.45;
    } else if (hour >= 9 && hour < 16.5) {
      this.tmpSkyColor.setHex(0xf1e5cf);
      this.tmpDayColor.setHex(0xfff5de);
      this.sunLight.intensity = 2.25;
      this.hemiLight.intensity = 1.72;
    } else if (hour >= 16.5 && hour < 19) {
      this.tmpSkyColor.setHex(0xe8c7a3);
      this.tmpDayColor.setHex(0xffb578);
      this.sunLight.intensity = 1.75;
      this.hemiLight.intensity = 1.15;
    } else {
      this.tmpSkyColor.setHex(0x324052);
      this.tmpDayColor.setHex(0x88a4cc);
      this.sunLight.intensity = 0.85;
      this.hemiLight.intensity = 0.78;
    }

    if (this.visualStyle === 'blueprint') {
      this.tmpSkyColor.setHex(0xd6e6f5);
      this.tmpDayColor.setHex(0xf2f8ff);
      this.sunLight.intensity = 1.65;
      this.hemiLight.intensity = 1.6;
    } else if (state.weather === 'mendung') {
      this.tmpSkyColor.lerp(this.tmpColor.setHex(0xcbc8be), 0.32);
      this.sunLight.intensity *= 0.82;
    } else if (state.weather === 'hujan') {
      this.tmpSkyColor.lerp(this.tmpColor.setHex(0xa8b5bd), 0.45);
      this.sunLight.intensity *= 0.68;
    }

    this.scene.background = this.tmpSkyColor.clone();
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.copy(this.tmpSkyColor);
    }
    this.sunLight.color.copy(this.tmpDayColor);

    // Pencil Rain update
    if (state.weather === 'hujan') {
      this.rainLines.visible = true;
      const activeDrops = this.quality === 'hemat' ? 140 : this.maxRainDrops;
      const posAttr = this.rainLines.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < activeDrops; i++) {
        const b = i * 6;
        this.rainPositions[b] -= dt * 3.8;
        this.rainPositions[b + 1] -= dt * 16;
        this.rainPositions[b + 2] += dt * 1.6;
        if (this.rainPositions[b + 1] < 0) {
          this.rainPositions[b] = this.currentPos.x + (Math.random() - 0.5) * 34;
          this.rainPositions[b + 1] = 15 + Math.random() * 6;
          this.rainPositions[b + 2] = this.currentPos.z + (Math.random() - 0.5) * 34;
        }
        this.rainPositions[b + 3] = this.rainPositions[b] - 0.25;
        this.rainPositions[b + 4] = this.rainPositions[b + 1] - 0.85;
        this.rainPositions[b + 5] = this.rainPositions[b + 2] + 0.12;
      }
      this.rainLines.geometry.setDrawRange(0, activeDrops * 2);
      posAttr.needsUpdate = true;
    } else {
      this.rainLines.visible = false;
    }

    // Animate fire warning markers if any
    if (this.firePositions.length > 0) {
      const pulse = 0.85 + Math.sin(nowMs * 0.012) * 0.25;
      for (let i = 0; i < this.firePositions.length; i++) {
        const fp = this.firePositions[i];
        this.tmpObj.position.set(fp.x, fp.y + Math.sin(nowMs * 0.01 + i) * 0.12, fp.z);
        this.tmpObj.rotation.set(0, nowMs * 0.004, 0);
        this.tmpObj.scale.setScalar(pulse);
        this.tmpObj.updateMatrix();
        this.fireHazardMesh.setMatrixAt(i, this.tmpObj.matrix);
      }
      this.fireHazardMesh.count = this.firePositions.length;
      this.fireHazardMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private updateCameraTransform(): void {
    const dist = 42;
    const pitch = Math.atan(1 / Math.SQRT2);
    const horizDist = dist * Math.cos(pitch);
    const vertDist = dist * Math.sin(pitch);

    this.camera.position.set(
      this.currentPos.x + Math.sin(this.currentYaw) * horizDist,
      this.currentPos.y + vertDist,
      this.currentPos.z + Math.cos(this.currentYaw) * horizDist,
    );
    this.camera.lookAt(this.currentPos.x, this.currentPos.y, this.currentPos.z);
    this.camera.zoom = this.currentZoom;
    this.camera.updateProjectionMatrix();

    this.sunLight.position.set(this.currentPos.x + 28, 42, this.currentPos.z + 22);
    this.sunLight.target.position.copy(this.currentPos);
  }

  private onFrame = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(Math.max((now - this.lastFrameMs) / 1000, 0), 0.1);
    this.lastFrameMs = now;

    const panSpeed = (22 / this.currentZoom) * dt;
    this.camera.getWorldDirection(this.tmpForward);
    this.tmpForward.y = 0;
    this.tmpForward.normalize();
    this.tmpRight.crossVectors(this.tmpForward, THREE.Object3D.DEFAULT_UP).normalize();

    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) {
      this.targetPos.addScaledVector(this.tmpForward, panSpeed);
    }
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) {
      this.targetPos.addScaledVector(this.tmpForward, -panSpeed);
    }
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) {
      this.targetPos.addScaledVector(this.tmpRight, panSpeed);
    }
    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) {
      this.targetPos.addScaledVector(this.tmpRight, -panSpeed);
    }

    if (this.stateRef) {
      const halfSpan = (this.stateRef.config.gridSize * TILE_SIZE) / 2;
      this.targetPos.x = THREE.MathUtils.clamp(this.targetPos.x, -halfSpan, halfSpan);
      this.targetPos.z = THREE.MathUtils.clamp(this.targetPos.z, -halfSpan, halfSpan);
    }

    const damp = 1 - Math.exp(-12 * dt);
    this.currentPos.lerp(this.targetPos, damp);
    this.currentZoom = THREE.MathUtils.lerp(this.currentZoom, this.targetZoom, damp);

    const desiredYaw = Math.PI / 4 + this.targetYawIdx * (Math.PI / 2);
    let diff = desiredYaw - this.currentYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.currentYaw += diff * damp;

    this.updateCameraTransform();

    this.waterTex.offset.x = (now * 0.000018) % 1;
    this.waterTex.offset.y = (now * 0.000012) % 1;

    for (const entry of this.buildingMeshes.values()) {
      if (entry.age < 1) {
        entry.age = Math.min(1, entry.age + dt * 4.2);
        const s = 1 - Math.pow(1 - entry.age, 3);
        const overshoot = entry.age < 0.7 ? s * 1.08 : 1 + (1 - entry.age) * 0.12;
        entry.mesh.scale.set(1, Math.max(0.05, overshoot), 1);
      } else if (entry.mesh.scale.y !== 1) {
        entry.mesh.scale.set(1, 1, 1);
      }
    }

    if (this.stateRef) {
      this.updateLightingAndWeather(this.stateRef, dt, now);
    }
    this.updateVehicles(dt);
    this.updateCityLife(dt, now);

    this.renderer.render(this.scene, this.camera);
  };

  private rebuildFestivalAndPedestrians(state: CityState): void {
    const n = state.config.gridSize;
    // 1. Pedestrians along urban roads, markets, and parks
    this.pedestrians = [];
    const pedColors = [0xd45b47, 0x4b8ec2, 0xe2b144, 0x629e5a, 0xf2ebe0, 0x9b6db8];
    for (let i = 0; i < state.grid.length && this.pedestrians.length < 64; i++) {
      const t = state.grid[i];
      const isWalkable =
        t.road === 'kota' ||
        t.road === 'protokol' ||
        t.building?.id === 'alun_alun' ||
        t.building?.id === 'pasar_rakyat' ||
        t.building?.id === 'taman_kota' ||
        t.building?.id === 'balai_kota';
      if (!isWalkable) continue;
      if ((t.x * 13 + t.z * 7) % 3 !== 0) continue;
      const [wx, wz] = this.tileToWorld(n, t.x, t.z);
      this.pedestrians.push({
        wx,
        wz,
        y: t.elevation + 0.16,
        phase: (i * 0.71) % (Math.PI * 2),
        dx: (i % 2 === 0 ? 1 : 0) * 0.65,
        dz: (i % 2 === 1 ? 1 : 0) * 0.65,
        color: pedColors[i % pedColors.length],
      });
    }

    // 2. Festival tents & flying kites
    this.kiteAnchors = [];
    if (state.activeFestival === 'none') {
      this.festivalPropsMesh.count = 0;
      this.kiteMesh.count = 0;
      return;
    }

    let propCount = 0;
    const festColors =
      state.activeFestival === 'festival_17an'
        ? [0xd93e35, 0xfaf5ea]
        : [0xe05d44, 0xe8b546, 0x4fa3bd, 0x73b060];

    for (let i = 0; i < state.grid.length; i++) {
      const t = state.grid[i];
      const isFestSpot =
        t.building?.id === 'alun_alun' ||
        t.building?.id === 'taman_kota' ||
        t.building?.id === 'balai_kota' ||
        t.building?.id === 'pasar_rakyat' ||
        t.building?.id === 'sekolah';
      if (!isFestSpot) continue;

      const [wx, wz] = this.tileToWorld(n, t.x, t.z);
      for (const [ox, oz] of [
        [-0.58, 0.58],
        [0.58, 0.58],
      ]) {
        if (propCount >= 48) break;
        this.tmpObj.position.set(wx + ox, t.elevation + 0.2, wz + oz);
        this.tmpObj.rotation.set(0, Math.PI / 4, 0);
        this.tmpObj.scale.set(1, 1, 1);
        this.tmpObj.updateMatrix();
        this.festivalPropsMesh.setMatrixAt(propCount, this.tmpObj.matrix);
        this.tmpColor.setHex(festColors[propCount % festColors.length]);
        this.festivalPropsMesh.setColorAt(propCount, this.tmpColor);
        propCount++;
      }

      if (
        (state.activeFestival === 'layang_layang' || state.activeFestival === 'festival_17an') &&
        this.kiteAnchors.length < 16
      ) {
        this.kiteAnchors.push({
          x: wx,
          y: t.elevation + 3.2 + (this.kiteAnchors.length % 3) * 0.7,
          z: wz,
          phase: this.kiteAnchors.length * 1.1,
          color: festColors[this.kiteAnchors.length % festColors.length],
        });
      }
    }

    this.festivalPropsMesh.count = propCount;
    this.festivalPropsMesh.instanceMatrix.needsUpdate = true;
    if (this.festivalPropsMesh.instanceColor) this.festivalPropsMesh.instanceColor.needsUpdate = true;
    if (this.kiteAnchors.length === 0) this.kiteMesh.count = 0;
  }

  private updateCityLife(dt: number, nowMs: number): void {
    // 1. Drifting Sketch Clouds
    const n = this.stateRef?.config.gridSize ?? 40;
    const span = n * TILE_SIZE * 0.7;
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      c.x += dt * c.speed;
      if (c.x > span) c.x = -span;
      this.tmpObj.position.set(c.x, c.y, c.z);
      this.tmpObj.rotation.set(0, 0, 0);
      this.tmpObj.scale.set(c.sx, 1, c.sz);
      this.tmpObj.updateMatrix();
      this.cloudMesh.setMatrixAt(i, this.tmpObj.matrix);
    }
    this.cloudMesh.instanceMatrix.needsUpdate = true;

    // 2. Sidewalk Pedestrians
    if (this.pedestrians.length > 0 && (this.stateRef?.speed ?? 1) > 0) {
      const tSec = nowMs * 0.002;
      for (let i = 0; i < this.pedestrians.length; i++) {
        const p = this.pedestrians[i];
        const sway = Math.sin(tSec + p.phase);
        this.tmpObj.position.set(
          p.wx + p.dx * sway + 0.68,
          p.y + Math.abs(Math.sin(tSec * 2 + p.phase)) * 0.04,
          p.wz + p.dz * sway + 0.68,
        );
        this.tmpObj.rotation.set(0, 0, 0);
        this.tmpObj.scale.set(1, 1, 1);
        this.tmpObj.updateMatrix();
        this.pedestrianMesh.setMatrixAt(i, this.tmpObj.matrix);
        this.tmpColor.setHex(p.color);
        this.pedestrianMesh.setColorAt(i, this.tmpColor);
      }
      this.pedestrianMesh.count = this.pedestrians.length;
      this.pedestrianMesh.instanceMatrix.needsUpdate = true;
      if (this.pedestrianMesh.instanceColor) this.pedestrianMesh.instanceColor.needsUpdate = true;
    } else if (this.pedestrians.length === 0) {
      this.pedestrianMesh.count = 0;
    }

    // 3. Flying Festival Kites
    if (this.kiteAnchors.length > 0) {
      const tSec = nowMs * 0.0022;
      for (let i = 0; i < this.kiteAnchors.length; i++) {
        const k = this.kiteAnchors[i];
        this.tmpObj.position.set(
          k.x + Math.sin(tSec + k.phase) * 0.9,
          k.y + Math.cos(tSec * 1.4 + k.phase) * 0.35,
          k.z + Math.cos(tSec * 0.8 + k.phase) * 0.6,
        );
        this.tmpObj.rotation.set(0.4, tSec * 0.6 + k.phase, 0.25);
        this.tmpObj.scale.set(1.1, 1.35, 0.3);
        this.tmpObj.updateMatrix();
        this.kiteMesh.setMatrixAt(i, this.tmpObj.matrix);
        this.tmpColor.setHex(k.color);
        this.kiteMesh.setColorAt(i, this.tmpColor);
      }
      this.kiteMesh.count = this.kiteAnchors.length;
      this.kiteMesh.instanceMatrix.needsUpdate = true;
      if (this.kiteMesh.instanceColor) this.kiteMesh.instanceColor.needsUpdate = true;
    }
  }

  private getTileAtClientPos(clientX: number, clientY: number): { x: number; z: number } | null {
    if (!this.stateRef) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, this.hitPoint)) return null;
    return this.worldToTile(this.stateRef.config.gridSize, this.hitPoint.x, this.hitPoint.z);
  }

  private getPreviewTiles(): Array<{ x: number; z: number }> {
    if (!this.hoverTile) return [];
    if (this.activeTool.kind === 'roundabout') {
      return [
        { x: this.hoverTile.x, z: this.hoverTile.z },
        { x: this.hoverTile.x + 1, z: this.hoverTile.z },
        { x: this.hoverTile.x, z: this.hoverTile.z + 1 },
        { x: this.hoverTile.x + 1, z: this.hoverTile.z + 1 },
      ];
    }
    if (this.isPainting && this.paintStartTile) {
      if (this.activeTool.kind === 'road' || this.activeTool.kind === 'rail') {
        const dx = Math.abs(this.hoverTile.x - this.paintStartTile.x);
        const dz = Math.abs(this.hoverTile.z - this.paintStartTile.z);
        return computeLPath(
          this.paintStartTile.x,
          this.paintStartTile.z,
          this.hoverTile.x,
          this.hoverTile.z,
          dx >= dz,
        );
      }
      if (this.activeTool.kind === 'zone' || this.activeTool.kind === 'bulldoze') {
        const minX = Math.min(this.paintStartTile.x, this.hoverTile.x);
        const maxX = Math.max(this.paintStartTile.x, this.hoverTile.x);
        const minZ = Math.min(this.paintStartTile.z, this.hoverTile.z);
        const maxZ = Math.max(this.paintStartTile.z, this.hoverTile.z);
        const list: Array<{ x: number; z: number }> = [];
        for (let z = minZ; z <= maxZ && list.length < 64; z++) {
          for (let x = minX; x <= maxX && list.length < 64; x++) {
            list.push({ x, z });
          }
        }
        return list;
      }
    }
    return [this.hoverTile];
  }

  private rebuildPreview(): void {
    this.previewGroup.clear();
    if (!this.stateRef || !this.hoverTile) return;
    const n = this.stateRef.config.gridSize;
    const tiles = this.getPreviewTiles();

    for (const pos of tiles) {
      const t = getTile(this.stateRef, pos.x, pos.z);
      if (!t) continue;
      let valid = true;
      if (this.activeTool.kind === 'road' || this.activeTool.kind === 'rail' || this.activeTool.kind === 'roundabout') {
        valid = t.terrain !== 'mountain' && !t.building && (this.activeTool.kind !== 'roundabout' || !isWater(t));
      } else if (this.activeTool.kind === 'zone') {
        valid = !isWater(t) && t.terrain !== 'mountain' && t.terrain !== 'hill' && !t.road && !t.hasRail;
      } else if (this.activeTool.kind === 'building') {
        const def = BUILDING_CATALOG[this.activeTool.buildingId];
        valid = (!isWater(t) || !!def.allowOnWater) && t.terrain !== 'mountain' && !t.road && !t.hasRail;
      }

      const [wx, wz] = this.tileToWorld(n, pos.x, pos.z);
      const quad = new THREE.Mesh(
        this.previewTileGeo,
        this.activeTool.kind === 'bulldoze' ? this.previewMatBad : valid ? this.previewMatOk : this.previewMatBad,
      );
      quad.rotation.x = -Math.PI / 2;
      quad.position.set(wx, t.elevation + 0.04, wz);
      const edges = new THREE.EdgesGeometry(this.previewTileGeo);
      const outline = new THREE.LineSegments(edges, this.previewOutlineMat);
      quad.add(outline);
      this.previewGroup.add(quad);
    }
  }

  private panScreenDelta(dx: number, dy: number): void {
    const el = this.renderer.domElement;
    const worldSpan = this.frustumSize / this.currentZoom;
    const scale = worldSpan / Math.max(1, el.clientHeight);

    this.camera.getWorldDirection(this.tmpForward);
    this.tmpForward.y = 0;
    this.tmpForward.normalize();
    this.tmpRight.crossVectors(this.tmpForward, THREE.Object3D.DEFAULT_UP).normalize();

    this.targetPos.addScaledVector(this.tmpRight, -dx * scale);
    this.targetPos.addScaledVector(this.tmpForward, dy * scale * 1.45);
  }

  private bindEvents(): void {
    const el = this.renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      el.setPointerCapture(e.pointerId);
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.activePointers.size === 2) {
        this.isPainting = false;
        this.paintStartTile = null;
        const pts = Array.from(this.activePointers.values());
        this.pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        this.pinchStartZoom = this.targetZoom;
        this.pinchLastCenter = {
          x: (pts[0].x + pts[1].x) / 2,
          y: (pts[0].y + pts[1].y) / 2,
        };
        return;
      }

      const isPanButton = e.button === 1 || e.button === 2 || (e.button === 0 && this.activeTool.kind === 'inspect');
      if (isPanButton) {
        this.isPanning = true;
        this.panLastX = e.clientX;
        this.panLastY = e.clientY;
        const tilePos = this.getTileAtClientPos(e.clientX, e.clientY);
        this.hoverTile = tilePos;
        this.rebuildPreview();
        return;
      }

      if (e.button === 0) {
        const tilePos = this.getTileAtClientPos(e.clientX, e.clientY);
        this.hoverTile = tilePos;
        if (tilePos) {
          this.isPainting = true;
          this.paintStartTile = tilePos;
          this.rebuildPreview();
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (this.activePointers.has(e.pointerId)) {
        this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      if (this.activePointers.size === 2) {
        const pts = Array.from(this.activePointers.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (this.pinchStartDist > 10) {
          this.targetZoom = THREE.MathUtils.clamp(
            this.pinchStartZoom * (dist / this.pinchStartDist),
            0.5,
            2.7,
          );
        }
        const cx = (pts[0].x + pts[1].x) / 2;
        const cy = (pts[0].y + pts[1].y) / 2;
        this.panScreenDelta(cx - this.pinchLastCenter.x, cy - this.pinchLastCenter.y);
        this.pinchLastCenter = { x: cx, y: cy };
        return;
      }

      if (this.isPanning) {
        const dx = e.clientX - this.panLastX;
        const dy = e.clientY - this.panLastY;
        this.panLastX = e.clientX;
        this.panLastY = e.clientY;
        this.panScreenDelta(dx, dy);
        return;
      }

      const tilePos = this.getTileAtClientPos(e.clientX, e.clientY);
      if (tilePos?.x !== this.hoverTile?.x || tilePos?.z !== this.hoverTile?.z) {
        this.hoverTile = tilePos;
        this.rebuildPreview();
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const prevPtr = this.activePointers.get(e.pointerId);
      this.activePointers.delete(e.pointerId);

      if (this.isPanning) {
        const moved = prevPtr ? Math.hypot(e.clientX - this.panLastX, e.clientY - this.panLastY) : 99;
        this.isPanning = false;
        if (this.activeTool.kind === 'inspect' && moved < 6 && this.stateRef) {
          const tilePos = this.getTileAtClientPos(e.clientX, e.clientY);
          const tile = tilePos ? getTile(this.stateRef, tilePos.x, tilePos.z) : null;
          this.callbacks.onSelectTile(tile);
        }
        return;
      }

      if (this.isPainting) {
        const tiles = this.getPreviewTiles();
        this.isPainting = false;
        this.paintStartTile = null;
        if (tiles.length > 0) {
          this.callbacks.onApplyTiles(tiles);
        }
        this.rebuildPreview();
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      this.zoomBy(factor);
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      this.keysHeld.add(e.code);
      if (e.code === 'KeyQ') this.rotateCamera(-1);
      if (e.code === 'KeyE') this.rotateCamera(1);
    };
    const onKeyUp = (e: KeyboardEvent) => this.keysHeld.delete(e.code);

    const onResize = () => {
      const w = this.container.clientWidth;
      const h = Math.max(1, this.container.clientHeight);
      const aspect = w / h;
      this.camera.left = (-this.frustumSize * aspect) / 2;
      this.camera.right = (this.frustumSize * aspect) / 2;
      this.camera.top = this.frustumSize / 2;
      this.camera.bottom = -this.frustumSize / 2;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };

    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointermove', onPointerMove);
    el.addEventListener('pointerup', onPointerUp);
    el.addEventListener('pointercancel', onPointerUp);
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', onResize);

    this.cleanupListeners = () => {
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointermove', onPointerMove);
      el.removeEventListener('pointerup', onPointerUp);
      el.removeEventListener('pointercancel', onPointerUp);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
    };
  }

  private cleanupListeners: () => void = () => undefined;

  public dispose(): void {
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    this.cleanupListeners();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
