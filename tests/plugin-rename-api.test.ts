// @vitest-environment jsdom

import { describe, expect, it, vi } from "vitest";
import HermesStudioPlugin from "../src/main";

// Other plugins (the factory plugin) rename and read chat titles through the public plugin object.
function pluginWithCore() {
  const plugin: any = Object.create(HermesStudioPlugin.prototype);
  const core = {
    renameSession: vi.fn(async () => true),
    sessionTitle: vi.fn((id: string) =>
      id === "sess-1" ? "Help me close out phase 35" : undefined,
    ),
  };
  plugin.core = core;
  return { plugin, core };
}

describe("the public rename API", () => {
  it("renameSession forwards the id and title to the core and returns its result", async () => {
    const { plugin, core } = pluginWithCore();
    expect(await plugin.renameSession("sess-1", "factory-P35 Close Out")).toBe(true);
    expect(core.renameSession).toHaveBeenCalledWith("sess-1", "factory-P35 Close Out");
  });

  it("renameSession resolves false when there is no core", async () => {
    const plugin: any = Object.create(HermesStudioPlugin.prototype);
    expect(await plugin.renameSession("sess-1", "x")).toBe(false);
  });

  it("sessionTitle returns the core's title, or undefined when unknown", () => {
    const { plugin } = pluginWithCore();
    expect(plugin.sessionTitle("sess-1")).toBe("Help me close out phase 35");
    expect(plugin.sessionTitle("nope")).toBeUndefined();
  });

  it("sessionTitle is undefined when there is no core", () => {
    const plugin: any = Object.create(HermesStudioPlugin.prototype);
    expect(plugin.sessionTitle("sess-1")).toBeUndefined();
  });
});
