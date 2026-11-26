import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActiveTool,
  BiomeId,
  CityPolicies,
  CityState,
  FestivalType,
  MapSizeOption,
  OverlayMode,
  QualityPreset,
  TaxRates,
  TileData,
  TimeOfDayMode,
  VisualStyle,
  WeatherType,
} from './types/game';
import { generateWorld, resolveWorldParams } from './game/worldGen';
import {
  applyToolOnTiles,
  cloneCityState,
  recomputeCityStats,
  recomputeConnectivity,
  repayLoan,
  startFestival,
  stepSimulation,
  takeLoan,
} from './game/simulation';
import { CitySceneManager } from './game/three/CitySceneManager';
import { soundFX } from './game/audio';
import { HomeMenu } from './components/HomeMenu';
import { TopBar } from './components/TopBar';
import { LeftRail } from './components/LeftRail';
import { MissionCard } from './components/MissionCard';
import { BottomDock } from './components/BottomDock';
import {
  FinanceModal,
  NewspaperModal,
  PoliciesModal,
  SeedGeneratorModal,
  SettingsModal,
  UtilitiesModal,
} from './components/Modals';

const SAVE_KEY = 'nusasketsa_city_save_v1';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function hydrateCity(parsed: CityState): CityState {
  if (!parsed.policies) {
    parsed.policies = {
      carFreeDay: false,
      bebasPlastik: false,
      subsidiUmkm: false,
      wisataBudaya: false,
    };
  }
  if (!parsed.weather) parsed.weather = 'cerah';
  if (typeof parsed.weatherAuto !== 'boolean') parsed.weatherAuto = true;
  if (!parsed.activeFestival) parsed.activeFestival = 'none';
  if (typeof parsed.festivalTicksLeft !== 'number') parsed.festivalTicksLeft = 0;
  if (!parsed.config.districtName) parsed.config.districtName = 'Kecamatan Merdeka';
  for (const t of parsed.grid) {
    if (typeof t.hasRail !== 'boolean') t.hasRail = false;
    if (typeof t.flooded !== 'boolean') t.flooded = false;
    if (typeof t.floodProtected !== 'boolean') t.floodProtected = false;
    if (typeof t.serviceScore !== 'number') t.serviceScore = 50;
  }
  recomputeConnectivity(parsed);
  recomputeCityStats(parsed, false);
  return parsed;
}

function loadSavedCity(): CityState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as CityState;
      if (parsed && parsed.config && Array.isArray(parsed.grid) && parsed.grid.length > 0) {
        return hydrateCity(parsed);
      }
    }
  } catch {
    // ignore corrupt save
  }
  return null;
}

function createDefaultCity(): CityState {
  const cfg = resolveWorldParams('NUSANTARA-45', 'jawa_subur', 'sedang', 'Kota Nusantara');
  const world = generateWorld(cfg);
  recomputeConnectivity(world);
  recomputeCityStats(world, false);
  return world;
}

