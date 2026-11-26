import {
  BiomeId,
  CityState,
  MapSizeOption,
  MissionStep,
  ResolvedBiomeId,
  TerrainType,
  TileData,
  TreeType,
  WorldConfig,
} from '../types/game';
import { BIOME_CATALOG } from './catalog';
import { createRng, deriveSeed, hashSeedString, ValueNoise2D } from './noise';

const BIOME_LIST: ResolvedBiomeId[] = [
  'jawa_subur',
  'kepulauan_tropis',
  'pegunungan_sunda',
  'delta_kalimantan',
];

const INDONESIAN_CITY_PREFIXES = [
  'Kota',
  'Kabupaten',
  'Bandar',
  'Praja',
  'Nusa',
];

const INDONESIAN_CITY_ROOTS = [
  'Kertanegara',
  'Surya',
  'Majapahit',
  'Cendrawasih',
  'Batuputih',
  'Wonosari',
  'Karanganyar',
  'Tanjungmas',
  'Bumiayu',
  'Sukamaju',
  'Parahyangan',
  'Mahakam',
];

export function resolveWorldParams(
  seed: string,
  biomeOption: BiomeId,
  sizeOption: MapSizeOption,
  cityNameInput?: string,
): WorldConfig {
  const baseSeed = hashSeedString(seed);
  const rng = createRng(deriveSeed(baseSeed, 101));

  const resolvedBiome: ResolvedBiomeId =
    biomeOption === 'auto'
      ? BIOME_LIST[Math.floor(rng() * BIOME_LIST.length)]
      : biomeOption;

  let gridSize = 40;
  if (sizeOption === 'kecil') gridSize = 28;
  else if (sizeOption === 'sedang') gridSize = 40;
  else if (sizeOption === 'luas') gridSize = 52;
  else {
    // Seed-driven regional size: 32, 36, 40, 44, or 48
    const candidates = [32, 36, 40, 44, 48];
    gridSize = candidates[Math.floor(rng() * candidates.length)];
  }

  const autoName = `${INDONESIAN_CITY_PREFIXES[Math.floor(rng() * INDONESIAN_CITY_PREFIXES.length)]} ${
    INDONESIAN_CITY_ROOTS[Math.floor(rng() * INDONESIAN_CITY_ROOTS.length)]
  }`;

  return {
    seed: seed.trim() || 'NUSANTARA-45',
    biome: biomeOption,
    resolvedBiome,
    sizeOption,
    gridSize,
    cityName: cityNameInput?.trim() || autoName,
    districtName: 'Kecamatan Merdeka',
    sandbox: false,
  };
}

export function createInitialMissions(): MissionStep[] {
  return [
    {
      id: 'build_road',
      title: 'Tarik Jalan Kota',
      description: 'Sambungkan Jalan Kampung atau Jalan Kota dari Jalan Provinsi yang sudah tersedia.',
      done: false,
      reward: 1500,
    },
    {
      id: 'build_utilities',
      title: 'Listrik & Air Bersih',
      description: 'Bangun 1 pembangkit listrik (PLTS/PLTU) dan 1 Menara/Pompa Air PDAM di tepi jalan.',
      done: false,
      reward: 2000,
    },
    {
      id: 'zone_city',
      title: 'Zonasi Warga & Usaha',
      description: 'Tandai minimal 4 petak Zona Hunian dan 2 petak Zona Toko atau Industri di tepi jalan.',
      done: false,
      reward: 2200,
    },
    {
      id: 'food_supply',
      title: 'Ketahanan Pangan',
      description: 'Bangun 1 Sawah Irigasi Padi atau Pasar Rakyat untuk memenuhi kebutuhan pokok warga.',
      done: false,
      reward: 2500,
    },
    {
      id: 'reach_100',
      title: 'Kota Berkembang (100 Warga)',
      description: 'Capai 100 penduduk & lengkapi minimal 1 fasilitas publik (Puskesmas / Sekolah / Taman).',
      done: false,
      reward: 4500,
    },
  ];
}

