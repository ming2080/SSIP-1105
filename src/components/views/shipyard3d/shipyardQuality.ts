import { useEffect, useState } from 'react';

export type Shipyard3DQuality = 'standard' | 'low';

export interface Shipyard3DQualityConfig {
  mode: Shipyard3DQuality;
  maxPixelRatio: number;
  antialias: boolean;
  shadows: boolean;
  shadowMapSize: number;
  targetFps: number;
  enableCloudsAndWaves: boolean;
  simplifiedTrusses: boolean;
  wireOverlays: boolean;
}

const STORAGE_KEY = 'shipyard_3d_quality_mode';
const QUALITY_EVENT = 'shipyard_3d_quality_changed';

export const QUALITY_CONFIGS: Record<Shipyard3DQuality, Shipyard3DQualityConfig> = {
  standard: {
    mode: 'standard',
    maxPixelRatio: 1.5,
    antialias: true,
    shadows: true,
    shadowMapSize: 1024,
    targetFps: 60,
    enableCloudsAndWaves: true,
    simplifiedTrusses: false,
    wireOverlays: true,
  },
  low: {
    mode: 'low',
    maxPixelRatio: 1.0,
    antialias: false,
    shadows: false,
    shadowMapSize: 512,
    targetFps: 30,
    enableCloudsAndWaves: false,
    simplifiedTrusses: true,
    wireOverlays: false,
  },
};

export function getStored3DQuality(): Shipyard3DQuality {
  try {
    const val = window.localStorage.getItem(STORAGE_KEY);
    if (val === 'low' || val === 'standard') return val;
  } catch {
    // Ignore storage access errors in restricted frames
  }
  return 'standard';
}

export function setStored3DQuality(mode: Shipyard3DQuality): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // Ignore storage access errors
  }
  window.dispatchEvent(new CustomEvent<Shipyard3DQuality>(QUALITY_EVENT, { detail: mode }));
}

export function getQualityConfig(mode: Shipyard3DQuality): Shipyard3DQualityConfig {
  return QUALITY_CONFIGS[mode] ?? QUALITY_CONFIGS.standard;
}

export function useShipyard3DQuality(): [Shipyard3DQuality, (mode: Shipyard3DQuality) => void] {
  const [quality, setQuality] = useState<Shipyard3DQuality>(() => getStored3DQuality());

  useEffect(() => {
    const onChanged = (e: Event) => {
      const next = (e as CustomEvent<Shipyard3DQuality>).detail;
      if (next === 'standard' || next === 'low') {
        setQuality(next);
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && (e.newValue === 'standard' || e.newValue === 'low')) {
        setQuality(e.newValue);
      }
    };
    window.addEventListener(QUALITY_EVENT, onChanged);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(QUALITY_EVENT, onChanged);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const updateQuality = (next: Shipyard3DQuality) => {
    setQuality(next);
    setStored3DQuality(next);
  };

  return [quality, updateQuality];
}