export function App() {
  const [savedCity, setSavedCity] = useState<CityState | null>(() => loadSavedCity());
  const [showHome, setShowHome] = useState(true);
  const [city, setCity] = useState<CityState>(() => savedCity ?? createDefaultCity());
  const cityRef = useRef<CityState>(city);
  cityRef.current = city;

  const [undoStack, setUndoStack] = useState<CityState[]>([]);
  const [redoStack, setRedoStack] = useState<CityState[]>([]);

  const [activeTool, setActiveTool] = useState<ActiveTool>({ kind: 'inspect' });
  const activeToolRef = useRef<ActiveTool>(activeTool);
  activeToolRef.current = activeTool;

  const [overlayMode, setOverlayMode] = useState<OverlayMode>('none');
  const [visualStyle, setVisualStyle] = useState<VisualStyle>('watercolor');
  const [selectedTile, setSelectedTile] = useState<TileData | null>(null);
  const [modal, setModal] = useState<
    'seed' | 'finance' | 'utilities' | 'policies' | 'news' | 'settings' | null
  >(null);
  const [toast, setToast] = useState<string | null>(null);

  const isMobileDefault =
    typeof window !== 'undefined' &&
    (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.innerWidth < 768);
  const [quality, setQuality] = useState<QualityPreset>(isMobileDefault ? 'hemat' : 'standar');
  const [muted, setMuted] = useState(false);
  const [ambienceOn, setAmbienceOn] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<CitySceneManager | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    const manager = new CitySceneManager(host, {
      onApplyTiles: (tiles) => {
        const current = cityRef.current;
        const tool = activeToolRef.current;
        const snapshot = cloneCityState(current);
        const res = applyToolOnTiles(current, tool, tiles);
        if (res.changed) {
          setUndoStack((prev) => [...prev.slice(-14), snapshot]);
          setRedoStack([]);
          if (tool.kind === 'bulldoze') soundFX.playBulldoze();
          else if (tool.kind === 'road' || tool.kind === 'rail') soundFX.playRoadStroke();
          else soundFX.playPencilPlace();
          setCity({ ...current });
        } else if (res.message) {
          showToast(res.message);
        }
      },
      onSelectTile: (tile) => {
        setSelectedTile(tile ? { ...tile } : null);
      },
    });

    sceneRef.current = manager;
    manager.syncState(cityRef.current);

    return () => {
      manager.dispose();
      sceneRef.current = null;
    };
  }, [showToast]);

  useEffect(() => {
    sceneRef.current?.syncState(city);
    soundFX.updateAmbience(ambienceOn && !showHome, city.weather);
    if (!showHome) {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(city));
        setSavedCity(city);
      } catch {
        // ignore storage quota
      }
    }
  }, [city, showHome, ambienceOn]);

  useEffect(() => {
    sceneRef.current?.setTool(activeTool);
  }, [activeTool]);

  useEffect(() => {
    sceneRef.current?.setOverlayMode(overlayMode);
  }, [overlayMode]);

  useEffect(() => {
    sceneRef.current?.setVisualStyle(visualStyle);
  }, [visualStyle]);

  useEffect(() => {
    if (showHome || city.speed === 0) return;
    const intervalMs = city.speed === 1 ? 2600 : city.speed === 2 ? 1300 : 620;
    const id = window.setInterval(() => {
      const cur = cityRef.current;
      const prevMissionsDone = cur.missions.filter((m) => m.done).length;
      stepSimulation(cur);
      const nextMissionsDone = cur.missions.filter((m) => m.done).length;
      if (nextMissionsDone > prevMissionsDone) {
        soundFX.playCoin();
      }
      setCity({ ...cur });
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [city.speed, showHome]);

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const restored = prev[prev.length - 1];
      setRedoStack((r) => [...r.slice(-14), cloneCityState(cityRef.current)]);
      restored.version = cityRef.current.version + 1;
      setCity(restored);
      soundFX.playPencilPlace();
      return prev.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const restored = prev[prev.length - 1];
      setUndoStack((u) => [...u.slice(-14), cloneCityState(cityRef.current)]);
      restored.version = cityRef.current.version + 1;
      setCity(restored);
      soundFX.playPencilPlace();
      return prev.slice(0, -1);
    });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (showHome) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if (e.code === 'Escape') {
        setActiveTool({ kind: 'inspect' });
        setModal(null);
      } else if (e.code === 'KeyB') {
        setActiveTool({ kind: 'bulldoze' });
      } else if (e.code === 'Space') {
        e.preventDefault();
        setCity((prev) => ({ ...prev, speed: prev.speed === 0 ? 1 : 0 }));
      } else if (e.key === '1') {
        setCity((prev) => ({ ...prev, speed: 1 }));
      } else if (e.key === '2') {
        setCity((prev) => ({ ...prev, speed: 2 }));
      } else if (e.key === '3') {
        setCity((prev) => ({ ...prev, speed: 3 }));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showHome, handleUndo, handleRedo]);

  const handleGenerateWorld = (params: {
    seed: string;
    biome: BiomeId;
    sizeOption: MapSizeOption;
    cityName: string;
    sandbox: boolean;
  }) => {
    const cfg = resolveWorldParams(params.seed, params.biome, params.sizeOption, params.cityName);
    cfg.sandbox = params.sandbox;
    const next = generateWorld(cfg);
    recomputeConnectivity(next);
    recomputeCityStats(next, false);
    setUndoStack([]);
    setRedoStack([]);
    setSelectedTile(null);
    setActiveTool({ kind: 'inspect' });
    setOverlayMode('none');
    setModal(null);
    setShowHome(false);
    setCity(next);
    soundFX.playCoin();
  };

  const handleCycleTime = () => {
    const order: TimeOfDayMode[] = ['auto', 'pagi', 'siang', 'senja', 'malam'];
    setCity((prev) => {
      const idx = order.indexOf(prev.timeMode);
      return { ...prev, timeMode: order[(idx + 1) % order.length] };
    });
  };

  const handleCycleWeather = () => {
    const order: WeatherType[] = ['cerah', 'mendung', 'hujan'];
    setCity((prev) => {
      const idx = order.indexOf(prev.weather);
      const nextWeather = order[(idx + 1) % order.length];
      return { ...prev, weather: nextWeather, weatherAuto: false };
    });
  };

  const handleTaxChange = (zone: keyof TaxRates, val: number) => {
    const cur = cityRef.current;
    cur.taxes[zone] = val;
    recomputeCityStats(cur, false);
    setCity({ ...cur });
  };

  const handleTakeLoan = (amount: number) => {
    const cur = cityRef.current;
    if (takeLoan(cur, amount)) {
      soundFX.playCoin();
      setCity({ ...cur });
    } else {
      showToast('Batas maksimal pinjaman Rp 45 Jt tercapai.');
    }
  };

  const handleRepayLoan = (amount: number) => {
    const cur = cityRef.current;
    if (repayLoan(cur, amount)) {
      soundFX.playPencilPlace();
      setCity({ ...cur });
    } else {
      showToast('Kas kota tidak mencukupi untuk mencicil utang.');
    }
  };

  const handleTogglePolicy = (key: keyof CityPolicies) => {
    const cur = cityRef.current;
    cur.policies[key] = !cur.policies[key];
    recomputeCityStats(cur, false);
    cur.version++;
    soundFX.playPencilPlace();
    setCity({ ...cur });
  };

  const handleStartFestival = (kind: Exclude<FestivalType, 'none'>) => {
    const cur = cityRef.current;
    const res = startFestival(cur, kind);
    if (res.ok) {
      soundFX.playCoin();
      setCity({ ...cur });
    } else if (res.message) {
      showToast(res.message);
    }
  };

  const handleExportPostcard = () => {
    if (!sceneRef.current) return;
    const dataUrl = sceneRef.current.capturePostcardDataUrl(cityRef.current);
    const link = document.createElement('a');
    const slug = cityRef.current.config.cityName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    link.download = `kartu-pos-${slug || 'nusasketsa'}.png`;
    link.href = dataUrl;
    link.click();
    soundFX.playCoin();
    showToast('Kartu Pos Sketsa berhasil disimpan (.png)!');
  };

  return (
    <div className="app-root">
      <div ref={canvasHostRef} className="scene-canvas-host" />
      <div className="paper-vignette" />

      {showHome && (
        <HomeMenu
          savedCity={savedCity}
          onContinue={() => {
            if (savedCity) setCity(savedCity);
            setShowHome(false);
            soundFX.playPencilPlace();
          }}
          onStartNew={handleGenerateWorld}
        />
      )}

      {toast && <div className="sketch-pill toast-banner">{toast}</div>}

      {!showHome && (
        <>
          <TopBar
            state={city}
            canUndo={undoStack.length > 0}
            canRedo={redoStack.length > 0}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onSetSpeed={(speed) => setCity((prev) => ({ ...prev, speed }))}
            onCycleTimeMode={handleCycleTime}
            onCycleWeather={handleCycleWeather}
            onOpenFinance={() => setModal('finance')}
            onOpenUtilities={() => setModal('utilities')}
            onOpenSeedModal={() => setModal('seed')}
          />

          <LeftRail
            unreadAdvisors={city.advisors.length}
            overlayMode={overlayMode}
            visualStyle={visualStyle}
            onChangeOverlay={setOverlayMode}
            onToggleVisualStyle={() =>
              setVisualStyle((prev) => (prev === 'watercolor' ? 'blueprint' : 'watercolor'))
            }
            onOpenSeed={() => setModal('seed')}
            onOpenFinance={() => setModal('finance')}
            onOpenUtilities={() => setModal('utilities')}
            onOpenPolicies={() => setModal('policies')}
            onOpenNewspaper={() => setModal('news')}
            onOpenSettings={() => setModal('settings')}
            onExportPostcard={handleExportPostcard}
            onRotateLeft={() => sceneRef.current?.rotateCamera(-1)}
            onRotateRight={() => sceneRef.current?.rotateCamera(1)}
            onZoomIn={() => sceneRef.current?.zoomBy(1.18)}
            onZoomOut={() => sceneRef.current?.zoomBy(0.84)}
            onCenterCamera={() => sceneRef.current?.focusCenter()}
          />

          <MissionCard
            missions={city.missions}
            latestAdvisor={city.advisors[0]}
            selectedTile={selectedTile}
            onClearTile={() => setSelectedTile(null)}
            onQuickBuildRoad={() => setActiveTool({ kind: 'road', roadType: 'kota' })}
          />

          <BottomDock
            activeTool={activeTool}
            onSelectTool={(t) => setActiveTool(t)}
            onOpenHome={() => setShowHome(true)}
            sandbox={city.config.sandbox}
          />
        </>
      )}

      {modal === 'seed' && (
        <SeedGeneratorModal
          currentState={city}
          onClose={() => setModal(null)}
          onGenerate={handleGenerateWorld}
        />
      )}

      {modal === 'finance' && (
        <FinanceModal
          state={city}
          onClose={() => setModal(null)}
          onChangeTax={handleTaxChange}
          onTakeLoan={handleTakeLoan}
          onRepayLoan={handleRepayLoan}
        />
      )}

      {modal === 'utilities' && (
        <UtilitiesModal state={city} onClose={() => setModal(null)} />
      )}

      {modal === 'policies' && (
        <PoliciesModal
          state={city}
          onChangeDistrict={(name) => {
            const cur = cityRef.current;
            cur.config.districtName = name;
            setCity({ ...cur });
          }}
          onTogglePolicy={handleTogglePolicy}
          onStartFestival={handleStartFestival}
          onClose={() => setModal(null)}
        />
      )}

      {modal === 'news' && (
        <NewspaperModal state={city} onClose={() => setModal(null)} />
      )}

      {modal === 'settings' && (
        <SettingsModal
          quality={quality}
          muted={muted}
          ambienceOn={ambienceOn}
          canInstallPWA={!!installPrompt}
          onChangeQuality={(q) => {
            setQuality(q);
            sceneRef.current?.setQuality(q);
          }}
          onToggleMute={() => {
            const next = !muted;
            soundFX.muted = next;
            setMuted(next);
            soundFX.updateAmbience(ambienceOn && !next && !showHome, city.weather);
          }}
          onToggleAmbience={() => {
            const next = !ambienceOn;
            setAmbienceOn(next);
            soundFX.updateAmbience(next && !muted && !showHome, city.weather);
          }}
          onInstallPWA={async () => {
            if (!installPrompt) return;
            await installPrompt.prompt();
            setInstallPrompt(null);
          }}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  );
}

export default App;
