

export function tryRequire<T>(loader: () => T): T | null {
  try {
    return loader();
  } catch {
    return null;
  }
}
