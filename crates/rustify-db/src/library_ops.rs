use rusqlite::{OptionalExtension, params};
use rustify_core::EntityId;
use serde::{Deserialize, Serialize};

use crate::{Database, DbError, TrackRecord, blob_to_id};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlaylistRecord {
    pub id: EntityId,
    pub name: String,
    pub description: String,
    pub track_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HistoryEntry {
    pub track: TrackRecord,
    pub played_at: i64,
    pub listened_ms: u64,
    pub completed: bool,
}

impl Database {
    pub fn create_playlist(&self, name: &str, description: &str) -> Result<EntityId, DbError> {
        let id = EntityId::new();
        self.conn().execute(
            "INSERT INTO playlists (id, name, description) VALUES (?1, ?2, ?3)",
            params![id.to_bytes().as_slice(), name, description],
        )?;
        Ok(id)
    }

    pub fn rename_playlist(&self, playlist_id: EntityId, new_name: &str) -> Result<(), DbError> {
        self.conn().execute(
            "UPDATE playlists SET name = ?1, updated_at = unixepoch() WHERE id = ?2",
            params![new_name, playlist_id.to_bytes().as_slice()],
        )?;
        Ok(())
    }

    pub fn delete_playlist(&self, playlist_id: EntityId) -> Result<(), DbError> {
        self.conn().execute(
            "DELETE FROM playlists WHERE id = ?1",
            params![playlist_id.to_bytes().as_slice()],
        )?;
        Ok(())
    }

    pub fn list_playlists(&self) -> Result<Vec<PlaylistRecord>, DbError> {
        let mut stmt = self.conn().prepare(
            "SELECT p.id, p.name, p.description, COUNT(pt.track_id)
             FROM playlists p
             LEFT JOIN playlist_tracks pt ON pt.playlist_id = p.id
             GROUP BY p.id
             ORDER BY p.updated_at DESC, p.name COLLATE NOCASE ASC",
        )?;

        let rows = stmt.query_map([], |row| {
            let blob: Vec<u8> = row.get(0)?;
            let id = blob_to_id(&blob).map_err(|_| {
                rusqlite::Error::InvalidColumnType(0, "id".into(), rusqlite::types::Type::Blob)
            })?;
            Ok(PlaylistRecord {
                id,
                name: row.get(1)?,
                description: row.get(2)?,
                track_count: row.get::<_, i64>(3)? as usize,
            })
        })?;

        rows.collect::<Result<Vec<_>, _>>().map_err(DbError::from)
    }

    pub fn add_track_to_playlist(
        &self,
        playlist_id: EntityId,
        track_id: EntityId,
    ) -> Result<(), DbError> {
        let next_pos: i64 = self.conn().query_row(
            "SELECT COALESCE(MAX(position), 0) + 100 FROM playlist_tracks WHERE playlist_id = ?1",
            params![playlist_id.to_bytes().as_slice()],
            |r| r.get(0),
        )?;
        self.conn().execute(
            "INSERT OR IGNORE INTO playlist_tracks (playlist_id, track_id, position)
             VALUES (?1, ?2, ?3)",
            params![
                playlist_id.to_bytes().as_slice(),
                track_id.to_bytes().as_slice(),
                next_pos
            ],
        )?;
        self.conn().execute(
            "UPDATE playlists SET updated_at = unixepoch() WHERE id = ?1",
            params![playlist_id.to_bytes().as_slice()],
        )?;
        Ok(())
    }

    pub fn remove_track_from_playlist(
        &self,
        playlist_id: EntityId,
        track_id: EntityId,
    ) -> Result<(), DbError> {
        self.conn().execute(
            "DELETE FROM playlist_tracks WHERE playlist_id = ?1 AND track_id = ?2",
            params![
                playlist_id.to_bytes().as_slice(),
                track_id.to_bytes().as_slice()
            ],
        )?;
        Ok(())
    }

    pub fn list_playlist_tracks(&self, playlist_id: EntityId) -> Result<Vec<TrackRecord>, DbError> {
        let mut stmt = self.conn().prepare(
            "SELECT t.id, t.title, ar.name, al.title, t.path, t.duration_ms, t.format, al.cover_path
             FROM playlist_tracks pt
             JOIN tracks t ON t.id = pt.track_id
             JOIN artists ar ON ar.id = t.artist_id
             JOIN albums al ON al.id = t.album_id
             WHERE pt.playlist_id = ?1 AND t.is_available = 1
             ORDER BY pt.position ASC",
        )?;

        let rows = stmt.query_map(params![playlist_id.to_bytes().as_slice()], |row| {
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

    /// Trả về `true` nếu bài hát được thêm vào Favorites, `false` nếu bị gỡ bỏ.
    pub fn toggle_favorite(&self, track_id: EntityId) -> Result<bool, DbError> {
        let exists: Option<i64> = self
            .conn()
            .query_row(
                "SELECT 1 FROM favorites WHERE track_id = ?1",
                params![track_id.to_bytes().as_slice()],
                |r| r.get(0),
            )
            .optional()?;

        if exists.is_some() {
            self.conn().execute(
                "DELETE FROM favorites WHERE track_id = ?1",
                params![track_id.to_bytes().as_slice()],
            )?;
            Ok(false)
        } else {
            self.conn().execute(
                "INSERT INTO favorites (track_id) VALUES (?1)",
                params![track_id.to_bytes().as_slice()],
            )?;
            Ok(true)
        }
    }

    pub fn list_favorites(&self) -> Result<Vec<TrackRecord>, DbError> {
        let mut stmt = self.conn().prepare(
            "SELECT t.id, t.title, ar.name, al.title, t.path, t.duration_ms, t.format, al.cover_path
             FROM favorites f
             JOIN tracks t ON t.id = f.track_id
             JOIN artists ar ON ar.id = t.artist_id
             JOIN albums al ON al.id = t.album_id
             WHERE t.is_available = 1
             ORDER BY f.created_at DESC",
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

    pub fn record_playback(
        &self,
        track_id: EntityId,
        listened_ms: u64,
        completed: bool,
    ) -> Result<(), DbError> {
        let id = EntityId::new();
        self.conn().execute(
            "INSERT INTO playback_history (id, track_id, listened_ms, completed)
             VALUES (?1, ?2, ?3, ?4)",
            params![
                id.to_bytes().as_slice(),
                track_id.to_bytes().as_slice(),
                listened_ms as i64,
                if completed { 1_i64 } else { 0_i64 }
            ],
        )?;
        Ok(())
    }

    pub fn list_recent_history(&self, limit: usize) -> Result<Vec<HistoryEntry>, DbError> {
        let mut stmt = self.conn().prepare(
            "SELECT t.id, t.title, ar.name, al.title, t.path, t.duration_ms, t.format, al.cover_path,
                    h.played_at, h.listened_ms, h.completed
             FROM playback_history h
             JOIN tracks t ON t.id = h.track_id
             JOIN artists ar ON ar.id = t.artist_id
             JOIN albums al ON al.id = t.album_id
             WHERE t.is_available = 1
             ORDER BY h.played_at DESC, h.rowid DESC
             LIMIT ?1",
        )?;

        let rows = stmt.query_map(params![limit as i64], |row| {
            let blob: Vec<u8> = row.get(0)?;
            let id = blob_to_id(&blob).map_err(|_| {
                rusqlite::Error::InvalidColumnType(0, "id".into(), rusqlite::types::Type::Blob)
            })?;
            Ok(HistoryEntry {
                track: TrackRecord {
                    id,
                    title: row.get(1)?,
                    artist: row.get(2)?,
                    album: row.get(3)?,
                    path: row.get(4)?,
                    duration_ms: row.get::<_, i64>(5)? as u64,
                    format: row.get(6)?,
                    cover_path: row.get(7)?,
                },
                played_at: row.get(8)?,
                listened_ms: row.get::<_, i64>(9)? as u64,
                completed: row.get::<_, i64>(10)? != 0,
            })
        })?;

        rows.collect::<Result<Vec<_>, _>>().map_err(DbError::from)
    }
}
