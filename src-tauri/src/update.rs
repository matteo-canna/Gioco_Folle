// Aggiornamento dell'app per Mac dall'ultima versione pubblicata su GitHub.
// Il workflow .github/workflows/mac.yml, a ogni push su main, mette nella release "mac-latest":
//   - versione.json  {"sha": commit, "version": versione del gioco, "built": data}
//   - GiocoFolle-mac.zip  l'app già pronta (zip fatto con ditto)
// L'app conosce il proprio commit (GITHUB_SHA al momento della build): se è diverso da quello
// pubblicato si aggiorna (all'avvio, nella schermata di caricamento, da sola: vedi src/ui/desktopUpdate.ts).
// Gli indirizzi sono fissi qui, non arrivano dalla pagina.
// Si usano curl e ditto di macOS, così non servono librerie in più.
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Duration;
use tauri::Emitter;

const RELEASE: &str = "https://github.com/matteo-canna/Gioco_Folle/releases/download/mac-latest";

// commit con cui è stata costruita questa app (vuoto se costruita a mano fuori da GitHub)
const BUILD_SHA: Option<&str> = option_env!("GITHUB_SHA");

#[derive(serde::Serialize)]
pub struct UpdateInfo {
    available: bool,
    version: String,
    built: String,
    // byte dello zip (0 se versione.json non lo dice)
    size: u64,
    // impronta SHA-256 dello zip (vuota se versione.json vecchio)
    sha256: String,
    // l'app può sostituirsi da sola (è in una cartella scrivibile, non nel DMG o in prova)
    can_install: bool,
}

// Avanzamento mostrato nella schermata di caricamento: evento "update-progress".
#[derive(Clone, serde::Serialize)]
struct Progress {
    phase: &'static str,
    done: u64,
    total: u64,
}

fn run(cmd: &mut Command, what: &str) -> Result<(), String> {
    let out = cmd.output().map_err(|e| format!("{what}: {e}"))?;
    if out.status.success() {
        Ok(())
    } else {
        Err(format!("{what}: {}", String::from_utf8_lossy(&out.stderr).trim()))
    }
}

// Cartella .app che contiene l'eseguibile in uso (…/Gioco Folle!.app/Contents/MacOS/gioco-folle).
fn app_bundle() -> Result<PathBuf, String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let bundle = exe.ancestors().nth(3).ok_or("percorso dell'app non trovato")?.to_path_buf();
    if bundle.extension().and_then(|e| e.to_str()) != Some("app") {
        return Err("l'app non è in un pacchetto .app (forse è in prova con npm run mac)".into());
    }
    Ok(bundle)
}

// Si può scrivere nella cartella dell'app? (macOS apre in una cartella provvisoria di sola lettura
// le app lanciate direttamente da Download o dal DMG: lì non si può sostituire nulla.)
fn can_replace() -> bool {
    let Ok(bundle) = app_bundle() else { return false };
    if bundle.to_string_lossy().contains("/AppTranslocation/") || bundle.starts_with("/Volumes") {
        return false;
    }
    let Some(parent) = bundle.parent() else { return false };
    let probe = parent.join(format!(".gioco-folle-prova-{}", std::process::id()));
    let ok = std::fs::write(&probe, b"").is_ok();
    let _ = std::fs::remove_file(&probe);
    ok
}

// Controllo veloce: all'avvio non deve far aspettare chi è offline o ha una rete lenta.
#[tauri::command]
pub async fn check_update() -> Result<UpdateInfo, String> {
    let out = Command::new("curl")
        .args(["-fsSL", "--connect-timeout", "4", "--max-time", "8", &format!("{RELEASE}/versione.json")])
        .output()
        .map_err(|e| e.to_string())?;
    if !out.status.success() {
        return Err("versione online non raggiungibile".into());
    }
    let json: serde_json::Value = serde_json::from_slice(&out.stdout).map_err(|e| e.to_string())?;
    let field = |k: &str| json.get(k).and_then(|v| v.as_str()).unwrap_or("").to_string();
    let sha = field("sha");
    Ok(UpdateInfo {
        available: !sha.is_empty() && BUILD_SHA.unwrap_or("") != sha,
        version: field("version"),
        built: field("built"),
        size: json.get("size").and_then(|v| v.as_u64()).unwrap_or(0),
        sha256: field("sha256"),
        can_install: can_replace(),
    })
}

// Trova la prima cartella .app dentro dir.
fn find_app(dir: &Path) -> Option<PathBuf> {
    std::fs::read_dir(dir)
        .ok()?
        .flatten()
        .map(|e| e.path())
        .find(|p| p.extension().and_then(|e| e.to_str()) == Some("app"))
}

// Dimensione dello zip chiedendola a GitHub (se versione.json non la dice): 0 se non si sa.
fn remote_size(url: &str) -> u64 {
    let Ok(out) = Command::new("curl").args(["-fsSIL", "--max-time", "10", url]).output() else { return 0 };
    String::from_utf8_lossy(&out.stdout)
        .lines()
        .filter_map(|l| {
            let (k, v) = l.split_once(':')?;
            k.trim().eq_ignore_ascii_case("content-length").then(|| v.trim().parse::<u64>().ok()).flatten()
        })
        .last()
        .unwrap_or(0)
}

