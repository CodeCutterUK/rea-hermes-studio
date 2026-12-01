// @vitest-environment jsdom

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { activateHermesCore } from "../src/host/hermes-core-bridge";
import { createObsidianVscodeShim } from "../src/host/obsidian-shim";

// A fake agent that accepts a prompt and never answers it, so the turn stays open.
function fakeAgent(dir: string): string {
  const file = path.join(dir, "fake-hermes.js");
  fs.writeFileSync(
    file,
    `#!/usr/bin/env node
const readline = require("node:readline");
if (process.argv.includes("--print-runtime-command")) {
  console.log(JSON.stringify([process.execPath, "-e", "// hermes_bootstrap; runpy.run_module('hermes')"]));
  process.exit(0);
}
let sessionSeq = 0;
const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", (line) => {
  if (!line.trim()) return;
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  const reply = (result) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result }) + "\\n");
  if (msg.method === "initialize") {
    reply({ protocolVersion: 1, agentInfo: { name: "hermes", version: "1.0.0" }, agentCapabilities: {} });
  } else if (msg.method === "session/new") {
    const sid = "sess-" + (++sessionSeq);
    reply({ sessionId: sid, models: { currentModelId: "openai/gpt-5.4", availableModels: [{ modelId: "openai/gpt-5.4", name: "GPT-5.4" }] }, modes: { currentModeId: "default", availableModes: [{ id: "default", name: "Manual" }] } });
  } else if (msg.method === "session/set_mode") {
    reply({});
  } else if (msg.method === "session/prompt") {
    // no reply: the turn is still running
  } else if (msg.id !== undefined) {
    reply({});
  }
});
`,
    { mode: 0o755 },
  );
  return file;
}

describe("a new chat is named by the title it is started with", () => {
  it("renames the started chat to the given title", async () => {
    const tmpVault = fs.mkdtempSync(path.join(os.tmpdir(), "hermes-chat-title-"));
    const shim = createObsidianVscodeShim({
      vaultBasePath: tmpVault,
      vaultName: "ChatTitleVault",
      getSettings: () => ({ path: fakeAgent(tmpVault), environment: {}, autoStart: true, notifications: "all" }),
    });
    const core = activateHermesCore({ vscodeShim: shim, extensionPath: tmpVault });

    const started = await core.sendPromptWithId("Close out phase 12", { title: "factory-P12 Close Out" });
    expect(started).toEqual({ sent: true, sessionId: "sess-1" });
    // Give the rename its turn on the queue.
    await new Promise((r) => setTimeout(r, 100));
    expect(core.sessionTitle("sess-1")).toBe("factory-P12 Close Out");

    await core.deactivate();
    fs.rmSync(tmpVault, { recursive: true, force: true });
  });
});

describe("a title the store refuses", () => {
  it("does not stop the send, and the chat keeps its id", async () => {
    const tmpVault = fs.mkdtempSync(path.join(os.tmpdir(), "hermes-chat-title-refused-"));
    const shim = createObsidianVscodeShim({
      vaultBasePath: tmpVault,
      vaultName: "ChatTitleRefusedVault",
      getSettings: () => ({ path: fakeAgent(tmpVault), environment: {}, autoStart: true, notifications: "all" }),
    });
    const core = activateHermesCore({ vscodeShim: shim, extensionPath: tmpVault });

    // An empty title is refused by Studio before any CLI call; the chat must still start.
    const started = await core.sendPromptWithId("Close out phase 12", { title: "   " });
    expect(started).toEqual({ sent: true, sessionId: "sess-1" });
    expect(core.currentSessionId()).toBe("sess-1");

    await core.deactivate();
    fs.rmSync(tmpVault, { recursive: true, force: true });
  });
});
