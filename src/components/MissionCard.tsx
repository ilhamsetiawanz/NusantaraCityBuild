import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, Info } from 'lucide-react';
import { AdvisorMessage, MissionStep, TileData } from '../types/game';
import { BUILDING_CATALOG, ROAD_CATALOG, ZONE_INFO, formatRupiah } from '../game/catalog';

interface MissionCardProps {
  missions: MissionStep[];
  latestAdvisor?: AdvisorMessage;
  selectedTile: TileData | null;
  onClearTile: () => void;
  onQuickBuildRoad: () => void;
}

const TERRAIN_LABEL: Record<string, string> = {
  deep_water: 'Laut / Sungai Dalam',
  water: 'Perairan Dangkal',
  sand: 'Pasir Pesisir',
  grass: 'Dataran Rumput',
  fertile: 'Tanah Subur Aluvial',
  hill: 'Perbukitan',
  mountain: 'Pegunungan Curam',
};

export const MissionCard: React.FC<MissionCardProps> = ({
  missions,
  latestAdvisor,
  selectedTile,
  onClearTile,
  onQuickBuildRoad,
}) => {
  const [collapsed, setCollapsed] = useState(() =>
    typeof window !== 'undefined' && (window.innerHeight <= 540 || window.innerWidth <= 768),
  );

  useEffect(() => {
    const onResize = () => {
      if (window.innerHeight <= 540) {
        setCollapsed(true);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const currentMission = missions.find((m) => !m.done);
  const doneCount = missions.filter((m) => m.done).length;

  return (
    <>
      {/* Top-center Advisor Ticker Pill matching reference screenshot */}
      {latestAdvisor && (
        <div className="sketch-pill advisor-center-pill desktop-only">
          <span
            className="advisor-dot"
            style={{
              backgroundColor:
                latestAdvisor.severity === 'warn'
                  ? '#d95f4b'
                  : latestAdvisor.severity === 'good'
                    ? '#69a65d'
                    : '#5fa4d0',
            }}
          />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 700 }}>
            <strong>{latestAdvisor.sender}:</strong> {latestAdvisor.text}
          </span>
        </div>
      )}

      <div className="right-panel">
        <div className="sketch-card mission-card">
          <button onClick={() => setCollapsed((v) => !v)} className="mission-head">
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <span>Langkah Awal</span>
              <span className="mission-dots">
                {missions.map((m) => (
                  <span key={m.id} className={`mission-dot ${m.done ? 'done' : ''}`} />
                ))}
              </span>
            </div>
            {collapsed ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
          </button>

          {!collapsed && (
            <div className="mission-body">
              {currentMission ? (
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                  <span className="mission-num">{doneCount + 1}</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 800, marginBottom: 3 }}>{currentMission.title}</div>
                    <p style={{ margin: '0 0 7px', color: '#635343' }}>{currentMission.description}</p>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <span className="reward-tag">+{formatRupiah(currentMission.reward)}</span>
                      {currentMission.id === 'build_road' && (
                        <button
                          onClick={onQuickBuildRoad}
                          className="sketch-btn"
                          style={{
                            background: '#d46a49',
                            color: '#fff',
                            padding: '3px 10px',
                            fontSize: 10,
                            fontWeight: 900,
                            borderRadius: 8,
                          }}
                        >
                          Bangun Jalan
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 800, color: '#3f7039' }}>
                  <CheckCircle2 size={16} />
                  <span>Semua panduan awal tuntas! Teruskan pembangunan kota.</span>
                </div>
              )}
            </div>
          )}
        </div>

        {selectedTile && (
          <div className="sketch-card mission-card" style={{ padding: '9px 11px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 900, fontSize: 12 }}>
                <Info size={13} color="#4a89b5" />
                Petak ({selectedTile.x}, {selectedTile.z})
              </span>
              <button
                onClick={onClearTile}
                style={{
                  border: 'none',
                  background: '#efe4ce',
                  borderRadius: 5,
                  padding: '2px 7px',
                  fontSize: 10,
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Tutup
              </button>
            </div>
            <div style={{ fontSize: 11, color: '#635343' }}>
              Medan: <strong>{TERRAIN_LABEL[selectedTile.terrain]}</strong> • Lahan:{' '}
              <strong>{selectedTile.landValue}</strong>
            </div>
            {selectedTile.road && (
              <div style={{ marginTop: 4, fontSize: 11 }}>
                Jalan: <strong>{ROAD_CATALOG[selectedTile.road].name}</strong>{' '}
                {selectedTile.isBridge ? '(Jembatan)' : ''} •{' '}
                {selectedTile.roadConnected ? 'Terhubung Provinsi' : 'Terputus'}
              </div>
            )}
            {selectedTile.hasRail && (
              <div style={{ marginTop: 4, fontSize: 11 }}>
                Rel: <strong>Jalur Kereta Api</strong>
              </div>
            )}
            {selectedTile.flooded && (
              <div style={{ marginTop: 4, fontSize: 11, fontWeight: 800, color: '#38769e' }}>
                Status: Tergenang banjir musiman (butuh Drainase)
              </div>
            )}
            {selectedTile.zone && (
              <div style={{ marginTop: 4, fontSize: 11 }}>
                Zona: <strong>{ZONE_INFO[selectedTile.zone].name}</strong>
              </div>
            )}
            {selectedTile.building && (
              <div
                style={{
                  marginTop: 6,
                  borderRadius: 8,
                  border: '1.5px solid rgba(43,34,26,0.35)',
                  background: '#f7eedc',
                  padding: 6,
                  fontSize: 11,
                }}
              >
                <div style={{ fontWeight: 800 }}>
                  {BUILDING_CATALOG[selectedTile.building.id].name} (Lv.{selectedTile.building.level})
                </div>
                <div style={{ color: '#635343' }}>
                  {selectedTile.building.residents > 0 && `Warga: ${selectedTile.building.residents} • `}
                  {selectedTile.building.jobs > 0 && `Kerja: ${selectedTile.building.jobs}`}
                </div>
                {selectedTile.building.issue !== 'none' && (
                  <div style={{ marginTop: 4, display: 'flex', alignItems: 'center', gap: 4, fontWeight: 800, color: '#c94a3f' }}>
                    <AlertTriangle size={12} />
                    <span>
                      {selectedTile.building.issue === 'no_road' && 'Belum terhubung jalan!'}
                      {selectedTile.building.issue === 'no_power' && 'Kekurangan listrik!'}
                      {selectedTile.building.issue === 'no_water' && 'Kekurangan air bersih!'}
                      {selectedTile.building.issue === 'fire' && 'Terbakar! Butuh Pos Damkar terdekat!'}
                      {selectedTile.building.issue === 'flood' && 'Tergenang banjir! Bangun Drainase!'}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
};
