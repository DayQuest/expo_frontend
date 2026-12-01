const webFiles = new Map<string, File>();

/** Register a browser File under an object URL so uploadVideo can send the real Blob. */
export function registerWebFile(file: File): string {
  const uri = URL.createObjectURL(file);
  webFiles.set(uri, file);
  return uri;
}

/** Retrieve a previously registered browser File by its object URL. */
export function getWebFile(uri: string): File | undefined {
  return webFiles.get(uri);
}

/** Remove and revoke an object URL when upload finishes or the screen unmounts. */
export function revokeWebFile(uri: string): void {
  if (!uri) return;
  webFiles.delete(uri);
  if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function' && uri.startsWith('blob:')) {
    try {
      URL.revokeObjectURL(uri);
    } catch {
      // Ignore invalid or already revoked URLs
    }
  }
}