// Verifica l'impronta SHA-256 dello zip scaricato usando shasum di macOS.
fn verify_sha256(zip: &Path, expected: &str) -> Result<(), String> {
    let want = expected.trim().to_ascii_lowercase();
    if want.is_empty() {
        return Ok(());
    }
    let out = Command::new("shasum")
        .args(["-a", "256"])
        .arg(zip)
        .output()
        .map_err(|e| format!("verifica integrità: {e}"))?;
    if !out.status.success() {
        return Err("verifica integrità non riuscita".into());
    }
    let got = String::from_utf8_lossy(&out.stdout)
        .split_whitespace()
        .next()
        .unwrap_or("")
        .to_ascii_lowercase();
    if got != want {
        return Err("archivio corrotto (SHA-256 non corrisponde)".into());
    }
    Ok(())
}

// Scarica l'app nuova (mandando alla pagina l'avanzamento), la mette al posto di quella in uso
// e riapre il gioco. La vecchia viene prima rinominata accanto (stessa cartella): se la copia
// fallisce torna al suo posto.
#[tauri::command]
pub async fn install_update(app: tauri::AppHandle, size: Option<u64>, sha256: Option<String>) -> Result<(), String> {
    // lavoro lungo e bloccante (curl, shasum, ditto): fuori dai thread che servono la finestra
    let handle = app.clone();
    let expected = sha256.unwrap_or_default();
    tauri::async_runtime::spawn_blocking(move || install(&handle, size.unwrap_or(0), &expected))
        .await
        .map_err(|e| e.to_string())??;
    app.exit(0);
    Ok(())
}

fn install(app: &tauri::AppHandle, size: u64, expected_sha256: &str) -> Result<(), String> {
    let report = |phase: &'static str, done: u64, total: u64| {
        let _ = app.emit("update-progress", Progress { phase, done, total });
    };
    let bundle = app_bundle()?;
    let parent = bundle.parent().ok_or("cartella dell'app non trovata")?;
    let tmp = std::env::temp_dir().join(format!("gioco-folle-aggiornamento-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&tmp);
    std::fs::create_dir_all(&tmp).map_err(|e| e.to_string())?;
    let zip = tmp.join("app.zip");
    let url = format!("{RELEASE}/GiocoFolle-mac.zip");
    let total = if size > 0 { size } else { remote_size(&url) };
    report("download", 0, total);
    // curl scarica; intanto si guarda quanto è grande il file per la barra
    let mut child = Command::new("curl")
        .args(["-fsSL", "--connect-timeout", "10", "--max-time", "900", "-o"])
        .arg(&zip)
        .arg(&url)
        .stderr(std::process::Stdio::null())
        .spawn()
        .map_err(|e| format!("download: {e}"))?;
    let status = loop {
        if let Some(st) = child.try_wait().map_err(|e| format!("download: {e}"))? {
            break st;
        }
        let done = std::fs::metadata(&zip).map(|m| m.len()).unwrap_or(0);
        report("download", done, total);
        std::thread::sleep(Duration::from_millis(200));
    };
    if !status.success() {
        let _ = std::fs::remove_dir_all(&tmp);
        return Err("download non riuscito (connessione assente o interrotta)".into());
    }
    let got = std::fs::metadata(&zip).map(|m| m.len()).unwrap_or(0);
    report("download", got, got.max(total));
    if let Err(e) = verify_sha256(&zip, expected_sha256) {
        let _ = std::fs::remove_dir_all(&tmp);
        return Err(e);
    }

    report("install", 0, 0);
    let unpacked = tmp.join("nuova");
    run(Command::new("ditto").args(["-x", "-k"]).arg(&zip).arg(&unpacked), "estrazione")?;
    let fresh = find_app(&unpacked).ok_or("nello zip non c'è l'app")?;

    let backup = parent.join(".Gioco Folle! (versione precedente).app");
    let _ = std::fs::remove_dir_all(&backup);
    std::fs::rename(&bundle, &backup).map_err(|e| format!("non posso sostituire l'app ({e}): spostala in Applicazioni o controlla i permessi"))?;
    if let Err(e) = run(Command::new("ditto").arg(&fresh).arg(&bundle), "copia") {
        let _ = std::fs::remove_dir_all(&bundle);
        let _ = std::fs::rename(&backup, &bundle);
        return Err(e);
    }
    let _ = std::fs::remove_dir_all(&backup);
    let _ = std::fs::remove_dir_all(&tmp);
    report("restart", 0, 0);
    // riapre l'app nuova appena questa si è chiusa davvero (altrimenti "open" riporterebbe in primo piano la vecchia)
    let _ = Command::new("sh")
        .arg("-c")
        .arg("while kill -0 \"$1\" 2>/dev/null; do sleep 0.2; done; sleep 0.3; open \"$0\"")
        .arg(&bundle)
        .arg(std::process::id().to_string())
        .spawn();
    // un attimo per far vedere "Riapro il gioco…"
    std::thread::sleep(Duration::from_millis(600));
    Ok(())
}
