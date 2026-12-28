// A read handle becoming ready does not grant an older field projection writes.
// Each published object is a generation token; callbacks retain that exact token
// rather than borrowing a later projection or the latest hook callback.
export interface ProjectionSource {
  sessionId: number;
  revision: number;
  text: string;
  resolveFilePath: string | null;
}
export interface PublishedSourceProjection {
  sessionId: number;
  revision: number;
  text: string;
  readPath: string;
  scope: string;
  context: object;
}
export interface ProjectionWriteState {
  published: PublishedSourceProjection | null;
  source: ProjectionSource | null | undefined;
  readPath: string;
  scope: string;
  context: object;
  pending: boolean;
}
export function captureSourceProjection(source: ProjectionSource | null | undefined, readPath: string,
  scope: string, context: object): PublishedSourceProjection | null {
  return source && readPath && source.resolveFilePath === readPath
    ? { sessionId: source.sessionId, revision: source.revision, text: source.text, readPath, scope, context }
    : null;
}
export function bindPublishedProjectionWrite(published: PublishedSourceProjection | null,
  current: () => ProjectionWriteState, commit: ((text: string) => boolean) | undefined): (text: string) => boolean {
  return text => {
    const live = current(), source = live.source;
    if (!published || live.published !== published || live.pending || !source
      || live.scope !== published.scope || live.context !== published.context
      || live.readPath !== published.readPath || source.resolveFilePath !== published.readPath
      || source.sessionId !== published.sessionId || source.revision !== published.revision
      || source.text !== published.text) return false;
    return commit?.(text) === true;
  };
}

// Only the card-local binding loaders use this receipt. Their result may
// replace field positions, so a latest top-level write token cannot authorize
// a result started against a different local source/publication generation.
export interface BindingRequestState {
  origin: object;
  sequence: number;
  mounted: boolean;
}
export interface BindingRequestReceipt { origin: object; sequence: number }
export function beginBindingRequest(state: BindingRequestState, origin: object): BindingRequestReceipt | null {
  if (!state.mounted || state.origin !== origin) return null;
  return { origin, sequence: ++state.sequence };
}
export function bindingRequestCurrent(state: BindingRequestState, receipt: BindingRequestReceipt): boolean {
  return state.mounted && state.origin === receipt.origin && state.sequence === receipt.sequence;
}
export function cancelBindingRequest(state: BindingRequestState): void { state.sequence++; }
