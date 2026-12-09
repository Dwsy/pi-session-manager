export type PsmPermission =
  | "sessions:read"
  | "records:read"
  | "records:write"
  | "search:read"
  | "tags:read"
  | "tags:write"
  | "config:read"
  | "config:write"
  | "events:read"
  | "live-agents:read"
  | "openbot:read"
  | "projects:read"
  | "model:invoke"
  | "agent:invoke"
  | "fs:read"
  | "system-prompts:read"
  | "windows:open"
  | "usage:read"
  | "terminal:read"
  | "terminal:open"
  | "mesh:read"
  | "mesh:control";

export interface PsmPermissionContext {
  pluginId?: string;
  permissions?: PsmPermission[];
}

export interface PsmModelOption {
  provider: string;
  model: string;
}

export type PsmRecordScope = "session" | "project" | "global" | "entry";
export type PsmRecordIndexType = "text" | "number" | "datetime" | "boolean";

export interface PsmRecordIndexDeclaration {
  name: string;
  path: string;
  type: PsmRecordIndexType;
}

export interface PsmRecordDeclaration {
  type: string;
  scope: PsmRecordScope;
  schemaVersion: number;
  searchable?: string[];
  indexes?: PsmRecordIndexDeclaration[];
}

export type PsmPluginManifestVersion = 1;

export interface PsmPluginRuntimeCompatibility {
  sdk: string;
  host?: string;
}

export interface PsmPluginPackageBoundary {
  name?: string;
  export?: string;
}

export interface PsmPackageManifest {
  extensions?: string[];
}

export type PsmPluginSettingValue = string | number | boolean;

export interface PsmPluginSettingOption {
  label: string;
  value: PsmPluginSettingValue;
}

export interface PsmPluginSettingDefinition {
  key: string;
  title: string;
  description?: string;
  type:
    | "string"
    | "number"
    | "boolean"
    | "select"
    | "model-provider"
    | "model-id";
  default?: PsmPluginSettingValue;
  options?: PsmPluginSettingOption[];
  min?: number;
  max?: number;
  step?: number;
  providerKey?: string;
  modelKey?: string;
  onboarding?: boolean;
}

export interface PsmPluginConfiguration {
  title?: string;
  description?: string;
  properties: PsmPluginSettingDefinition[];
}

/**
 * A user-facing label contributed by a plugin.
 *
 * Pass a function to have the host resolve the text at render time. The host
 * re-resolves every contribution whenever the app language changes, so a
 * plugin never keeps the translation that happened to be current when it
 * activated. Plain strings stay supported and are resolved once.
 */
export type PsmLocalizableText = string | (() => string);

export type PsmPluginI18nResources = Record<string, Record<string, unknown>>;

export interface PsmPluginI18nClient {
  language: string;
  t(key: string, fallback: string, options?: Record<string, unknown>): string;
}

export interface PsmPluginLogger {
  debug(message: string, details?: Record<string, unknown>): void;
  info(message: string, details?: Record<string, unknown>): void;
  warn(message: string, details?: Record<string, unknown>): void;
  error(message: string, details?: Record<string, unknown>): void;
}

export interface PsmPluginManifest {
  manifestVersion?: PsmPluginManifestVersion;
  id: string;
  name: string;
  version: string;
  defaultEnabled?: boolean;
  runtime?: PsmPluginRuntimeCompatibility;
  package?: PsmPluginPackageBoundary;
  permissions?: PsmPermission[];
  records?: PsmRecordDeclaration[];
  configuration?: PsmPluginConfiguration;
  i18n?: PsmPluginI18nResources;
}

export interface PsmTransport {
  invoke<T>(command: string, payload?: Record<string, unknown>): Promise<T>;
  stream?<TEvent, TResult>(
    command: string,
    payload: Record<string, unknown> | undefined,
    handlers: {
      onEvent?: (event: TEvent) => void;
      onError?: (error: string) => void;
    },
  ): Promise<TResult> | undefined;
}

export interface PsmPluginDisposable {
  dispose(): void | Promise<void>;
}

export interface PsmPluginEventEnvelope<
  Name extends string = string,
  Payload = unknown,
> {
  name: Name;
  payload: Payload;
}

export type PsmPluginEventHandler<
  Name extends string = string,
  Payload = unknown,
> = (event: PsmPluginEventEnvelope<Name, Payload>) => void | Promise<void>;

export interface PsmPluginEventsClient {
  subscribe<Name extends string, Payload = unknown>(
    eventName: Name,
    handler: PsmPluginEventHandler<Name, Payload>,
  ): () => void;
}

export interface PsmPluginToolRegistration {
  description: string;
  run(args: Record<string, unknown>): Promise<unknown>;
}

export type PsmPluginCommandScope =
  | "global"
  | "project"
  | "session"
  | "selection";

