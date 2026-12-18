import { create } from "zustand";
import type { PlaybackState, TrackSummary } from "../types/music";

export type RepeatMode = "off" | "all" | "one";

interface PlayerStore {
  playbackState: PlaybackState;
  currentTrack: TrackSummary | null;
  queue: TrackSummary[];
  volume: number;
  positionMs: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  sleepEndAt: number | null; // Unix timestamp ms
  setPlaybackState: (state: PlaybackState) => void;
  setCurrentTrack: (track: TrackSummary | null) => void;
  setQueue: (tracks: TrackSummary[]) => void;
  setVolume: (volume: number) => void;
  setPositionMs: (ms: number) => void;
  toggleShuffle: () => void;
  cycleRepeatMode: () => void;
  setSleepTimer: (minutes: number | null) => void;
}

export const usePlayerStore = create<PlayerStore>((set) => ({
  playbackState: "stopped",
  currentTrack: null,
  queue: [],
  volume: 0.8,
  positionMs: 0,
  shuffle: false,
  repeatMode: "all",
  sleepEndAt: null,
  setPlaybackState: (playbackState) => set({ playbackState }),
  setCurrentTrack: (currentTrack) => set({ currentTrack, positionMs: 0 }),
  setQueue: (queue) => set({ queue }),
  setVolume: (volume) => set({ volume: Math.min(1, Math.max(0, volume)) }),
  setPositionMs: (positionMs) => set({ positionMs }),
  toggleShuffle: () => set((s) => ({ shuffle: !s.shuffle })),
  cycleRepeatMode: () =>
    set((s) => ({
      repeatMode:
        s.repeatMode === "off" ? "all" : s.repeatMode === "all" ? "one" : "off",
    })),
  setSleepTimer: (minutes) =>
    set({
      sleepEndAt: minutes === null ? null : Date.now() + minutes * 60_000,
    }),
}));
