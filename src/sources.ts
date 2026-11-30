/**
 * @module sources
 */

interface DayParts {
  year: number;
  shortYear: string;
  month: string;
  day: string;
}

interface Source {
  name: string;
  /** The source skips weekends, so Saturday and Sunday play Friday's recording. */
  weekdaysOnly?: boolean;
  url: (day: DayParts) => string;
}

const SOURCES: Source[] = [
  {
    name: "Charles Spurgeon - Morning",
    url: ({ month, day }) =>
      `https://stream.biblegateway.com/media/32/morning-and-evening/${month}${day}m.mp3`,
  },
  {
    name: "Charles Spurgeon - Evening",
    url: ({ month, day }) =>
      `https://stream.biblegateway.com/media/32/morning-and-evening/${month}${day}e.mp3`,
  },
  {
    name: "Word For Today",
    url: ({ year, month, day }) =>
      `https://resources.vision.org.au/audio/thewordfortoday/${year}${month}${day}.mp3`,
  },
  {
    name: "Our Daily Bread",
    url: ({ year, shortYear, month, day }) =>
      `https://dzxuyknqkmi1e.cloudfront.net/odb/${year}/${month}/odb-${month}-${day}-${shortYear}.mp3`,
  },
  {
    name: "Faith's Checkbook",
    url: ({ month, day }) =>
      `https://mp3.sermonaudio.com/filearea/fcb${month}${day}/fcb${month}${day}.mp3`,
  },
  {
    name: "Michael Youssef",
    weekdaysOnly: true,
    url: ({ year, month, day }) =>
      `https://web.audio.ltw.org/${year}/ltw${year}${month}${day}.mp3`,
  },
];

const pad = (n: number) => String(n).padStart(2, "0");

function dayParts(date: Date): DayParts {
  const year = date.getFullYear();
  return {
    year,
    shortYear: String(year).slice(-2),
    month: pad(date.getMonth() + 1),
    day: pad(date.getDate()),
  };
}

export interface Devotion {
  name: string;
  url: string;
  date: Date;
}

// Steps a Saturday or Sunday back to the Friday before it
function lastWeekday(date: Date): Date {
  const day = date.getDay();
  const daysBack = day === 0 ? 2 : day === 6 ? 1 : 0;
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() - daysBack
  );
}

export function getDevotions(today = new Date()): Devotion[] {
  const date = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return SOURCES.map(({ name, weekdaysOnly, url }) => {
    const day = weekdaysOnly ? lastWeekday(date) : date;
    return { name, url: url(dayParts(day)), date: day };
  });
}
