import {
  ActiveTool,
  AdvisorMessage,
  BuildingId,
  CityState,
  FestivalType,
  TileData,
  ZoneType,
} from '../types/game';
import {
  BUILDING_CATALOG,
  FESTIVAL_CATALOG,
  RAIL_DEF,
  ROAD_CATALOG,
  ROUNDABOUT_DEF,
  ZONE_INFO,
  formatRupiah,
} from './catalog';

const DIRS: Array<[number, number]> = [
  [0, -1], // 0: North (-Z)
  [1, 0],  // 1: East (+X)
  [0, 1],  // 2: South (+Z)
  [-1, 0], // 3: West (-X)
];

export function cloneCityState(state: CityState): CityState {
  return JSON.parse(JSON.stringify(state)) as CityState;
}

export function getTile(state: CityState, x: number, z: number): TileData | null {
  const n = state.config.gridSize;
  if (x < 0 || z < 0 || x >= n || z >= n) return null;
  return state.grid[z * n + x];
}

export function isWater(t: TileData): boolean {
  return t.terrain === 'water' || t.terrain === 'deep_water';
}

export function getRoadMask(state: CityState, x: number, z: number): number {
  let mask = 0;
  for (let i = 0; i < 4; i++) {
    const nb = getTile(state, x + DIRS[i][0], z + DIRS[i][1]);
    if (nb && nb.road) {
      mask |= 1 << i;
    }
  }
  return mask;
}

export function getRailMask(state: CityState, x: number, z: number): number {
  let mask = 0;
  for (let i = 0; i < 4; i++) {
    const nb = getTile(state, x + DIRS[i][0], z + DIRS[i][1]);
    if (nb && nb.hasRail) {
      mask |= 1 << i;
    }
  }
  return mask;
}

export function findAdjacentRoadDir(state: CityState, x: number, z: number): 0 | 1 | 2 | 3 | null {
  for (let i = 0; i < 4; i++) {
    const nb = getTile(state, x + DIRS[i][0], z + DIRS[i][1]);
    if (nb && nb.road) {
      return i as 0 | 1 | 2 | 3;
    }
  }
  return null;
}

export function hasAdjacentWater(state: CityState, x: number, z: number): boolean {
  for (let i = 0; i < 4; i++) {
    const nb = getTile(state, x + DIRS[i][0], z + DIRS[i][1]);
    if (nb && isWater(nb)) return true;
  }
  return false;
}

export function recomputeConnectivity(state: CityState): void {
  const n = state.config.gridSize;
  const grid = state.grid;
  const queue: number[] = [];
  let hasHarbor = false;

  for (let i = 0; i < grid.length; i++) {
    grid[i].roadConnected = false;
    if (grid[i].building?.id === 'pelabuhan') hasHarbor = true;
  }

  for (let z = 0; z < n; z++) {
    for (let x = 0; x < n; x++) {
      const idx = z * n + x;
      const t = grid[idx];
      if (t.road === 'highway') {
        t.roadConnected = true;
        queue.push(idx);
      }
      // Harbors also connect coastal roads to external maritime trade!
      if (hasHarbor && t.road) {
        for (let d = 0; d < 4; d++) {
          const nb = getTile(state, x + DIRS[d][0], z + DIRS[d][1]);
          if (nb && nb.building?.id === 'pelabuhan') {
            t.roadConnected = true;
            queue.push(idx);
            break;
          }
        }
      }
    }
  }

  let head = 0;
  while (head < queue.length) {
    const idx = queue[head++];
    const x = idx % n;
    const z = Math.floor(idx / n);
    for (let d = 0; d < 4; d++) {
      const nx = x + DIRS[d][0];
      const nz = z + DIRS[d][1];
      if (nx < 0 || nz < 0 || nx >= n || nz >= n) continue;
      const nIdx = nz * n + nx;
      const nb = grid[nIdx];
      if (nb.road && !nb.roadConnected) {
        nb.roadConnected = true;
        queue.push(nIdx);
      }
    }
  }
}

export function computeLPath(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  horizontalFirst = true,
): Array<{ x: number; z: number }> {
  const path: Array<{ x: number; z: number }> = [];
  let cx = ax;
  let cz = az;
  path.push({ x: cx, z: cz });

  const stepX = () => {
    while (cx !== bx) {
      cx += bx > cx ? 1 : -1;
      path.push({ x: cx, z: cz });
    }
  };
  const stepZ = () => {
    while (cz !== bz) {
      cz += bz > cz ? 1 : -1;
      path.push({ x: cx, z: cz });
    }
  };

  if (horizontalFirst) {
    stepX();
    stepZ();
  } else {
    stepZ();
    stepX();
  }
  return path;
}

export interface ActionResult {
  ok: boolean;
  message?: string;
  cost: number;
  changed: boolean;
}

