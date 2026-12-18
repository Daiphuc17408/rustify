use std::io::{Read, Write};
use std::net::TcpListener;
use std::sync::OnceLock;
use std::thread;

static EMBED_PORT: OnceLock<u16> = OnceLock::new();

pub fn start_embed_server() -> u16 {
    *EMBED_PORT.get_or_init(|| {
        let listener = TcpListener::bind("127.0.0.1:0").expect("bind loopback");
        let port = listener.local_addr().expect("local addr").port();
        thread::spawn(move || {
            for stream in listener.incoming().flatten() {
                handle(stream);
            }
        });
        port
    })
}

fn sanitize_id(raw: &str) -> String {
    raw.chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
        .take(64)
        .collect()
}

fn handle(mut stream: std::net::TcpStream) {
    let mut buf = [0u8; 2048];
    let n = match stream.read(&mut buf) {
        Ok(n) if n > 0 => n,
        _ => return,
    };
    let req = String::from_utf8_lossy(&buf[..n]);
    let first_line = req.lines().next().unwrap_or("");
    let path = first_line.split_whitespace().nth(1).unwrap_or("/");
    let query = path.split_once('?').map(|(_, q)| q).unwrap_or("");

    let mut video_id = String::new();
    let mut list_id = String::new();
    for pair in query.split('&') {
        if let Some((k, v)) = pair.split_once('=') {
            match k {
                "v" => video_id = sanitize_id(v),
                "list" => list_id = sanitize_id(v),
                _ => {}
            }
        }
    }

    let iframe_src = if !list_id.is_empty() {
        format!("https://www.youtube.com/embed?listType=playlist&list={list_id}&autoplay=1")
    } else if !video_id.is_empty() {
        format!("https://www.youtube.com/embed/{video_id}?autoplay=1&rel=0")
    } else {
        let _ = stream.write_all(b"HTTP/1.1 400 Bad Request
Content-Length: 0

");
        return;
    };

    let body = format!(
        r#"<!doctype html>
<html><head>
<meta charset="utf-8">
<meta name="referrer" content="strict-origin-when-cross-origin">
<style>html,body,iframe{{margin:0;padding:0;width:100%;height:100%;background:#000;border:0;overflow:hidden;}}</style>
</head><body>
<iframe src="{iframe_src}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>
</body></html>"#
    );

    let resp = format!(
        "HTTP/1.1 200 OK
Content-Type: text/html; charset=utf-8
Referrer-Policy: strict-origin-when-cross-origin
Content-Length: {}
Connection: close

{}",
        body.len(),
        body
    );
    let _ = stream.write_all(resp.as_bytes());
}
