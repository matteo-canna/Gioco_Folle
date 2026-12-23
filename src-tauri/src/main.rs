// App per Mac di Gioco Folle!: apre una finestra con il gioco (file in dist-desktop/, inclusi nell'app).
// Nessun server: partite e preferenze restano salvate sul computer. L'unica richiesta in rete è
// il controllo degli aggiornamenti (all'avvio e nelle impostazioni), che scarica da GitHub l'ultima versione.
// Con il mini lettore di Spotify aperto si scarica anche la copertina della canzone in ascolto.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod spotify;
mod update;

#[tauri::command]
fn lake_power() -> [i32; 3] {
    #[cfg(target_os = "macos")]
    {
        extern "C" {
            fn lake_thermal(speed: *mut i32, scheduler: *mut i32) -> i32;
        }
        let (mut speed, mut scheduler) = (-1, -1);
        // Il bridge scrive solo nei due interi locali e non trattiene i puntatori.
        let state = unsafe { lake_thermal(&mut speed, &mut scheduler) };
        [state, speed, scheduler]
    }
    #[cfg(not(target_os = "macos"))]
    { [-1; 3] }
}

// Mini lettore di Spotify. Fuori dal filo principale: alla prima domanda il Mac aspetta la risposta di chi gioca.
#[tauri::command]
async fn spotify_command(action: String, value: Option<String>) -> String {
    tauri::async_runtime::spawn_blocking(move || spotify::run(&action, value.as_deref().unwrap_or("")))
        .await
        .unwrap_or_else(|_| "error".into())
}

fn main() {
    tauri::Builder::default()
        // apre i link esterni (segnalazioni, crediti) nel browser di sistema
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![lake_power, spotify_command, update::check_update, update::install_update])
        .run(tauri::generate_context!())
        .expect("errore all'avvio di Gioco Folle!");
}
