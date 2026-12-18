use std::fs::File;
use std::path::PathBuf;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, AtomicU8, AtomicU32, AtomicU64, Ordering};
use std::sync::mpsc::{self, Sender, TryRecvError};
use std::thread::{self, JoinHandle};
use std::time::Duration;

use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use ringbuf::HeapRb;
use ringbuf::traits::{Consumer, Observer, Producer, Split};
use rustify_core::PlaybackState;
use serde::Serialize;
use symphonia::core::audio::SampleBuffer;
use symphonia::core::codecs::DecoderOptions;
use symphonia::core::errors::Error as SymphoniaError;
use symphonia::core::formats::{FormatOptions, SeekMode, SeekTo};
use symphonia::core::io::MediaSourceStream;
use symphonia::core::meta::MetadataOptions;
use symphonia::core::probe::Hint;
use symphonia::core::units::Time;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum AudioError {
    #[error("không tìm thấy thiết bị đầu ra âm thanh mặc định")]
    NoOutputDevice,
    #[error("lỗi cấu hình thiết bị âm thanh: {0}")]
    DeviceConfig(String),
    #[error("lỗi luồng âm thanh CPAL: {0}")]
    Stream(String),
    #[error("không thể gửi lệnh tới Audio Engine")]
    CommandSend,
}

#[derive(Debug)]
pub enum AudioCommand {
    PlayFile(PathBuf),
    Pause,
    Resume,
    Stop,
    Seek(u64),
    SetVolume(f32),
    Shutdown,
}

#[derive(Debug, Clone, Copy, Serialize)]
pub struct PlaybackStatus {
    pub state: PlaybackState,
    pub position_ms: u64,
    pub duration_ms: u64,
    pub volume: f32,
}

enum DecodeOutcome {
    Finished,
    PlayNext(PathBuf),
}

fn store_volume(target: &AtomicU32, vol: f32) {
    target.store(vol.clamp(0.0, 1.0).to_bits(), Ordering::Relaxed);
}

fn load_volume(source: &AtomicU32) -> f32 {
    f32::from_bits(source.load(Ordering::Relaxed))
}

fn state_to_u8(state: PlaybackState) -> u8 {
    match state {
        PlaybackState::Stopped => 0,
        PlaybackState::Playing => 1,
        PlaybackState::Paused => 2,
    }
}

fn u8_to_state(value: u8) -> PlaybackState {
    match value {
        1 => PlaybackState::Playing,
        2 => PlaybackState::Paused,
        _ => PlaybackState::Stopped,
    }
}

struct SharedAudioState {
    state: AtomicU8,
    volume: AtomicU32,
    position_ms: AtomicU64,
    duration_ms: AtomicU64,
    flush_buffer: AtomicBool,
}

impl SharedAudioState {
    fn new() -> Self {
        Self {
            state: AtomicU8::new(state_to_u8(PlaybackState::Stopped)),
            volume: AtomicU32::new(0.8_f32.to_bits()),
            position_ms: AtomicU64::new(0),
            duration_ms: AtomicU64::new(0),
            flush_buffer: AtomicBool::new(false),
        }
    }

    fn playback_state(&self) -> PlaybackState {
        u8_to_state(self.state.load(Ordering::Relaxed))
    }

    fn set_playback_state(&self, state: PlaybackState) {
        self.state.store(state_to_u8(state), Ordering::Relaxed);
    }
}

pub struct AudioEngine {
    tx: Sender<AudioCommand>,
    worker: Option<JoinHandle<()>>,
    shared: Arc<SharedAudioState>,
}

impl AudioEngine {
    pub fn new() -> Result<Self, AudioError> {
        let shared = Arc::new(SharedAudioState::new());
        let worker_shared = Arc::clone(&shared);
        let (tx, rx) = mpsc::channel::<AudioCommand>();
        let (init_tx, init_rx) = mpsc::channel::<Result<(), AudioError>>();

        let worker = thread::Builder::new()
            .name("rustify-decoder".to_string())
            .spawn(move || {
                let host = cpal::default_host();
                let device = match host.default_output_device() {
                    Some(d) => d,
                    None => {
                        let _ = init_tx.send(Err(AudioError::NoOutputDevice));
                        return;
                    }
                };
                let config = match device.default_output_config() {
                    Ok(c) => c,
                    Err(e) => {
                        let _ = init_tx.send(Err(AudioError::DeviceConfig(e.to_string())));
                        return;
                    }
                };

                let sample_rate = config.sample_rate().0;
                let channels = config.channels() as usize;
                let rb = HeapRb::<f32>::new((sample_rate as usize) * channels);
                let (mut producer, mut consumer) = rb.split();

                let cb_shared = Arc::clone(&worker_shared);
                let stream_config: cpal::StreamConfig = config.into();
                let stream = match device.build_output_stream(
                    &stream_config,
                    move |data: &mut [f32], _| {
                        if cb_shared.flush_buffer.swap(false, Ordering::AcqRel) {
                            while consumer.try_pop().is_some() {}
                        }
                        if cb_shared.playback_state() != PlaybackState::Playing {
                            data.fill(0.0);
                            return;
                        }
                        let gain = load_volume(&cb_shared.volume);
                        for sample in data.iter_mut() {
                            *sample = consumer.try_pop().unwrap_or(0.0) * gain;
                        }
                    },
                    |err| eprintln!("[rustify-audio] lỗi stream CPAL: {err}"),
                    None,
                ) {
                    Ok(s) => s,
                    Err(e) => {
                        let _ = init_tx.send(Err(AudioError::Stream(e.to_string())));
                        return;
                    }
                };

                if let Err(e) = stream.play() {
                    let _ = init_tx.send(Err(AudioError::Stream(e.to_string())));
                    return;
                }

                let _ = init_tx.send(Ok(()));
                let _stream = stream;
                run_decoder_loop(&rx, &mut producer, &worker_shared);
            })
            .map_err(|e| AudioError::Stream(e.to_string()))?;

        match init_rx.recv() {
            Ok(Ok(())) => Ok(Self {
                tx,
                worker: Some(worker),
                shared,
            }),
            Ok(Err(err)) => {
                let _ = worker.join();
                Err(err)
            }
            Err(_) => {
                let _ = worker.join();
                Err(AudioError::Stream("worker dừng khi khởi tạo".to_string()))
            }
        }
    }

