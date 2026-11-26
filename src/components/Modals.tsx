import React, { useState } from 'react';
import { Dices, Download, RefreshCw, Volume2, VolumeX, X } from 'lucide-react';
import {
  BiomeId,
  CityPolicies,
  CityState,
  FestivalType,
  MapSizeOption,
  QualityPreset,
  TaxRates,
} from '../types/game';
import { BIOME_CATALOG, FESTIVAL_CATALOG, formatRupiah } from '../game/catalog';

interface ModalWrapProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

const ModalWrap: React.FC<ModalWrapProps> = ({ title, onClose, children }) => (
  <div className="modal-backdrop">
    <div className="sketch-card modal-box">
      <div className="modal-header">
        <h2 style={{ margin: 0, fontSize: 15, fontWeight: 900 }}>{title}</h2>
        <button
          onClick={onClose}
          className="sketch-btn"
          style={{ width: 32, height: 32, padding: 0, borderRadius: 8 }}
          aria-label="Tutup"
        >
          <X size={16} />
        </button>
      </div>
      <div className="modal-body">{children}</div>
    </div>
  </div>
);

/* === 1. SEED & BIOME WORLD GENERATOR MODAL === */
interface SeedModalProps {
  currentState: CityState;
  onClose: () => void;
  onGenerate: (params: {
    seed: string;
    biome: BiomeId;
    sizeOption: MapSizeOption;
    cityName: string;
    sandbox: boolean;
  }) => void;
}

const SAMPLE_SEEDS = ['NUSANTARA-45', 'MAJAPAHIT-77', 'PARAHYANGAN', 'RAJA-AMPAT', 'BORNEO-DELTA'];

