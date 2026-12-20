// App per Mac di Gioco Folle!: apre una finestra con il gioco (file in dist-desktop/, inclusi nell'app).
// Nessun server: partite e preferenze restano salvate sul computer. L'unica richiesta in rete è
// il controllo degli aggiornamenti (all'avvio e nelle impostazioni), che scarica da GitHub l'ultima versione.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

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

fn main() {
    tauri::Builder::default()
        // apre i link esterni (segnalazioni, crediti) nel browser di sistema
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![lake_power, update::check_update, update::install_update])
        .run(tauri::generate_context!())
        .expect("errore all'avvio di Gioco Folle!");
}
