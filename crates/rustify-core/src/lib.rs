use serde::{Deserialize, Serialize};
use thiserror::Error;
use uuid::Uuid;

/// Định danh duy nhất cho Track/Artist/Album/Playlist.
/// Khi lưu SQLite sẽ chuyển thành BLOB 16 byte qua `as_bytes()` / `from_bytes()`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(transparent)]
pub struct EntityId(pub Uuid);

impl EntityId {
    pub fn new() -> Self {
        Self(Uuid::new_v4())
    }

    pub fn to_bytes(self) -> [u8; 16] {
        *self.0.as_bytes()
    }

    pub fn from_bytes(bytes: [u8; 16]) -> Self {
        Self(Uuid::from_bytes(bytes))
    }
}

impl Default for EntityId {
    fn default() -> Self {
        Self::new()
    }
}

/// Trạng thái phát nhạc chuẩn dùng chung giữa Audio Engine, Tauri IPC và UI.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PlaybackState {
    Stopped,
    Playing,
    Paused,
}

/// Nhóm lỗi lõi của Rustify, giúp các crate khác trả lỗi rõ ràng thay vì unwrap/panic.
#[derive(Debug, Error)]
pub enum RustifyError {
    #[error("không tìm thấy dữ liệu: {0}")]
    NotFound(String),
    #[error("dữ liệu không hợp lệ: {0}")]
    InvalidInput(String),
    #[error("lỗi I/O: {0}")]
    Io(#[from] std::io::Error),
}

pub type Result<T> = std::result::Result<T, RustifyError>;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn entity_id_roundtrips_16_byte_blob() {
        let id = EntityId::new();
        let raw: [u8; 16] = id.to_bytes();
        assert_eq!(raw.len(), 16);
        assert_eq!(EntityId::from_bytes(raw), id);
    }
}
