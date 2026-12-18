use rusqlite::params;
use rustify_core::EntityId;

use crate::{Database, DbError, TrackRecord, blob_to_id};

/// Gấp riêng ký tự `đ`/`Đ` thành `d`/`D` vì FTS5 `remove_diacritics 2` không tự chuyển đổi ký tự này.
pub fn fold_vietnamese_d(input: &str) -> String {
    input
        .chars()
        .map(|c| match c {
            'đ' => 'd',
            'Đ' => 'D',
            other => other,
        })
        .collect()
}

/// Chuyển câu tìm kiếm tự do thành biểu thức tiền tố FTS5 an toàn.
fn build_fts_query(raw: &str) -> Option<String> {
    let folded = fold_vietnamese_d(raw);
    let tokens: Vec<String> = folded
        .split(|c: char| !c.is_alphanumeric())
        .filter(|tok| !tok.is_empty())
        .map(|tok| format!("\"{tok}\"*"))
        .collect();

    if tokens.is_empty() {
        None
    } else {
        Some(tokens.join(" AND "))
    }
}

impl Database {
    pub fn search_tracks(&self, query: &str, limit: usize) -> Result<Vec<TrackRecord>, DbError> {
        let Some(fts_query) = build_fts_query(query) else {
            return Ok(Vec::new());
        };

        let mut stmt = self.conn().prepare(
            "SELECT t.id, t.title, ar.name, al.title, t.path, t.duration_ms, t.format, al.cover_path
             FROM tracks_fts f
             JOIN tracks t ON t.id = ?2 OR lower(hex(t.id)) = lower(replace(f.track_id, '-', ''))
             JOIN artists ar ON ar.id = t.artist_id
             JOIN albums al ON al.id = t.album_id
             WHERE tracks_fts MATCH ?1 AND t.is_available = 1
             ORDER BY bm25(tracks_fts)
             LIMIT ?3",
        )?;

        let dummy: [u8; 0] = [];
        let rows = stmt.query_map(params![fts_query, dummy.as_slice(), limit as i64], |row| {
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

    /// Tiện ích đồng bộ lại một bản ghi FTS5 với `fold_vietnamese_d`.
    pub fn index_track_fts(
        &self,
        track_id: EntityId,
        title: &str,
        artist: &str,
        album: &str,
    ) -> Result<(), DbError> {
        let id_str = track_id.0.to_string();
        self.conn()
            .execute("DELETE FROM tracks_fts WHERE track_id = ?1", params![id_str])?;
        self.conn().execute(
            "INSERT INTO tracks_fts (track_id, title, artist_name, album_title)
             VALUES (?1, ?2, ?3, ?4)",
            params![
                id_str,
                fold_vietnamese_d(title),
                fold_vietnamese_d(artist),
                fold_vietnamese_d(album),
            ],
        )?;
        Ok(())
    }
}