export const SeedGeneratorModal: React.FC<SeedModalProps> = ({
  currentState,
  onClose,
  onGenerate,
}) => {
  const [seed, setSeed] = useState(currentState.config.seed);
  const [biome, setBiome] = useState<BiomeId>(currentState.config.biome);
  const [sizeOption, setSizeOption] = useState<MapSizeOption>(currentState.config.sizeOption);
  const [cityName, setCityName] = useState(currentState.config.cityName);
  const [sandbox, setSandbox] = useState(currentState.config.sandbox);

  const randomize = () => {
    const pick = SAMPLE_SEEDS[Math.floor(Math.random() * SAMPLE_SEEDS.length)];
    const num = Math.floor(10 + Math.random() * 89);
    setSeed(`${pick}-${num}`);
    setCityName('');
  };

  return (
    <ModalWrap title="Generator Wilayah Nusantara (Seed & Bioma)" onClose={onClose}>
      <div>
        <label style={{ display: 'block', marginBottom: 5, fontSize: 12, fontWeight: 800 }}>
          Seed Wilayah (Penentu Bentuk, Luas & Bioma)
        </label>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            type="text"
            value={seed}
            onChange={(e) => setSeed(e.target.value)}
            placeholder="Contoh: NUSANTARA-45"
            className="sketch-input"
          />
          <button
            onClick={randomize}
            className="sketch-btn"
            style={{ padding: '0 12px', fontSize: 12, fontWeight: 800, flexShrink: 0 }}
          >
            <Dices size={15} /> Acak
          </button>
        </div>
      </div>

      <div>
        <label style={{ display: 'block', marginBottom: 5, fontSize: 12, fontWeight: 800 }}>
          Nama Kota (Opsional)
        </label>
        <input
          type="text"
          value={cityName}
          onChange={(e) => setCityName(e.target.value)}
          placeholder="Kosongkan untuk nama otomatis dari seed"
          className="sketch-input"
        />
      </div>

      <div>
        <label style={{ display: 'block', marginBottom: 5, fontSize: 12, fontWeight: 800 }}>
          Bioma Nusantara
        </label>
        <div className="grid-2">
          <button
            onClick={() => setBiome('auto')}
            className={`sketch-btn ${biome === 'auto' ? 'active' : ''}`}
            style={{ flexDirection: 'column', alignItems: 'flex-start', padding: 8, textAlign: 'left' }}
          >
            <span style={{ fontSize: 12, fontWeight: 800 }}>Otomatis dari Seed</span>
            <span style={{ fontSize: 10, color: '#635343' }}>Bioma dipilih deterministik oleh seed.</span>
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

      <div>
        <label style={{ display: 'block', marginBottom: 5, fontSize: 12, fontWeight: 800 }}>
          Luas Wilayah
        </label>
        <div className="grid-4">
          {[
            { id: 'auto', label: 'Dari Seed' },
            { id: 'kecil', label: '28×28' },
            { id: 'sedang', label: '40×40' },
            { id: 'luas', label: '52×52' },
          ].map((opt) => (
            <button
              key={opt.id}
              onClick={() => setSizeOption(opt.id as MapSizeOption)}
              className={`sketch-btn ${sizeOption === opt.id ? 'active' : ''}`}
              style={{ padding: '8px 6px', fontSize: 12, fontWeight: 800 }}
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
          padding: '8px 10px',
          fontSize: 12,
          fontWeight: 700,
          cursor: 'pointer',
        }}
      >
        <input
          type="checkbox"
          checked={sandbox}
          onChange={(e) => setSandbox(e.target.checked)}
          style={{ width: 16, height: 16, accentColor: '#c85c3f' }}
        />
        <span>Mode Sandbox (Dana tidak terbatas untuk berkreasi bebas)</span>
      </label>

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        <button onClick={onClose} className="sketch-btn" style={{ padding: '8px 14px', fontSize: 12, fontWeight: 700 }}>
          Batal
        </button>
        <button
          onClick={() => onGenerate({ seed, biome, sizeOption, cityName, sandbox })}
          className="sketch-btn green"
          style={{ padding: '8px 16px', fontSize: 12, fontWeight: 900 }}
        >
          <RefreshCw size={14} /> Buat Wilayah Baru
        </button>
      </div>
    </ModalWrap>
  );
};

/* === 2. FINANCE & TAXES MODAL === */
interface FinanceModalProps {
  state: CityState;
  onClose: () => void;
  onChangeTax: (zone: keyof TaxRates, val: number) => void;
  onTakeLoan: (amount: number) => void;
  onRepayLoan: (amount: number) => void;
}

export const FinanceModal: React.FC<FinanceModalProps> = ({
  state,
  onClose,
  onChangeTax,
  onTakeLoan,
  onRepayLoan,
}) => {
  const { metrics, taxes } = state;
  return (
    <ModalWrap title="Keuangan & APBD Kota" onClose={onClose}>
      <div className="grid-3" style={{ textAlign: 'center' }}>
        <div style={{ borderRadius: 12, border: '2px solid #2b221a', background: '#eef5e6', padding: 10 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: '#635343' }}>Pajak + Wisata</div>
          <div style={{ fontSize: 13, fontWeight: 900, color: '#44753d' }}>
            +{formatRupiah(metrics.taxIncome + metrics.tourismIncome)}
          </div>
          <div style={{ fontSize: 9, color: '#635343' }}>Wisata: +{formatRupiah(metrics.tourismIncome)}</div>
        </div>
        <div style={{ borderRadius: 12, border: '2px solid #2b221a', background: '#f9eae7', padding: 10 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: '#635343' }}>Perawatan & Perda</div>
          <div style={{ fontSize: 13, fontWeight: 900, color: '#b5453a' }}>-{formatRupiah(metrics.upkeepCost)}</div>
          <div style={{ fontSize: 9, color: '#635343' }}>Perda: {formatRupiah(metrics.policyCost)}</div>
        </div>
        <div style={{ borderRadius: 12, border: '2px solid #2b221a', background: '#faf2e1', padding: 10 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: '#635343' }}>Saldo / Siklus</div>
          <div style={{ fontSize: 13, fontWeight: 900, color: metrics.netIncomePerTick >= 0 ? '#44753d' : '#b5453a' }}>
            {metrics.netIncomePerTick >= 0 ? '+' : ''}
            {formatRupiah(metrics.netIncomePerTick)}
          </div>
        </div>
      </div>

      <div style={{ borderRadius: 12, border: '2px solid rgba(43,34,26,0.45)', background: '#fbf5e8', padding: 12, display: 'flex', flexDirection: 'column', gap: 9 }}>
        <div style={{ fontSize: 12, fontWeight: 900 }}>Tarif Pajak Daerah (5% – 18%)</div>
        {(
          [
            { key: 'hunian', label: 'Pajak Hunian (H)' },
            { key: 'toko', label: 'Pajak Toko & Ruko (S)' },
            { key: 'industri', label: 'Pajak Industri & UKM (I)' },
            { key: 'kantor', label: 'Pajak Perkantoran (O)' },
          ] as const
        ).map((item) => (
          <div key={item.key} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12 }}>
            <span style={{ width: 155, fontWeight: 700 }}>{item.label}</span>
            <input
              type="range"
              min={5}
              max={18}
              value={taxes[item.key]}
              onChange={(e) => onChangeTax(item.key, Number(e.target.value))}
              style={{ flex: 1, accentColor: '#c85c3f' }}
            />
            <span style={{ width: 38, textAlign: 'right', fontWeight: 900 }}>{taxes[item.key]}%</span>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderRadius: 12, border: '2px solid rgba(43,34,26,0.45)', background: '#f6ecd7', padding: 12, fontSize: 12 }}>
        <div>
          <div style={{ fontWeight: 800 }}>Pinjaman Bank Daerah</div>
          <div style={{ fontSize: 11, color: '#635343' }}>
            Utang Saat Ini: <strong>{formatRupiah(metrics.loanAmount)}</strong> (Maks Rp 45 Jt)
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            onClick={() => onTakeLoan(10000)}
            className="sketch-btn gold"
            style={{ padding: '6px 11px', fontSize: 12, fontWeight: 800 }}
          >
            Pinjam Rp 10 Jt
          </button>
          <button
            onClick={() => onRepayLoan(10000)}
            disabled={metrics.loanAmount <= 0 || metrics.money < 1000}
            className="sketch-btn"
            style={{ padding: '6px 11px', fontSize: 12, fontWeight: 800 }}
          >
            Cicil Rp 10 Jt
          </button>
        </div>
      </div>
    </ModalWrap>
  );
};

