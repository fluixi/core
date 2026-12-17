/**
 * @fluixi/dom server rendering: universal string renderer. The leaf node
 * factories in runtime.ts branch to ServerNode when `isServer`, so the same
 * imperative runtime (insert/spread/Show/For/createComponent) builds a
 * serializable tree that renderToString turns into HTML.
 */
export {
  isServer,
  setServerMode,
  isDomNode,
  isDomElement,
  isDomText,
} from './host.js';
export {
  ServerNode,
  ServerElement,
  ServerText,
  ServerComment,
  isServerNodeValue,
} from './nodes.js';
export { serializeNode } from './serialize.js';
export { getServerData, FX_DATA_ID } from './fx-data.js';
export {
  renderToString,
  installServerRenderer,
  renderToStringAsync,
  renderToStreamParts,
  serializeResourceData,
  setDataRedactor,
  type RenderOptions,
} from './render.js';
export {
  setRequestStore,
  setRequestStoreIfUnset,
  onRequestEnd,
  endRequestContext,
  endRequestScope,
  requestScope,
  createRequestContext,
  runWithRequestContext,
  getRequestContext,
  getRequestEvent,
  getLocals,
  getRequestLocals,
  appendResponseHeader,
  takeResponseHeaders,
  setResponseRedirect,
  takeResponseRedirect,
  setResponseStatus,
  errorResponseStatus,
  takeResponseStatus,
  beforeFirstRender,
  renderStarted,
  prepareRender,
  type ResponseRedirect,
  type RequestStore,
  type RequestContext,
  type RequestEvent,
  type RequestLocals,
} from './request-context.js';
export { collectModule, encodeModulesMarker, extractModulesMarker } from './modules.js';
export {
  streamBoundary,
  formatBoundaryPart,
  linkBoundaryModules,
  modulesBlock,
  MODULES_ATTR,
  markStreamed,
  streamedRequest,
  SHELL_END,
  SWAP_RUNTIME,
  type StreamPart,
  type StreamOptions,
  type StreamedRequest,
} from './stream.js';
