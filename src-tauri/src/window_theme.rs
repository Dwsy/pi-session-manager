use serde_json::Value;
use tauri::utils::config::Color;
use tauri::{Runtime, Theme, WebviewWindow};

const LIGHT_BACKGROUND: Color = Color(248, 249, 250, 255);
const DARK_BACKGROUND: Color = Color(26, 27, 38, 255);

fn saved_theme() -> Option<String> {
    crate::settings_store::get::<Value>("app_settings")
        .ok()
        .flatten()
        .and_then(|app| app.get("appearance").and_then(|appearance| appearance.get("theme")).and_then(Value::as_str).map(str::to_owned))
}

/// Background used while the webview is still painting. Matching the app's
/// surface avoids the black window frame that WebView2 shows before the first
/// frontend frame.
pub fn background_color() -> Color {
    match saved_theme().as_deref() {
        Some("dark") => DARK_BACKGROUND,
        _ => LIGHT_BACKGROUND,
    }
}

/// Re-apply the background once the window exists. `system` and `custom`
/// themes use the OS window theme, which is the closest signal available
/// before the frontend has loaded the saved theme.
pub fn apply_background<R: Runtime>(window: &WebviewWindow<R>) {
    let color = match saved_theme().as_deref() {
        Some("dark") => DARK_BACKGROUND,
        Some("light") => LIGHT_BACKGROUND,
        _ => match window.theme() {
            Ok(Theme::Dark) => DARK_BACKGROUND,
            _ => LIGHT_BACKGROUND,
        },
    };
    let _ = window.set_background_color(Some(color));
}
