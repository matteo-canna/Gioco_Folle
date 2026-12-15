// Aggiornamento dell'app per Mac dall'ultima versione pubblicata su GitHub.
// Il workflow .github/workflows/mac.yml, a ogni push su main, mette nella release "mac-latest":
//   - versione.json  {"sha": commit, "version": versione del gioco, "built": data}
//   - GiocoFolle-mac.zip  l'app già pronta (zip fatto con ditto)
// L'app conosce il proprio commit (GITHUB_SHA al momento della build): se è diverso da quello
// pubblicato propone l'aggiornamento. Gli indirizzi sono fissi qui, non arrivano dalla pagina.
// Si usano curl e ditto di macOS, così non servono librerie in più.
use std::path::{Path, PathBuf};
use std::process::Command;

const RELEASE: &str = "https://github.com/matteo-canna/Gioco_Folle/releases/download/mac-latest";

// commit con cui è stata costruita questa app (vuoto se costruita a mano fuori da GitHub)
const BUILD_SHA: Option<&str> = option_env!("GITHUB_SHA");

#[derive(serde::Serialize)]
pub struct UpdateInfo {
    available: bool,
    version: String,
    built: String,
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

#[tauri::command]
pub async fn check_update() -> Result<UpdateInfo, String> {
    let out = Command::new("curl")
        .args(["-fsSL", "--max-time", "20", &format!("{RELEASE}/versione.json")])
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

// Scarica l'app nuova, la mette al posto di quella in uso e riapre il gioco.
// La vecchia viene prima rinominata accanto (stessa cartella): se la copia fallisce torna al suo posto.
#[tauri::command]
pub async fn install_update(app: tauri::AppHandle) -> Result<(), String> {
    let bundle = app_bundle()?;
    let parent = bundle.parent().ok_or("cartella dell'app non trovata")?;
    let tmp = std::env::temp_dir().join(format!("gioco-folle-aggiornamento-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&tmp);
    std::fs::create_dir_all(&tmp).map_err(|e| e.to_string())?;
    let zip = tmp.join("app.zip");
    run(
        Command::new("curl").args(["-fsSL", "--max-time", "600", "-o"]).arg(&zip).arg(format!("{RELEASE}/GiocoFolle-mac.zip")),
        "download",
    )?;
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
    // riapre l'app nuova appena questa si chiude
    let _ = Command::new("sh")
        .arg("-c")
        .arg("sleep 1; open \"$0\"")
        .arg(&bundle)
        .spawn();
    app.exit(0);
    Ok(())
}
