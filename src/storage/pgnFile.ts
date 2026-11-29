import { isTauri } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";

export type SaveFileResult =
  /** Written to the file chosen by the user (desktop app). */
  | { readonly kind: "saved" }
  /** Handed to the browser, which does not say what happened next. */
  | { readonly kind: "downloaded" }
  /** The user closed the dialog: nothing was written. */
  | { readonly kind: "cancelled" }
  | { readonly kind: "error"; readonly message: string };

/**
 * Saves a PGN text to a file: through the "save as" dialog in the desktop app,
 * as a download in the browser. Never rejects.
 */
export async function savePgnFile(
  fileName: string,
  text: string,
): Promise<SaveFileResult> {
  try {
    if (!isTauri()) {
      download(fileName, text);
      return { kind: "downloaded" };
    }

    const path = await save({
      defaultPath: fileName,
      filters: [{ name: "PGN", extensions: ["pgn"] }],
    });
    if (path === null) return { kind: "cancelled" };

    // The dialog allows the app to write the chosen file, and only that one.
    await writeTextFile(path, text);
    return { kind: "saved" };
  } catch (error) {
    // Tauri rejects with a plain string, the browser with an Error.
    const reason = error instanceof Error ? error.message : String(error);
    return {
      kind: "error",
      message: `Impossible d'enregistrer le fichier (${reason}).`,
    };
  }
}

/** Clicks a temporary link that points to the text. */
function download(fileName: string, text: string): void {
  const url = URL.createObjectURL(
    new Blob([text], { type: "application/x-chess-pgn" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  // Released a little later: the download may not have read the text yet.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