export interface PsmPluginCommandContext {
  selectedSession?: PsmSessionReference | null;
  selectedProject?: string | null;
  /** Active text selection in the session viewer transcript, for `selection`-scoped commands. */
  selection?: PsmSessionSelection | null;
  query?: string;
  closeCommandMenu?: () => void;
  navigate?: {
    openAppView?: (viewId: string) => void;
    openSession?: (sessionPath: string) => void;
    openProject?: (projectPath: string) => void;
  };
}

export type PsmPluginCommandHandler = (
  args: Record<string, unknown>,
  context?: PsmPluginCommandContext,
) => Promise<unknown> | unknown;

export interface PsmPluginCommandRegistration {
  id: string;
  title: PsmLocalizableText;
  description?: PsmLocalizableText;
  category?: string;
  icon?: string;
  keywords?: string[];
  shortcut?: string;
  scope?: PsmPluginCommandScope;
  when?: (context: PsmPluginCommandContext) => boolean;
  run: PsmPluginCommandHandler;
}

export interface PsmToolCallContent {
  type: "toolCall";
  id?: string;
  name?: string;
  arguments?: Record<string, unknown>;
}

export interface PsmToolResultEntry {
  type: string;
  id: string;
  timestamp?: string;
  message?: unknown;
  content?: unknown;
}

export interface PsmToolRenderBaseData {
  name: string;
  args: Record<string, unknown>;
  toolCallId: string;
  entryId: string;
  result?: PsmToolResultEntry;
  output: string;
  isError: boolean;
}

export interface PsmToolResolvedData extends PsmToolRenderBaseData {
  diff?: string;
  images?: Array<{ type: "image"; mimeType: string; data: string }>;
}

export interface PsmToolRenderContext {
  isExpanded: boolean;
  toggleExpanded: () => void;
  ensureExpanded: () => void;
  theme: "light" | "dark";
  isMobile: boolean;
  t: (key: string, options?: Record<string, unknown>) => string;
  copyToClipboard: (text: string) => Promise<void>;
  disableSuccessStyle: boolean;
}

export interface PsmToolRenderProps<
  TData extends PsmToolRenderBaseData = PsmToolResolvedData,
> {
  toolCall: PsmToolCallContent;
  resolvedData: TData;
  searchQuery?: string;
  context: PsmToolRenderContext;
}

export type PsmToolRenderComponent<
  TData extends PsmToolRenderBaseData = PsmToolResolvedData,
> = (props: PsmToolRenderProps<TData>) => unknown;

export type PsmToolMatcher =
  | string
  | RegExp
  | ((toolCall: PsmToolCallContent) => boolean);

export interface PsmToolRendererRegistration<
  TData extends PsmToolRenderBaseData = PsmToolResolvedData,
> {
  id: string;
  name: string;
  match: PsmToolMatcher;
  component: PsmToolRenderComponent<TData>;
  description?: string;
  priority?: number;
  resolveData?: (
    toolCall: PsmToolCallContent,
    index: number,
    toolResultByCallId: Map<string, PsmToolResultEntry>,
  ) => TData | null;
  getSearchSegments?: (
    toolCall: PsmToolCallContent,
    resolvedData: TData,
  ) => string[];
  getPreview?: (toolCall: PsmToolCallContent, resolvedData: TData) => string;
  isEnabled?: () => boolean;
  styles?: string | Record<string, string | number>;
  onMount?: () => void;
  onUnmount?: () => void;
}

export interface PsmSessionEntryTransformerRegistration {
  id: string;
  name: string;
  description?: string;
  priority?: number;
  transform(entries: unknown[]): unknown[];
}

export interface PsmSessionReference {
  path: string;
  id?: string;
  name?: string;
  cwd?: string | null;
}

export interface PsmSessionRevealOptions {
  align?: "auto" | "center" | "start" | "end";
  highlight?: boolean;
}

export interface PsmSessionToolRevealOptions extends PsmSessionRevealOptions {
  expand?: boolean;
}

export interface PsmSessionViewerController {
  revealEntry(entryId: string, options?: PsmSessionRevealOptions): void;
  revealToolCall(
    toolCallId: string,
    options?: PsmSessionToolRevealOptions,
  ): void;
  navigateBranch?(
    leafEntryId: string,
    targetEntryId: string,
    options?: PsmSessionRevealOptions,
  ): void;
}

export interface PsmSessionUiRenderProps {
  session: PsmSessionReference;
  activeEntryId?: string | null;
  panelOpen?: boolean;
  togglePanel?: () => void;
  closePanel?: () => void;
  mainViewOpen?: boolean;
  toggleMainView?: () => void;
  closeMainView?: () => void;
  width?: number;
  onWidthChange?: (width: number) => void;
  viewer?: PsmSessionViewerController;
}

export interface PsmSessionJsonlEntry {
  type: string;
  id: string;
  parentId?: string;
  timestamp?: string;
  message?: unknown;
  provider?: string;
  modelId?: string;
  thinkingLevel?: string;
  tokensBefore?: number;
  summary?: string;
  display?: boolean;
  customType?: string;
  content?: unknown;
  name?: string;
  label?: string;
  targetId?: string;
  [key: string]: unknown;
}

