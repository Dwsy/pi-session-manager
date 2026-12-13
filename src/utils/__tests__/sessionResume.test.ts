// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";

const state = vi.hoisted(() => ({ defaultShell: "" }));

vi.mock("@/utils/settingsApi", () => ({
  getCachedSettings: () => ({ terminal: { defaultShell: state.defaultShell } }),
}));

import { buildChangeDirAndRun } from "../sessionResume";

const CWD = "D:\\work dir";
const CMD = 'pi --session "C:\\s\\a.jsonl"';
const WIN_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64)";

describe("buildChangeDirAndRun", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    state.defaultShell = "";
  });

  it("emits cmd.exe syntax on Windows for cmd shells", () => {
    vi.stubGlobal("navigator", { userAgent: WIN_UA });
    expect(buildChangeDirAndRun(CWD, CMD)).toBe(`cd /d "${CWD}" && ${CMD}`);
  });

  it("emits PowerShell syntax on Windows for powershell/pwsh shells", () => {
    vi.stubGlobal("navigator", { userAgent: WIN_UA });
    state.defaultShell =
      "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe";
    expect(buildChangeDirAndRun(CWD, CMD)).toBe(
      `Set-Location -LiteralPath '${CWD}'; ${CMD}`,
    );
  });

  it("keeps posix syntax on other platforms", () => {
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (X11; Linux x86_64)" });
    expect(buildChangeDirAndRun("/home/u/p", CMD)).toBe(
      `cd "/home/u/p" && ${CMD}`,
    );
  });

  it("returns the command untouched without a cwd", () => {
    expect(buildChangeDirAndRun("", CMD)).toBe(CMD);
  });
});