    pub fn send(&self, cmd: AudioCommand) -> Result<(), AudioError> {
        match cmd {
            AudioCommand::SetVolume(v) => {
                store_volume(&self.shared.volume, v);
                Ok(())
            }
            AudioCommand::Pause => {
                if self.shared.playback_state() == PlaybackState::Playing {
                    self.shared.set_playback_state(PlaybackState::Paused);
                }
                Ok(())
            }
            AudioCommand::Resume => {
                if self.shared.playback_state() == PlaybackState::Paused {
                    self.shared.set_playback_state(PlaybackState::Playing);
                }
                Ok(())
            }
            other => self.tx.send(other).map_err(|_| AudioError::CommandSend),
        }
    }

    pub fn status(&self) -> PlaybackStatus {
        PlaybackStatus {
            state: self.shared.playback_state(),
            position_ms: self.shared.position_ms.load(Ordering::Relaxed),
            duration_ms: self.shared.duration_ms.load(Ordering::Relaxed),
            volume: load_volume(&self.shared.volume),
        }
    }
}

impl Drop for AudioEngine {
    fn drop(&mut self) {
        let _ = self.tx.send(AudioCommand::Shutdown);
        if let Some(handle) = self.worker.take() {
            let _ = handle.join();
        }
    }
}

fn run_decoder_loop(
    rx: &mpsc::Receiver<AudioCommand>,
    producer: &mut ringbuf::HeapProd<f32>,
    shared: &SharedAudioState,
) {
    let mut pending_track: Option<PathBuf> = None;

    loop {
        let next_path = if let Some(path) = pending_track.take() {
            Some(path)
        } else {
            match rx.recv() {
                Ok(AudioCommand::PlayFile(path)) => Some(path),
                Ok(AudioCommand::Pause) => {
                    if shared.playback_state() == PlaybackState::Playing {
                        shared.set_playback_state(PlaybackState::Paused);
                    }
                    None
                }
                Ok(AudioCommand::Resume) => {
                    if shared.playback_state() == PlaybackState::Paused {
                        shared.set_playback_state(PlaybackState::Playing);
                    }
                    None
                }
                Ok(AudioCommand::Stop) => {
                    shared.set_playback_state(PlaybackState::Stopped);
                    shared.position_ms.store(0, Ordering::Relaxed);
                    shared.flush_buffer.store(true, Ordering::Release);
                    None
                }
                Ok(AudioCommand::SetVolume(v)) => {
                    store_volume(&shared.volume, v);
                    None
                }
                Ok(AudioCommand::Seek(_)) => None,
                Ok(AudioCommand::Shutdown) | Err(_) => break,
            }
        };

        if let Some(path) = next_path {
            shared.flush_buffer.store(true, Ordering::Release);
            shared.position_ms.store(0, Ordering::Relaxed);
            shared.set_playback_state(PlaybackState::Playing);

            match decode_file_into_ring(&path, producer, rx, shared) {
                Ok(DecodeOutcome::PlayNext(next)) => pending_track = Some(next),
                Ok(DecodeOutcome::Finished) => {
                    if shared.playback_state() != PlaybackState::Stopped {
                        while !producer.is_empty()
                            && shared.playback_state() == PlaybackState::Playing
                        {
                            thread::sleep(Duration::from_millis(15));
                        }
                        shared.set_playback_state(PlaybackState::Stopped);
                    }
                }
                Err(err) => {
                    eprintln!("[rustify-audio] lỗi giải mã {}: {err}", path.display());
                    shared.set_playback_state(PlaybackState::Stopped);
                }
            }
        }
    }
}

