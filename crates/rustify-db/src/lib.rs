pub mod search;
pub mod library_ops;
pub mod scanner;
pub mod schema;

use std::path::Path;

use rusqlite::{Connection, OptionalExtension, params};
use rustify_core::EntityId;
use serde::{Deserialize, Serialize};
use thiserror::Error;

#[derive(Debug, Error)]
pub enum DbError {
    #[error("lỗi SQLite: {0}")]
    Sqlite(#[from] rusqlite::Error),
    #[error("dữ liệu UUID không đúng 16 byte")]
    InvalidUuidBlob,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrackRecord {
    pub id: EntityId,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub path: String,
    pub duration_ms: u64,
    pub format: String,
    pub cover_path: Option<String>,
}

pub struct NewTrackInput<'a> {
    pub title: &'a str,
    pub artist: &'a str,
    pub album: &'a str,
    pub path: &'a str,
    pub duration_ms: u64,
    pub format: &'a str,
    pub file_hash: Option<&'a [u8]>,
    pub cover_path: Option<&'a str>,
}

pub struct Database {
    conn: Connection,
}

impl Database {
    pub fn open(path: &Path) -> Result<Self, DbError> {
        let conn = Connection::open(path)?;
        schema::migrate(&conn)?;
        Ok(Self { conn })
    }

    pub fn open_in_memory() -> Result<Self, DbError> {
        let conn = Connection::open_in_memory()?;
        schema::migrate(&conn)?;
        Ok(Self { conn })
    }

    pub fn conn(&self) -> &Connection {
        &self.conn
    }

    pub fn schema_version(&self) -> Result<u32, DbError> {
        let v: u32 = self
            .conn
            .pragma_query_value(None, "user_version", |row| row.get(0))?;
        Ok(v)
    }

    fn upsert_artist(&self, name: &str) -> Result<EntityId, DbError> {
        let existing: Option<Vec<u8>> = self
            .conn
            .query_row("SELECT id FROM artists WHERE name = ?1", params![name], |r| {
                r.get(0)
            })
            .optional()?;
        if let Some(blob) = existing {
            return blob_to_id(&blob);
        }
        let id = EntityId::new();
        self.conn.execute(
            "INSERT INTO artists (id, name) VALUES (?1, ?2)",
            params![id.to_bytes().as_slice(), name],
        )?;
        Ok(id)
    }

    fn upsert_album(
        &self,
        title: &str,
        artist_id: EntityId,
        cover_path: Option<&str>,
    ) -> Result<EntityId, DbError> {
        let existing: Option<Vec<u8>> = self
            .conn
            .query_row(
                "SELECT id FROM albums WHERE title = ?1 AND artist_id = ?2",
                params![title, artist_id.to_bytes().as_slice()],
                |r| r.get(0),
            )
            .optional()?;
        if let Some(blob) = existing {
            return blob_to_id(&blob);
        }
        let id = EntityId::new();
        self.conn.execute(
            "INSERT INTO albums (id, title, artist_id, cover_path) VALUES (?1, ?2, ?3, ?4)",
            params![id.to_bytes().as_slice(), title, artist_id.to_bytes().as_slice(), cover_path],
        )?;
        Ok(id)
    }

    pub fn upsert_track(&self, input: &NewTrackInput<'_>) -> Result<EntityId, DbError> {
        let artist_id = self.upsert_artist(input.artist)?;
        let album_id = self.upsert_album(input.album, artist_id, input.cover_path)?;

        let existing: Option<Vec<u8>> = self
            .conn
            .query_row(
                "SELECT id FROM tracks WHERE path = ?1",
                params![input.path],
                |r| r.get(0),
            )
            .optional()?;

        let track_id = if let Some(blob) = existing {
            let id = blob_to_id(&blob)?;
            self.conn.execute(
                "UPDATE tracks
                 SET title = ?1, artist_id = ?2, album_id = ?3,
                     duration_ms = ?4, format = ?5, file_hash = ?6, is_available = 1
                 WHERE id = ?7",
                params![
                    input.title,
                    artist_id.to_bytes().as_slice(),
                    album_id.to_bytes().as_slice(),
                    input.duration_ms as i64,
                    input.format,
                    input.file_hash,
                    id.to_bytes().as_slice(),
                ],
            )?;
            id
        } else {
            let id = EntityId::new();
            self.conn.execute(
                "INSERT INTO tracks (id, title, artist_id, album_id, path, duration_ms, format, file_hash)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                params![
                    id.to_bytes().as_slice(),
                    input.title,
                    artist_id.to_bytes().as_slice(),
                    album_id.to_bytes().as_slice(),
                    input.path,
                    input.duration_ms as i64,
                    input.format,
                    input.file_hash,
                ],
            )?;
            id
        };

        // Đồng bộ chỉ mục FTS5 (đã gấp đ/Đ -> d để tìm tiếng Việt có dấu & không dấu).
        self.index_track_fts(track_id, input.title, input.artist, input.album)?;

        Ok(track_id)
    }

