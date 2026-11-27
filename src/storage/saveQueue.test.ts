import { describe, expect, it } from "vitest";
import type { SaveResult } from "./repertoireStorage";
import { createSaveQueue, SaveStatus } from "./saveQueue";

/** A fake `save` whose writes finish only when the test says so. */
function controlledSave() {
  const calls: string[] = [];
  const finishers: ((result: SaveResult) => void)[] = [];
  let inFlight = 0;
  let maxInFlight = 0;

  function save(value: string): Promise<SaveResult> {
    calls.push(value);
    inFlight += 1;
    maxInFlight = Math.max(maxInFlight, inFlight);
    return new Promise((resolve) => {
      finishers.push((result) => {
        inFlight -= 1;
        resolve(result);
      });
    });
  }

  /** Finishes the oldest running write, then lets the queue react. */
  async function finish(result: SaveResult = { ok: true }) {
    const finisher = finishers.shift();
    if (!finisher) throw new Error("no write is running");
    finisher(result);
    // Lets the awaiting code in the queue run before the test continues.
    await new Promise((resolve) => setTimeout(resolve, 0));
  }

  return {
    save,
    finish,
    calls,
    get maxInFlight() {
      return maxInFlight;
    },
  };
}

function setup() {
  const fake = controlledSave();
  const statuses: SaveStatus[] = [];
  const queue = createSaveQueue(fake.save, (status) => statuses.push(status));
  return { fake, statuses, queue };
}

describe("createSaveQueue", () => {
  it("writes a pushed value right away and reports saving then saved", async () => {
    const { fake, statuses, queue } = setup();

    queue.push("v1");
    expect(fake.calls).toEqual(["v1"]);
    expect(statuses).toEqual([{ kind: "saving" }]);

    await fake.finish();
    await queue.idle();
    expect(statuses).toEqual([{ kind: "saving" }, { kind: "saved" }]);
  });

  it("writes only the last value pushed during a write, after it", async () => {
    const { fake, queue } = setup();

    queue.push("v1");
    queue.push("v2");
    queue.push("v3");
    expect(fake.calls).toEqual(["v1"]);

    await fake.finish();
    expect(fake.calls).toEqual(["v1", "v3"]);

    await fake.finish();
    await queue.idle();
    expect(fake.calls).toEqual(["v1", "v3"]);
    expect(fake.maxInFlight).toBe(1);
  });

  it("reports saved once at the end of a chain of writes", async () => {
    const { fake, statuses, queue } = setup();

    queue.push("v1");
    queue.push("v2");
    await fake.finish();
    await fake.finish();
    await queue.idle();

    expect(statuses).toEqual([{ kind: "saving" }, { kind: "saved" }]);
  });

  it("reports the error of a failed write", async () => {
    const { fake, statuses, queue } = setup();

    queue.push("v1");
    await fake.finish({ ok: false, error: "disk full" });
    await queue.idle();

    expect(statuses.at(-1)).toEqual({ kind: "error", message: "disk full" });
  });

  it("retries with the next push after a failure", async () => {
    const { fake, statuses, queue } = setup();

    queue.push("v1");
    await fake.finish({ ok: false, error: "disk full" });
    queue.push("v2");
    expect(fake.calls).toEqual(["v1", "v2"]);

    await fake.finish();
    await queue.idle();
    expect(statuses.at(-1)).toEqual({ kind: "saved" });
  });

  it("reports saved when a failed write is followed by a successful one", async () => {
    const { fake, statuses, queue } = setup();

    queue.push("v1");
    queue.push("v2");
    await fake.finish({ ok: false, error: "disk full" });
    await fake.finish();
    await queue.idle();

    expect(statuses).toEqual([{ kind: "saving" }, { kind: "saved" }]);
  });

  it("turns a save that throws into an error status", async () => {
    const statuses: SaveStatus[] = [];
    const queue = createSaveQueue<string>(
      () => Promise.reject(new Error("boom")),
      (status) => statuses.push(status),
    );

    queue.push("v1");
    await queue.idle();

    expect(statuses.at(-1)).toEqual({ kind: "error", message: "boom" });
  });

  it("is idle when nothing was pushed", async () => {
    const { fake, statuses, queue } = setup();
    await queue.idle();
    expect(fake.calls).toEqual([]);
    expect(statuses).toEqual([]);
  });
});