fn decode_file_into_ring(
    path: &PathBuf,
    producer: &mut ringbuf::HeapProd<f32>,
    rx: &mpsc::Receiver<AudioCommand>,
    shared: &SharedAudioState,
) -> Result<DecodeOutcome, String> {
    let file = File::open(path).map_err(|e| e.to_string())?;
    let mss = MediaSourceStream::new(Box::new(file), Default::default());

    let mut hint = Hint::new();
    if let Some(ext) = path.extension().and_then(|s| s.to_str()) {
        hint.with_extension(ext);
    }

    let probed = symphonia::default::get_probe()
        .format(&hint, mss, &FormatOptions::default(), &MetadataOptions::default())
        .map_err(|e| e.to_string())?;

    let mut format = probed.format;
    let track = format
        .default_track()
        .ok_or_else(|| "file không chứa track âm thanh".to_string())?;
    let track_id = track.id;
    let time_base = track.codec_params.time_base;

    let duration_ms = match (track.codec_params.n_frames, time_base) {
        (Some(frames), Some(tb)) => {
            let t = tb.calc_time(frames);
            (t.seconds * 1000) + (t.frac * 1000.0) as u64
        }
        _ => 0,
    };
    shared.duration_ms.store(duration_ms, Ordering::Relaxed);

    let mut decoder = symphonia::default::get_codecs()
        .make(&track.codec_params, &DecoderOptions::default())
        .map_err(|e| e.to_string())?;

    let mut sample_buf: Option<SampleBuffer<f32>> = None;

    loop {
        match rx.try_recv() {
            Ok(AudioCommand::Stop) => {
                shared.set_playback_state(PlaybackState::Stopped);
                shared.position_ms.store(0, Ordering::Relaxed);
                shared.flush_buffer.store(true, Ordering::Release);
                return Ok(DecodeOutcome::Finished);
            }
            Ok(AudioCommand::PlayFile(next)) => return Ok(DecodeOutcome::PlayNext(next)),
            Ok(AudioCommand::Seek(target_ms)) => {
                let time = Time::new(target_ms / 1000, ((target_ms % 1000) as f64) / 1000.0);
                if format
                    .seek(SeekMode::Coarse, SeekTo::Time { time, track_id: Some(track_id) })
                    .is_ok()
                {
                    decoder.reset();
                    shared.flush_buffer.store(true, Ordering::Release);
                    shared.position_ms.store(target_ms, Ordering::Relaxed);
                }
            }
            Ok(AudioCommand::Pause) => shared.set_playback_state(PlaybackState::Paused),
            Ok(AudioCommand::Resume) => shared.set_playback_state(PlaybackState::Playing),
            Ok(AudioCommand::SetVolume(v)) => store_volume(&shared.volume, v),
            Ok(AudioCommand::Shutdown) => return Ok(DecodeOutcome::Finished),
            Err(TryRecvError::Empty) => {}
            Err(TryRecvError::Disconnected) => return Ok(DecodeOutcome::Finished),
        }

        if shared.playback_state() == PlaybackState::Paused {
            thread::sleep(Duration::from_millis(20));
            continue;
        }

        let packet = match format.next_packet() {
            Ok(p) => p,
            Err(SymphoniaError::IoError(ref e))
                if e.kind() == std::io::ErrorKind::UnexpectedEof =>
            {
                return Ok(DecodeOutcome::Finished);
            }
            Err(SymphoniaError::ResetRequired) => return Ok(DecodeOutcome::Finished),
            Err(e) => return Err(e.to_string()),
        };

        if packet.track_id() != track_id {
            continue;
        }

        if let Some(tb) = time_base {
            let t = tb.calc_time(packet.ts());
            let pos = (t.seconds * 1000) + (t.frac * 1000.0) as u64;
            shared.position_ms.store(pos, Ordering::Relaxed);
        }

        let decoded = match decoder.decode(&packet) {
            Ok(d) => d,
            Err(SymphoniaError::DecodeError(_)) => continue,
            Err(e) => return Err(e.to_string()),
        };

        let spec = *decoded.spec();
        let buf = sample_buf
            .get_or_insert_with(|| SampleBuffer::<f32>::new(decoded.capacity() as u64, spec));
        buf.copy_interleaved_ref(decoded);

        let samples = buf.samples();
        let mut offset = 0;
        while offset < samples.len() {
            let pushed = producer.push_slice(&samples[offset..]);
            offset += pushed;
            if offset < samples.len() {
                thread::sleep(Duration::from_millis(5));
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn volume_atomic_clamps_correctly() {
        let vol = AtomicU32::new(0);
        store_volume(&vol, 1.5);
        assert_eq!(load_volume(&vol), 1.0);
        store_volume(&vol, -0.3);
        assert_eq!(load_volume(&vol), 0.0);
        store_volume(&vol, 0.42);
        assert!((load_volume(&vol) - 0.42).abs() < 1e-6);
    }

    #[test]
    fn playback_state_roundtrips_atomic() {
        assert_eq!(
            u8_to_state(state_to_u8(PlaybackState::Stopped)),
            PlaybackState::Stopped
        );
        assert_eq!(
            u8_to_state(state_to_u8(PlaybackState::Playing)),
            PlaybackState::Playing
        );
        assert_eq!(
            u8_to_state(state_to_u8(PlaybackState::Paused)),
            PlaybackState::Paused
        );
    }
}