export function generateWorld(config: WorldConfig): CityState {
  const baseSeed = hashSeedString(config.seed);
  const elevNoise = new ValueNoise2D(deriveSeed(baseSeed, 11));
  const moistNoise = new ValueNoise2D(deriveSeed(baseSeed, 29));
  const detailNoise = new ValueNoise2D(deriveSeed(baseSeed, 47));
  const treeRng = createRng(deriveSeed(baseSeed, 83));
  const riverRng = createRng(deriveSeed(baseSeed, 137));

  const biome = BIOME_CATALOG[config.resolvedBiome];
  const n = config.gridSize;
  const grid: TileData[] = new Array(n * n);

  // River meander parameters
  const hasRiver = config.resolvedBiome !== 'kepulauan_tropis';
  const riverPhase = riverRng() * Math.PI * 2;
  const riverCenterFrac = 0.34 + riverRng() * 0.32;
  const riverWidth = config.resolvedBiome === 'delta_kalimantan' ? 0.085 : 0.052;
  const secondaryBranch = config.resolvedBiome === 'delta_kalimantan';

  for (let z = 0; z < n; z++) {
    for (let x = 0; x < n; x++) {
      const nx = x / (n - 1);
      const nz = z / (n - 1);
      const cx = nx * 2 - 1;
      const cz = nz * 2 - 1;

      const freq = 3.1;
      let e = elevNoise.fbm(nx * freq, nz * freq, 4, 2.0, 0.5);
      const m = moistNoise.fbm(nx * 2.6 + 4.2, nz * 2.6 + 1.9, 3, 2.0, 0.5);

      // Shape island falloff if applicable
      const sqBump = 1 - (1 - cx * cx) * (1 - cz * cz);
      e = e * (1 - biome.islandMix) + (1 - sqBump) * biome.islandMix;

      // Apply hill scale around mid-ground
      e = 0.5 + (e - 0.5) * biome.hillScale;
      e = Math.max(0.05, Math.min(0.98, e));

      // Carve river valley
      if (hasRiver) {
        const meander = Math.sin(nz * 5.2 + riverPhase) * 0.13 + Math.cos(nz * 2.5 - riverPhase) * 0.06;
        const distRiver = Math.abs(nx - (riverCenterFrac + meander));
        if (distRiver < riverWidth) {
          const factor = 1 - distRiver / riverWidth;
          e -= factor * 0.34;
        }
        if (secondaryBranch) {
          const meander2 = Math.cos(nx * 4.5 + riverPhase) * 0.11;
          const dist2 = Math.abs(nz - (0.58 + meander2));
          if (dist2 < riverWidth * 0.78 && nx > 0.28) {
            const factor2 = 1 - dist2 / (riverWidth * 0.78);
            e -= factor2 * 0.3;
          }
        }
      }

      // Flatten starter highway corridor near south-west edge -> center
      const isStarterCorridor =
        z >= Math.floor(n * 0.52) - 2 &&
        z <= Math.floor(n * 0.52) + 2 &&
        x <= Math.floor(n * 0.45);
      if (isStarterCorridor && e < biome.waterLevel + 0.08) {
        e = biome.waterLevel + 0.1;
      }

      const moisture = Math.max(0, Math.min(1, m + biome.moistureBias));

      let terrain: TerrainType = 'grass';
      let elevation = 0.18;

      if (e < biome.waterLevel - 0.09) {
        terrain = 'deep_water';
        elevation = -0.22;
      } else if (e < biome.waterLevel) {
        terrain = 'water';
        elevation = -0.1;
      } else if (e < biome.waterLevel + 0.045) {
        terrain = 'sand';
        elevation = 0.06;
      } else if (e > 0.78) {
        terrain = 'mountain';
        elevation = 0.78 + Math.round((e - 0.78) * 6) * 0.14;
      } else if (e > 0.63) {
        terrain = 'hill';
        elevation = 0.44 + Math.round((e - 0.63) * 4) * 0.08;
      } else if (moisture > 0.56) {
        terrain = 'fertile';
        elevation = 0.18;
      } else {
        terrain = 'grass';
        elevation = 0.2;
      }

      // Scatter Indonesian trees in lush natural groves (like reference forest clusters)
      let tree: TreeType | null = null;
      const canHaveTree = terrain === 'grass' || terrain === 'fertile' || terrain === 'hill' || terrain === 'sand';
      if (canHaveTree) {
        const grove = detailNoise.fbm(nx * 5.2 + 3.1, nz * 5.2 + 8.7, 3);
        const chance = grove * 0.78 + treeRng() * 0.22;
        if (terrain === 'sand' && treeRng() < 0.25) {
          tree = 'kelapa';
        } else if (chance > 0.62 - biome.treeDensity * 0.26) {
          if (terrain === 'hill') tree = treeRng() < 0.78 ? 'cemara' : 'beringin';
          else if (moisture > 0.62) tree = treeRng() < 0.4 ? 'kelapa' : 'beringin';
          else tree = treeRng() < 0.56 ? 'beringin' : 'cemara';
        }
      }

      grid[z * n + x] = {
        x,
        z,
        elevation,
        rawHeight: e,
        moisture,
        terrain,
        tree,
        road: null,
        hasRail: false,
        isBridge: false,
        roundaboutCorner: null,
        roadConnected: false,
        trafficLoad: 0,
        zone: null,
        building: null,
        powered: false,
        watered: false,
        flooded: false,
        floodProtected: false,
        serviceScore: 50,
        landValue: terrain === 'fertile' ? 56 : terrain === 'sand' ? 52 : 45,
      };
    }
  }

  // Place starter Jalan Provinsi / Highway from edge into a small T-junction (like reference image!)
  const hwZ = Math.floor(n * 0.52);
  const hwEndX = Math.floor(n * 0.36);
  for (let x = 0; x <= hwEndX; x++) {
    const t = grid[hwZ * n + x];
    t.tree = null;
    if (t.terrain === 'deep_water' || t.terrain === 'water') {
      t.isBridge = true;
      t.elevation = Math.max(t.elevation, 0.24);
    } else if (t.terrain === 'mountain' || t.terrain === 'hill') {
      t.terrain = 'grass';
      t.elevation = 0.2;
    }
    t.road = 'highway';
    t.roadConnected = true;
  }

  // Add a small starter city-road stub branch so player immediately sees how roads connect
  for (let dz = -2; dz <= 2; dz++) {
    const tz = hwZ + dz;
    if (tz < 1 || tz >= n - 1) continue;
    const t = grid[tz * n + hwEndX];
    if (t.terrain === 'water' || t.terrain === 'deep_water') continue;
    t.tree = null;
    if (t.terrain === 'mountain' || t.terrain === 'hill') {
      t.terrain = 'grass';
      t.elevation = 0.2;
    }
    t.road = dz === 0 ? 'highway' : 'kota';
    t.roadConnected = true;
  }

  // Place starter Balai Kota right beside the starter T-junction facing the city road
  const bhX = Math.min(n - 2, hwEndX + 1);
  const bhZ = hwZ;
  const bhTile = grid[bhZ * n + bhX];
  if (bhTile) {
    bhTile.tree = null;
    bhTile.road = null;
    bhTile.zone = null;
    bhTile.isBridge = false;
    if (bhTile.terrain === 'water' || bhTile.terrain === 'deep_water' || bhTile.terrain === 'mountain' || bhTile.terrain === 'hill') {
      bhTile.terrain = 'grass';
    }
    bhTile.elevation = 0.2;
    bhTile.building = {
      id: 'balai_kota',
      level: 1,
      rotation: 3, // faces West toward hwEndX road
      residents: 0,
      jobs: 12,
      active: true,
      createdAtTick: 0,
      issue: 'none',
    };
  }

  return {
    config,
    grid,
    tick: 0,
    day: 1,
    hour: 10,
    speed: 1,
    timeMode: 'auto',
    weather: 'cerah',
    weatherAuto: true,
    activeFestival: 'none',
    festivalTicksLeft: 0,
    policies: {
      carFreeDay: false,
      bebasPlastik: false,
      subsidiUmkm: false,
      wisataBudaya: false,
    },
    taxes: {
      hunian: 9,
      toko: 10,
      industri: 9,
      kantor: 11,
    },
    metrics: {
      population: 0,
      jobs: 0,
      money: 30000, // Rp 30 Jt modal awal APBD
      netIncomePerTick: 0,
      taxIncome: 0,
      tourismIncome: 0,
      policyCost: 0,
      upkeepCost: 0,
      loanAmount: 0,
      approval: 75,
      powerProduced: 0,
      powerUsed: 0,
      waterProduced: 0,
      waterUsed: 0,
      wasteCapacity: 0,
      wasteProduced: 0,
      foodProduced: 0,
      foodNeeded: 0,
      healthScore: 60,
      educationScore: 55,
      safetyScore: 60,
      trafficFlow: 100,
      tourists: 0,
      demand: {
        hunian: 0.72,
        toko: 0.45,
        industri: 0.55,
        kantor: 0.2,
      },
    },
    advisors: [
      {
        id: 'init-1',
        sender: 'Pak Lurah',
        text: `Selamat datang di ${config.cityName}! Tarik jalan dari Jalan Provinsi untuk mulai membangun kampung.`,
        severity: 'info',
        day: 1,
      },
    ],
    missions: createInitialMissions(),
    version: 1,
  };
}