export function applyToolOnTiles(
  state: CityState,
  tool: ActiveTool,
  tiles: Array<{ x: number; z: number }>,
): ActionResult {
  if (tool.kind === 'inspect' || tiles.length === 0) {
    return { ok: true, cost: 0, changed: false };
  }

  let totalCost = 0;
  let changed = false;
  let lastError: string | undefined;

  for (const pos of tiles) {
    const tile = getTile(state, pos.x, pos.z);
    if (!tile) continue;

    if (tool.kind === 'bulldoze') {
      if (tile.road === 'highway' && tile.x <= 2) {
        lastError = 'Akses Jalan Provinsi di tepi peta tidak bisa dibongkar.';
        continue;
      }
      if (tile.building || tile.zone || tile.road || tile.hasRail || tile.tree) {
        if (tile.building) {
          const def = BUILDING_CATALOG[tile.building.id];
          if (def.cost > 0 && !state.config.sandbox) {
            state.metrics.money += Math.round(def.cost * 0.35);
          }
          tile.building = null;
        }
        if (tile.zone) tile.zone = null;
        if (tile.road) {
          tile.road = null;
          tile.roundaboutCorner = null;
          tile.roadConnected = false;
          tile.trafficLoad = 0;
        }
        if (tile.hasRail) {
          tile.hasRail = false;
        }
        if (!tile.road && !tile.hasRail) {
          tile.isBridge = false;
        }
        if (tile.tree && !tile.building && !tile.road && !tile.hasRail) {
          tile.tree = null;
        }
        changed = true;
      }
      continue;
    }

    if (tool.kind === 'road') {
      const roadDef = ROAD_CATALOG[tool.roadType];
      if (tile.terrain === 'mountain') {
        lastError = 'Gunung terlalu curam untuk jalan.';
        continue;
      }
      if (tile.building) {
        lastError = 'Bongkar bangunan terlebih dahulu sebelum menarik jalan.';
        continue;
      }
      if (tile.road === tool.roadType) continue;
      if (tile.road === 'highway' && tile.x <= 2) continue;

      const water = isWater(tile);
      const rawNewCost = Math.round(
        roadDef.costPerTile * (water ? roadDef.bridgeMultiplier : 1),
      );
      // 1-Click Road Upgrade: pay difference when upgrading an existing road in-place
      const oldCost = tile.road
        ? Math.round(ROAD_CATALOG[tile.road].costPerTile * (water ? 1.5 : 1) * 0.5)
        : 0;
      const cost = tile.road ? Math.max(40, rawNewCost - oldCost) : rawNewCost;

      if (!state.config.sandbox && state.metrics.money < cost) {
        lastError = `Kas kota tidak cukup (butuh ${formatRupiah(cost)}).`;
        break;
      }
      if (!state.config.sandbox) state.metrics.money -= cost;
      totalCost += cost;
      tile.road = tool.roadType;
      tile.roundaboutCorner = null;
      tile.isBridge = water;
      tile.zone = null;
      tile.tree = null;
      if (water) {
        tile.elevation = Math.max(tile.elevation, 0.24);
      }
      changed = true;
      continue;
    }

    if (tool.kind === 'roundabout') {
      // 2x2 roundabout block anchored at (pos.x, pos.z)
      const corners: Array<{ dx: number; dz: number; c: 0 | 1 | 2 | 3 }> = [
        { dx: 0, dz: 0, c: 0 },
        { dx: 1, dz: 0, c: 1 },
        { dx: 0, dz: 1, c: 2 },
        { dx: 1, dz: 1, c: 3 },
      ];
      const targets = corners.map((k) => ({
        tile: getTile(state, pos.x + k.dx, pos.z + k.dz),
        c: k.c,
      }));
      if (targets.some((it) => !it.tile || it.tile.terrain === 'mountain' || it.tile.building || isWater(it.tile!))) {
        lastError = 'Bundaran 2×2 butuh 4 petak daratan bebas bangunan.';
        continue;
      }
      if (!state.config.sandbox && state.metrics.money < ROUNDABOUT_DEF.cost) {
        lastError = `Kas kota tidak cukup untuk Bundaran (${formatRupiah(ROUNDABOUT_DEF.cost)}).`;
        break;
      }
      if (!state.config.sandbox) state.metrics.money -= ROUNDABOUT_DEF.cost;
      totalCost += ROUNDABOUT_DEF.cost;
      for (const it of targets) {
        const t = it.tile!;
        t.road = 'kota';
        t.roundaboutCorner = it.c;
        t.isBridge = false;
        t.zone = null;
        t.tree = null;
      }
      changed = true;
      break;
    }

    if (tool.kind === 'rail') {
      if (tile.terrain === 'mountain') {
        lastError = 'Gunung terlalu curam untuk rel kereta.';
        continue;
      }
      if (tile.building) {
        lastError = 'Bongkar bangunan terlebih dahulu sebelum memasang rel.';
        continue;
      }
      if (tile.hasRail) continue;

      const water = isWater(tile);
      const cost = Math.round(
        RAIL_DEF.costPerTile * (water ? RAIL_DEF.bridgeMultiplier : 1),
      );
      if (!state.config.sandbox && state.metrics.money < cost) {
        lastError = `Kas kota tidak cukup untuk rel (${formatRupiah(cost)}).`;
        break;
      }
      if (!state.config.sandbox) state.metrics.money -= cost;
      totalCost += cost;
      tile.hasRail = true;
      tile.isBridge = tile.isBridge || water;
      tile.zone = null;
      tile.tree = null;
      if (water) tile.elevation = Math.max(tile.elevation, 0.24);
      changed = true;
      continue;
    }

    if (tool.kind === 'zone') {
      if (isWater(tile) || tile.terrain === 'mountain' || tile.terrain === 'hill') {
        lastError = 'Zona hanya bisa ditandai di dataran datar / pesisir.';
        continue;
      }
      if (
        tile.road ||
        tile.hasRail ||
        (tile.building && BUILDING_CATALOG[tile.building.id].category !== 'zone_drop')
      ) {
        lastError = 'Petak sudah terisi jalan, rel, atau bangunan kota.';
        continue;
      }
      if (tile.zone === tool.zoneType) continue;

      const zDef = ZONE_INFO[tool.zoneType];
      if (!state.config.sandbox && state.metrics.money < zDef.cost) {
        lastError = `Kas kota kurang untuk zonasi (${formatRupiah(zDef.cost)}).`;
        break;
      }
      if (!state.config.sandbox) state.metrics.money -= zDef.cost;
      totalCost += zDef.cost;
      tile.zone = tool.zoneType;
      tile.tree = null;
      if (tile.building && BUILDING_CATALOG[tile.building.id].zone !== tool.zoneType) {
        tile.building = null;
      }
      changed = true;
      continue;
    }

    if (tool.kind === 'building') {
      const def = BUILDING_CATALOG[tool.buildingId];
      if (isWater(tile) && !def.allowOnWater) {
        lastError = `${def.shortName} tidak bisa dibangun di atas air.`;
        continue;
      }
      if (tile.terrain === 'mountain') {
        lastError = 'Tidak bisa membangun di lereng gunung curam.';
        continue;
      }
      if (tile.road || tile.hasRail) {
        lastError = 'Hapus jalan atau rel di petak ini terlebih dahulu.';
        continue;
      }
      if (tile.building?.id === tool.buildingId) continue;

      if (!state.config.sandbox && state.metrics.money < def.cost) {
        lastError = `Kas kota tidak cukup untuk ${def.shortName} (${formatRupiah(def.cost)}).`;
        break;
      }
      if (!state.config.sandbox) state.metrics.money -= def.cost;
      totalCost += def.cost;
      tile.tree = null;
      tile.zone = null;
      const roadDir = findAdjacentRoadDir(state, tile.x, tile.z);
      tile.building = {
        id: tool.buildingId,
        level: 1,
        rotation: roadDir ?? 2,
        residents: 0,
        jobs: def.jobsCapacity,
        active: true,
        createdAtTick: state.tick,
        issue: def.requiresRoad && roadDir === null ? 'no_road' : 'none',
      };
      changed = true;
    }
  }

  if (changed) {
    recomputeConnectivity(state);
    recomputeCityStats(state, false);
    state.version++;
  }

  return {
    ok: changed || !lastError,
    message: lastError,
    cost: totalCost,
    changed,
  };
}