export interface PsmSessionTreeViewRenderProps extends PsmSessionUiRenderProps {
  entries: PsmSessionJsonlEntry[];
  labelsByTargetId: Record<string, string>;
  filter: string;
  closeView: () => void;
  onNavigate?: (leafId: string, targetId: string) => void;
}

export interface PsmSessionTreeViewRegistration {
  id: string;
  title: PsmLocalizableText;
  icon?: string;
  render(props: PsmSessionTreeViewRenderProps): unknown;
}

export type PsmSessionToolbarHostSlot = "system-prompt-tools";

export interface PsmSessionToolbarItemRegistration {
  id: string;
  title: PsmLocalizableText;
  panelId?: string;
  mainViewId?: string;
  /**
   * Replace a host-owned toolbar control instead of rendering as a generic
   * plugin toolbar contribution. Host slots are intentionally narrow and
   * stable so external plugins do not depend on app-internal components.
   */
  hostSlot?: PsmSessionToolbarHostSlot;
  render(props: PsmSessionUiRenderProps): unknown;
}

export interface PsmSessionPanelRegistration {
  id: string;
  title: PsmLocalizableText;
  side?: "right" | "bottom";
  render(props: PsmSessionUiRenderProps): unknown;
}

export interface PsmSessionMainViewRegistration {
  id: string;
  title: PsmLocalizableText;
  render(props: PsmSessionUiRenderProps): unknown;
}

export interface PsmAppViewRenderProps<TData = unknown> {
  viewId: string;
  active: boolean;
  data?: TData;
}

export type PsmAppViewMainContentMode = "replace" | "keep";

export interface PsmAppViewRegistration<TData = unknown> {
  id: string;
  title: PsmLocalizableText;
  route?: string;
  icon?: string;
  shortcut?: string;
  /**
   * How opening this app view affects the desktop main pane.
   * - `replace` (default): show the plugin main view when no session is selected
   * - `keep`: leave the existing main pane (session/dashboard) unchanged; use with a sidebar list
   */
  mainContent?: PsmAppViewMainContentMode;
  render(props: PsmAppViewRenderProps<TData>): unknown;
}

export type PsmAppSidebarViewRenderProps<TData = unknown> =
  PsmAppViewRenderProps<TData>;

export interface PsmAppSidebarViewRegistration<TData = unknown> {
  id: string;
  title: PsmLocalizableText;
  appViewId?: string;
  route?: string;
  render(props: PsmAppSidebarViewRenderProps<TData>): unknown;
}

export interface PsmProjectSessionViewMode {
  id: string;
  title: PsmLocalizableText;
}

export interface PsmProjectSessionViewRenderProps<TData = unknown> {
  projectPath: string;
  sessionIds: string[];
  mode: string;
  loading?: boolean;
  loadingMore?: boolean;
  hasMore?: boolean;
  onLoadMore?: () => void | Promise<void>;
  data?: TData;
}

export interface PsmProjectSessionViewRegistration<TData = unknown> {
  id: string;
  title: PsmLocalizableText;
  modes: PsmProjectSessionViewMode[];
  defaultMode?: string;
  render(props: PsmProjectSessionViewRenderProps<TData>): unknown;
}

export interface PsmFavoriteItem {
  type: 'session' | 'project';
  id: string;
  name: string;
  path: string;
  addedAt: string;
}

export interface PsmSessionListActionRenderProps {
  session: PsmSessionReference;
  onActivate: () => void;
}

export interface PsmSessionListActionRegistration {
  id: string;
  title: PsmLocalizableText;
  render(props: PsmSessionListActionRenderProps): unknown;
}

export interface PsmSessionListColumnRenderProps {
  session: PsmSessionReference;
  /** Opens the session in the host session viewer. */
  onOpenSession: () => void;
}

export interface PsmSessionListColumnRegistration {
  id: string;
  /** Column header label shown in host session tables. */
  title: PsmLocalizableText;
  /** Fixed column width in pixels. Defaults to a host-chosen width. */
  width?: number;
  align?: "left" | "center" | "right";
  /** Lower values sort earlier among plugin columns. Defaults to 100. */
  order?: number;
  render(props: PsmSessionListColumnRenderProps): unknown;
}

export interface PsmProjectListActionRenderProps {
  project: {
    path: string;
    name: string;
    sessionCount: number;
    messageCount: number;
    lastModified: number;
    liveCount: number;
  };
  onActivate: () => void;
}

export interface PsmProjectListActionRegistration {
  id: string;
  title: PsmLocalizableText;
  render(props: PsmProjectListActionRenderProps): unknown;
}

/** Minimal project facts available wherever the host renders a project.
 * `name` is the raw directory basename, not the identity label. */
export interface PsmProjectReference {
  path: string;
  name: string;
}

