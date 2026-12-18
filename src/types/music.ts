export type PlaybackState = "stopped" | "playing" | "paused";

export interface TrackSummary {
  id: string;
  title: string;
  artist: string;
  album: string;
  durationMs: number;
  coverPath: string | null;
}
