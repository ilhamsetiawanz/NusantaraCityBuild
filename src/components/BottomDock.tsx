import React, { useState } from 'react';
import {
  Building2,
  Bus,
  Hammer,
  Hand,
  Home,
  Landmark,
  Layers,
  Route,
  TrainFront,
  Utensils,
  Zap,
} from 'lucide-react';
import { ActiveTool, BuildingId, RoadType, ToolCategory, ZoneType } from '../types/game';
import { BUILDING_CATALOG, RAIL_DEF, ROAD_CATALOG, ROUNDABOUT_DEF, ZONE_INFO, formatRupiah } from '../game/catalog';

interface BottomDockProps {
  activeTool: ActiveTool;
  onSelectTool: (tool: ActiveTool) => void;
  onOpenHome: () => void;
  sandbox: boolean;
}

const CATEGORIES: Array<{ id: ToolCategory; label: string; icon: React.ReactNode }> = [
  { id: 'camera', label: 'Geser', icon: <Hand size={17} /> },
  { id: 'roads', label: 'Jalan', icon: <Route size={17} /> },
  { id: 'transport', label: 'Transport', icon: <Bus size={17} /> },
  { id: 'utilities', label: 'Utilitas', icon: <Zap size={17} /> },
  { id: 'zones', label: 'Zona', icon: <Building2 size={17} /> },
  { id: 'food_services', label: 'Pangan & Jasa', icon: <Utensils size={17} /> },
  { id: 'parks', label: 'Taman & Wisata', icon: <Landmark size={17} /> },
  { id: 'bulldoze', label: 'Bongkar', icon: <Hammer size={17} /> },
];

const ROAD_ITEMS: RoadType[] = ['kampung', 'kota', 'protokol', 'highway'];
const ZONE_ITEMS: ZoneType[] = ['hunian', 'toko', 'industri', 'kantor'];

