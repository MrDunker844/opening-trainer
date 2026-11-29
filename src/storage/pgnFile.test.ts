import { beforeEach, describe, expect, it, vi } from "vitest";
import { savePgnFile } from "./pgnFile";

// The dialog and the file system only exist in the desktop app: they are faked
// here to check what the app asks of them.
const { save, writeTextFile } = vi.hoisted(() => ({
  save: vi.fn<(options: unknown) => Promise<string | null>>(),
  writeTextFile: vi.fn<(path: string, text: string) => Promise<void>>(),
}));

vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => true }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ save }));
vi.mock("@tauri-apps/plugin-fs", () => ({ writeTextFile }));

describe("savePgnFile in the desktop app", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("writes the text to the file chosen in the dialog", async () => {
    save.mockResolvedValue("C:\\Games\\italian.pgn");

    const result = await savePgnFile("Italian.pgn", "1. e4 *");

    expect(result).toEqual({ kind: "saved" });
    expect(save).toHaveBeenCalledWith({
      defaultPath: "Italian.pgn",
      filters: [{ name: "PGN", extensions: ["pgn"] }],
    });
    expect(writeTextFile).toHaveBeenCalledWith(
      "C:\\Games\\italian.pgn",
      "1. e4 *",
    );
  });

  it("writes nothing when the dialog is cancelled", async () => {
    save.mockResolvedValue(null);

    const result = await savePgnFile("Italian.pgn", "1. e4 *");

    expect(result).toEqual({ kind: "cancelled" });
    expect(writeTextFile).not.toHaveBeenCalled();
  });

  it("returns an error when the file cannot be written", async () => {
    save.mockResolvedValue("C:\\italian.pgn");
    writeTextFile.mockRejectedValue("access denied");

    expect(await savePgnFile("Italian.pgn", "1. e4 *")).toEqual({
      kind: "error",
      message: "Impossible d'enregistrer le fichier (access denied).",
    });
  });

  it("returns an error when the dialog fails", async () => {
    save.mockRejectedValue(new Error("no dialog"));

    expect(await savePgnFile("Italian.pgn", "1. e4 *")).toEqual({
      kind: "error",
      message: "Impossible d'enregistrer le fichier (no dialog).",
    });
    expect(writeTextFile).not.toHaveBeenCalled();
  });
});
