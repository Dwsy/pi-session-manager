import { getPlatformDefaults, type TerminalType } from "@/components/settings/types";
import { detectPlatform } from "@/components/settings/types";
import { getRuntimeMode } from "@/runtime-data/runtimeMode";
import { invoke, isTauri } from "@/transport";
import type {
  SessionConvertResult,
  SessionConvertTarget,
  SessionInfo,
  SessionResumeInfo,
} from "@/types";
import { getCachedSettings } from "@/utils/settingsApi";
import { getSessionSourceSlug } from "@/utils/session";

export interface ResumeCommandOverrides {
  piPath?: string;
  resumeCommand?: string;
}

export interface OpenSessionInTerminalOverrides extends ResumeCommandOverrides {
  terminal?: TerminalType | string;
  customCommand?: string;
}

/**
 * Build a `cd <cwd>` prefix that works in the shell the command will be pasted
 * or typed into. The emitted resume command is copied to the clipboard and, when
 * the built-in terminal is used, typed into its shell. Windows shells disagree:
 * `cd /d "X" & ...` is cmd.exe-only (PowerShell 5.1 rejects `&` as a separator,
 * pwsh 7 treats it as a background job, and `cd /d` is invalid there), so the
 * configured default shell decides the syntax.
 */
export function buildChangeDirAndRun(cwd: string, cmd: string): string {
  if (!cwd) return cmd;
  if (detectPlatform() === "windows") {
    // `cd /d "X" & ...` is cmd.exe-only: PowerShell 5.1 rejects `&` as a separator
    // (pwsh 7 turns it into a background job) and `cd /d` is not valid there either.
    const shell = (getCachedSettings().terminal?.defaultShell || "").toLowerCase();
    if (/(pwsh|powershell)(\.exe)?$/.test(shell)) {
      return `Set-Location -LiteralPath '${cwd.replace(/'/g, "''")}'; ${cmd}`;
    }
    return `cd /d "${cwd}" && ${cmd}`;
  }
  return `cd "${cwd}" && ${cmd}`;
}

function applyResumeTemplate(
  template: string,
  session: SessionInfo,
  piCommand: string,
): string {
  return template
    .replace(/\{cwd\}/g, session.cwd || "")
    .replace(/\{path\}/g, session.path)
    .replace(/\{pi\}/g, piCommand);
}

/**
 * Build the resume command for an OMP session. OMP is a Pi fork that resumes
 * via the `omp` binary with `--session <path>`.
 */
export function buildOmpResumeCommand(
  session: SessionInfo,
  overrides: ResumeCommandOverrides = {},
): string {
  const settings = getCachedSettings();
  const template =
    overrides.resumeCommand ?? settings.terminal?.resumeCommand ?? "";
  const ompCommand = "omp";

  if (!template.trim()) {
    const baseCommand = `${ompCommand} --session "${session.path}"`;
    return buildChangeDirAndRun(session.cwd || "", baseCommand);
  }

  return applyResumeTemplate(template, session, ompCommand);
}

export function buildPiResumeCommand(
  session: SessionInfo,
  overrides: ResumeCommandOverrides = {},
): string {
  const settings = getCachedSettings();
  const template =
    overrides.resumeCommand ?? settings.terminal?.resumeCommand ?? "";
  const piCommand = overrides.piPath ?? settings.terminal?.piCommandPath ?? "pi";

  if (!template.trim()) {
    const baseCommand = `${piCommand} --session \"${session.path}\"`;
    return buildChangeDirAndRun(session.cwd || "", baseCommand);
  }

  const hasPlaceholders =
    template.includes("{cwd}") ||
    template.includes("{path}") ||
    template.includes("{pi}");

  if (template.includes("new-session") && !hasPlaceholders) {
    const sessionSuffix = session.id ? session.id.slice(0, 4) : "pi";
    const sessionName = `pi-${sessionSuffix}`;
    const nestedCommand = session.cwd
      ? buildChangeDirAndRun(session.cwd, `${piCommand} --session \"${session.path}\"`)
      : `${piCommand} --session \"${session.path}\"`;
    return `${template.replace(/-s\\s+pi\\b/, `-s ${sessionName}`)} '${nestedCommand}'`;
  }

  return applyResumeTemplate(template, session, piCommand);
}
export function buildPiForkCommand(
  session: SessionInfo,
  overrides: ResumeCommandOverrides = {},
): string {
  const settings = getCachedSettings();
  const template =
    overrides.resumeCommand ?? settings.terminal?.resumeCommand ?? "";
  const piCommand = overrides.piPath ?? settings.terminal?.piCommandPath ?? "pi";

  if (!template.trim()) {
    const baseCommand = `${piCommand} --fork "${session.path}"`;
    return buildChangeDirAndRun(session.cwd || "", baseCommand);
  }

  const hasPlaceholders =
    template.includes("{cwd}") ||
    template.includes("{path}") ||
    template.includes("{pi}");

  if (template.includes("new-session") && !hasPlaceholders) {
    const sessionSuffix = session.id ? session.id.slice(0, 4) : "pi";
    const sessionName = `pi-${sessionSuffix}`;
    const nestedCommand = session.cwd
      ? buildChangeDirAndRun(session.cwd, `${piCommand} --fork "${session.path}"`)
      : `${piCommand} --fork "${session.path}"`;
    return `${template.replace(/-s\\s+pi\b/, `-s ${sessionName}`)} '${nestedCommand}'`;
  }

  return applyResumeTemplate(template, session, piCommand);
}


