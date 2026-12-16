// App per Mac di Gioco Folle!: apre una finestra con il gioco (file in dist-desktop/, inclusi nell'app).
// Nessun server: partite e preferenze restano salvate sul computer. L'unica richiesta in rete è
// il controllo degli aggiornamenti (all'avvio e nelle impostazioni), che scarica da GitHub l'ultima versione.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod update;

fn main() {
    tauri::Builder::default()
        // apre i link esterni (segnalazioni, crediti) nel browser di sistema
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![update::check_update, update::install_update])
        .run(tauri::generate_context!())
        .expect("errore all'avvio di Gioco Folle!");
}