/* === 3. UTILITIES & BASIC NEEDS MODAL === */
export const UtilitiesModal: React.FC<{ state: CityState; onClose: () => void }> = ({
  state,
  onClose,
}) => {
  const { metrics } = state;
  const rows = [
    {
      label: 'Listrik Kota (MW)',
      val: `${metrics.powerUsed} / ${metrics.powerProduced}`,
      pct: Math.min(100, Math.round((metrics.powerProduced / Math.max(1, metrics.powerUsed)) * 100)),
      ok: metrics.powerProduced >= metrics.powerUsed,
    },
    {
      label: 'Air Bersih PDAM (m³)',
      val: `${metrics.waterUsed} / ${metrics.waterProduced}`,
      pct: Math.min(100, Math.round((metrics.waterProduced / Math.max(1, metrics.waterUsed)) * 100)),
      ok: metrics.waterProduced >= metrics.waterUsed,
    },
    {
      label: 'Pengolahan Sampah / TPS',
      val: `${metrics.wasteProduced} / ${metrics.wasteCapacity}`,
      pct: Math.min(100, Math.round((metrics.wasteCapacity / Math.max(1, metrics.wasteProduced)) * 100)),
      ok: metrics.wasteCapacity >= metrics.wasteProduced || metrics.wasteProduced < 10,
    },
    {
      label: 'Kebutuhan Pokok Pangan',
      val: `${metrics.foodProduced} / ${metrics.foodNeeded}`,
      pct: Math.min(100, Math.round((metrics.foodProduced / Math.max(1, metrics.foodNeeded)) * 100)),
      ok: metrics.foodProduced >= metrics.foodNeeded || metrics.population < 15,
    },
  ];

  const scores = [
    { label: 'Kesehatan (Puskesmas)', val: metrics.healthScore },
    { label: 'Pendidikan (Sekolah)', val: metrics.educationScore },
    { label: 'Keamanan (Damkar)', val: metrics.safetyScore },
    { label: 'Kelancaran Lalu Lintas', val: metrics.trafficFlow },
  ];

  return (
    <ModalWrap title="Utilitas, Kebutuhan Pokok & Layanan" onClose={onClose}>
      {rows.map((r) => (
        <div key={r.label}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 800, marginBottom: 4 }}>
            <span>{r.label}</span>
            <span style={{ color: r.ok ? '#44753d' : '#c94a3f' }}>{r.val}</span>
          </div>
          <div style={{ height: 12, width: '100%', overflow: 'hidden', borderRadius: 999, border: '2px solid #2b221a', background: '#ece2ce' }}>
            <div
              style={{
                height: '100%',
                width: `${r.pct}%`,
                backgroundColor: r.ok ? '#69a65d' : '#c94a3f',
                transition: 'width 0.25s ease',
              }}
            />
          </div>
        </div>
      ))}

      <div className="grid-2">
        {scores.map((s) => (
          <div key={s.label} style={{ borderRadius: 12, border: '2px solid rgba(43,34,26,0.55)', background: '#f6ecd7', padding: 10 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#635343' }}>{s.label}</div>
            <div style={{ fontSize: 16, fontWeight: 900 }}>{s.val}%</div>
          </div>
        ))}
      </div>
    </ModalWrap>
  );
};