export const BottomDock: React.FC<BottomDockProps> = ({
  activeTool,
  onSelectTool,
  onOpenHome,
  sandbox,
}) => {
  const [openCat, setOpenCat] = useState<ToolCategory | null>(null);

  const handleCategoryClick = (cat: ToolCategory) => {
    if (cat === 'camera') {
      setOpenCat(null);
      onSelectTool({ kind: 'inspect' });
      return;
    }
    if (cat === 'bulldoze') {
      setOpenCat(null);
      onSelectTool({ kind: 'bulldoze' });
      return;
    }
    setOpenCat((prev) => (prev === cat ? null : cat));
  };

  const getActiveCategory = (): ToolCategory => {
    if (activeTool.kind === 'inspect') return 'camera';
    if (activeTool.kind === 'bulldoze') return 'bulldoze';
    if (activeTool.kind === 'road' || activeTool.kind === 'roundabout') return 'roads';
    if (activeTool.kind === 'rail') return 'transport';
    if (activeTool.kind === 'zone') return 'zones';
    const cat = BUILDING_CATALOG[activeTool.buildingId].category;
    if (cat === 'utilities') return 'utilities';
    if (cat === 'food_services') return 'food_services';
    if (cat === 'transport') return 'transport';
    return 'parks';
  };

  const activeCat = getActiveCategory();

  const buildingList = (cat: 'utilities' | 'food_services' | 'transport' | 'parks'): BuildingId[] =>
    (Object.keys(BUILDING_CATALOG) as BuildingId[]).filter(
      (id) => BUILDING_CATALOG[id].category === cat,
    );

  return (
    <div className="bottom-dock">
      {openCat && openCat !== 'camera' && openCat !== 'bulldoze' && (
        <div className="sketch-card sub-drawer no-scrollbar">
          {openCat === 'roads' && (
            <>
              {ROAD_ITEMS.map((rId) => {
                const def = ROAD_CATALOG[rId];
                const isSelected = activeTool.kind === 'road' && activeTool.roadType === rId;
                return (
                  <button
                    key={rId}
                    onClick={() => onSelectTool({ kind: 'road', roadType: rId })}
                    className={`sketch-btn sub-item-btn ${isSelected ? 'active' : ''}`}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', gap: 8, fontSize: 12, fontWeight: 800 }}>
                      <span>{def.name}</span>
                      <Route size={14} style={{ flexShrink: 0 }} />
                    </div>
                    <div style={{ fontSize: 10, fontWeight: 700, color: '#635343' }}>
                      {sandbox ? 'Gratis' : `${formatRupiah(def.costPerTile)}/petak`} • {def.lanes} Lajur
                    </div>
                  </button>
                );
              })}
              <button
                onClick={() => onSelectTool({ kind: 'roundabout' })}
                className={`sketch-btn sub-item-btn ${activeTool.kind === 'roundabout' ? 'active' : ''}`}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', gap: 8, fontSize: 12, fontWeight: 800 }}>
                  <span>{ROUNDABOUT_DEF.name}</span>
                  <Route size={14} style={{ flexShrink: 0 }} />
                </div>
                <div style={{ fontSize: 10, fontWeight: 700, color: '#635343' }}>
                  {sandbox ? 'Gratis' : formatRupiah(ROUNDABOUT_DEF.cost)} • Urai Macet
                </div>
              </button>
            </>
          )}

          {openCat === 'transport' && (
            <button
              onClick={() => onSelectTool({ kind: 'rail' })}
              className={`sketch-btn sub-item-btn ${activeTool.kind === 'rail' ? 'active' : ''}`}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', gap: 8, fontSize: 12, fontWeight: 800 }}>
                <span>{RAIL_DEF.name}</span>
                <TrainFront size={14} style={{ flexShrink: 0 }} />
              </div>
              <div style={{ fontSize: 10, fontWeight: 700, color: '#635343' }}>
                {sandbox ? 'Gratis' : `${formatRupiah(RAIL_DEF.costPerTile)}/petak`} • Lintasi Jalan
              </div>
            </button>
          )}

          {openCat === 'zones' &&
            ZONE_ITEMS.map((zId) => {
              const def = ZONE_INFO[zId];
              const isSelected = activeTool.kind === 'zone' && activeTool.zoneType === zId;
              return (
                <button
                  key={zId}
                  onClick={() => onSelectTool({ kind: 'zone', zoneType: zId })}
                  className={`sketch-btn sub-item-btn ${isSelected ? 'active' : ''}`}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', gap: 8, fontSize: 12, fontWeight: 800 }}>
                    <span>{def.name}</span>
                    <span
                      style={{
                        width: 13,
                        height: 13,
                        borderRadius: 4,
                        border: '1.5px solid #2b221a',
                        backgroundColor: def.color,
                        flexShrink: 0,
                      }}
                    />
                  </div>
                  <div style={{ fontSize: 10, fontWeight: 700, color: '#635343' }}>
                    {sandbox ? 'Gratis' : `${formatRupiah(def.cost)}/petak`}
                  </div>
                </button>
              );
            })}

          {(openCat === 'utilities' ||
            openCat === 'food_services' ||
            openCat === 'transport' ||
            openCat === 'parks') &&
            buildingList(openCat).map((bId) => {
              const def = BUILDING_CATALOG[bId];
              const isSelected = activeTool.kind === 'building' && activeTool.buildingId === bId;
              return (
                <button
                  key={bId}
                  onClick={() => onSelectTool({ kind: 'building', buildingId: bId })}
                  className={`sketch-btn sub-item-btn ${isSelected ? 'active' : ''}`}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', fontSize: 12, fontWeight: 800, gap: 6 }}>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {def.shortName}
                    </span>
                    <span
                      style={{
                        width: 11,
                        height: 11,
                        borderRadius: 3,
                        border: '1.5px solid #2b221a',
                        backgroundColor: def.accentColor,
                        flexShrink: 0,
                      }}
                    />
                  </div>
                  <div style={{ fontSize: 10, fontWeight: 700, color: '#635343' }}>
                    {sandbox ? 'Gratis' : formatRupiah(def.cost)}
                    {def.power > 0 ? ` • +${def.power}MW` : ''}
                    {def.water > 0 ? ` • +${def.water}m³` : ''}
                    {def.food > 0 ? ` • +${def.food} Pangan` : ''}
                    {def.waste > 0 ? ` • +${def.waste} TPS` : ''}
                    {def.serviceKind === 'flood' ? ' • Anti Banjir' : ''}
                    {def.serviceKind === 'tourism' ? ' • Wisata' : ''}
                  </div>
                </button>
              );
            })}
        </div>
      )}

      {activeTool.kind !== 'inspect' && (
        <div className="sketch-pill tool-helper-pill">
          <Layers size={13} />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {activeTool.kind === 'bulldoze' && 'Mode Bongkar: Ketuk atau seret untuk menghapus'}
            {activeTool.kind === 'road' &&
              `${ROAD_CATALOG[activeTool.roadType].name}: Tarik untuk bangun / upgrade jalan langsung`}
            {activeTool.kind === 'roundabout' &&
              `${ROUNDABOUT_DEF.name}: Ketuk petak datar untuk menempatkan bundaran 2×2`}
            {activeTool.kind === 'rail' &&
              'Rel Kereta Api: Tarik jalur rel melintasi daratan, sungai, atau persimpangan jalan'}
            {activeTool.kind === 'zone' &&
              `${ZONE_INFO[activeTool.zoneType].name}: Tandai di samping jalan`}
            {activeTool.kind === 'building' &&
              `${BUILDING_CATALOG[activeTool.buildingId].name}: Ketuk petak sesuai syarat medan`}
          </span>
          <button
            onClick={() => {
              setOpenCat(null);
              onSelectTool({ kind: 'inspect' });
            }}
            style={{
              border: '1.5px solid #2b221a',
              background: '#f4dfbd',
              borderRadius: 999,
              padding: '2px 8px',
              fontSize: 10,
              fontWeight: 900,
              cursor: 'pointer',
            }}
          >
            Selesai
          </button>
        </div>
      )}

      <div className="sketch-pill dock-bar no-scrollbar">
        <button
          onClick={onOpenHome}
          className="sketch-btn dock-cat-btn"
          style={{ background: '#f5dec0' }}
          title="Menu Utama (Buat / Ganti Kota)"
        >
          <Home size={17} color="#c85c3f" />
          <span>Beranda</span>
        </button>

        {CATEGORIES.map((cat) => {
          const isCurrent = activeCat === cat.id || openCat === cat.id;
          return (
            <button
              key={cat.id}
              onClick={() => handleCategoryClick(cat.id)}
              className={`sketch-btn dock-cat-btn ${isCurrent ? 'active' : ''}`}
            >
              {cat.icon}
              <span>{cat.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
