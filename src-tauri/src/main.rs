#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[cfg(not(debug_assertions))]
fn scrub_webview_debug_env() {
    // Strip WebView2/Tauri debugging and binary-override env vars in release builds
    // before Tauri initializes the runtime or spawns worker threads.
    for key in [
        "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS",
        "WEBVIEW2_BROWSER_EXECUTABLE_FOLDER",
        "WEBVIEW2_WAIT_FOR_SCRIPT_DEBUGGER",
        "WEBVIEW2_INSPECT_ELEMENT",
        "TAURI_DEV_HOST",
    ] {
        std::env::remove_var(key);
    }
}

fn main() {
    #[cfg(not(debug_assertions))]
    scrub_webview_debug_env();

    pullmydesk_lib::run()
}
