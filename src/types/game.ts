export type BiomeId = 'auto' | 'jawa_subur' | 'kepulauan_tropis' | 'pegunungan_sunda' | 'delta_kalimantan';

export type ResolvedBiomeId = Exclude<BiomeId, 'auto'>;

export type MapSizeOption = 'auto' | 'kecil' | 'sedang' | 'luas';

export type TerrainType =
  | 'deep_water'
  | 'water'
  | 'sand'
  | 'grass'
  | 'fertile'
  | 'hill'
  | 'mountain';

export type RoadType = 'highway' | 'kampung' | 'kota' | 'protokol';

export type ZoneType = 'hunian' | 'toko' | 'industri' | 'kantor';

export type BuildingId =
  | 'rumah_kampung'
  | 'rumah_joglo'
  | 'rusun_asri'
  | 'warung_kelontong'
  | 'ruko_nusantara'
  | 'plaza_kota'
  | 'kebun_ukm'
  | 'pabrik_batik'
  | 'industri_maju'
  | 'kantor_lokal'
  | 'gedung_jasa'
  | 'menara_bisnis'
  | 'plts_surya'
  | 'pltu_kota'
  | 'menara_air'
  | 'pompa_sungai'
  | 'bank_sampah'
  | 'drainase'
  | 'sawah_padi'
  | 'pasar_rakyat'
  | 'puskesmas'
  | 'sekolah'
  | 'pos_damkar'
  | 'masjid'
  | 'balai_kota'
  | 'halte_bus'
  | 'terminal'
  | 'stasiun_kereta'
  | 'pelabuhan'
  | 'alun_alun'
  | 'taman_kota'
  | 'candi_nusantara'
  | 'pantai_wisata'
  | 'tugu_nusantara';

export type ToolCategory =
  | 'camera'
  | 'roads'
  | 'zones'
  | 'utilities'
  | 'food_services'
  | 'parks'
  | 'transport'
  | 'bulldoze';

export type ActiveTool =
  | { kind: 'inspect' }
  | { kind: 'bulldoze' }
  | { kind: 'road'; roadType: RoadType }
  | { kind: 'roundabout' }
  | { kind: 'rail' }
  | { kind: 'zone'; zoneType: ZoneType }
  | { kind: 'building'; buildingId: BuildingId };

export type TreeType = 'kelapa' | 'beringin' | 'cemara';

export type OverlayMode = 'none' | 'traffic' | 'land_value' | 'services' | 'utilities';

export type WeatherType = 'cerah' | 'mendung' | 'hujan';

export type VisualStyle = 'watercolor' | 'blueprint';

export type FestivalType = 'none' | 'pasar_malam' | 'festival_17an' | 'layang_layang';

export interface CityPolicies {
  carFreeDay: boolean;
  bebasPlastik: boolean;
  subsidiUmkm: boolean;
  wisataBudaya: boolean;
}

export interface TileData {
  x: number;
  z: number;
  elevation: number;
  rawHeight: number;
  moisture: number;
  terrain: TerrainType;
  tree: TreeType | null;
  road: RoadType | null;
  hasRail: boolean;
  isBridge: boolean;
  roundaboutCorner?: 0 | 1 | 2 | 3 | null; // 0:NW, 1:NE, 2:SW, 3:SE of 2x2 roundabout
  roadConnected: boolean;
  trafficLoad: number; // 0..1
  zone: ZoneType | null;
  building: BuildingInstance | null;
  powered: boolean;
  watered: boolean;
  flooded: boolean;
  floodProtected: boolean;
  serviceScore: number; // 0..100 for overlay
  landValue: number; // 0..100
}

export interface BuildingInstance {
  id: BuildingId;
  level: 1 | 2 | 3;
  rotation: 0 | 1 | 2 | 3;
  residents: number;
  jobs: number;
  active: boolean;
  onFire?: boolean;
  fireTicks?: number;
  createdAtTick: number;
  issue: 'none' | 'no_road' | 'no_power' | 'no_water' | 'no_food' | 'fire' | 'flood';
}

export interface TaxRates {
  hunian: number;
  toko: number;
  industri: number;
  kantor: number;
}

export interface CityMetrics {
  population: number;
  jobs: number;
  money: number; // thousands IDR
  netIncomePerTick: number;
  taxIncome: number;
  tourismIncome: number;
  policyCost: number;
  upkeepCost: number;
  loanAmount: number;
  approval: number; // 0..100
  powerProduced: number;
  powerUsed: number;
  waterProduced: number;
  waterUsed: number;
  wasteCapacity: number;
  wasteProduced: number;
  foodProduced: number;
  foodNeeded: number;
  healthScore: number;
  educationScore: number;
  safetyScore: number;
  trafficFlow: number; // 0..100
  tourists: number;
  demand: {
    hunian: number;
    toko: number;
    industri: number;
    kantor: number;
  };
}

export interface AdvisorMessage {
  id: string;
  sender: string;
  text: string;
  severity: 'info' | 'warn' | 'good';
  day: number;
}

export interface MissionStep {
  id: string;
  title: string;
  description: string;
  done: boolean;
  reward: number;
}

export interface WorldConfig {
  seed: string;
  biome: BiomeId;
  resolvedBiome: ResolvedBiomeId;
  sizeOption: MapSizeOption;
  gridSize: number;
  cityName: string;
  districtName: string;
  sandbox: boolean;
}

export type TimeOfDayMode = 'auto' | 'pagi' | 'siang' | 'senja' | 'malam';

export type QualityPreset = 'hemat' | 'standar' | 'tinggi';

export interface CityState {
  config: WorldConfig;
  grid: TileData[];
  tick: number;
  day: number;
  hour: number;
  speed: 0 | 1 | 2 | 3;
  timeMode: TimeOfDayMode;
  weather: WeatherType;
  weatherAuto: boolean;
  activeFestival: FestivalType;
  festivalTicksLeft: number;
  policies: CityPolicies;
  taxes: TaxRates;
  metrics: CityMetrics;
  advisors: AdvisorMessage[];
  missions: MissionStep[];
  version: number;
}

export interface BuildingDef {
  id: BuildingId;
  name: string;
  shortName: string;
  category: 'zone_drop' | 'utilities' | 'food_services' | 'parks' | 'transport';
  description: string;
  cost: number;
  upkeep: number;
  power: number;
  water: number;
  waste: number;
  food: number;
  residentsCapacity: number;
  jobsCapacity: number;
  serviceRadius: number;
  serviceKind?:
    | 'health'
    | 'education'
    | 'safety'
    | 'worship'
    | 'park'
    | 'transit'
    | 'market'
    | 'flood'
    | 'tourism';
  landValueBonus: number;
  requiresRoad: boolean;
  allowOnWater?: boolean;
  preferNearWater?: boolean;
  zone?: ZoneType;
  level?: 1 | 2 | 3;
  accentColor: string;
}

export interface RoadDef {
  id: RoadType;
  name: string;
  description: string;
  costPerTile: number;
  bridgeMultiplier: number;
  upkeepPerTile: number;
  lanes: number;
  capacity: number;
  speedFactor: number;
}
