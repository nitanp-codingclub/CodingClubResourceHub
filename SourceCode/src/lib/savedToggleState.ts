type ToggleEntry = {
  confirmed: boolean;
  lastConfirmedRequestId: number;
  latestRequestId: number;
  inFlightCount: number;
};

/**
 * Tracks optimistic vs server-confirmed save state per resource across
 * overlapping in-flight toggles so rapid clicks never roll back to an
 * unconfirmed optimistic value.
 */
export class SavedToggleTracker {
  private readonly entries = new Map<string, ToggleEntry>();

  begin(
    id: string,
    currentEffectiveSaved: boolean,
  ): { requestId: number; next: boolean } {
    let entry = this.entries.get(id);
    if (!entry) {
      entry = {
        confirmed: currentEffectiveSaved,
        lastConfirmedRequestId: 0,
        latestRequestId: 0,
        inFlightCount: 0,
      };
      this.entries.set(id, entry);
    } else if (entry.inFlightCount === 0) {
      entry.confirmed = currentEffectiveSaved;
    }

    entry.inFlightCount += 1;
    entry.latestRequestId += 1;

    return {
      requestId: entry.latestRequestId,
      next: !currentEffectiveSaved,
    };
  }

  finish(
    id: string,
    requestId: number,
    attemptedNext: boolean,
    success: boolean,
  ): {
    isLatest: boolean;
    rollbackTo: boolean | null;
    remainingInFlight: number;
  } {
    const entry = this.entries.get(id);
    if (!entry) {
      return { isLatest: false, rollbackTo: null, remainingInFlight: 0 };
    }

    entry.inFlightCount = Math.max(0, entry.inFlightCount - 1);
    const isLatest = entry.latestRequestId === requestId;

    if (success) {
      if (requestId > entry.lastConfirmedRequestId) {
        entry.lastConfirmedRequestId = requestId;
        entry.confirmed = attemptedNext;
      }
      return {
        isLatest,
        rollbackTo: null,
        remainingInFlight: entry.inFlightCount,
      };
    }

    return {
      isLatest,
      rollbackTo: isLatest ? entry.confirmed : null,
      remainingInFlight: entry.inFlightCount,
    };
  }

  clear(id: string): void {
    this.entries.delete(id);
  }
}