    pub fn list_tracks(&self) -> Result<Vec<TrackRecord>, DbError> {
        let mut stmt = self.conn.prepare(
            "SELECT t.id, t.title, ar.name, al.title, t.path, t.duration_ms, t.format, al.cover_path
             FROM tracks t
             JOIN artists ar ON ar.id = t.artist_id
             JOIN albums al ON al.id = t.album_id
             WHERE t.is_available = 1
             ORDER BY t.title COLLATE NOCASE ASC",
        )?;

        let rows = stmt.query_map([], |row| {
            let blob: Vec<u8> = row.get(0)?;
            let id = blob_to_id(&blob).map_err(|_| {
                rusqlite::Error::InvalidColumnType(0, "id".into(), rusqlite::types::Type::Blob)
            })?;
            Ok(TrackRecord {
                id,
                title: row.get(1)?,
                artist: row.get(2)?,
                album: row.get(3)?,
                path: row.get(4)?,
                duration_ms: row.get::<_, i64>(5)? as u64,
                format: row.get(6)?,
                cover_path: row.get(7)?,
            })
        })?;

        rows.collect::<Result<Vec<_>, _>>().map_err(DbError::from)
    }
}

pub fn blob_to_id(blob: &[u8]) -> Result<EntityId, DbError> {
    let bytes: [u8; 16] = blob.try_into().map_err(|_| DbError::InvalidUuidBlob)?;
    Ok(EntityId::from_bytes(bytes))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn migration_sets_version_and_roundtrips_vietnamese_track() {
        let db = Database::open_in_memory().expect("open in-memory db");
        assert_eq!(db.schema_version().expect("version"), schema::LATEST_VERSION);

        let inserted = db
            .upsert_track(&NewTrackInput {
                title: "Đêm Mưa Hà Nội",
                artist: "Nghệ Sĩ Việt",
                album: "Tuyển Tập Đầu Tiên",
                path: "/home/phuc/Music/dem-mua.flac",
                duration_ms: 215_000,
                format: "flac",
                file_hash: Some(&[7u8; 32]),
                cover_path: None,
            })
            .expect("insert track");

        let tracks = db.list_tracks().expect("list tracks");
        assert_eq!(tracks.len(), 1);
        assert_eq!(tracks[0].id, inserted);
        assert_eq!(tracks[0].title, "Đêm Mưa Hà Nội");
        assert_eq!(tracks[0].artist, "Nghệ Sĩ Việt");
        assert_eq!(tracks[0].format, "flac");
    }
}

#[cfg(test)]
mod library_ops_tests {
    use super::*;

    #[test]
    fn playlist_favorites_and_history_flow() {
        let db = Database::open_in_memory().expect("open db");
        let track_id = db
            .upsert_track(&NewTrackInput {
                title: "Sài Gòn Đêm",
                artist: "Rustify Artist",
                album: "Demo LP",
                path: "/tmp/sg.mp3",
                duration_ms: 180_000,
                format: "mp3",
                file_hash: None,
                cover_path: None,
            })
            .expect("insert track");

        // Playlist CRUD
        let pl_id = db.create_playlist("Chill Đêm", "Nghe khi code").expect("create pl");
        db.add_track_to_playlist(pl_id, track_id).expect("add track");
        let playlists = db.list_playlists().expect("list pl");
        assert_eq!(playlists.len(), 1);
        assert_eq!(playlists[0].track_count, 1);
        assert_eq!(db.list_playlist_tracks(pl_id).expect("pl tracks").len(), 1);
        db.rename_playlist(pl_id, "Chill Coding").expect("rename");
        assert_eq!(db.list_playlists().expect("list pl")[0].name, "Chill Coding");
        db.remove_track_from_playlist(pl_id, track_id).expect("remove");
        assert_eq!(db.list_playlist_tracks(pl_id).expect("pl tracks").len(), 0);
        db.delete_playlist(pl_id).expect("delete");
        assert!(db.list_playlists().expect("list pl").is_empty());

        // Favorites toggle
        assert!(db.toggle_favorite(track_id).expect("fav on"));
        assert_eq!(db.list_favorites().expect("list fav").len(), 1);
        assert!(!db.toggle_favorite(track_id).expect("fav off"));
        assert!(db.list_favorites().expect("list fav").is_empty());

        // History
        db.record_playback(track_id, 120_000, true).expect("record history");
        let history = db.list_recent_history(10).expect("list history");
        assert_eq!(history.len(), 1);
        assert!(history[0].completed);
        assert_eq!(history[0].listened_ms, 120_000);
    }
}

#[cfg(test)]
mod search_tests {
    use super::*;

    #[test]
    fn fts5_matches_vietnamese_with_and_without_diacritics() {
        let db = Database::open_in_memory().expect("open db");
        db.upsert_track(&NewTrackInput {
            title: "Đêm Mưa Hà Nội",
            artist: "Nghệ Sĩ Việt",
            album: "Tuyển Tập Đầu Tiên",
            path: "/tmp/dem-mua.flac",
            duration_ms: 215_000,
            format: "flac",
            file_hash: None,
            cover_path: None,
        })
        .expect("insert");

        // Có dấu đầy đủ
        assert_eq!(db.search_tracks("Đêm Mưa", 10).expect("s1").len(), 1);
        // Không dấu + đ -> d
        assert_eq!(db.search_tracks("dem mua ha noi", 10).expect("s2").len(), 1);
        // Tiền tố nghệ sĩ
        assert_eq!(db.search_tracks("nghe si", 10).expect("s3").len(), 1);
        // Ký tự đặc biệt không gây lỗi cú pháp FTS5
        assert!(db.search_tracks("rock-n-roll (live)!", 10).expect("s4").is_empty());
    }
}