/* === 4. NEWSPAPER / ADVISOR MODAL === */
export const NewspaperModal: React.FC<{ state: CityState; onClose: () => void }> = ({
  state,
  onClose,
}) => (
  <ModalWrap title={`Warta Harian ${state.config.cityName}`} onClose={onClose}>
    {state.advisors.map((adv) => (
      <div
        key={adv.id}
        style={{
          borderRadius: 12,
          border: '2px solid rgba(43,34,26,0.45)',
          background: '#fbf5e8',
          padding: 10,
          fontSize: 12,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, marginBottom: 3 }}>
          <span>{adv.sender}</span>
          <span style={{ fontSize: 10, color: '#635343' }}>Hari ke-{adv.day}</span>
        </div>
        <p style={{ margin: 0, color: '#3c3025' }}>{adv.text}</p>
      </div>
    ))}
  </ModalWrap>
);

/* === 5. POLICIES, DISTRICT & TOURISM MODAL === */
interface PoliciesModalProps {
  state: CityState;
  onChangeDistrict: (name: string) => void;
  onTogglePolicy: (key: keyof CityPolicies) => void;
  onStartFestival: (kind: Exclude<FestivalType, 'none'>) => void;
  onClose: () => void;
}

export const PoliciesModal: React.FC<PoliciesModalProps> = ({
  state,
  onChangeDistrict,
  onTogglePolicy,
  onStartFestival,
  onClose,
}) => {
  const items: Array<{ key: keyof CityPolicies; title: string; desc: string; cost: string }> = [
    {
      key: 'carFreeDay',
      title: 'Car Free Day Nusantara',
      desc: 'Kepuasan warga +8% dan kelancaran lalu lintas meningkat +15%.',
      cost: 'Rp 80 rb / siklus',
    },
    {
      key: 'bebasPlastik',
      title: 'Perda Bebas Kantong Plastik',
      desc: 'Mengurangi volume sampah kota -25% (sedikit penyesuaian pajak toko).',
      cost: 'Rp 70 rb / siklus',
    },
    {
      key: 'subsidiUmkm',
      title: 'Subsidi UMKM & Sentra Batik',
      desc: 'Mendongkrak permintaan Toko & Industri +18% agar cepat berkembang.',
      cost: 'Rp 110 rb / siklus',
    },
    {
      key: 'wisataBudaya',
      title: 'Promosi Wisata Budaya',
      desc: 'Meningkatkan wisatawan dan pendapatan Candi, Taman & Pelabuhan +45%.',
      cost: 'Rp 95 rb / siklus',
    },
  ];

  return (
    <ModalWrap title="Kecamatan, Perda Lokal & Pariwisata" onClose={onClose}>
      <div>
        <label style={{ display: 'block', marginBottom: 5, fontSize: 12, fontWeight: 800 }}>
          Nama Distrik / Kecamatan Aktif
        </label>
        <input
          type="text"
          value={state.config.districtName}
          onChange={(e) => onChangeDistrict(e.target.value)}
          className="sketch-input"
          placeholder="Contoh: Kecamatan Merdeka"
        />
      </div>

      <div className="grid-2" style={{ textAlign: 'center' }}>
        <div style={{ borderRadius: 12, border: '2px solid #2b221a', background: '#faf2e1', padding: 9 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: '#635343' }}>Wisatawan Aktif</div>
          <div style={{ fontSize: 15, fontWeight: 900 }}>{state.metrics.tourists} orang</div>
        </div>
        <div style={{ borderRadius: 12, border: '2px solid #2b221a', background: '#eef5e6', padding: 9 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: '#635343' }}>Pemasukan Wisata</div>
          <div style={{ fontSize: 15, fontWeight: 900, color: '#44753d' }}>
            +{formatRupiah(state.metrics.tourismIncome)}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {items.map((p) => {
          const active = state.policies[p.key];
          return (
            <button
              key={p.key}
              onClick={() => onTogglePolicy(p.key)}
              className={`sketch-btn ${active ? 'active' : ''}`}
              style={{
                width: '100%',
                padding: 10,
                justifyContent: 'space-between',
                textAlign: 'left',
              }}
            >
              <div>
                <div style={{ fontSize: 12, fontWeight: 900 }}>{p.title}</div>
                <div style={{ fontSize: 10.5, color: '#635343' }}>{p.desc}</div>
              </div>
              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                <div style={{ fontSize: 10, fontWeight: 900, color: active ? '#44753d' : '#635343' }}>
                  {active ? 'AKTIF' : 'NONAKTIF'}
                </div>
                <div style={{ fontSize: 9.5, color: '#635343' }}>{p.cost}</div>
              </div>
            </button>
          );
        })}
      </div>

      <div style={{ borderTop: '1.5px dashed rgba(43,34,26,0.3)', paddingTop: 10 }}>
        <div style={{ fontSize: 12, fontWeight: 900, marginBottom: 6 }}>
          Event Musiman Nusantara {state.activeFestival !== 'none' ? `• Sedang Berlangsung (${state.festivalTicksLeft} siklus)` : ''}
        </div>
        <div className="grid-3">
          {(['pasar_malam', 'festival_17an', 'layang_layang'] as const).map((fKey) => {
            const fDef = FESTIVAL_CATALOG[fKey];
            const isCurrent = state.activeFestival === fKey;
            return (
              <button
                key={fKey}
                onClick={() => onStartFestival(fKey)}
                disabled={state.activeFestival !== 'none'}
                className={`sketch-btn ${isCurrent ? 'active' : ''}`}
                style={{ flexDirection: 'column', alignItems: 'flex-start', padding: 8, textAlign: 'left' }}
              >
                <span style={{ fontSize: 11, fontWeight: 900 }}>{fDef.name}</span>
                <span style={{ fontSize: 9.5, color: '#635343' }}>
                  {state.config.sandbox ? 'Gratis' : formatRupiah(fDef.cost)}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </ModalWrap>
  );
};

/* === 6. SETTINGS & PWA MODAL === */
interface SettingsModalProps {
  quality: QualityPreset;
  muted: boolean;
  ambienceOn: boolean;
  canInstallPWA: boolean;
  onChangeQuality: (q: QualityPreset) => void;
  onToggleMute: () => void;
  onToggleAmbience: () => void;
  onInstallPWA: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  quality,
  muted,
  ambienceOn,
  canInstallPWA,
  onChangeQuality,
  onToggleMute,
  onToggleAmbience,
  onInstallPWA,
  onClose,
}) => (
  <ModalWrap title="Pengaturan Performa & Aplikasi PWA" onClose={onClose}>
    <div>
      <div style={{ marginBottom: 6, fontSize: 12, fontWeight: 800 }}>Kualitas Grafis (Anti-Lag HP & PC)</div>
      <div className="grid-3">
        {[
          { id: 'hemat', label: 'Hemat (HP)' },
          { id: 'standar', label: 'Standar' },
          { id: 'tinggi', label: 'Tinggi' },
        ].map((q) => (
          <button
            key={q.id}
            onClick={() => onChangeQuality(q.id as QualityPreset)}
            className={`sketch-btn ${quality === q.id ? 'active' : ''}`}
            style={{ padding: '8px 6px', fontSize: 12, fontWeight: 800 }}
          >
            {q.label}
          </button>
        ))}
      </div>
    </div>

    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderRadius: 12, border: '2px solid rgba(43,34,26,0.45)', background: '#f6ecd7', padding: 12 }}>
      <span style={{ fontSize: 12, fontWeight: 800 }}>Efek Suara Sketsa</span>
      <button
        onClick={onToggleMute}
        className="sketch-btn"
        style={{ padding: '6px 12px', fontSize: 12, fontWeight: 800 }}
      >
        {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
        {muted ? 'Mati' : 'Aktif'}
      </button>
    </div>

    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderRadius: 12, border: '2px solid rgba(43,34,26,0.45)', background: '#f6ecd7', padding: 12 }}>
      <span style={{ fontSize: 12, fontWeight: 800 }}>Suara Ambience Alam & Hujan</span>
      <button
        onClick={onToggleAmbience}
        className={`sketch-btn ${ambienceOn ? 'active' : ''}`}
        style={{ padding: '6px 12px', fontSize: 12, fontWeight: 800 }}
      >
        {ambienceOn ? 'Aktif' : 'Mati'}
      </button>
    </div>

    {canInstallPWA && (
      <button
        onClick={onInstallPWA}
        className="sketch-btn green"
        style={{ width: '100%', padding: '10px 14px', fontSize: 12, fontWeight: 900 }}
      >
        <Download size={16} /> Pasang Aplikasi NusaSketsa (PWA Offline)
      </button>
    )}

    <div style={{ borderRadius: 10, border: '1.5px solid rgba(43,34,26,0.35)', background: '#fbf5e8', padding: 10, fontSize: 11, color: '#635343' }}>
      <strong>Kontrol Cepat:</strong> Seret klik-kanan / WASD untuk geser kamera, Scroll / cubit 2
      jari untuk zoom, Q/E untuk putar 90°. Kota tersimpan otomatis di perangkat Anda.
    </div>
  </ModalWrap>
);
