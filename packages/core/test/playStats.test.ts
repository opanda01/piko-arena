import { describe, expect, it } from "vitest";
import { addStat, getFirstBattleBucket, trackInstall, trackReturn } from "../src/index.js";

describe("anonymous play counters", () => {
  it("counts an install once and a return only on day 1 and day 7", () => {
    let record = trackInstall("2026-12-30");
    expect(record.queue).toEqual([{ event: "install", value: "new" }]);

    for (const days of [0, 1, 1, 3, 7, 9]) record = trackReturn(record, days);
    expect(record.queue.map((s) => s.value)).toEqual(["new", "d1", "d7"]);
  });

  it("never repeats an event after it was sent", () => {
    const first = addStat(trackInstall("2026-12-30"), "first_run", "won");
    const sent = { ...first, queue: [] };
    expect(addStat(sent, "first_run", "left").queue).toEqual([]);
  });

  it("groups the time to the first battle", () => {
    expect([0, 5, 5.1, 10, 39, 41].map(getFirstBattleBucket)).toEqual([
      "to_5",
      "to_5",
      "to_10",
      "to_10",
      "to_40",
      "over_40",
    ]);
  });
});