export interface PsmProjectIdentityAvatar {
  /** `initial` renders one character, `emoji` renders the value as-is, `url` loads an image. */
  kind: "initial" | "emoji" | "url";
  value: string;
  /** HSL hue 0-359 for the avatar background. Defaults to a hue derived from the label. */
  hue?: number;
}

export interface PsmProjectIdentity {
  /** Display name for the project. Replaces the directory basename. */
  label: string;
  /** Optional secondary line. The host still shows the full path. */
  subtitle?: string;
  /** Optional avatar. Without one the host renders its default folder icon. */
  avatar?: PsmProjectIdentityAvatar;
  /**
   * Hides the secondary directory-path line, for identities whose label fully replaces a
   * machine directory name (the path stays available as the row tooltip).
   */
  hidePath?: boolean;
}

export interface PsmProjectIdentityProviderRegistration {
  id: string;
  /** Lower values win. Defaults to 100. */
  priority?: number;
  /**
   * Resolves display identity for a project path. Return `null` to defer to the next provider.
   * Runs during render, so it must be synchronous and side-effect free. Cache any async data yourself.
   */
  resolve(project: PsmProjectReference): PsmProjectIdentity | null;
}

export interface PsmSessionContextMenuActionRenderProps {
  session: PsmSessionReference;
  close: () => void;
  onActivate: () => void;
}

export interface PsmSessionContextMenuActionRegistration {
  id: string;
  title: PsmLocalizableText;
  render(props: PsmSessionContextMenuActionRenderProps): unknown;
}

/**
 * W3C Web Annotation TextQuoteSelector subset used to re-anchor a bookmark
 * to rendered text even after the surrounding DOM or markdown output changes.
 */
export interface PsmTextQuoteSelector {
  /** Selected text with whitespace normalized to single spaces. */
  exact: string;
  /** Up to 32 characters immediately before the match in the entry text. */
  prefix?: string;
  /** Up to 32 characters immediately after the match in the entry text. */
  suffix?: string;
}

/** A non-empty text selection made by the user inside one transcript entry. */
export interface PsmSessionSelection {
  sessionPath: string;
  sessionId?: string;
  entryId: string;
  entryRole?: string;
  selectedText: string;
  textQuote: PsmTextQuoteSelector;
}

export interface PsmSelectionActionRenderProps {
  selection: PsmSessionSelection;
  /** Dismiss the floating selection menu. */
  close: () => void;
  /** Open a registered session panel by id (e.g. to collect a note). */
  openPanel?: (panelId: string) => void;
}

/**
 * Contributes one button to the floating menu shown next to a transcript text
 * selection. The host renders the button; the plugin only handles `run`.
 */
export interface PsmSelectionActionRegistration {
  id: string;
  title: PsmLocalizableText;
  /** Optional lucide icon name rendered by the host. */
  icon?: string;
  /** Lower values render earlier. Defaults to 100. */
  order?: number;
  /** Return false to hide the action for a given selection. */
  when?(selection: PsmSessionSelection): boolean;
  run(props: PsmSelectionActionRenderProps): void | Promise<void>;
}

/** A plugin-owned highlight anchored to session text via a text quote. */
export interface PsmSessionHighlight {
  /** Stable id inside the provider; echoed back to `renderPopover`. */
  id: string;
  entryId: string;
  textQuote: PsmTextQuoteSelector;
  /** Hover tooltip text, typically the note or a short label. */
  label?: string;
  /** Host highlight hue (0-360). Defaults to a provider-derived hue. */
  hue?: number;
}

export interface PsmSessionHighlightResolveProps {
  session: PsmSessionReference;
}

export interface PsmSessionHighlightActivateProps {
  session: PsmSessionReference;
  highlight: PsmSessionHighlight;
  anchor: HTMLElement;
  /** Dismiss the popover opened for this highlight. */
  close: () => void;
}

/**
 * Rehydration contract for plugin text highlights. The host re-anchors the
 * quotes into the rendered transcript and renders `renderPopover` when a
 * highlight is activated (clicked).
 */
export interface PsmSessionHighlightProviderRegistration {
  id: string;
  resolveHighlights(
    props: PsmSessionHighlightResolveProps,
  ): PsmSessionHighlight[] | Promise<PsmSessionHighlight[]>;
  renderPopover?(props: PsmSessionHighlightActivateProps): unknown;
  /**
   * Optional change feed: call the returned callback whenever the provider's
   * highlights change (created, edited, deleted) so the host re-resolves
   * without waiting for a session reload.
   */
  subscribe?(onChange: () => void): (() => void) | void;
}