function getZoneBuildingForLevel(zone: ZoneType, level: 1 | 2 | 3): BuildingId {
  switch (zone) {
    case 'hunian':
      return level === 1 ? 'rumah_kampung' : level === 2 ? 'rumah_joglo' : 'rusun_asri';
    case 'toko':
      return level === 1 ? 'warung_kelontong' : level === 2 ? 'ruko_nusantara' : 'plaza_kota';
    case 'industri':
      return level === 1 ? 'kebun_ukm' : level === 2 ? 'pabrik_batik' : 'industri_maju';
    case 'kantor':
      return level === 1 ? 'kantor_lokal' : level === 2 ? 'gedung_jasa' : 'menara_bisnis';
  }
}

export function stepSimulation(state: CityState): void {
  state.tick++;
  state.hour += 0.5;
  if (state.hour >= 24) {
    state.hour -= 24;
    state.day++;
  }

  // Dynamic tropical weather cycle
  if (state.weatherAuto && state.tick % 20 === 0) {
    const cycle = (state.day * 7 + state.tick) % 10;
    const prev = state.weather;
    if (cycle < 5) state.weather = 'cerah';
    else if (cycle < 8) state.weather = 'mendung';
    else state.weather = 'hujan';

    if (state.weather === 'hujan' && prev !== 'hujan') {
      pushAdvisor(state, 'BMKG Daerah', 'Hujan tropis turun! Hasil sawah meningkat, waspadai genangan.', 'info');
    }
  }

  // Seasonal Festival lifecycle
  if (state.activeFestival !== 'none') {
    state.festivalTicksLeft = Math.max(0, state.festivalTicksLeft - 1);
    if (state.festivalTicksLeft === 0) {
      state.activeFestival = 'none';
      pushAdvisor(state, 'Dinas Pariwisata', 'Festival kota telah usai dengan meriah!', 'info');
    }
  } else if (state.metrics.population >= 25 && state.tick % 56 === 0) {
    const list: Array<'pasar_malam' | 'festival_17an' | 'layang_layang'> = [
      'pasar_malam',
      'festival_17an',
      'layang_layang',
    ];
    const pick = list[(state.day + state.tick) % list.length];
    state.activeFestival = pick;
    state.festivalTicksLeft = FESTIVAL_CATALOG[pick].durationTicks;
    pushAdvisor(
      state,
      'Dinas Pariwisata',
      `Event ${FESTIVAL_CATALOG[pick].name} berlangsung di kota!`,
      'good',
    );
  }

  recomputeCityStats(state, true);
  state.version++;
}

