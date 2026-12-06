// @vitest-environment jsdom

import { describe, expect, it, vi } from "vitest";
import HermesStudioPlugin from "../src/main";

// The public API other plugins call (app.plugins.plugins["hermes-studio"].sendPromptWithId)
// must hand the `title` to the core. The core renames the new chat with it.
function pluginWithCoreSpy() {
  const plugin: any = Object.create(HermesStudioPlugin.prototype);
  const core = {
    sendPrompt: vi.fn(async () => true),
    sendPromptWithId: vi.fn(async () => ({ sent: true, sessionId: "sess-9" })),
  };
  plugin.core = core;
  plugin.prepareChatFolder = vi.fn(async () => {});
  return { plugin, core };
}

describe("the public send API passes the chat title to the core", () => {
  it("sendPromptWithId forwards title and notePath", async () => {
    const { plugin, core } = pluginWithCoreSpy();
    const r = await plugin.sendPromptWithId("Close out phase 35", {
      notePath: "Projects/factory/Inbox/P35 Exit check.md",
      title: "software-factory-P35 Close Out",
    });
    expect(r).toEqual({ sent: true, sessionId: "sess-9" });
    expect(core.sendPromptWithId).toHaveBeenCalledWith("Close out phase 35", {
      skills: undefined,
      title: "software-factory-P35 Close Out",
    });
  });

  it("sendPrompt forwards title too", async () => {
    const { plugin, core } = pluginWithCoreSpy();
    await plugin.sendPrompt("Hello", { title: "factory-P1 Close Out" });
    expect(core.sendPrompt).toHaveBeenCalledWith("Hello", {
      skills: undefined,
      title: "factory-P1 Close Out",
    });
  });

  it("an options-less call still works", async () => {
    const { plugin, core } = pluginWithCoreSpy();
    await plugin.sendPromptWithId("Hello");
    expect(core.sendPromptWithId).toHaveBeenCalledWith("Hello", {
      skills: undefined,
      title: undefined,
    });
  });
});