export interface PsmPluginUiRegistry {
  registerAppView(view: PsmAppViewRegistration): void;
  registerAppSidebarView(view: PsmAppSidebarViewRegistration): void;
  registerProjectSessionView(view: PsmProjectSessionViewRegistration): void;
  registerSessionListAction(action: PsmSessionListActionRegistration): void;
  registerSessionListColumn(column: PsmSessionListColumnRegistration): void;
  registerProjectListAction(action: PsmProjectListActionRegistration): void;
  registerProjectIdentityProvider(provider: PsmProjectIdentityProviderRegistration): void;
  registerSessionContextMenuAction(action: PsmSessionContextMenuActionRegistration): void;
  registerSessionToolbarItem(item: PsmSessionToolbarItemRegistration): void;
  registerSessionPanel(panel: PsmSessionPanelRegistration): void;
  registerSessionTreeView(view: PsmSessionTreeViewRegistration): void;
  registerSessionMainView(view: PsmSessionMainViewRegistration): void;
  registerToolRenderer(renderer: PsmToolRendererRegistration): void;
  registerSelectionAction(action: PsmSelectionActionRegistration): void;
  registerSessionHighlightProvider(provider: PsmSessionHighlightProviderRegistration): void;
}

export interface PsmPluginSettingsClient {
  get<T extends PsmPluginSettingValue>(key: string, fallback: T): T;
  all(): Record<string, PsmPluginSettingValue>;
}

export interface PsmPluginHostContext {
  manifest: PsmPluginManifest;
  psm: PsmCapabilityClient;
  permissions: PsmPermissionContext;
  events: PsmPluginEventsClient;
  settings: PsmPluginSettingsClient;
  i18n: PsmPluginI18nClient;
  log: PsmPluginLogger;
  ui: PsmPluginUiRegistry;
  registerCommand(
    command: string | PsmPluginCommandRegistration,
    handler?: PsmPluginCommandHandler,
  ): void;
  registerTool(name: string, tool: PsmPluginToolRegistration): void;
  registerSessionEntryTransformer(
    transformer: PsmSessionEntryTransformerRegistration,
  ): void;
}

export type PsmPluginActivateResult = void | PsmPluginDisposable;
export type PsmPluginActivate = (
  ctx: PsmPluginHostContext,
) => PsmPluginActivateResult | Promise<PsmPluginActivateResult>;

export interface PsmPluginModule {
  manifest: PsmPluginManifest;
  activate?: PsmPluginActivate;
  deactivate?: () => void | Promise<void>;
  default?: PsmPluginActivate;
}

export interface DbPluginRecord {
  id: string;
  plugin_id: string;
  scope_type: PsmRecordScope | string;
  scope_id: string;
  record_type: string;
  schema_version: number;
  payload_json: string;
  searchable_text?: string | null;
  created_at?: string;
  updated_at: string;
}

export interface PluginRecord extends Omit<DbPluginRecord, "payload_json"> {
  payload_json: string;
  payload: unknown;
  score?: number;
}

export interface PluginRecordSearchHit {
  record: DbPluginRecord;
  snippet: string;
  rank: number;
}

export interface PluginRecordSearchParams {
  query: string;
  recordType?: string;
  pluginId?: string;
  scopeType?: PsmRecordScope;
  scopeId?: string;
  limit?: number;
}

export interface PluginRecordListParams {
  scopeType: PsmRecordScope;
  scopeId: string;
  recordType?: string;
  pluginId?: string;
  limit?: number;
}

export interface PluginRecordIndexValue {
  recordId: string;
  pluginId: string;
  recordType: string;
  indexName: string;
  valueText?: string | null;
  valueNumber?: number | null;
  valueDatetime?: string | null;
}

export interface PluginRecordUpsertParams {
  id?: string;
  pluginId: string;
  scopeType: PsmRecordScope;
  scopeId: string;
  recordType: string;
  schemaVersion: number;
  payload: unknown;
  searchableText?: string;
  indexValues?: PluginRecordIndexValue[];
}

export interface PsmRecordsClient {
  search(params: PluginRecordSearchParams): Promise<PluginRecord[]>;
  listForScope(params: PluginRecordListParams): Promise<PluginRecord[]>;
  upsert(params: PluginRecordUpsertParams): Promise<void>;
}

export interface PsmSessionListParams {
  offset?: number;
  limit?: number;
  searchQuery?: string;
  projectFilter?: string;
  filterTagIds?: string[];
  sourceFilterSlugs?: string[];
  sortBy?: string;
}

export interface PsmPaginatedSessionsResult {
  sessions: unknown[];
  total: number;
  offset: number;
  limit: number;
  has_more?: boolean;
}

export interface PsmSessionChunk {
  content: string;
  next_offset: number;
  file_size: number;
  has_more: boolean;
}

export interface PsmSessionReadChunkOptions {
  offset?: number;
  maxBytes?: number;
}

export interface PsmSessionOpenOptions {
  target?: "browser" | "terminal";
  cwd?: string;
  terminal?: string;
  piPath?: string;
  resumeCommand?: string;
}