export function recomputeCityStats(state: CityState, runGrowthAndFinance: boolean): void {
  const n = state.config.gridSize;
  const grid = state.grid;

  const emitters: Array<{
    x: number;
    z: number;
    radius: number;
    kind: NonNullable<(typeof BUILDING_CATALOG)[BuildingId]['serviceKind']>;
    bonus: number;
  }> = [];

  let powerProduced = 0;
  let powerUsed = 0;
  let waterProduced = 0;
  let waterUsed = 0;
  let wasteCapacity = 0;
  let wasteProduced = 0;
  let foodProduced = 0;
  let upkeepBuildings = 0;
  let upkeepRoads = 0;

  let roadCount = 0;
  let railCount = 0;
  let stationCount = 0;
  let kampungRoadCount = 0;
  let kotaOrProtokolCount = 0;
  let powerPlantCount = 0;
  let waterFacilityCount = 0;
  let foodFacilityCount = 0;
  let publicServiceCount = 0;
  let hunianZoneCount = 0;
  let workZoneCount = 0;
  let tourismBase = 0;

  const isRain = state.weather === 'hujan';

  for (let i = 0; i < grid.length; i++) {
    const tile = grid[i];
    tile.landValue =
      tile.terrain === 'fertile' ? 54 : tile.terrain === 'sand' ? 50 : tile.terrain === 'hill' ? 48 : 44;
    tile.floodProtected = false;
    tile.serviceScore = 25;

    if (tile.zone === 'hunian') hunianZoneCount++;
    if (tile.zone === 'toko' || tile.zone === 'industri' || tile.zone === 'kantor') workZoneCount++;

    if (tile.road) {
      roadCount++;
      if (tile.road !== 'highway') {
        upkeepRoads += ROAD_CATALOG[tile.road].upkeepPerTile * (tile.isBridge ? 1.5 : 1);
      }
      if (tile.road === 'kampung') kampungRoadCount++;
      if (tile.road === 'kota' || tile.road === 'protokol') kotaOrProtokolCount++;
    }
    if (tile.hasRail) {
      railCount++;
      upkeepRoads += RAIL_DEF.upkeepPerTile * (tile.isBridge ? 1.4 : 1);
    }

    if (!tile.building) continue;
    const def = BUILDING_CATALOG[tile.building.id];
    const roadDir = findAdjacentRoadDir(state, tile.x, tile.z);
    if (roadDir !== null) {
      tile.building.rotation = roadDir;
    }

    let hasConnectedRoad = !def.requiresRoad;
    if (def.requiresRoad) {
      for (let d = 0; d < 4; d++) {
        const nb = getTile(state, tile.x + DIRS[d][0], tile.z + DIRS[d][1]);
        if (nb && nb.road && nb.roadConnected) {
          hasConnectedRoad = true;
          break;
        }
      }
    }

    if (!hasConnectedRoad) {
      tile.building.issue = 'no_road';
      tile.building.active = false;
      continue;
    }

    upkeepBuildings += def.upkeep;

    if (def.id === 'plts_surya' || def.id === 'pltu_kota') powerPlantCount++;
    if (def.id === 'menara_air' || def.id === 'pompa_sungai') waterFacilityCount++;
    if (def.id === 'sawah_padi' || def.id === 'pasar_rakyat') foodFacilityCount++;
    if (def.id === 'stasiun_kereta') stationCount++;
    if (
      def.serviceKind === 'health' ||
      def.serviceKind === 'education' ||
      def.serviceKind === 'safety' ||
      def.serviceKind === 'worship' ||
      def.serviceKind === 'park' ||
      def.serviceKind === 'tourism'
    ) {
      publicServiceCount++;
    }

    if (def.serviceKind === 'tourism') {
      tourismBase += def.id === 'tugu_nusantara' ? 45 : def.id === 'candi_nusantara' ? 38 : 26;
    } else if (def.id === 'alun_alun' || def.id === 'masjid') {
      tourismBase += 12;
    }

    if (def.power > 0) {
      const solarMult = def.id === 'plts_surya' && isRain ? 0.75 : 1.0;
      powerProduced += Math.round(def.power * solarMult);
    } else {
      powerUsed += -def.power;
    }

    if (def.water > 0) {
      const waterBonus =
        (def.preferNearWater && hasAdjacentWater(state, tile.x, tile.z) ? 1.4 : 1) *
        (isRain ? 1.15 : 1);
      waterProduced += Math.round(def.water * waterBonus);
    } else {
      waterUsed += -def.water;
    }

    if (def.waste > 0) wasteCapacity += def.waste;
    else wasteProduced += -def.waste;

    if (def.food > 0) {
      let mult = 1.0;
      if (def.id === 'sawah_padi') {
        if (tile.terrain === 'fertile') mult += 0.3;
        if (hasAdjacentWater(state, tile.x, tile.z)) mult += 0.25;
        if (isRain) mult += 0.3;
      }
      foodProduced += Math.round(def.food * mult);
    }

    if (def.serviceKind && def.serviceRadius > 0) {
      emitters.push({
        x: tile.x,
        z: tile.z,
        radius: def.serviceRadius,
        kind: def.serviceKind,
        bonus: def.landValueBonus,
      });
    }
  }

  // Apply policies to waste
  if (state.policies.bebasPlastik) {
    wasteProduced = Math.round(wasteProduced * 0.75);
  }

  // Apply emitter bonuses to tiles
  const tileCoverage = new Uint16Array(grid.length); // bits 0..8
  for (const em of emitters) {
    const r = em.radius;
    const minX = Math.max(0, em.x - r);
    const maxX = Math.min(n - 1, em.x + r);
    const minZ = Math.max(0, em.z - r);
    const maxZ = Math.min(n - 1, em.z + r);
    const bit =
      em.kind === 'health'
        ? 1
        : em.kind === 'education'
          ? 2
          : em.kind === 'safety'
            ? 4
            : em.kind === 'worship'
              ? 8
              : em.kind === 'park'
                ? 16
                : em.kind === 'transit'
                  ? 32
                  : em.kind === 'market'
                    ? 64
                    : em.kind === 'flood'
                      ? 128
                      : 256;

    for (let z = minZ; z <= maxZ; z++) {
      for (let x = minX; x <= maxX; x++) {
        const dist = Math.hypot(x - em.x, z - em.z);
        if (dist <= r) {
          const idx = z * n + x;
          tileCoverage[idx] |= bit;
          if (bit === 128 || bit === 16) {
            grid[idx].floodProtected = true;
          }
          grid[idx].serviceScore = Math.min(100, grid[idx].serviceScore + 16);
          grid[idx].landValue = Math.min(
            100,
            grid[idx].landValue + Math.round(em.bonus * (1 - dist / (r + 1))),
          );
        }
      }
    }
  }

  // Handle Flood & Fire simulation during active simulation ticks
  if (runGrowthAndFinance) {
    for (let i = 0; i < grid.length; i++) {
      const tile = grid[i];
      // Flood mitigation & seasonal river flood
      if (tile.flooded) {
        if (!isRain || tile.floodProtected || Math.random() < 0.2) {
          tile.flooded = false;
        }
      } else if (
        isRain &&
        !isWater(tile) &&
        !tile.floodProtected &&
        tile.elevation <= 0.19 &&
        hasAdjacentWater(state, tile.x, tile.z) &&
        Math.random() < 0.018
      ) {
        tile.flooded = true;
        pushAdvisor(
          state,
          'BPBD Kota',
          'Genangan banjir terjadi di tepi sungai! Bangun Tanggul & Drainase Kota.',
          'warn',
        );
      }

      // Fire handling
      if (tile.building?.onFire) {
        const hasDamkar = (tileCoverage[i] & 4) !== 0;
        if (hasDamkar || (tile.building.fireTicks ?? 0) >= 6) {
          tile.building.onFire = false;
          tile.building.fireTicks = 0;
          if (hasDamkar) {
            pushAdvisor(state, 'Pos Damkar', 'Kebakaran kecil berhasil dipadamkan petugas!', 'good');
          }
        } else {
          tile.building.fireTicks = (tile.building.fireTicks ?? 0) + 1;
        }
      }
    }

    // Rare fire outbreak when city grows
    if (state.tick % 36 === 0 && state.metrics.population > 30) {
      const activeIdx = grid.findIndex(
        (t) => t.building && t.building.active && !t.building.onFire && BUILDING_CATALOG[t.building.id].category === 'zone_drop',
      );
      if (activeIdx >= 0 && Math.random() < 0.35) {
        grid[activeIdx].building!.onFire = true;
        grid[activeIdx].building!.fireTicks = 0;
        pushAdvisor(
          state,
          'Darurat Kota',
          'Terjadi kebakaran di kawasan bangunan! Pastikan terjangkau Pos Damkar.',
          'warn',
        );
      }
    }
  }

  const hasPowerOk = powerProduced >= powerUsed && powerProduced > 0;
  const hasWaterOk = waterProduced >= waterUsed && waterProduced > 0;

  let population = 0;
  let jobs = 0;
  let healthHits = 0;
  let eduHits = 0;
  let safetyHits = 0;
  let worshipHits = 0;
  let parkHits = 0;
  let houseCount = 0;
  let taxHunianBase = 0;
  let taxTokoBase = 0;
  let taxIndustriBase = 0;
  let taxKantorBase = 0;

  for (let i = 0; i < grid.length; i++) {
    const tile = grid[i];
    tile.powered = hasPowerOk || (powerProduced > 0 && powerProduced / Math.max(1, powerUsed) > 0.75);
    tile.watered = hasWaterOk || (waterProduced > 0 && waterProduced / Math.max(1, waterUsed) > 0.75);

    if (!tile.building) continue;
    const def = BUILDING_CATALOG[tile.building.id];

    if (tile.building.onFire) {
      tile.building.issue = 'fire';
      tile.building.active = false;
      continue;
    }
    if (tile.flooded) {
      tile.building.issue = 'flood';
      tile.building.active = false;
      continue;
    }
    if (tile.building.issue === 'no_road') {
      tile.building.residents = 0;
      tile.building.jobs = 0;
      continue;
    }

    const needsPower = def.power < 0;
    const needsWater = def.water < 0;

    if (needsPower && !tile.powered) {
      tile.building.issue = 'no_power';
      tile.building.active = false;
    } else if (needsWater && !tile.watered) {
      tile.building.issue = 'no_water';
      tile.building.active = false;
    } else {
      tile.building.issue = 'none';
      tile.building.active = true;
    }

    if (tile.building.active) {
      if (def.zone === 'hunian') {
        houseCount++;
        const cov = tileCoverage[i];
        if (cov & 1) healthHits++;
        if (cov & 2) eduHits++;
        if (cov & 4) safetyHits++;
        if (cov & 8) worshipHits++;
        if (cov & 16) parkHits++;
        tile.building.residents = def.residentsCapacity;
        population += tile.building.residents;
        taxHunianBase += tile.building.residents * (8 + tile.building.level * 3);
      } else {
        tile.building.jobs = def.jobsCapacity;
        jobs += tile.building.jobs;
        if (def.zone === 'toko') taxTokoBase += def.jobsCapacity * 14;
        else if (def.zone === 'industri') taxIndustriBase += def.jobsCapacity * 13;
        else if (def.zone === 'kantor') taxKantorBase += def.jobsCapacity * 18;
      }
    } else {
      tile.building.residents = Math.round(def.residentsCapacity * 0.25);
      tile.building.jobs = Math.round(def.jobsCapacity * 0.25);
      population += tile.building.residents;
      jobs += tile.building.jobs;
    }
  }

  const foodNeeded = Math.max(10, Math.round(population * 0.65));
  const foodRatio = foodProduced >= foodNeeded ? 1 : foodProduced / Math.max(1, foodNeeded);

  const healthScore = houseCount === 0 ? 70 : Math.min(100, Math.round(35 + (healthHits / houseCount) * 65));
  const educationScore = houseCount === 0 ? 65 : Math.min(100, Math.round(30 + (eduHits / houseCount) * 70));
  const safetyScore = houseCount === 0 ? 70 : Math.min(100, Math.round(35 + (safetyHits / houseCount) * 65));
  const parkBonus = houseCount === 0 ? 10 : Math.round(((parkHits + worshipHits) / (houseCount * 2)) * 20);

  // Traffic load simulation (relieved by Transit, Rail Stations, Roundabouts, and Car Free Day!)
  let totalLoad = 0;
  let activeRoads = 0;
  const railRelief = stationCount > 0 && railCount >= 4 ? 0.78 : 1.0;
  const policyTrafficRelief = state.policies.carFreeDay ? 0.85 : 1.0;
  const roundaboutCount = grid.filter((t) => t.roundaboutCorner === 0).length;
  const roundaboutRelief = roundaboutCount > 0 ? Math.max(0.72, 1 - roundaboutCount * 0.08) : 1.0;
  const baseTraffic = (population + jobs) / Math.max(8, roadCount * 14);
  for (let i = 0; i < grid.length; i++) {
    const t = grid[i];
    if (!t.road) continue;
    const def = ROAD_CATALOG[t.road];
    const transitRelief = tileCoverage[i] & 32 ? 0.68 : 1.0;
    const localRoundabout = t.roundaboutCorner !== null && t.roundaboutCorner !== undefined ? 0.65 : 1.0;
    const load = Math.min(
      1,
      (baseTraffic * transitRelief * railRelief * policyTrafficRelief * roundaboutRelief * localRoundabout * 28) /
        def.capacity,
    );
    t.trafficLoad = load;
    totalLoad += load;
    activeRoads++;
  }
  const avgLoad = activeRoads > 0 ? totalLoad / activeRoads : 0;
  const trafficFlow = Math.max(18, Math.round((1 - avgLoad * 0.72) * 100));

  const avgTax =
    (state.taxes.hunian + state.taxes.toko + state.taxes.industri + state.taxes.kantor) / 4;
  const taxPenalty = Math.max(0, (avgTax - 10) * 3.5);
  const wasteOk = wasteCapacity >= wasteProduced || wasteProduced < 12;
  const powerPenalty = powerUsed === 0 || hasPowerOk ? 0 : 18;
  const waterPenalty = waterUsed === 0 || hasWaterOk ? 0 : 18;
  const foodPenalty = population < 15 || foodRatio >= 0.7 ? 0 : 12;
  const utilPenalty = powerPenalty + waterPenalty + (wasteOk ? 0 : 10) + foodPenalty;
  const policyApprovalBonus = state.policies.carFreeDay ? 8 : 0;
  const festivalApprovalBonus =
    state.activeFestival === 'festival_17an'
      ? 12
      : state.activeFestival === 'pasar_malam'
        ? 10
        : state.activeFestival === 'layang_layang'
          ? 8
          : 0;

  const rawApproval =
    52 +
    (healthScore - 50) * 0.25 +
    (educationScore - 50) * 0.2 +
    (safetyScore - 50) * 0.2 +
    parkBonus +
    policyApprovalBonus +
    festivalApprovalBonus -
    taxPenalty -
    utilPenalty;
  const approval = Math.max(10, Math.min(100, Math.round(rawApproval)));

  const umkmBoost = state.policies.subsidiUmkm ? 0.18 : 0;
  const jobBalance = (jobs - population * 0.68) / Math.max(25, population + 25);
  const demandHunian = Math.max(
    -0.8,
    Math.min(1, 0.45 + jobBalance * 0.9 + (approval - 55) * 0.01 - (state.taxes.hunian - 9) * 0.06),
  );
  const demandToko = Math.max(
    -0.8,
    Math.min(
      1,
      (population * 0.32 - jobs * 0.28) / Math.max(25, population + 20) +
        0.35 +
        umkmBoost -
        (state.taxes.toko - 10) * 0.06,
    ),
  );
  const demandIndustri = Math.max(
    -0.8,
    Math.min(
      1,
      (population * 0.42 - jobs * 0.4) / Math.max(25, population + 20) +
        0.4 +
        umkmBoost -
        (state.taxes.industri - 9) * 0.06,
    ),
  );
  const demandKantor = Math.max(
    -0.8,
    Math.min(
      1,
      (population > 60 ? 0.35 : -0.15) +
        (educationScore - 55) * 0.012 -
        (state.taxes.kantor - 11) * 0.06,
    ),
  );

  // Tourism & Policies Finance
  const weatherTourMult = state.weather === 'cerah' ? 1.15 : state.weather === 'mendung' ? 1.0 : 0.85;
  const policyTourMult = state.policies.wisataBudaya ? 1.45 : 1.0;
  const festivalTourMult =
    state.activeFestival === 'pasar_malam'
      ? 1.35
      : state.activeFestival === 'layang_layang'
        ? 1.25
        : state.activeFestival === 'festival_17an'
          ? 1.2
          : 1.0;
  const tourists = Math.round(tourismBase * weatherTourMult * policyTourMult * festivalTourMult);
  const tourismIncome = Math.round(tourists * 4.5);

  const policyCost =
    (state.policies.carFreeDay ? 80 : 0) +
    (state.policies.bebasPlastik ? 70 : 0) +
    (state.policies.subsidiUmkm ? 110 : 0) +
    (state.policies.wisataBudaya ? 95 : 0);

  const tokoPolicyMult = state.policies.bebasPlastik ? 0.96 : 1.0;
  const taxIncome = Math.round(
    (taxHunianBase * (state.taxes.hunian / 100) +
      taxTokoBase * (state.taxes.toko / 100) * tokoPolicyMult +
      taxIndustriBase * (state.taxes.industri / 100) +
      taxKantorBase * (state.taxes.kantor / 100)) *
      (0.65 + approval / 200),
  );
  const loanInterest = Math.round(state.metrics.loanAmount * 0.008);
  const upkeepCost = Math.round(upkeepBuildings + upkeepRoads + loanInterest + policyCost);
  const netIncomePerTick = taxIncome + tourismIncome - upkeepCost;

  if (runGrowthAndFinance) {
    if (!state.config.sandbox) {
      state.metrics.money += netIncomePerTick;
    }

    let growthBudget = 5;
    const startIdx = (state.tick * 73) % grid.length;
    for (let step = 0; step < grid.length && growthBudget > 0; step++) {
      const idx = (startIdx + step) % grid.length;
      const tile = grid[idx];
      if (!tile.zone || tile.flooded) continue;

      const roadDir = findAdjacentRoadDir(state, tile.x, tile.z);
      if (roadDir === null) continue;

      let connected = false;
      for (let d = 0; d < 4; d++) {
        const nb = getTile(state, tile.x + DIRS[d][0], tile.z + DIRS[d][1]);
        if (nb && nb.road && nb.roadConnected) {
          connected = true;
          break;
        }
      }
      if (!connected) continue;

      const zoneDemand =
        tile.zone === 'hunian'
          ? demandHunian
          : tile.zone === 'toko'
            ? demandToko
            : tile.zone === 'industri'
              ? demandIndustri
              : demandKantor;

      if (!tile.building) {
        if (zoneDemand > 0.08 && hasPowerOk && hasWaterOk) {
          tile.building = {
            id: getZoneBuildingForLevel(tile.zone, 1),
            level: 1,
            rotation: roadDir,
            residents: 0,
            jobs: 0,
            active: true,
            createdAtTick: state.tick,
            issue: 'none',
          };
          growthBudget--;
        }
      } else if (
        tile.building.active &&
        tile.building.level < 3 &&
        state.tick - tile.building.createdAtTick >= 8 &&
        zoneDemand > 0.22
      ) {
        const canLevel2 = tile.building.level === 1 && tile.landValue >= 52 && approval >= 60;
        const canLevel3 =
          tile.building.level === 2 &&
          tile.landValue >= 66 &&
          educationScore >= 60 &&
          healthScore >= 60 &&
          population >= 80;

        if (canLevel2 || canLevel3) {
          const nextLvl = (tile.building.level + 1) as 2 | 3;
          tile.building.level = nextLvl;
          tile.building.id = getZoneBuildingForLevel(tile.zone, nextLvl);
          tile.building.createdAtTick = state.tick;
          growthBudget--;
        }
      }
    }
  }

  state.metrics = {
    ...state.metrics,
    population,
    jobs,
    netIncomePerTick,
    taxIncome,
    tourismIncome,
    policyCost,
    upkeepCost,
    approval,
    powerProduced,
    powerUsed,
    waterProduced,
    waterUsed,
    wasteCapacity,
    wasteProduced,
    foodProduced,
    foodNeeded,
    healthScore,
    educationScore,
    safetyScore,
    trafficFlow,
    tourists,
    demand: {
      hunian: demandHunian,
      toko: demandToko,
      industri: demandIndustri,
      kantor: demandKantor,
    },
  };

  const checkMission = (id: string, cond: boolean) => {
    const m = state.missions.find((item) => item.id === id);
    if (m && !m.done && cond) {
      m.done = true;
      if (!state.config.sandbox) {
        state.metrics.money += m.reward;
      }
      pushAdvisor(
        state,
        'Bappeda Kota',
        `Misi "${m.title}" selesai! Bonus kas ${formatRupiah(m.reward)} diterima.`,
        'good',
      );
    }
  };

  checkMission('build_road', kampungRoadCount + kotaOrProtokolCount >= 5);
  checkMission('build_utilities', powerPlantCount >= 1 && waterFacilityCount >= 1);
  checkMission('zone_city', hunianZoneCount >= 4 && workZoneCount >= 2);
  checkMission('food_supply', foodFacilityCount >= 1);
  checkMission('reach_100', population >= 100 && publicServiceCount >= 1);

  if (runGrowthAndFinance && state.tick % 12 === 0) {
    if (powerUsed > powerProduced && powerUsed > 0) {
      pushAdvisor(state, 'PLN Daerah', 'Daya listrik kota defisit! Tambah PLTS Surya atau PLTU Kota.', 'warn');
    } else if (waterUsed > waterProduced && waterUsed > 0) {
      pushAdvisor(state, 'PDAM', 'Pasokan air bersih kurang. Bangun Menara Air atau Pompa Sungai.', 'warn');
    } else if (foodProduced < foodNeeded && population > 25) {
      pushAdvisor(
        state,
        'Dinas Pangan',
        'Stok sembako menipis! Bangun Sawah Irigasi atau Pasar Rakyat.',
        'warn',
      );
    } else if (wasteProduced > wasteCapacity && wasteProduced > 15) {
      pushAdvisor(state, 'Dinas Kebersihan', 'Volume sampah melebihi kapasitas TPS / Bank Sampah.', 'warn');
    } else if (population > 40 && approval >= 75) {
      pushAdvisor(
        state,
        'Pak Lurah',
        `Warga ${state.config.cityName} puas (${approval}%)! Terus tata kota dengan baik.`,
        'good',
      );
    }
  }
}

