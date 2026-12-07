import os from "node:os";
import path from "node:path";
import { createHermesExtensionModule } from "./hermes-core.cjs";
import type { createObsidianVscodeShim } from "./obsidian-shim";

export interface ActivateHermesCoreOptions {
  vscodeShim: ReturnType<typeof createObsidianVscodeShim>;
  extensionPath: string;
  pluginVersion?: string;
  globalStoragePath?: string;
  initialWorkspaceState?: Record<string, any>;
  onWorkspaceStateChange?: (state: Record<string, any>) => void;
  resolvePromptWikiLinks?: (promptText: string) => string[];
  getCustomEnv?: () => Record<string, string>;
  initialMode?: string;
  onModeChange?: (modeId: string) => void;
  /** Working folder for a new chat (the project for the open note). Unset or undefined = the vault. */
  chatFolder?: () => { path: string; name: string } | undefined;
}

export interface ActivatedHermesCore {
  subscriptions: Array<{ dispose?: () => any }>;
  workspaceStateData: Record<string, any>;
  setMode: (modeId: string) => Promise<void>;
  sendPrompt: (text: string, opts?: { skills?: string[]; title?: string }) => Promise<boolean>;
  /** Sends like sendPrompt, and returns the id of the chat it went into (null when nothing was sent). */
  sendPromptWithId: (
    text: string,
    opts?: { skills?: string[]; title?: string },
  ) => Promise<{ sent: boolean; sessionId: string | null }>;
  /** The hermes binary the chat launches, or undefined when none is found. */
  hermesBinary: () => string | undefined;
  /** Reopens a saved chat by session id. False when it cannot be opened. */
  openSession: (sessionId: string) => Promise<boolean>;
  /** Why the last openSession failed, in Studio's own words, or null when there is none. */
  openError: () => string | null;
  /** Switches the chat view to a tab (chat, learning, memory, capabilities, agents, terminal). */
  showTab: (tab: string) => Promise<boolean>;
  /** Clears the chat view to the state a fresh plugin load shows. Starts no server session. */
  blankChat: () => Promise<boolean>;
  /** The chat currently open in the view, or null when none is. */
  currentSessionId: () => string | null;
  /** Renames a chat by id, through the chat list's own rename. Resolves true when the title took effect. */
  renameSession: (sessionId: string, title: string) => Promise<boolean>;
  /** The title Studio shows for a chat, or undefined when it has not listed one. */
  sessionTitle: (sessionId: string) => string | undefined;
  /** Why the last rename was refused, in Studio's own words, or null. */
  renameError: () => string | null;
  /** The open-file context a send would attach now: a new chat includes it, a mid-chat send only if opted in. */
  attachEditorContextFor: (attachments?: unknown[]) => unknown;
  __setTurnForTest: (n: number) => void;
  deactivate: () => Promise<void>;
}

export function activateHermesCore(options: ActivateHermesCoreOptions): ActivatedHermesCore {
  const { vscodeShim, extensionPath } = options;
  const workspaceStateData: Record<string, any> = {
    ...(options.initialWorkspaceState ?? {}),
  };
  const globalStateData: Record<string, any> = {};
  const subscriptions: Array<{ dispose?: () => any }> = [];

  const createMemento = (
    store: Record<string, any>,
    onChange?: (next: Record<string, any>) => void,
  ) => ({
    get<T>(key: string, defaultValue?: T): T {
      return key in store ? (store[key] as T) : (defaultValue as T);
    },
    async update(key: string, value: any): Promise<void> {
      if (value === undefined) {
        delete store[key];
      } else {
        store[key] = value;
      }
      onChange?.({ ...store });
    },
    keys(): readonly string[] {
      return Object.keys(store);
    },
  });

  const extContext = {
    subscriptions,
    extensionUri: vscodeShim.Uri.file(extensionPath),
    extensionPath,
    globalStorageUri: vscodeShim.Uri.file(
      options.globalStoragePath ?? path.join(os.homedir(), ".hermes", "obsidian-storage"),
    ),
    workspaceState: createMemento(workspaceStateData, options.onWorkspaceStateChange),
    globalState: createMemento(globalStateData),
    extension: {
      id: "hermes-studio",
      packageJSON: {
        name: "hermes-studio",
        version: options.pluginVersion ?? "0.6.19",
      },
    },
  };

  const mod = createHermesExtensionModule(vscodeShim, {
    resolvePromptWikiLinks: options.resolvePromptWikiLinks,
    getCustomEnv: options.getCustomEnv,
    getInitialMode: () => options.initialMode ?? "default",
    onModeChange: options.onModeChange,
    chatFolder: options.chatFolder,
  });

  mod.activate(extContext);

  return {
    subscriptions,
    workspaceStateData,
    async setMode(modeId: string) {
      await mod.setMode?.(modeId);
    },
    __setTurnForTest(n: number) {
      mod.__setTurnForTest?.(n);
    },
    attachEditorContextFor(attachments: unknown[] = []) {
      return mod.attachEditorContextFor?.(attachments);
    },
    async sendPrompt(text: string, opts?: { skills?: string[]; title?: string }) {
      return (await mod.sendPrompt?.(text, opts)) === true;
    },
    async sendPromptWithId(text: string, opts?: { skills?: string[]; title?: string }) {
      const r = await mod.sendPromptWithId?.(text, opts);
      return { sent: r?.sent === true, sessionId: r?.sessionId ?? null };
    },
    hermesBinary: () => mod.hermesBinary?.(),
    async openSession(sessionId: string) {
      return (await mod.openSession?.(sessionId)) === true;
    },
    openError() {
      return mod.openError?.() ?? null;
    },
    async showTab(tab: string) {
      return (await mod.showTab?.(tab)) === true;
    },
    async blankChat() {
      return (await mod.blankChat?.()) === true;
    },
    currentSessionId() {
      return mod.currentSessionId?.() ?? null;
    },
    async renameSession(sessionId: string, title: string) {
      return (await mod.renameSession?.(sessionId, title)) === true;
    },
    sessionTitle(sessionId: string) {
      return mod.sessionTitle?.(sessionId) ?? undefined;
    },
    renameError() {
      return mod.renameError?.() ?? null;
    },
    async deactivate() {
      try {
        await mod.deactivate?.();
      } catch {}
      for (const sub of subscriptions.splice(0)) {
        try {
          sub?.dispose?.();
        } catch {}
      }
    },
  };
}
