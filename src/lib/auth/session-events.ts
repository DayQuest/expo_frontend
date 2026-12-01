// The API client finds out a session is dead (refresh rejected) long after the
// auth context last checked it. This lets the client tell the context, so the UI
// leaves the logged-in screens instead of showing empty data that can never load.
type Listener = () => void;

const listeners = new Set<Listener>();

export function onSessionExpired(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitSessionExpired(): void {
  for (const listener of [...listeners]) {
    try {
      listener();
    } catch {
      // A broken listener must not stop the others.
    }
  }
}