function pushAdvisor(
  state: CityState,
  sender: string,
  text: string,
  severity: AdvisorMessage['severity'],
): void {
  const latest = state.advisors[0];
  if (latest && latest.text === text && state.day - latest.day < 2) return;
  state.advisors.unshift({
    id: `${state.tick}-${Math.random().toString(36).slice(2, 7)}`,
    sender,
    text,
    severity,
    day: state.day,
  });
  if (state.advisors.length > 18) state.advisors.length = 18;
}

export function takeLoan(state: CityState, amount: number): boolean {
  if (state.metrics.loanAmount + amount > 45000) return false;
  state.metrics.loanAmount += amount;
  state.metrics.money += amount;
  pushAdvisor(
    state,
    'Bank Daerah',
    `Pinjaman daerah sebesar ${formatRupiah(amount)} cair ke kas kota.`,
    'info',
  );
  return true;
}

export function repayLoan(state: CityState, amount: number): boolean {
  const pay = Math.min(amount, state.metrics.loanAmount);
  if (pay <= 0 || state.metrics.money < pay) return false;
  state.metrics.money -= pay;
  state.metrics.loanAmount -= pay;
  return true;
}

export function startFestival(
  state: CityState,
  kind: Exclude<FestivalType, 'none'>,
): { ok: boolean; message?: string } {
  if (state.activeFestival !== 'none') {
    return { ok: false, message: 'Ada festival lain yang sedang berlangsung.' };
  }
  const def = FESTIVAL_CATALOG[kind];
  if (!state.config.sandbox && state.metrics.money < def.cost) {
    return { ok: false, message: `Kas tidak cukup (butuh ${formatRupiah(def.cost)}).` };
  }
  if (!state.config.sandbox) state.metrics.money -= def.cost;
  state.activeFestival = kind;
  state.festivalTicksLeft = def.durationTicks;
  pushAdvisor(state, 'Dinas Pariwisata', `${def.name} resmi dibuka! Warga bersukacita.`, 'good');
  recomputeCityStats(state, false);
  state.version++;
  return { ok: true };
}
