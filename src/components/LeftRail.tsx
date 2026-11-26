import React from 'react';
import {
  BarChart3,
  Camera,
  Coins,
  Compass,
  DraftingCompass,
  Eye,
  MapPin,
  Newspaper,
  RotateCcw,
  RotateCw,
  ScrollText,
  Settings,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { OverlayMode, VisualStyle } from '../types/game';

interface LeftRailProps {
  unreadAdvisors: number;
  overlayMode: OverlayMode;
  visualStyle: VisualStyle;
  onChangeOverlay: (mode: OverlayMode) => void;
  onToggleVisualStyle: () => void;
  onOpenSeed: () => void;
  onOpenFinance: () => void;
  onOpenUtilities: () => void;
  onOpenPolicies: () => void;
  onOpenNewspaper: () => void;
  onOpenSettings: () => void;
  onExportPostcard: () => void;
  onRotateLeft: () => void;
  onRotateRight: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onCenterCamera: () => void;
}

const OVERLAY_OPTIONS: Array<{ id: OverlayMode; label: string }> = [
  { id: 'none', label: 'Normal' },
  { id: 'traffic', label: 'Macet' },
  { id: 'land_value', label: 'Lahan' },
  { id: 'services', label: 'Layanan' },
  { id: 'utilities', label: 'Utilitas' },
];

export const LeftRail: React.FC<LeftRailProps> = ({
  unreadAdvisors,
  overlayMode,
  visualStyle,
  onChangeOverlay,
  onToggleVisualStyle,
  onOpenSeed,
  onOpenFinance,
  onOpenUtilities,
  onOpenPolicies,
  onOpenNewspaper,
  onOpenSettings,
  onExportPostcard,
  onRotateLeft,
  onRotateRight,
  onZoomIn,
  onZoomOut,
  onCenterCamera,
}) => {
  const cycleOverlay = () => {
    const idx = OVERLAY_OPTIONS.findIndex((o) => o.id === overlayMode);
    onChangeOverlay(OVERLAY_OPTIONS[(idx + 1) % OVERLAY_OPTIONS.length].id);
  };

  const activeLabel = OVERLAY_OPTIONS.find((o) => o.id === overlayMode)?.label ?? 'Normal';

  return (
    <aside className="leftrail">
      <div className="rail-row">
        <button
          onClick={onOpenNewspaper}
          className="sketch-btn rail-circle"
          title="Warta & Saran Warga"
        >
          <Newspaper size={17} color="#5d4b3b" />
          {unreadAdvisors > 0 && (
            <span className="rail-badge">{Math.min(9, unreadAdvisors)}</span>
          )}
        </button>

        <button
          onClick={onOpenPolicies}
          className="sketch-btn rail-circle"
          title="Perda, Distrik & Pariwisata"
        >
          <ScrollText size={17} color="#7c569c" />
        </button>

        <button
          onClick={onOpenFinance}
          className="sketch-btn rail-circle"
          title="APBD & Pajak Kota"
        >
          <Coins size={17} color="#c78726" />
        </button>

        <button
          onClick={onOpenSeed}
          className="sketch-btn rail-circle"
          title="Generator Wilayah (Seed & Bioma)"
        >
          <MapPin size={17} color="#c85c3f" />
        </button>

        <button
          onClick={onOpenUtilities}
          className="sketch-btn rail-circle"
          title="Kebutuhan Pokok & Layanan Kota"
        >
          <BarChart3 size={17} color="#4a89b5" />
        </button>

        <button
          onClick={onOpenSettings}
          className="sketch-btn rail-circle"
          title="Pengaturan Grafis, Suara & PWA"
        >
          <Settings size={17} color="#635343" />
        </button>
      </div>

      {/* Info View (Heatmap) & Postcard Snapshot + Camera Controls */}
      <div className="cam-grid">
        <div className="cam-row">
          <button
            onClick={cycleOverlay}
            className={`sketch-btn cam-center-btn ${overlayMode !== 'none' ? 'active' : ''}`}
            style={{ width: 'auto', padding: '0 8px' }}
            title="Mode Peta Panas / Info View (Normal / Macet / Lahan / Layanan / Utilitas)"
          >
            <Eye size={13} /> {activeLabel}
          </button>
          <button
            onClick={onExportPostcard}
            className="sketch-btn cam-mini"
            title="Potret Kartu Pos Sketsa (.png)"
          >
            <Camera size={14} color="#c85c3f" />
          </button>
          <button
            onClick={onToggleVisualStyle}
            className={`sketch-btn cam-mini ${visualStyle === 'blueprint' ? 'active' : ''}`}
            title="Ganti Gaya Tampilan: Sketsa Warna / Cetak Biru Arsitek"
          >
            <DraftingCompass size={14} color="#2c5985" />
          </button>
        </div>

        <div className="cam-row">
          <button
            onClick={onRotateLeft}
            className="sketch-btn cam-mini"
            title="Putar Kamera Kiri (Q)"
          >
            <RotateCcw size={14} />
          </button>
          <button
            onClick={onRotateRight}
            className="sketch-btn cam-mini"
            title="Putar Kamera Kanan (E)"
          >
            <RotateCw size={14} />
          </button>
        </div>
        <div className="cam-row">
          <button onClick={onZoomIn} className="sketch-btn cam-mini" title="Perbesar">
            <ZoomIn size={14} />
          </button>
          <button onClick={onZoomOut} className="sketch-btn cam-mini" title="Perkecil">
            <ZoomOut size={14} />
          </button>
        </div>
        <button
          onClick={onCenterCamera}
          className="sketch-btn cam-center-btn"
          title="Fokus Tengah Peta"
        >
          <Compass size={13} /> Tengah
        </button>
      </div>
    </aside>
  );
};