export interface PsmSessionsClient {
  scan(): Promise<unknown[]>;
  list(params?: PsmSessionListParams): Promise<PsmPaginatedSessionsResult>;
  /** Existing PSM indexed resolver; null when path is not indexed. */
  lookupByPath(path: string): Promise<unknown | null>;
  readEntries(
    sessionPath: string,
    options?: { limit?: number },
  ): Promise<unknown[]>;
  readFileChunk(
    sessionPath: string,
    options?: PsmSessionReadChunkOptions,
  ): Promise<PsmSessionChunk>;
  getLabels(sessionPath: string): Promise<Record<string, string>>;
  open(sessionPath: string, options?: PsmSessionOpenOptions): Promise<void>;
}

export interface PsmFullTextSearchParams {
  query: string;
  roleFilter?: string;
  globPattern?: string;
  projectPath?: string;
  page?: number;
  pageSize?: number;
  matchMode?: string;
  sortOrder?: string;
  sourceFilter?: string;
  from?: string;
  to?: string;
}

export interface PsmFullTextSearchResponse {
  hits: unknown[];
  total_hits: number;
  has_more: boolean;
}

export interface PsmSearchClient {
  fulltext(params: PsmFullTextSearchParams): Promise<PsmFullTextSearchResponse>;
  pluginRecords(params: PluginRecordSearchParams): Promise<PluginRecord[]>;
}

export interface PsmTag {
  id: string;
  name: string;
  color: string;
  icon?: string | null;
  sortOrder?: number;
  sort_order?: number;
  isBuiltin?: boolean;
  is_builtin?: boolean;
  createdAt?: string;
  created_at?: string;
  parentId?: string | null;
  parent_id?: string | null;
}

export interface PsmSessionTag {
  sessionId?: string;
  session_id?: string;
  tagId?: string;
  tag_id?: string;
  position: number;
  assignedAt?: string;
  assigned_at?: string;
}

export interface PsmCreateTagParams {
  name: string;
  color: string;
  icon?: string;
  parentId?: string;
}

export interface PsmTagsClient {
  listTags(): Promise<PsmTag[]>;
  createTag(params: PsmCreateTagParams): Promise<PsmTag>;
  assignTag(sessionId: string, tagId: string): Promise<void>;
  removeTag(sessionId: string, tagId: string): Promise<void>;
  listSessionTags(sessionId?: string): Promise<PsmSessionTag[]>;
}

export interface PsmSideChatCitation {
  entryId?: string;
  entry_id?: string;
  role?: string;
  score?: number;
  snippet: string;
  source?: string;
  timestamp?: string;
  createdAt?: string;
  created_at?: string;
}

export interface PsmSideChatResponse {
  answer: string;
  citations: PsmSideChatCitation[];
  query?: string;
  language?: string;
  model?: string;
  provider?: string;
}

export interface PsmSideChatAskParams {
  sessionPath: string;
  question: string;
  language?: string;
  provider?: string;
  model?: string;
  thinkingLevel?: string;
  limit?: number;
}

export interface PsmAiTextResponse {
  text: string;
  provider?: string;
  model?: string;
}

export type PsmAgentThinkingLevel =
  | "off"
  | "minimal"
  | "low"
  | "medium"
  | "high"
  | "xhigh";
export type PsmAgentStorageScope = "memory" | "plugin";
export type PsmAgentStreamingBehavior = "steer" | "followUp";

export interface PsmAgentToolRef {
  name: string;
  permission: PsmPermission;
}

export interface PsmAgentCreateSessionParams {
  purpose: string;
  cwd?: string;
  systemPrompt?: string;
  model?: "host-default" | { provider?: string; id?: string };
  thinkingLevel?: PsmAgentThinkingLevel;
  tools: PsmAgentToolRef[];
  storage?: {
    scope: PsmAgentStorageScope;
    key?: string;
  };
}

export interface PsmAgentSessionHandle {
  sessionId: string;
  storageScope: PsmAgentStorageScope;
  storageKey?: string;
  model?: {
    provider?: string;
    id?: string;
  };
}

export interface PsmAgentRunParams {
  sessionId: string;
  prompt: string;
  streamingBehavior?: PsmAgentStreamingBehavior;
}

export interface PsmAgentRunResult {
  sessionId: string;
  text: string;
  toolResults?: unknown[];
}

export interface PsmAgentRunStreamHandlers {
  onDelta?: (delta: string) => void;
  onDone?: (result: PsmAgentRunResult) => void;
  onError?: (error: string) => void;
}

export interface PsmAgentClient {
  createSession(
    params: PsmAgentCreateSessionParams,
  ): Promise<PsmAgentSessionHandle>;
  run(params: PsmAgentRunParams): Promise<PsmAgentRunResult>;
  runStream(
    params: PsmAgentRunParams,
    handlers?: PsmAgentRunStreamHandlers,
  ): Promise<PsmAgentRunResult>;
  abort(sessionId: string): Promise<void>;
  dispose(sessionId: string): Promise<void>;
}

