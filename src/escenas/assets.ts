declare global {
  /** Set by herramientas/archivo.mjs in the single-file version. */
  var embeddedFiles: Record<string, string> | undefined;
}

/** A page opened with a double click cannot fetch files, so it carries them. */
export const assetUrl = (path: string): string =>
  globalThis.embeddedFiles?.[path] ?? path;
