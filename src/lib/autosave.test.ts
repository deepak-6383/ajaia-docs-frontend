import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ApiError } from "./api";
import { Autosaver, type SaveStatus } from "./autosave";

let statuses: SaveStatus["state"][];

beforeEach(() => {
  vi.useFakeTimers();
  statuses = [];
});
afterEach(() => vi.useRealTimers());

function create(save: (content: string, version: number) => Promise<{ version: number }>) {
  return new Autosaver({
    version: 1,
    save,
    onStatus: (s) => statuses.push(s.state),
    delayMs: 100,
    retryMs: 500,
  });
}

it("sends one save for a burst of typing", async () => {
  const save = vi.fn(async (_: string, version: number) => ({ version: version + 1 }));
  const saver = create(save);
  saver.change("a");
  saver.change("ab");
  saver.change("abc");
  await vi.advanceTimersByTimeAsync(100);
  expect(save.mock.calls).toEqual([["abc", 1]]);
  expect(statuses.at(-1)).toBe("saved");
  expect(saver.hasUnsavedChanges).toBe(false);
});

it("never overlaps saves, and bases the next one on the returned version", async () => {
  const finish: (() => void)[] = [];
  const save = vi.fn(
    (_: string, version: number) =>
      new Promise<{ version: number }>((resolve) => finish.push(() => resolve({ version: version + 1 }))),
  );
  const saver = create(save);
  saver.change("first");
  await vi.advanceTimersByTimeAsync(100);
  saver.change("second");
  await vi.advanceTimersByTimeAsync(1000);
  expect(save).toHaveBeenCalledTimes(1);

  finish[0]!();
  await vi.advanceTimersByTimeAsync(0);
  expect(save.mock.calls[1]).toEqual(["second", 2]);
  expect(statuses).not.toContain("saved");
  finish[1]!();
  await vi.advanceTimersByTimeAsync(0);
  expect(statuses.at(-1)).toBe("saved");
});

it("retries after a network failure without losing the text", async () => {
  const save = vi
    .fn()
    .mockRejectedValueOnce(new ApiError(0, "offline"))
    .mockResolvedValueOnce({ version: 2 });
  const saver = create(save);
  saver.change("keep me");
  await vi.advanceTimersByTimeAsync(100);
  expect(statuses.at(-1)).toBe("retrying");
  expect(saver.hasUnsavedChanges).toBe(true);
  await vi.advanceTimersByTimeAsync(500);
  expect(save).toHaveBeenLastCalledWith("keep me", 1);
  expect(statuses.at(-1)).toBe("saved");
});

it("stops on a conflict until it is reset to the latest version", async () => {
  const save = vi.fn().mockRejectedValueOnce(new ApiError(409, "conflict")).mockResolvedValue({ version: 8 });
  const saver = create(save);
  saver.change("mine");
  await vi.advanceTimersByTimeAsync(100);
  saver.change("mine, continued");
  await vi.advanceTimersByTimeAsync(5000);
  expect(save).toHaveBeenCalledTimes(1);
  expect(statuses.at(-1)).toBe("conflict");

  saver.reset(7);
  saver.change("fresh");
  await vi.advanceTimersByTimeAsync(100);
  expect(save).toHaveBeenLastCalledWith("fresh", 7);
});