export function getConfiguredExternalResumeTarget():
  | SessionConvertTarget
  | null {
  const settings = getCachedSettings();
  const promptEnabled =
    settings.session?.externalResumePromptEnabled !== false;
  if (promptEnabled) {
    return null;
  }
  return settings.session?.defaultExternalResumeTarget || "pi";
}

export function getFallbackExternalResumeTarget(): SessionConvertTarget {
  return getConfiguredExternalResumeTarget() ?? "pi";
}

export async function getSessionResumeInfo(
  sessionPath: string,
): Promise<SessionResumeInfo | null> {
  if (!sessionPath || (!isTauri() && getRuntimeMode() !== "backend")) return null;
  try {
    return await invoke<SessionResumeInfo>("get_session_resume_info", {
      path: sessionPath,
    });
  } catch {
    return null;
  }
}

export async function buildCopyResumeCommand(
  session: SessionInfo,
  overrides: ResumeCommandOverrides = {},
): Promise<string> {
  const sourceSlug = getSessionSourceSlug(session.path);
  if (!sourceSlug || sourceSlug === "pi") {
    return buildPiResumeCommand(session, overrides);
  }
  if (sourceSlug === "omp") {
    return buildOmpResumeCommand(session, overrides);
  }

  const nativeInfo = await getSessionResumeInfo(session.path);
  if (nativeInfo?.can_native_resume && nativeInfo.resume_command) {
    return nativeInfo.resume_command;
  }

  const result = await invoke<SessionConvertResult>("convert_session_format", {
    path: session.path,
    targetFormat: getFallbackExternalResumeTarget(),
    dryRun: false,
    force: false,
  });
  return result.resume_command || "";
}

export async function buildCopyResumeCommandForTarget(
  session: SessionInfo,
  target: SessionConvertTarget,
  overrides: ResumeCommandOverrides = {},
): Promise<string> {
  const sourceSlug = getSessionSourceSlug(session.path);
  if ((!sourceSlug || sourceSlug === "pi") && target === "pi") {
    return buildPiResumeCommand(session, overrides);
  }
  if (sourceSlug === "omp" && target === "omp") {
    return buildOmpResumeCommand(session, overrides);
  }

  if (sourceSlug && target === sourceSlug) {
    const nativeInfo = await getSessionResumeInfo(session.path);
    if (nativeInfo?.can_native_resume && nativeInfo.resume_command) {
      return nativeInfo.resume_command;
    }
  }

  if ((!sourceSlug || sourceSlug === "pi") && target === "omp") {
    const nativeInfo = await getSessionResumeInfo(session.path);
    const zeroCarry = nativeInfo?.carry_options?.find(
      (opt) => opt.target_provider === "omp" && opt.zero_conversion && opt.command,
    );
    if (zeroCarry) {
      return zeroCarry.command;
    }
  }

  const result = await invoke<SessionConvertResult>("convert_session_format", {
    path: session.path,
    targetFormat: target,
    dryRun: false,
    force: false,
  });
  return result.resume_command || "";
}

export async function openSessionInTerminalDirect(
  session: SessionInfo,
  overrides: OpenSessionInTerminalOverrides = {},
): Promise<void> {
  if (!isTauri()) {
    return;
  }

  const settings = getCachedSettings();
  const terminal =
    settings.terminal?.defaultTerminal ||
    overrides.terminal ||
    getPlatformDefaults().defaultTerminal;
  const customCommand =
    settings.terminal?.customTerminalCommand || overrides.customCommand || "";
  const sourceSlug = getSessionSourceSlug(session.path);
  const piPath = overrides.piPath ?? settings.terminal?.piCommandPath ?? "pi";
  const resumeCommand =
    overrides.resumeCommand ?? settings.terminal?.resumeCommand ?? "";
  const isOmpSession = sourceSlug === "omp";
  let effectiveResumeCommand: string | null = isOmpSession
    ? buildOmpResumeCommand(session, { resumeCommand })
    : resumeCommand || null;

  if (sourceSlug && sourceSlug !== "pi" && sourceSlug !== "omp" && !overrides.resumeCommand) {
    const nativeInfo = await getSessionResumeInfo(session.path);
    if (nativeInfo?.can_native_resume && nativeInfo.resume_command) {
      effectiveResumeCommand = nativeInfo.resume_command;
    }
  }

  await invoke("open_session_in_terminal", {
    path: session.path,
    cwd: session.cwd,
    terminal: terminal === "custom" ? customCommand : terminal,
    piPath: isOmpSession ? "omp" : piPath || null,
    resumeCommand: effectiveResumeCommand,
  });
}
