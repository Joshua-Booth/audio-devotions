import { describe, it, expect } from "vitest";
import { getDevotions } from "./sources";

describe("getDevotions", () => {
  it("lists the six devotions in playing order", () => {
    expect(getDevotions().map((d) => d.name)).toEqual([
      "Charles Spurgeon - Morning",
      "Charles Spurgeon - Evening",
      "Word For Today",
      "Our Daily Bread",
      "Faith's Checkbook",
      "Michael Youssef",
    ]);
  });

  it("builds each URL from the zero-padded date", () => {
    const urls = getDevotions(new Date(2026, 2, 9)).map((d) => d.url);

    expect(urls).toEqual([
      "https://stream.biblegateway.com/media/32/morning-and-evening/0309m.mp3",
      "https://stream.biblegateway.com/media/32/morning-and-evening/0309e.mp3",
      "https://resources.vision.org.au/audio/thewordfortoday/20260309.mp3",
      "https://dzxuyknqkmi1e.cloudfront.net/odb/2026/03/odb-03-09-26.mp3",
      "https://mp3.sermonaudio.com/filearea/fcb0309/fcb0309.mp3",
      "https://web.audio.ltw.org/2026/ltw20260309.mp3",
    ]);
  });

  it("dates every devotion today on a weekday", () => {
    const friday = new Date(2026, 9, 2);
    const dates = getDevotions(friday).map((d) => d.date.toDateString());

    expect(dates).toEqual(Array(6).fill(friday.toDateString()));
  });

  it.each([
    ["Saturday", new Date(2026, 9, 3)],
    ["Sunday", new Date(2026, 9, 4)],
  ])("plays Friday's Michael Youssef on a %s", (_, weekend) => {
    const dates = getDevotions(weekend).map((d) => d.date.toDateString());

    expect(dates.slice(0, 5)).toEqual(Array(5).fill(weekend.toDateString()));
    expect(dates[5]).toBe(new Date(2026, 9, 2).toDateString());
  });

  it("files a weekend's Friday recording under the year it's for", () => {
    // 1 January 2028 is a Saturday
    const [, , , , , youssef] = getDevotions(new Date(2028, 0, 1));
    expect(youssef?.url).toBe("https://web.audio.ltw.org/2027/ltw20271231.mp3");
  });
});
