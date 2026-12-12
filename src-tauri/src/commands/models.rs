use std::process::{Command, Stdio};
use std::time::Instant;
#[cfg(feature = "gui")]
use tauri::Emitter;
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::process::Command as TokioCommand;

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
pub struct ModelInfo {
    pub provider: String,
    pub model: String,
    pub available: bool,
    pub tested: bool,
    pub last_test_time: Option<String>,
    pub response_time: Option<f64>,
    pub status: String,
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
pub struct ModelTestResult {
    pub provider: String,
    pub model: String,
    pub time: f64,
    pub output: String,
    pub status: String,
    pub error_msg: Option<String>,
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ModelTextResponse {
    pub text: String,
    pub provider: String,
    pub model: String,
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ModelTextStreamEvent {
    pub r#type: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub delta: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub response: Option<ModelTextResponse>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

pub async fn invoke_model_text(system_prompt: String, prompt: String, provider: Option<String>, model: Option<String>, reasoning: Option<String>) -> Result<ModelTextResponse, String> {
    let mut response = run_pi_model_text(system_prompt, prompt, provider, model, reasoning, false, |_| {}).await?;
    response.text = response.text.trim().to_string();
    Ok(response)
}

#[cfg(feature = "gui")]
pub async fn invoke_model_text_stream(app_state: crate::app_state::SharedAppState, request_id: String, system_prompt: String, prompt: String, provider: Option<String>, model: Option<String>, reasoning: Option<String>) -> Result<ModelTextResponse, String> {
    let event_name = format!("psm-ai-stream:{request_id}");
    let delta_app = app_state.app_handle.clone();
    let delta_event_name = event_name.clone();
    let result = run_pi_model_text(system_prompt, prompt, provider, model, reasoning, true, move |delta| {
        let _ = delta_app.emit(&delta_event_name, ModelTextStreamEvent { r#type: "delta".to_string(), delta: Some(delta.to_string()), response: None, error: None });
    })
    .await;

    match result {
        Ok(mut response) => {
            response.text = response.text.trim().to_string();
            app_state.app_handle.emit(&event_name, ModelTextStreamEvent { r#type: "done".to_string(), delta: None, response: Some(response.clone()), error: None }).map_err(|error| format!("Failed to emit model stream completion: {error}"))?;
            Ok(response)
        }
        Err(error) => {
            let _ = app_state.app_handle.emit(&event_name, ModelTextStreamEvent { r#type: "error".to_string(), delta: None, response: None, error: Some(error.clone()) });
            Err(error)
        }
    }
}

/// Run one nonstreaming Pi agent model turn and return its terminal `AssistantMessage`.
///
/// `request` carries the agent's full message history, tool definitions, and optional
/// `sessionId`. Tool calls come back untouched so the caller's agent owns the tool loop.
/// Provider failures return the message with `stopReason: "error"`; helper failures are `Err`.
pub async fn invoke_model_agent(mut request: serde_json::Value) -> Result<serde_json::Value, String> {
    // Reuse the agent event protocol of the stream route and keep only its terminal message.
    let payload = request.as_object_mut().ok_or("Agent model request must be an object")?;
    payload.insert("stream".into(), true.into());
    payload.insert("protocol".into(), "pi-agent".into());
    run_pi_model_agent_helper(pi_model_text_script_path()?, request, |_| {}).await
}

#[cfg(feature = "gui")]
pub async fn invoke_model_agent_stream(app_state: crate::app_state::SharedAppState, request_id: String, mut request: serde_json::Value) -> Result<serde_json::Value, String> {
    let event_name = format!("psm-ai-stream:{request_id}");
    request["stream"] = serde_json::Value::Bool(true);
    request["protocol"] = serde_json::Value::String("pi-agent".to_string());

    let delta_app = app_state.app_handle.clone();
    let delta_event_name = event_name.clone();
    let result = run_pi_model_agent_stream(request, move |event| {
        let _ = delta_app.emit(&delta_event_name, event.clone());
    })
    .await;

    match result {
        Ok(response) => Ok(response),
        Err(error) => {
            let _ = app_state.app_handle.emit(&event_name, ModelTextStreamEvent { r#type: "error".to_string(), delta: None, response: None, error: Some(error.clone()) });
            Err(error)
        }
    }
}

async fn run_pi_model_text<F>(system_prompt: String, prompt: String, provider: Option<String>, model: Option<String>, reasoning: Option<String>, stream: bool, mut on_delta: F) -> Result<ModelTextResponse, String>
where
    F: FnMut(&str) + Send,
{
    let script = pi_model_text_script_path()?;
    let mut child = pi_model_helper_command(&script).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn().map_err(|error| format!("Failed to start Pi AI SDK helper: {error}"))?;

    let request = serde_json::json!({
        "systemPrompt": system_prompt,
        "prompt": prompt,
        "provider": provider,
        "model": model,
        "reasoning": reasoning,
        "stream": stream,
    });

    if let Some(mut stdin) = child.stdin.take() {
        stdin.write_all(request.to_string().as_bytes()).await.map_err(|error| format!("Failed to write Pi AI request: {error}"))?;
    }

    let stdout = child.stdout.take().ok_or_else(|| "Pi AI helper did not expose stdout".to_string())?;
    let mut lines = BufReader::new(stdout).lines();
    let mut final_response: Option<ModelTextResponse> = None;
    let mut helper_error: Option<String> = None;

    while let Some(line) = lines.next_line().await.map_err(|error| format!("Failed to read Pi AI helper output: {error}"))? {
        if line.trim().is_empty() {
            continue;
        }
        let event: ModelTextStreamEvent = serde_json::from_str(&line).map_err(|error| format!("Invalid Pi AI helper event: {error}. Raw: {line}"))?;
        match event.r#type.as_str() {
            "delta" => {
                if let Some(delta) = event.delta.as_deref() {
                    on_delta(delta);
                }
            }
            "done" => {
                final_response = event.response;
            }
            "error" => {
                helper_error = event.error;
            }
            _ => {}
        }
    }

    let output = child.wait_with_output().await.map_err(|error| format!("Failed to wait for Pi AI helper: {error}"))?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(helper_error.or(if stderr.is_empty() { None } else { Some(stderr) }).unwrap_or_else(|| format!("Pi AI helper exited with {}", output.status)));
    }

    final_response.ok_or_else(|| helper_error.unwrap_or_else(|| "Pi AI helper did not return a final response".to_string()))
}

#[cfg(feature = "gui")]
async fn run_pi_model_agent_stream<F>(request: serde_json::Value, on_event: F) -> Result<serde_json::Value, String>
where
    F: FnMut(&serde_json::Value) + Send,
{
    match pi_model_text_script_path() {
        Ok(script) => run_pi_model_agent_helper(script, request, on_event).await,
        Err(helper_error) => {
            // The installed Pi CLI cannot take tool definitions, so an agent run
            // with tools has to fail with the reason the SDK helper is missing.
            if request.get("tools").and_then(serde_json::Value::as_array).is_some_and(|tools| !tools.is_empty()) {
                return Err(format!("PSM agent tools require the Pi AI SDK helper, which is unavailable: {helper_error}. The installed Pi CLI fallback cannot run agent tools."));
            }
            log::warn!("Pi AI SDK helper unavailable ({helper_error}); falling back to the installed Pi CLI");
            run_pi_cli_agent_stream(request, on_event).await
        }
    }
}

async fn run_pi_model_agent_helper<F>(script: std::path::PathBuf, request: serde_json::Value, mut on_event: F) -> Result<serde_json::Value, String>
where
    F: FnMut(&serde_json::Value) + Send,
{
    let mut child = pi_model_helper_command(&script).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn().map_err(|error| format!("Failed to start Pi AI SDK helper: {error}"))?;

    if let Some(mut stdin) = child.stdin.take() {
        stdin.write_all(request.to_string().as_bytes()).await.map_err(|error| format!("Failed to write Pi AI request: {error}"))?;
    }

    let stdout = child.stdout.take().ok_or_else(|| "Pi AI helper did not expose stdout".to_string())?;
    let mut lines = BufReader::new(stdout).lines();
    let mut final_response: Option<serde_json::Value> = None;
    let mut helper_error: Option<String> = None;

    while let Some(line) = lines.next_line().await.map_err(|error| format!("Failed to read Pi AI helper output: {error}"))? {
        if line.trim().is_empty() {
            continue;
        }
        let event: serde_json::Value = serde_json::from_str(&line).map_err(|error| format!("Invalid Pi AI helper event: {error}. Raw: {line}"))?;
        match event.get("type").and_then(|value| value.as_str()) {
            Some("done") => {
                final_response = event.get("message").cloned().or_else(|| event.get("response").cloned());
            }
            Some("error") => {
                final_response = event.get("error").cloned();
                helper_error = event.get("error").and_then(|value| value.as_str().map(str::to_string).or_else(|| value.get("errorMessage").and_then(|message| message.as_str()).map(str::to_string)));
            }
            _ => {}
        }
        on_event(&event);
    }

    let output = child.wait_with_output().await.map_err(|error| format!("Failed to wait for Pi AI helper: {error}"))?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(helper_error.or(if stderr.is_empty() { None } else { Some(stderr) }).unwrap_or_else(|| format!("Pi AI helper exited with {}", output.status)));
    }

    final_response.ok_or_else(|| "Pi AI helper did not return a final message".to_string())
}

#[cfg(feature = "gui")]
fn pi_cli_request_string(request: &serde_json::Value, key: &str) -> Option<String> {
    request.get(key).and_then(serde_json::Value::as_str).map(str::trim).filter(|value| !value.is_empty()).map(str::to_string)
}

#[cfg(feature = "gui")]
fn pi_cli_text_delta(event: &serde_json::Value) -> Option<&str> {
    if event.get("type").and_then(serde_json::Value::as_str) != Some("message_update") {
        return None;
    }
    let update = event.get("assistantMessageEvent")?;
    if update.get("type").and_then(serde_json::Value::as_str) != Some("text_delta") {
        return None;
    }
    update.get("delta").and_then(serde_json::Value::as_str)
}

#[cfg(feature = "gui")]
fn pi_cli_assistant_error(event: &serde_json::Value) -> Option<&str> {
    if event.get("type").and_then(serde_json::Value::as_str) != Some("message_end") {
        return None;
    }
    let message = event.get("message")?;
    if message.get("role").and_then(serde_json::Value::as_str) != Some("assistant") || message.get("stopReason").and_then(serde_json::Value::as_str) != Some("error") {
        return None;
    }
    message.get("errorMessage").and_then(serde_json::Value::as_str)
}

#[cfg(feature = "gui")]
async fn run_pi_cli_agent_stream<F>(request: serde_json::Value, mut on_event: F) -> Result<serde_json::Value, String>
where
    F: FnMut(&serde_json::Value) + Send,
{
    let system_prompt = pi_cli_request_string(&request, "systemPrompt").unwrap_or_default();
    let prompt = pi_cli_request_string(&request, "prompt").unwrap_or_default();
    let provider = pi_cli_request_string(&request, "provider");
    let model = pi_cli_request_string(&request, "model");
    let reasoning = pi_cli_request_string(&request, "reasoning");

    let mut args = vec!["--mode".to_string(), "json".to_string(), "--print".to_string(), "--no-session".to_string(), "--no-tools".to_string(), "--no-skills".to_string(), "--no-extensions".to_string(), "--system-prompt".to_string(), system_prompt];
    if let Some(value) = provider.as_deref() {
        args.extend(["--provider".to_string(), value.to_string()]);
    }
    if let Some(value) = model.as_deref() {
        args.extend(["--model".to_string(), value.to_string()]);
    }
    if let Some(value) = reasoning.as_deref() {
        args.extend(["--thinking".to_string(), value.to_string()]);
    }
    args.extend(["--".to_string(), prompt]);

    let mut child = None;
    let mut spawn_errors = Vec::new();
    for command in ["pi", "omp"] {
        match TokioCommand::new(command).args(&args).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn() {
            Ok(process) => {
                child = Some(process);
                break;
            }
            Err(error) => spawn_errors.push(format!("{command}: {error}")),
        }
    }
    let mut child = child.ok_or_else(|| format!("Failed to start installed Pi CLI: {}", spawn_errors.join("; ")))?;

    let stdout = child.stdout.take().ok_or_else(|| "Installed Pi CLI did not expose stdout".to_string())?;
    let mut lines = BufReader::new(stdout).lines();
    let mut text = String::new();
    let mut agent_error: Option<String> = None;

    while let Some(line) = lines.next_line().await.map_err(|error| format!("Failed to read installed Pi CLI output: {error}"))? {
        if line.trim().is_empty() {
            continue;
        }
        let event: serde_json::Value = serde_json::from_str(&line).map_err(|error| format!("Invalid installed Pi CLI event: {error}. Raw: {line}"))?;
        if let Some(delta) = pi_cli_text_delta(&event) {
            text.push_str(delta);
            on_event(&serde_json::json!({ "type": "delta", "delta": delta }));
        }
        if let Some(error) = pi_cli_assistant_error(&event) {
            agent_error = Some(error.to_string());
        }
    }

    let output = child.wait_with_output().await.map_err(|error| format!("Failed to wait for installed Pi CLI: {error}"))?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(if stderr.is_empty() { format!("Installed Pi CLI exited with {}", output.status) } else { stderr });
    }
    if let Some(error) = agent_error {
        return Err(error);
    }

    let response = serde_json::json!({
        "text": text,
        "provider": provider.unwrap_or_default(),
        "model": model.unwrap_or_default(),
    });
    on_event(&serde_json::json!({ "type": "done", "response": response.clone() }));
    Ok(response)
}

const PI_MODEL_TEXT_SCRIPT_REL: &str = "scripts/pi-model-text.mjs";

fn pi_model_text_script_path() -> Result<std::path::PathBuf, String> {
    find_pi_model_text_script(std::env::var_os("PSM_PI_MODEL_TEXT_SCRIPT").map(std::path::PathBuf::from), &script_search_roots()).ok_or_else(|| format!("Pi AI SDK helper not found at {PI_MODEL_TEXT_SCRIPT_REL} (checked PSM_PI_MODEL_TEXT_SCRIPT, cwd, and executable-relative locations)"))
}

/// Probe roots for the helper script: the process cwd (dev flows), then
/// executable-relative locations (packaged CLI / macOS .app bundles).
fn script_search_roots() -> Vec<std::path::PathBuf> {
    let mut roots: Vec<std::path::PathBuf> = Vec::new();
    if let Ok(cwd) = std::env::current_dir() {
        roots.push(cwd.clone());
        if let Some(parent) = cwd.parent() {
            roots.push(parent.to_path_buf());
        }
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(exe_dir) = exe.parent() {
            roots.push(exe_dir.to_path_buf());
            if let Some(parent) = exe_dir.parent() {
                roots.push(parent.to_path_buf());
            }
            // macOS bundle layout: <App>.app/Contents/MacOS/<binary>
            if exe_dir.file_name().and_then(|name| name.to_str()) == Some("MacOS") {
                if let Some(contents) = exe_dir.parent() {
                    roots.push(contents.join("Resources"));
                }
            }
        }
    }
    roots
}

fn find_pi_model_text_script(explicit: Option<std::path::PathBuf>, roots: &[std::path::PathBuf]) -> Option<std::path::PathBuf> {
    if let Some(path) = explicit {
        if path.is_file() {
            return Some(path);
        }
    }
    roots.iter().map(|root| root.join(PI_MODEL_TEXT_SCRIPT_REL)).find(|path| path.is_file())
}

const PI_SDK_PACKAGE_REL: &str = "node_modules/@earendil-works/pi-coding-agent/package.json";
const PI_SDK_ENTRY_REL: &str = "node_modules/@earendil-works/pi-coding-agent/dist/index.js";

/// Build the `node <helper>` command for the Pi AI SDK helper.
///
/// A packaged app has no `node_modules` next to the bundled helper and often
/// no `node` on the minimal PATH a GUI launch inherits, so both are resolved
/// from the user's Pi installation before spawning.
fn pi_model_helper_command(script: &std::path::Path) -> TokioCommand {
    let mut command = TokioCommand::new(resolve_node_binary());
    command.arg(script);
    if let Some(entry) = pi_sdk_entry_for(script) {
        command.env("PSM_PI_SDK_ENTRY", entry);
    }
    command
}

/// Point the helper at the installed Pi SDK only when its own location cannot
/// resolve the bare `@earendil-works/pi-coding-agent` import (a dev checkout
/// keeps using the workspace dependency).
fn pi_sdk_entry_for(script: &std::path::Path) -> Option<std::path::PathBuf> {
    if script_resolves_bare_sdk(script) {
        return None;
    }
    resolve_installed_pi_sdk_entry()
}

/// Whether Node would resolve the bare SDK import from `script`'s own
/// `node_modules` chain.
fn script_resolves_bare_sdk(script: &std::path::Path) -> bool {
    script.parent().is_some_and(|dir| dir.ancestors().any(|ancestor| ancestor.join(PI_SDK_PACKAGE_REL).is_file()))
}

/// Node binary used to run the helper: `PSM_NODE_BIN`, then Pi's managed Node,
/// then PATH, then the usual install locations.
fn resolve_node_binary() -> std::path::PathBuf {
    if let Some(explicit) = std::env::var_os("PSM_NODE_BIN").map(std::path::PathBuf::from) {
        if explicit.is_file() {
            return explicit;
        }
    }

    for dir in pi_node_bin_dirs() {
        if let Some(found) = executable_in_dir(&dir, "node") {
            return found;
        }
    }

    if let Some(found) = find_on_path("node") {
        return found;
    }

    // A GUI launch inherits a minimal PATH, so probe the usual install prefixes.
    for fixed in ["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin"] {
        if let Some(found) = executable_in_dir(std::path::Path::new(fixed), "node") {
            return found;
        }
    }

    std::path::PathBuf::from("node")
}

/// Directories Pi's installer puts its managed Node in (not on PATH by design).
fn pi_node_bin_dirs() -> Vec<std::path::PathBuf> {
    let mut dirs = Vec::new();
    for data_root in xdg_data_roots() {
        let pi_node = data_root.join("pi-node");
        dirs.push(pi_node.join("current").join("bin"));
        // Versioned installs sit next to `current`; newest first.
        let mut versioned: Vec<std::path::PathBuf> = std::fs::read_dir(&pi_node).into_iter().flatten().flatten().filter(|entry| entry.path().is_dir()).map(|entry| entry.path().join("bin")).collect();
        versioned.sort_by_key(|dir| std::cmp::Reverse(path_version_key(dir)));
        dirs.extend(versioned);
    }
    dirs
}

fn xdg_data_roots() -> Vec<std::path::PathBuf> {
    let mut roots = Vec::new();
    if let Some(explicit) = std::env::var_os("XDG_DATA_HOME").map(std::path::PathBuf::from).filter(|path| path.is_absolute()) {
        roots.push(explicit);
    }
    if let Some(home) = home_dir() {
        let fallback = home.join(".local").join("share");
        if !roots.contains(&fallback) {
            roots.push(fallback);
        }
    }
    roots
}

fn home_dir() -> Option<std::path::PathBuf> {
    std::env::var_os("HOME").map(std::path::PathBuf::from).filter(|path| !path.as_os_str().is_empty())
}

/// Entry file of the user's installed `@earendil-works/pi-coding-agent`, newest
/// version first. Returns `None` when no Pi installation can be located.
fn resolve_installed_pi_sdk_entry() -> Option<std::path::PathBuf> {
    if let Some(explicit) = std::env::var_os("PSM_PI_SDK_ENTRY").map(std::path::PathBuf::from) {
        if explicit.is_file() {
            return Some(explicit);
        }
    }

    let mut entries: Vec<std::path::PathBuf> = Vec::new();
    for root in pi_sdk_probe_roots() {
        entries.extend(sdk_entries_under(&root));
    }
    entries.sort_by_key(|entry| std::cmp::Reverse(sdk_version(entry)));
    entries.into_iter().next()
}

/// Roots that may contain an installed Pi SDK: the directories around every
/// `pi` executable we can find, plus Pi's managed release layouts.
fn pi_sdk_probe_roots() -> Vec<std::path::PathBuf> {
    let mut roots: Vec<std::path::PathBuf> = Vec::new();

    let mut pi_paths: Vec<std::path::PathBuf> = find_on_path("pi").into_iter().collect();
    if let Some(home) = home_dir() {
        pi_paths.push(home.join(".local").join("bin").join("pi"));
        pi_paths.push(home.join(".pi").join("agent").join("bin").join("pi"));
    }
    for fixed in ["/opt/homebrew/bin/pi", "/usr/local/bin/pi"] {
        pi_paths.push(std::path::PathBuf::from(fixed));
    }

    for path in pi_paths {
        // Probe both the symlink and its target: launchers are shell wrappers
        // that stay put, while npm bins resolve into the package directory.
        roots.push(path.clone());
        if let Ok(resolved) = std::fs::canonicalize(&path) {
            if resolved != path {
                roots.push(resolved);
            }
        }
    }

    // Managed installs keep releases in versioned directories the launcher
    // picks from, so the `pi` path alone does not reveal them.
    let mut release_roots: Vec<std::path::PathBuf> = Vec::new();
    if let Some(agent_dir) = std::env::var_os("PI_CODING_AGENT_DIR").map(std::path::PathBuf::from).filter(|path| path.is_absolute()) {
        release_roots.push(agent_dir.join("install").join("releases"));
    }
    if let Some(home) = home_dir() {
        release_roots.push(home.join(".pi").join("agent").join("install").join("releases"));
    }
    for data_root in xdg_data_roots() {
        release_roots.push(data_root.join("pi-managed").join("pi-cli"));
    }
    for root in release_roots {
        roots.extend(child_dirs(&root));
    }

    roots
}

fn child_dirs(root: &std::path::Path) -> Vec<std::path::PathBuf> {
    std::fs::read_dir(root).into_iter().flatten().flatten().map(|entry| entry.path()).filter(|path| path.is_dir()).collect()
}

/// SDK entries reachable from `root`, covering both `node_modules` and global
/// `lib/node_modules` layouts.
fn sdk_entries_under(root: &std::path::Path) -> Vec<std::path::PathBuf> {
    let mut entries = Vec::new();
    for ancestor in root.ancestors().take(8) {
        for prefix in [std::path::PathBuf::new(), std::path::PathBuf::from("lib")] {
            let entry = ancestor.join(prefix).join(PI_SDK_ENTRY_REL);
            if entry.is_file() && !entries.contains(&entry) {
                entries.push(entry);
            }
        }
    }
    entries
}

fn sdk_version(entry: &std::path::Path) -> Vec<u64> {
    let package = entry.parent().and_then(|dist| dist.parent()).map(|package| package.join("package.json"));
    let version = package.and_then(|path| std::fs::read_to_string(path).ok()).and_then(|raw| serde_json::from_str::<serde_json::Value>(&raw).ok()).and_then(|json| json.get("version").and_then(serde_json::Value::as_str).map(str::to_string)).unwrap_or_default();
    version_key(&version)
}

fn path_version_key(path: &std::path::Path) -> Vec<u64> {
    version_key(path.file_name().and_then(|name| name.to_str()).unwrap_or_default())
}

/// Numeric segments of a version-ish string, for newest-first ordering.
fn version_key(raw: &str) -> Vec<u64> {
    raw.split(|c: char| !c.is_ascii_digit()).filter(|part| !part.is_empty()).filter_map(|part| part.parse::<u64>().ok()).collect()
}

fn executable_in_dir(dir: &std::path::Path, name: &str) -> Option<std::path::PathBuf> {
    for candidate in executable_names(name) {
        let path = dir.join(candidate);
        if path.is_file() {
            return Some(path);
        }
    }
    None
}

fn find_on_path(name: &str) -> Option<std::path::PathBuf> {
    let path_var = std::env::var_os("PATH")?;
    std::env::split_paths(&path_var).find_map(|dir| executable_in_dir(&dir, name))
}

fn executable_names(name: &str) -> Vec<String> {
    #[cfg(windows)]
    {
        let path_ext = std::env::var("PATHEXT").unwrap_or_else(|_| ".COM;.EXE;.BAT;.CMD".to_string());
        let mut names: Vec<String> = path_ext.split(';').filter(|ext| !ext.trim().is_empty()).map(|ext| format!("{name}{ext}")).collect();
        names.push(name.to_string());
        names
    }
    #[cfg(not(windows))]
    {
        vec![name.to_string()]
    }
}

#[cfg(test)]
mod sdk_resolution_tests {
    use super::{script_resolves_bare_sdk, sdk_entries_under, version_key, PI_SDK_ENTRY_REL};
    use std::path::{Path, PathBuf};

    fn make_sdk(root: &Path, version: &str) -> PathBuf {
        let package = root.join("node_modules/@earendil-works/pi-coding-agent");
        std::fs::create_dir_all(package.join("dist")).expect("create package dir");
        std::fs::write(package.join("package.json"), format!("{{\"version\":\"{version}\"}}")).expect("write package.json");
        let entry = package.join("dist/index.js");
        std::fs::write(&entry, "// sdk").expect("write entry");
        entry
    }

    #[test]
    fn bare_sdk_resolution_follows_the_script_node_modules_chain() {
        let root = tempfile::tempdir().expect("tempdir");
        make_sdk(root.path(), "0.85.1");
        let script = root.path().join("scripts/pi-model-text.mjs");
        std::fs::create_dir_all(script.parent().unwrap()).expect("create scripts dir");
        std::fs::write(&script, "// helper").expect("write script");

        assert!(script_resolves_bare_sdk(&script));
    }

    #[test]
    fn bare_sdk_resolution_is_false_for_a_bundled_script() {
        let root = tempfile::tempdir().expect("tempdir");
        let script = root.path().join("Contents/Resources/scripts/pi-model-text.mjs");
        std::fs::create_dir_all(script.parent().unwrap()).expect("create scripts dir");
        std::fs::write(&script, "// helper").expect("write script");

        assert!(!script_resolves_bare_sdk(&script));
    }

    #[test]
    fn finds_sdk_entries_in_both_node_modules_layouts() {
        let local = tempfile::tempdir().expect("tempdir");
        let local_entry = make_sdk(local.path(), "1.4.0");

        let global = tempfile::tempdir().expect("tempdir");
        let global_root = global.path().join("lib");
        std::fs::create_dir_all(&global_root).expect("create lib dir");
        let global_entry = make_sdk(&global_root, "1.8.0");

        let found = sdk_entries_under(local.path());
        assert!(found.contains(&local_entry), "expected {PI_SDK_ENTRY_REL} under {local:?}, got {found:?}");

        let found = sdk_entries_under(&global_root);
        assert!(found.contains(&global_entry), "expected lib/{PI_SDK_ENTRY_REL} under {global_root:?}, got {found:?}");
    }

    #[test]
    fn version_key_orders_numeric_segments() {
        assert!(version_key("1.8.0") > version_key("1.4.0"));
        assert!(version_key("0.85.1") < version_key("1.0.0"));
        assert_eq!(version_key("1.4.0"), vec![1, 4, 0]);
    }
}

#[cfg(test)]
mod script_path_tests {
    use super::{find_pi_model_text_script, PI_MODEL_TEXT_SCRIPT_REL};

    fn make_script_root(label: &str) -> tempfile::TempDir {
        let dir = tempfile::tempdir().expect("tempdir");
        let scripts = dir.path().join("scripts");
        std::fs::create_dir_all(&scripts).expect("create scripts dir");
        std::fs::write(scripts.join("pi-model-text.mjs"), format!("// {label}")).expect("write script");
        dir
    }

    #[test]
    fn explicit_override_wins_even_when_roots_have_nothing() {
        let root = make_script_root("override");
        let explicit = root.path().join(PI_MODEL_TEXT_SCRIPT_REL);
        let found = find_pi_model_text_script(Some(explicit.clone()), &[]);
        assert_eq!(found, Some(explicit));
    }

    #[test]
    fn explicit_override_must_exist_or_fall_through() {
        let root = make_script_root("fallback");
        let missing = root.path().join("missing.mjs");
        let found = find_pi_model_text_script(Some(missing), &[root.path().to_path_buf()]);
        assert_eq!(found, Some(root.path().join(PI_MODEL_TEXT_SCRIPT_REL)));
    }

    #[test]
    fn probes_roots_in_order_and_skips_missing_ones() {
        let empty = tempfile::tempdir().expect("tempdir");
        let with_script = make_script_root("ordered");
        let found = find_pi_model_text_script(None, &[empty.path().to_path_buf(), with_script.path().to_path_buf()]);
        assert_eq!(found, Some(with_script.path().join(PI_MODEL_TEXT_SCRIPT_REL)));
    }

    #[test]
    fn returns_none_when_the_script_is_nowhere() {
        let empty = tempfile::tempdir().expect("tempdir");
        assert_eq!(find_pi_model_text_script(None, &[empty.path().to_path_buf()]), None);
    }
}

#[cfg_attr(feature = "gui", tauri::command)]
pub async fn list_models(search: Option<String>) -> Result<Vec<ModelInfo>, String> {
    let mut args = vec!["--list-models".to_string()];
    if let Some(query) = search {
        args.push(query);
    }

    let output = Command::new("pi").args(&args).output().map_err(|e| format!("Failed to execute pi --list-models: {e}"))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!("pi --list-models failed: {stderr}"));
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    let mut models = Vec::new();

    for line in stdout.lines() {
        let line = line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }

        if line.contains("provider") && line.contains("model") {
            continue;
        }

        let parts: Vec<&str> = line.split_whitespace().collect();
        if parts.len() >= 2 {
            let provider = parts[0].to_string();
            let model = parts[1].to_string();

            models.push(ModelInfo { provider, model, available: true, tested: false, last_test_time: None, response_time: None, status: "ready".to_string() });
        }
    }

    Ok(models)
}

#[cfg_attr(feature = "gui", tauri::command)]
pub async fn test_model(provider: String, model: String, _prompt: Option<String>) -> Result<ModelTestResult, String> {
    let args = vec!["--provider", &provider, "--model", &model, "--no-tools", "--no-skills", "--no-extensions", "--no-session", "--print"];

    let start_time = Instant::now();

    let output = Command::new("pi").args(&args).stdin(Stdio::piped()).output().map_err(|e| format!("Failed to execute pi: {e}"))?;

    let duration = start_time.elapsed().as_secs_f64();

    if output.status.success() {
        Ok(ModelTestResult { provider, model, time: duration, output: "OK".to_string(), status: "success".to_string(), error_msg: None })
    } else {
        Ok(ModelTestResult { provider, model, time: duration, output: "Failed".to_string(), status: "error".to_string(), error_msg: Some(String::from_utf8_lossy(&output.stderr).to_string()) })
    }
}

#[cfg_attr(feature = "gui", tauri::command)]
pub async fn test_models_batch(models: Vec<(String, String)>, prompt: Option<String>) -> Result<Vec<ModelTestResult>, String> {
    let mut results = Vec::new();

    for (provider, model) in models {
        match test_model(provider.clone(), model.clone(), prompt.clone()).await {
            Ok(result) => results.push(result),
            Err(e) => {
                results.push(ModelTestResult { provider, model, time: 0.0, output: String::new(), status: "error".to_string(), error_msg: Some(e) });
            }
        }
    }

    Ok(results)
}

#[cfg(all(test, feature = "gui"))]
mod tests {
    use super::{pi_cli_assistant_error, pi_cli_text_delta};

    #[test]
    fn extracts_text_delta_from_pi_cli_agent_event() {
        let event = serde_json::json!({
            "type": "message_update",
            "assistantMessageEvent": {
                "type": "text_delta",
                "delta": "hello"
            }
        });

        assert_eq!(pi_cli_text_delta(&event), Some("hello"));
    }

    #[test]
    fn extracts_assistant_error_from_pi_cli_message_end() {
        let event = serde_json::json!({
            "type": "message_end",
            "message": {
                "role": "assistant",
                "stopReason": "error",
                "errorMessage": "token expired"
            }
        });

        assert_eq!(pi_cli_assistant_error(&event), Some("token expired"));
    }
}
