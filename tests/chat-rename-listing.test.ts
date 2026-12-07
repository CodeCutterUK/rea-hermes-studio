// @vitest-environment jsdom

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { activateHermesCore } from "../src/host/hermes-core-bridge";
import { createObsidianVscodeShim } from "../src/host/obsidian-shim";

// A fake agent that lists one saved chat, "sess-old", and answers nothing else. Renaming a chat
// runs `hermes sessions rename`, so the fake agent also exits 0 for that command.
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
if (process.argv[2] === "sessions" && process.argv[3] === "rename") {
  process.stdout.write("renamed\\n");
  process.exit(0);
}
const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", (line) => {
  if (!line.trim()) return;
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  const reply = (result) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result }) + "\\n");
  if (msg.method === "initialize") {
    reply({ protocolVersion: 1, agentInfo: { name: "hermes", version: "1.0.0" }, agentCapabilities: { loadSession: true, sessionCapabilities: { list: {} } } });
  } else if (msg.method === "session/list") {
    reply({ sessions: [{ sessionId: "sess-old", title: "Help me close out phase 15", cwd: process.cwd(), updatedAt: "2026-12-06T10:00:00Z" }] });
  } else if (msg.method === "session/new") {
    reply({ sessionId: "sess-new", models: { currentModelId: "m", availableModels: [{ modelId: "m", name: "M" }] }, modes: { currentModeId: "default", availableModes: [{ id: "default", name: "Manual" }] } });
  } else if (msg.method === "session/set_mode") {
    reply({});
  } else if (msg.id !== undefined) {
    reply({});
  }
});
`,
    { mode: 0o755 },
  );
  return file;
}

function startCore(name: string) {
  const tmpVault = fs.mkdtempSync(path.join(os.tmpdir(), `hermes-rename-${name}-`));
  const shim = createObsidianVscodeShim({
    vaultBasePath: tmpVault,
    vaultName: `RenameVault-${name}`,
    getSettings: () => ({ path: fakeAgent(tmpVault), environment: {}, autoStart: true, notifications: "all" }),
  });
  const core = activateHermesCore({ vscodeShim: shim, extensionPath: tmpVault });
  const cleanup = async () => {
    await core.deactivate();
    fs.rmSync(tmpVault, { recursive: true, force: true });
  };
  return { core, cleanup };
}

describe("renaming a saved chat the list has not shown yet", () => {
  it("lists the chats first, then renames the chat", async () => {
    const { core, cleanup } = startCore("lists-first");
    // Nothing has listed the chat yet, so Studio does not know its title.
    expect(core.sessionTitle("sess-old")).toBeUndefined();

    const ok = await core.renameSession("sess-old", "ttm-P15 Close Out");

    expect(ok).toBe(true);
    expect(core.sessionTitle("sess-old")).toBe("ttm-P15 Close Out");
    await cleanup();
  });
});

describe("why a rename was refused", () => {
  it("reports the refusal reason when the chat is not in the folder's list", async () => {
    const { core, cleanup } = startCore("refused");

    const ok = await core.renameSession("sess-missing", "ttm-P15 Close Out");

    expect(ok).toBe(false);
    expect(core.renameError()).toBe("That session is not in this folder's list.");
    await cleanup();
  });

  it("clears the reason after a rename succeeds", async () => {
    const { core, cleanup } = startCore("cleared");
    await core.renameSession("sess-missing", "x");
    expect(core.renameError()).not.toBeNull();

    await core.renameSession("sess-old", "ttm-P15 Close Out");

    expect(core.renameError()).toBeNull();
    await cleanup();
  });
});
