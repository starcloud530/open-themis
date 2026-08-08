import { describe, expect, it } from "vitest";
import { OPEN_TOOL_PACKAGES, knownOpenToolPackages } from "./tool-packages.js";

describe("OPEN_TOOL_PACKAGES", () => {
  it("lists open-source harness packages in stable order", () => {
    expect(OPEN_TOOL_PACKAGES).toEqual(["templates", "kb", "escalate", "image2text"]);
    expect(knownOpenToolPackages()).toEqual(OPEN_TOOL_PACKAGES);
  });
});
