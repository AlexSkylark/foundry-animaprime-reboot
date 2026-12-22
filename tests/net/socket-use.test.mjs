import fs from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

const SRC = path.resolve(import.meta.dirname, "../../src");

// Everything that crosses the network goes through documents and queries (ADR-0004). Only the watchdog may see the socket.
it("nothing but src/net/connection.mjs touches Foundry's socket", () => {
  const users = fs
    .readdirSync(SRC, { recursive: true })
    .filter((file) => file.endsWith(".mjs"))
    .filter((file) => {
      const code = fs.readFileSync(path.join(SRC, file), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      return /\bsocket\b/i.test(code);
    });
  expect(users.map((file) => file.replaceAll("\\", "/"))).toEqual(["net/connection.mjs"]);
});
