import React, { useState } from 'react';
import { Dices, Play, Sparkles } from 'lucide-react';
import { BiomeId, CityState, MapSizeOption } from '../types/game';
import { BIOME_CATALOG, formatRupiah } from '../game/catalog';

interface HomeMenuProps {
  savedCity: CityState | null;
  onContinue: () => void;
  onStartNew: (params: {
    seed: string;
    biome: BiomeId;
    sizeOption: MapSizeOption;
    cityName: string;
    sandbox: boolean;
  }) => void;
}

const CITY_PRESETS = [
  'Kota Nusantara',
  'Bandar Sriwijaya',
  'Praja Jogjakarta',
  'Kota Parahyangan',
  'Tanjung Mahakam',
  'Kertanegara',
];

const SEED_PRESETS = [
  'NUSANTARA-45',
  'MAJAPAHIT-77',
  'PARAHYANGAN-12',
  'RAJA-AMPAT-99',
  'BORNEO-DELTA-08',
];

export const HomeMenu: React.FC<HomeMenuProps> = ({
  savedCity,
  onContinue,
  onStartNew,
}) => {
  const [cityName, setCityName] = useState('Kota Nusantara');
  const [seed, setSeed] = useState('NUSANTARA-45');
  const [biome, setBiome] = useState<BiomeId>('jawa_subur');
  const [sizeOption, setSizeOption] = useState<MapSizeOption>('sedang');
  const [sandbox, setSandbox] = useState(false);

  const randomizeAll = () => {
    const cPick = CITY_PRESETS[Math.floor(Math.random() * CITY_PRESETS.length)];
    const sPick = SEED_PRESETS[Math.floor(Math.random() * SEED_PRESETS.length)];
    const n = Math.floor(10 + Math.random() * 89);
    setCityName(cPick);
    setSeed(`${sPick}-${n}`);
  };

  return (
    <div className="home-overlay">
      <div className="sketch-card home-card">
        {/* Header Sketchbook Banner */}
        <div className="home-hero">
          <div className="home-hero-badge">
            <img
              src="/favicon.svg"
              alt="NusaSketsa"
              style={{ width: 52, height: 52, borderRadius: 12, border: '2px solid #2b221a' }}
            />
            <div>
              <h1 className="home-title">NusaSketsa</h1>
              <p className="home-subtitle">
                City-Building Klasik Isometrik 3D • Sketsa Pensil Nusantara
              </p>
            </div>
          </div>
          {savedCity && (
            <button
              onClick={onContinue}
              className="sketch-btn green"
              style={{ padding: '9px 14px', fontSize: 12, fontWeight: 900 }}
            >
              <Play size={15} />
              Lanjutkan: {savedCity.config.cityName} (Hr {savedCity.day} •{' '}
              {savedCity.metrics.population} Warga)
            </button>
          )}
        </div>

        {/* Setup Form */}
        <div className="home-body">
          <div className="grid-2">
            <div>
              <label className="home-label">Nama Kota Anda</label>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  type="text"
                  value={cityName}
                  onChange={(e) => setCityName(e.target.value)}
                  placeholder="Masukkan nama kota..."
                  className="sketch-input"
                />
                <button
                  onClick={randomizeAll}
                  className="sketch-btn"
                  style={{ padding: '0 10px', flexShrink: 0 }}
                  title="Acak Nama & Seed"
                >
                  <Dices size={16} />
                </button>
              </div>
              <div className="home-chips">
                {CITY_PRESETS.slice(0, 3).map((preset) => (
                  <button
                    key={preset}
                    onClick={() => setCityName(preset)}
                    className={`chip-btn ${cityName === preset ? 'active' : ''}`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="home-label">Seed Wilayah (Prosedural)</label>
              <input
                type="text"
                value={seed}
                onChange={(e) => setSeed(e.target.value)}
                placeholder="Contoh: NUSANTARA-45"
                className="sketch-input"
              />
              <div style={{ marginTop: 5, fontSize: 10, fontWeight: 700, color: '#635343' }}>
                Seed menentukan kontur sungai, bukit, hutan, dan luas otomatis.
              </div>
            </div>
          </div>

          <div>
            <label className="home-label">Pilih Bioma Nusantara</label>
            <div className="grid-2">
              <button
                onClick={() => setBiome('auto')}
                className={`sketch-btn ${biome === 'auto' ? 'active' : ''}`}
                style={{ flexDirection: 'column', alignItems: 'flex-start', padding: 8, textAlign: 'left' }}
              >
                <span style={{ fontSize: 12, fontWeight: 800 }}>Otomatis dari Seed</span>
                <span style={{ fontSize: 10, color: '#635343' }}>Ditentukan langsung oleh seed.</span>
              </button>
              {(Object.keys(BIOME_CATALOG) as Array<keyof typeof BIOME_CATALOG>).map((bKey) => (
                <button
                  key={bKey}
                  onClick={() => setBiome(bKey)}
                  className={`sketch-btn ${biome === bKey ? 'active' : ''}`}
                  style={{ flexDirection: 'column', alignItems: 'flex-start', padding: 8, textAlign: 'left' }}
                >
                  <span style={{ fontSize: 12, fontWeight: 800 }}>{BIOME_CATALOG[bKey].name}</span>
                  <span style={{ fontSize: 10, color: '#635343' }}>{BIOME_CATALOG[bKey].subtitle}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid-2" style={{ alignItems: 'end' }}>
            <div>
              <label className="home-label">Luas Daerah</label>
              <div className="grid-4">
                {[
                  { id: 'auto', label: 'Seed' },
                  { id: 'kecil', label: '28×28' },
                  { id: 'sedang', label: '40×40' },
                  { id: 'luas', label: '52×52' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => setSizeOption(opt.id as MapSizeOption)}
                    className={`sketch-btn ${sizeOption === opt.id ? 'active' : ''}`}
                    style={{ padding: '7px 4px', fontSize: 11, fontWeight: 800 }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                borderRadius: 10,
                border: '1.5px solid rgba(43,34,26,0.45)',
                background: '#f6ecd7',
                padding: '7px 10px',
                fontSize: 11,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={sandbox}
                onChange={(e) => setSandbox(e.target.checked)}
                style={{ width: 15, height: 15, accentColor: '#c85c3f' }}
              />
              <span>Mode Sandbox (Dana ∞ / Klasik: {formatRupiah(30000)})</span>
            </label>
          </div>

          <button
            onClick={() =>
              onStartNew({
                seed: seed.trim() || 'NUSANTARA-45',
                biome,
                sizeOption,
                cityName: cityName.trim() || 'Kota Nusantara',
                sandbox,
              })
            }
            className="sketch-btn"
            style={{
              width: '100%',
              background: '#d46a49',
              color: '#fff',
              padding: '11px 16px',
              fontSize: 14,
              fontWeight: 900,
            }}
          >
            <Sparkles size={17} /> Mulai Bangun Kota &amp; Dirikan Balai Kota
          </button>
        </div>
      </div>
    </div>
  );
};
