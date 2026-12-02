import { describe, expect, it } from "vitest";
import { SavedToggleTracker } from "@/lib/savedToggleState";

describe("SavedToggleTracker rapid-toggle rollback", () => {
  const id = "00000000-0000-4000-8000-000000000001";

  it("rolls back to initial confirmed false when two rapid toggles both fail", () => {
    const tracker = new SavedToggleTracker();

    const first = tracker.begin(id, false);
    expect(first.next).toBe(true);

    const second = tracker.begin(id, first.next);
    expect(second.next).toBe(false);

    const firstOutcome = tracker.finish(id, first.requestId, first.next, false);
    expect(firstOutcome.isLatest).toBe(false);
    expect(firstOutcome.rollbackTo).toBeNull();

    const secondOutcome = tracker.finish(
      id,
      second.requestId,
      second.next,
      false,
    );
    expect(secondOutcome.isLatest).toBe(true);
    expect(secondOutcome.rollbackTo).toBe(false);
    expect(secondOutcome.remainingInFlight).toBe(0);
  });

  it("rolls back to #1's server-confirmed true when #1 succeeds and #2 fails", () => {
    const tracker = new SavedToggleTracker();

    const first = tracker.begin(id, false);
    const second = tracker.begin(id, first.next);

    const firstOutcome = tracker.finish(id, first.requestId, first.next, true);
    expect(firstOutcome.rollbackTo).toBeNull();

    const secondOutcome = tracker.finish(
      id,
      second.requestId,
      second.next,
      false,
    );
    expect(secondOutcome.isLatest).toBe(true);
    expect(secondOutcome.rollbackTo).toBe(true);
    expect(secondOutcome.remainingInFlight).toBe(0);
  });

  it("does not roll back newer confirmed state if an older slow request fails", () => {
    const tracker = new SavedToggleTracker();

    const first = tracker.begin(id, false);
    const second = tracker.begin(id, first.next);

    const secondOutcome = tracker.finish(
      id,
      second.requestId,
      second.next,
      true,
    );
    expect(secondOutcome.isLatest).toBe(true);
    expect(secondOutcome.rollbackTo).toBeNull();

    const firstOutcome = tracker.finish(id, first.requestId, first.next, false);
    expect(firstOutcome.isLatest).toBe(false);
    expect(firstOutcome.rollbackTo).toBeNull();
  });
});
