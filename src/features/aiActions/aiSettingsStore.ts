import { create } from 'zustand';
import { localDb } from '@/src/platform/localDb';

export const SETTING_KEY_SMART_FEATURES = 'smart_features_enabled';
export const SETTING_KEY_SELECTED_SLM = 'selected_slm_model_id';

export interface AiSettingsState {
  smartFeaturesEnabled: boolean;
  selectedModelId: string | null;
  loaded: boolean;
  loadSettings: () => Promise<void>;
  setSmartFeaturesEnabled: (enabled: boolean) => Promise<void>;
  setSelectedModelId: (modelId: string | null) => Promise<void>;
}

export const useAiSettingsStore = create<AiSettingsState>((set) => ({
  smartFeaturesEnabled: true,
  selectedModelId: null,
  loaded: false,

  loadSettings: async () => {
    try {
      const [smartRow, modelRow] = await Promise.all([
        localDb.getFirstAsync<{ value: string }>(
          `SELECT value FROM local_app_settings WHERE key = ?`,
          [SETTING_KEY_SMART_FEATURES],
        ),
        localDb.getFirstAsync<{ value: string }>(
          `SELECT value FROM local_app_settings WHERE key = ?`,
          [SETTING_KEY_SELECTED_SLM],
        ),
      ]);
      set({
        smartFeaturesEnabled: smartRow ? smartRow.value !== 'false' : true,
        selectedModelId: modelRow?.value ? modelRow.value : null,
        loaded: true,
      });
    } catch {
      set({ loaded: true });
    }
  },

  setSmartFeaturesEnabled: async (enabled: boolean) => {
    set({ smartFeaturesEnabled: enabled });
    try {
      await localDb.runAsync(
        `INSERT OR REPLACE INTO local_app_settings (key, value, updated_at) VALUES (?, ?, ?)`,
        [SETTING_KEY_SMART_FEATURES, enabled ? 'true' : 'false', new Date().toISOString()],
      );
    } catch {
      // Safe no-op if DB is unavailable
    }
  },

  setSelectedModelId: async (modelId: string | null) => {
    set({ selectedModelId: modelId });
    try {
      await localDb.runAsync(
        `INSERT OR REPLACE INTO local_app_settings (key, value, updated_at) VALUES (?, ?, ?)`,
        [SETTING_KEY_SELECTED_SLM, modelId ?? '', new Date().toISOString()],
      );
    } catch {
      // Safe no-op if DB is unavailable
    }
  },
}));
