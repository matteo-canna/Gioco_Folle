// Mini lettore di Spotify (src/ui/spotify.ts): parla con l'app Spotify installata su questo Mac con i comandi
// AppleScript che l'app mette a disposizione. Nessun account collegato, nessuna chiave e nessun servizio in rete.
// La prima volta macOS chiede il permesso (testo in Info.plist, autorizzazione in entitlements.plist).
use std::process::Command;

const SCRIPT: &str = include_str!("spotify.applescript");
const APP: &str = "com.spotify.client";

// Solo comandi conosciuti e valori controllati: niente testo libero nello script.
fn allowed(action: &str, value: &str) -> bool {
    match action {
        "status" | "toggle" | "pause" | "next" | "previous" | "shuffle" | "repeat" => value.is_empty(),
        "volume" => value.parse::<u32>().is_ok_and(|n| n <= 100),
        "seek" => value.parse::<u32>().is_ok_and(|n| n <= 86_400),
        "link" => {
            value.len() <= 120
                && value.starts_with("spotify:")
                && value.chars().all(|c| c.is_ascii_alphanumeric() || c == ':')
        }
        _ => false,
    }
}

// Gli errori di osascript finiscono con il numero tra parentesi, uguale in tutte le lingue.
fn problem(stderr: &str) -> &'static str {
    if stderr.contains("(-1743)") {
        "denied" // permesso negato in Privacy e sicurezza, Automazione
    } else if stderr.contains("(-1728)") || stderr.contains("(-10814)") {
        "missing" // Spotify non è installato
    } else if stderr.contains("(-600)") || stderr.contains("(-609)") {
        "off" // chiuso proprio adesso
    } else {
        "error"
    }
}

pub fn run(action: &str, value: &str) -> String {
    if action == "open" || action == "privacy" {
        let mut open = Command::new("/usr/bin/open");
        if action == "open" {
            open.args(["-g", "-b", APP]); // -g: il gioco resta davanti
        } else {
            open.arg("x-apple.systempreferences:com.apple.preference.security?Privacy_Automation");
        }
        let ok = open.status().is_ok_and(|s| s.success());
        return if ok { "off" } else if action == "open" { "missing" } else { "error" }.into();
    }
    if !allowed(action, value) {
        return "error".into();
    }
    match Command::new("/usr/bin/osascript").args(["-e", SCRIPT, action, value]).output() {
        Ok(out) if out.status.success() => String::from_utf8_lossy(&out.stdout).trim_end_matches('\n').into(),
        Ok(out) => problem(&String::from_utf8_lossy(&out.stderr)).into(),
        Err(_) => "error".into(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn solo_comandi_conosciuti() {
        for (action, value) in [("status", ""), ("next", ""), ("volume", "0"), ("volume", "100"), ("seek", "75"), ("link", "spotify:playlist:37i9dQZF1DX")] {
            assert!(allowed(action, value), "{action} {value}");
        }
        for (action, value) in [("quit", ""), ("next", "x"), ("volume", "101"), ("volume", "-1"), ("seek", "1.5"), ("link", "https://open.spotify.com"), ("link", "spotify:a\" & quit")] {
            assert!(!allowed(action, value), "{action} {value}");
        }
    }

    #[test]
    fn errori_del_mac() {
        assert_eq!(problem("execution error: Non autorizzato a inviare Apple Events a Spotify. (-1743)"), "denied");
        assert_eq!(problem("Can’t get application id \"com.spotify.client\". (-1728)"), "missing");
        assert_eq!(problem("Application isn’t running. (-600)"), "off");
        assert_eq!(problem("boh"), "error");
    }
}