export interface PsmSideChatStreamHandlers {
  onDelta?: (delta: string) => void;
  onDone?: (response: PsmSideChatResponse) => void;
  onError?: (error: string) => void;
}

export interface PsmModelsClient {
  listOptions(): Promise<PsmModelOption[]>;
}

export type PsmAgentUsageState = "available" | "unavailable" | "error";

export interface PsmAgentUsageMetric {
  label: string;
  usedPercent?: number | null;
  resetAt?: string | null;
  detail?: string | null;
  remaining?: number | null;
  limit?: number | null;
  unit?: string | null;
}

export interface PsmAgentUsageProvider {
  id: string;
  name: string;
  planName?: string | null;
  fetchedAt: string;
  state: PsmAgentUsageState;
  message?: string | null;
  metrics: PsmAgentUsageMetric[];
}

export interface PsmAgentUsageStatus {
  providers: PsmAgentUsageProvider[];
  fetchedAt: string;
}

export interface PsmAgentUsageClient {
  getStatus(options?: { providerIds?: string[] }): Promise<PsmAgentUsageStatus>;
}

export interface PsmTerminalTranscriptSummary {
  id: string;
  cwd: string;
  shell: string;
  startedAt: string;
  updatedAt: string;
  bytes: number;
  active: boolean;
}

export interface PsmTerminalTranscriptChunk {
  id: string;
  entries: unknown[];
  nextOffset: number;
  fileSize: number;
  hasMore: boolean;
}

export interface PsmLiveAgentModelInfo {
  provider?: string;
  id?: string;
  name?: string;
  [key: string]: unknown;
}

export interface PsmLiveAgentContextUsage {
  used?: number;
  limit?: number;
  unit?: string;
}

export interface PsmLiveAgentTag {
  id?: string;
  name?: string;
  color?: string;
  [key: string]: unknown;
}

/** Lightweight projection of an online Pi Agent; intentionally excludes transcript entries. */
export interface PsmLiveAgentSessionSummary {
  sessionId: string;
  sessionPath?: string | null;
  pid?: number | null;
  cwd?: string | null;
  isStreaming: boolean;
  entryCount: number;
  lastSeen: string;
  model?: PsmLiveAgentModelInfo | null;
  availableModels?: PsmLiveAgentModelInfo[] | null;
  thinkingLevel?: string | null;
  contextUsage?: PsmLiveAgentContextUsage | null;
  pendingMessageCount?: number | null;
  steeringQueue?: string[] | null;
  followUpQueue?: string[] | null;
  tags?: PsmLiveAgentTag[] | null;
}

export interface PsmLiveAgentsClient {
  list(): Promise<PsmLiveAgentSessionSummary[]>;
}

/**
 * Local agent metadata from an OpenBot installation on the same machine.
 * Read-only, best-effort: an unreachable database yields an empty list.
 */
export interface PsmOpenBotAgent {
  /** Stable agent id, also the workspace directory name, e.g. `agent-<uuid>`. */
  id: string;
  name: string;
  title?: string;
  description?: string;
  avatarSeed?: string;
  /** 0-359 avatar hue used by OpenBot for the generated avatar. */
  avatarHue?: number;
  avatarUrl?: string;
  /** Absolute workspace path, matching the session `cwd` PSM shows as a project. */
  workspacePath?: string;
}

export interface PsmOpenBotClient {
  listAgents(): Promise<PsmOpenBotAgent[]>;
}

/** Marker-detection result for one project directory. */
export interface PsmProjectDetection {
  /** Echo of the requested path (or the stored project root for whole-list scans). */
  path: string;
  /** Directory basename. */
  name: string;
  /** `false` means the path is outside the auto-authorized scan whitelist (known projects). */
  authorized: boolean;
  /** Normalized project kind (`rust`, `react`, `tauri`, ...), `null` when unknown or unauthorized. */
  kind: string | null;
}

export interface PsmProjectsClient {
  /**
   * Detect project kinds by marker files. Omit `paths` to scan every
   * auto-authorized project root. Unauthorized paths come back with
   * `authorized: false`; no directory outside the whitelist is read.
   */
  detect(paths?: string[]): Promise<PsmProjectDetection[]>;
}

/** A view of a peer reported by the existing Mesh Hub, never inferred from Pi Live. */
export interface PsmMeshPeer {
  sessionId: string;
  sessionFile: string;
  cwd: string;
  pid: number;
  machineId: string;
  startedAt: string;
  state: 'running' | 'waiting' | 'offline' | 'closed';
  lastHeartbeat: string;
  title?: string;
  model?: string;
  ephemeral?: boolean;
  persistence?: 'file' | 'memory';
  git: { repoRoot: string | null; branch: string | null; worktree: 'main' | 'linked' | null; commonRoot: string | null };
  files: Array<{ path: string; op: 'edit' | 'write'; ts: string }>;
  following: string[];
}

