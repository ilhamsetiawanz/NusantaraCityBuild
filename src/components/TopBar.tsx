import React from 'react';
import {
  Clock,
  Cloud,
  CloudRain,
  Coins,
  Droplets,
  FastForward,
  Heart,
  Pause,
  Play,
  Redo2,
  Sun,
  Trash2,
  Undo2,
  Users,
  Utensils,
  Zap,
} from 'lucide-react';
import { CityState, TimeOfDayMode } from '../types/game';
import { FESTIVAL_CATALOG, formatRupiah } from '../game/catalog';

interface TopBarProps {
  state: CityState;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSetSpeed: (s: 0 | 1 | 2 | 3) => void;
  onCycleTimeMode: () => void;
  onCycleWeather: () => void;
  onOpenFinance: () => void;
  onOpenUtilities: () => void;
  onOpenSeedModal: () => void;
}

const TIME_LABEL: Record<TimeOfDayMode, string> = {
  auto: 'Otomatis',
  pagi: 'Pagi',
  siang: 'Siang',
  senja: 'Senja',
  malam: 'Malam',
};

export const TopBar: React.FC<TopBarProps> = ({
  state,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onSetSpeed,
  onCycleTimeMode,
  onCycleWeather,
  onOpenFinance,
  onOpenUtilities,
  onOpenSeedModal,
}) => {
  const { metrics, config } = state;

  const powerOk = metrics.powerProduced >= metrics.powerUsed;
  const waterOk = metrics.waterProduced >= metrics.waterUsed;
  const wasteOk = metrics.wasteCapacity >= metrics.wasteProduced || metrics.wasteProduced < 10;
  const foodOk = metrics.foodProduced >= metrics.foodNeeded || metrics.population < 15;

  const formatClock = (h: number) => {
    const hh = Math.floor(h) % 24;
    const mm = Math.round((h - Math.floor(h)) * 60);
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  };

  return (
    <header className="topbar">
      <div className="topbar-cluster">
        <button
          onClick={onOpenSeedModal}
          className="sketch-pill city-badge"
          title="Info Wilayah & Generator Seed"
        >
          <div className="city-crest">NK</div>
          <div>
            <div className="city-title">{config.cityName}</div>
            <div className="city-sub">
              {metrics.population === 0
                ? 'halaman kosong'
                : `${config.districtName} • ${config.gridSize}×${config.gridSize}`}
            </div>
          </div>
        </button>

        <div className="sketch-pill stats-strip">
          <div className="stat-item" title="Jumlah Penduduk">
            <Users size={15} color="#4a89b5" />
            <span>{metrics.population.toLocaleString('id-ID')}</span>
            <span className="desktop-only" style={{ fontSize: 10, color: '#635343', fontWeight: 700 }}>
              warga
            </span>
          </div>

          <button
            onClick={onOpenFinance}
            className="stat-item stat-btn"
            title="Kas Kota & APBD"
          >
            <Coins size={15} color="#d48b28" />
            <span>{config.sandbox ? '∞ sandbox' : formatRupiah(metrics.money)}</span>
          </button>

          <div className="stat-item" title="Kepuasan Warga">
            <Heart
              size={14}
              color={metrics.approval >= 65 ? '#c85c3f' : '#8c7a6b'}
              fill={metrics.approval >= 65 ? '#c85c3f' : 'none'}
            />
            <span>{metrics.approval}%</span>
          </div>

          {state.activeFestival !== 'none' && (
            <div
              className="stat-item"
              style={{
                background: '#fce6bf',
                border: '1.5px solid #2b221a',
                borderRadius: 999,
                padding: '1px 7px',
                fontSize: 10,
              }}
              title="Event Musiman Nusantara Aktif"
            >
              🎉 {FESTIVAL_CATALOG[state.activeFestival].name}
            </div>
          )}
        </div>
      </div>

      <div className="topbar-cluster">
        <div className="sketch-pill time-chip">
          <Clock size={14} color="#635343" />
          <span>{formatClock(state.hour)}</span>
          <button
            onClick={onCycleTimeMode}
            className="time-toggle"
            title={`Hari ${state.day} • Ganti Suasana Waktu`}
          >
            <Sun size={12} />
            <span className="desktop-only">{TIME_LABEL[state.timeMode]}</span>
          </button>
          <button
            onClick={onCycleWeather}
            className="time-toggle"
            title="Ganti Cuaca (Cerah / Mendung / Hujan)"
          >
            {state.weather === 'hujan' ? (
              <CloudRain size={12} color="#3b7699" />
            ) : state.weather === 'mendung' ? (
              <Cloud size={12} color="#6b685f" />
            ) : (
              <Sun size={12} color="#d98a2b" />
            )}
          </button>
        </div>

        <div className="sketch-pill speed-box">
          <button
            onClick={() => onSetSpeed(0)}
            className={`speed-btn ${state.speed === 0 ? 'is-paused' : ''}`}
            title="Jeda"
          >
            <Pause size={13} />
          </button>
          <button
            onClick={() => onSetSpeed(1)}
            className={`speed-btn ${state.speed === 1 ? 'is-running' : ''}`}
            title="Kecepatan 1x"
          >
            <Play size={13} />
          </button>
          <button
            onClick={() => onSetSpeed(2)}
            className={`speed-btn ${state.speed === 2 ? 'is-running' : ''}`}
            title="Kecepatan 2x"
          >
            2x
          </button>
          <button
            onClick={() => onSetSpeed(3)}
            className={`speed-btn ${state.speed === 3 ? 'is-running' : ''}`}
            title="Kecepatan 3x"
          >
            <FastForward size={13} />
          </button>
          <span className="desktop-only" style={{ width: 1, height: 16, background: 'rgba(43,34,26,0.2)', margin: '0 2px' }} />
          <button
            onClick={onUndo}
            disabled={!canUndo}
            className="speed-btn"
            title="Urungkan (Undo)"
            style={{ opacity: canUndo ? 1 : 0.35 }}
          >
            <Undo2 size={13} />
          </button>
          <button
            onClick={onRedo}
            disabled={!canRedo}
            className="speed-btn"
            title="Ulangi (Redo)"
            style={{ opacity: canRedo ? 1 : 0.35 }}
          >
            <Redo2 size={13} />
          </button>
        </div>
      </div>

      <div className="topbar-cluster desktop-only">
        <button
          onClick={onOpenUtilities}
          className="sketch-pill util-strip"
          title="Lihat Status Utilitas & Kebutuhan Pokok"
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: powerOk ? '#4c8a46' : '#c94a3f' }}>
            <Zap size={14} /> {metrics.powerUsed}/{metrics.powerProduced}
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: waterOk ? '#4a89b5' : '#c94a3f' }}>
            <Droplets size={14} /> {metrics.waterUsed}/{metrics.waterProduced}
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: wasteOk ? '#635343' : '#c94a3f' }}>
            <Trash2 size={14} /> {metrics.wasteProduced}/{metrics.wasteCapacity}
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: foodOk ? '#689643' : '#c94a3f' }}>
            <Utensils size={14} /> {metrics.foodProduced}/{metrics.foodNeeded}
          </span>
        </button>

        <div
          className="sketch-pill demand-box"
          title="Permintaan Zona: H=Hunian, S=Toko, I=Industri, O=Kantor"
        >
          {[
            { code: 'H', val: metrics.demand.hunian, color: '#73b469' },
            { code: 'S', val: metrics.demand.toko, color: '#5fa4d0' },
            { code: 'I', val: metrics.demand.industri, color: '#df9d46' },
            { code: 'O', val: metrics.demand.kantor, color: '#a17ad1' },
          ].map((bar) => {
            const pct = Math.max(14, Math.round(((bar.val + 1) / 2) * 100));
            return (
              <div key={bar.code} className="demand-col">
                <div className="demand-track">
                  <div
                    className="demand-fill"
                    style={{ height: `${pct}%`, backgroundColor: bar.color }}
                  />
                </div>
                <span className="demand-code">{bar.code}</span>
              </div>
            );
          })}
        </div>
      </div>
    </header>
  );
};
