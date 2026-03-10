import { describe, expect, test } from "bun:test";
import { resolveModeSelection } from "./interviewEventReducer";

describe("resolveModeSelection", () => {
  test("switches active mode directly before first turn", () => {
    const result = resolveModeSelection({
      currentMode: "traditional",
      requestedMode: "intelligent",
      hasSubmittedTurn: false,
    });

    expect(result.effectiveMode).toBe("intelligent");
    expect(result.pendingModeSwitch).toBeUndefined();
  });

  test("queues mode switch after conversation started", () => {
    const result = resolveModeSelection({
      currentMode: "traditional",
      requestedMode: "intelligent",
      hasSubmittedTurn: true,
    });

    expect(result.effectiveMode).toBe("traditional");
    expect(result.pendingModeSwitch).toBe("intelligent");
  });

  test("does nothing when selecting same mode", () => {
    const result = resolveModeSelection({
      currentMode: "traditional",
      requestedMode: "traditional",
      hasSubmittedTurn: true,
    });

    expect(result.effectiveMode).toBe("traditional");
    expect(result.pendingModeSwitch).toBeUndefined();
  });
});