export interface PsmMeshHerdrAgent {
  paneId: string;
  workspaceId: string;
  sessionPath: string | null;
  status: string;
}

export interface PsmMeshClient {
  peers(): Promise<PsmMeshPeer[]>;
  herdrAgents(): Promise<PsmMeshHerdrAgent[]>;
  /** Focus an existing Herdr host through the Hub; never launches/resumes a peer. */
  focus(targetSessionId: string): Promise<{ ok: true; message?: string; workspaceId?: string }>;
  send(params: { targetSessionId: string; text: string; mode: 'steer' | 'followUp'; fromSessionId?: string }): Promise<{ ok: true; disposition?: string }>;
  cancel(targetSessionId: string): Promise<{ ok: true }>;
  follow(params: { fromSessionId: string; targetSessionId: string; following: boolean }): Promise<{ ok: true }>;
}

export interface PsmTerminalOpenParams {
  cwd: string;
  label?: string;
}

/** Requests the host to open its existing TerminalPanel; raw PTY control is not exposed. */
export interface PsmTerminalClient {
  open(params: PsmTerminalOpenParams): Promise<void>;
}

export interface PsmTerminalHistoryClient {
  listSessions(): Promise<PsmTerminalTranscriptSummary[]>;
  readTranscript(
    id: string,
    options?: { offset?: number; maxBytes?: number },
  ): Promise<PsmTerminalTranscriptChunk>;
}

export interface PsmJsonConfigReadOptions<TDefault = unknown> {
  defaultValue?: TDefault;
}

export interface PsmJsonConfigClient {
  read<T = unknown>(
    key: string,
    options?: PsmJsonConfigReadOptions<T>,
  ): Promise<T>;
  write<T = unknown>(key: string, value: T): Promise<void>;
}

export interface PsmFsRootInfo {
  id: string;
  path: string;
  read: boolean;
}

export interface PsmFsEntry {
  rootId: string;
  path: string;
  name: string;
  kind: "file" | "directory";
  size?: number;
  modifiedAt?: string;
}

export interface PsmFsReadOptions {
  encoding?: "utf-8" | "base64";
  maxBytes?: number;
}

export interface PsmFsReadResult {
  rootId: string;
  path: string;
  content: string;
  encoding: "utf-8" | "base64";
  bytes: number;
  mimeType?: string;
}

export interface PsmFsClient {
  roots(): Promise<PsmFsRootInfo[]>;
  list(rootId: string, path?: string): Promise<PsmFsEntry[]>;
  read(
    rootId: string,
    path: string,
    options?: PsmFsReadOptions,
  ): Promise<PsmFsReadResult>;
  stat(rootId: string, path: string): Promise<PsmFsEntry | null>;
}

export interface PsmWidgetRecord {
  id: string;
  title: string;
  timestamp: string;
  file: string;
  width: number;
  height: number;
  isSVG: boolean;
  cwd?: string;
  interactionData?: unknown;
  archivedAt?: string;
}

export interface PsmWidgetHtml {
  record: PsmWidgetRecord;
  html: string;
  bytes: number;
}

export interface PsmWidgetsClient {
  list(options?: {
    includeArchived?: boolean;
    cwd?: string;
    limit?: number;
  }): Promise<PsmWidgetRecord[]>;
  get(file: string): Promise<PsmWidgetRecord | null>;
  readHtml(
    file: string,
    options?: { maxBytes?: number },
  ): Promise<PsmWidgetHtml | null>;
}

export interface PsmWindowOpenParams {
  title: string;
  html?: string;
  url?: string;
  width?: number;
  height?: number;
  floating?: boolean;
}

export interface PsmWindowHandle {
  id: string;
  close(): Promise<void>;
}

export interface PsmWindowsClient {
  open(params: PsmWindowOpenParams): Promise<PsmWindowHandle>;
}

export interface PsmFavoritesClient {
  list(): Promise<PsmFavoriteItem[]>;
  toggle(item: Omit<PsmFavoriteItem, 'addedAt'>): Promise<void>;
  remove(id: string): Promise<void>;
}

export interface PsmCapabilityClient {
  favorites: PsmFavoritesClient;
  records: PsmRecordsClient;
  sessions: PsmSessionsClient;
  search: PsmSearchClient;
  agent: PsmAgentClient;
  models: PsmModelsClient;
  agentUsage: PsmAgentUsageClient;
  liveAgents: PsmLiveAgentsClient;
  openbot: PsmOpenBotClient;
  projects: PsmProjectsClient;
  mesh: PsmMeshClient;
  terminal: PsmTerminalClient;
  terminalHistory: PsmTerminalHistoryClient;
  tags: PsmTagsClient;
  config: PsmJsonConfigClient;
  fs: PsmFsClient;
  widgets: PsmWidgetsClient;
  windows: PsmWindowsClient;
}

export interface CreatePsmClientOptions {
  transport: PsmTransport;
  permissions?: PsmPermissionContext;
  agent?: PsmAgentClient;
}
