import { expect, fireEvent, userEvent, waitFor, within } from "storybook/test";
import preview from "../.storybook/preview";
import { App } from "./app";
import { formatLongDate } from "./format";
import { setYellowOnBlack } from "./theme";

const meta = preview.meta({
  component: App,
  parameters: {
    a11y: { test: "error" },
  },
});

const RealDate = Date;
let clockTime: number | undefined;

// A Date that reads the time `setClock` sets, so a test can move to another day
class ClockDate extends RealDate {
  constructor(...args: unknown[]) {
    if (args.length === 0) super(clockTime ?? RealDate.now());
    else super(...(args as [string]));
  }
  static override now = () => clockTime ?? RealDate.now();
}

const setClock = (time: Date) => {
  clockTime = time.getTime();
};

// Starts a test at the given local time, and puts the real clock back after
const startAt = (time: Date) => () => {
  setClock(time);
  globalThis.Date = ClockDate as DateConstructor;
  return () => {
    globalThis.Date = RealDate;
    clockTime = undefined;
  };
};

const goToLastRecording = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  for (let i = 0; i < 5; i++) {
    await userEvent.click(canvas.getByRole("button", { name: "Next" }));
  }
  await waitFor(() => {
    expect(canvas.getByText("Michael Youssef")).toBeInTheDocument();
  });
};

const failRecording = (canvasElement: HTMLElement) =>
  canvasElement.querySelector("audio")!.dispatchEvent(new Event("error"));

const wakeScreen = () => document.dispatchEvent(new Event("visibilitychange"));

// Starts a test with the screen off, and turns it back on after
const screenOff = () => {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    value: "hidden",
  });
  return () => {
    Reflect.deleteProperty(document, "visibilityState");
  };
};

// The handlers the app gives the lock screen and headphones
const lockScreen = new Map<MediaSessionAction, MediaSessionActionHandler>();

const watchLockScreen = () => {
  const session = navigator.mediaSession;
  const setActionHandler = session.setActionHandler.bind(session);
  session.setActionHandler = (action, handler) => {
    if (handler) lockScreen.set(action, handler);
    else lockScreen.delete(action);
    setActionHandler(action, handler);
  };
  return () => {
    Reflect.deleteProperty(session, "setActionHandler");
    lockScreen.clear();
  };
};

const moveClockOn = (ms: number) => setClock(new Date(Date.now() + ms));

// Lets 40 seconds pass on the clock in 4 real ones, so the app sees them
const waitFortySeconds = async (eachSecond?: () => void) => {
  for (let i = 0; i < 40; i++) {
    moveClockOn(1000);
    eachSecond?.();
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
};

// Presses Play and makes the recording look like it's playing, though it
// doesn't move, as when its connection drops. The test setup's play() would
// leave it paused.
const startPlaying = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  await userEvent.click(canvas.getByRole("button", { name: "Play" }));
  await waitFor(() => {
    expect(canvas.getByRole("button", { name: "Pause" })).toBeInTheDocument();
  });
  const audio = canvasElement.querySelector("audio")!;
  Object.defineProperty(audio, "paused", { configurable: true, value: false });
  return audio;
};

const nextTask = () => new Promise((resolve) => setTimeout(resolve));

const holdMediaEvents = (audio: HTMLMediaElement) => {
  let paused = true;
  const held: string[] = [];
  Object.defineProperty(audio, "paused", {
    configurable: true,
    get: () => paused,
  });
  audio.play = () => {
    if (paused) {
      paused = false;
      held.push("play");
    }
    return Promise.resolve();
  };
  audio.pause = () => {
    if (!paused) {
      paused = true;
      held.push("pause");
    }
  };
  return {
    held: () => held.length,
    fire: async (limit: number) => {
      for (let i = 0; i < limit && held.length > 0; i++) {
        audio.dispatchEvent(new Event(held.shift()!));
        await nextTask();
      }
    },
  };
};

export const Default = meta.story();

export const YellowOnBlack = meta.story({
  beforeEach: () => {
    setYellowOnBlack(true);
    return () => setYellowOnBlack(false);
  },
});

Default.test("applies the styles", async ({ canvas }) => {
  const title = canvas.getByRole("heading", { level: 1 });
  const play = canvas.getByRole("button", { name: "Play" });

  await waitFor(() => {
    expect(getComputedStyle(title).fontWeight).toBe("800");
    expect(getComputedStyle(play).borderTopWidth).toBe("5px");
  });
});

Default.test(
  "toggles between Play and Pause",
  async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Play" }));
    await waitFor(() => {
      expect(canvas.getByRole("button", { name: "Pause" })).toBeInTheDocument();
    });

    await userEvent.click(canvas.getByRole("button", { name: "Pause" }));
    await waitFor(() => {
      expect(canvas.getByRole("button", { name: "Play" })).toBeInTheDocument();
    });
  }
);

Default.test("stops playback", async ({ canvas, userEvent }) => {
  const stopButton = canvas.getByRole("button", { name: "Stop" });

  await userEvent.click(canvas.getByRole("button", { name: "Play" }));
  await waitFor(() => {
    expect(canvas.getByRole("button", { name: "Pause" })).toBeInTheDocument();
  });

  await userEvent.click(stopButton);
  await waitFor(() => {
    expect(canvas.getByRole("button", { name: "Play" })).toBeInTheDocument();
  });
});

Default.test("moves to the next recording", async ({ canvas, userEvent }) => {
  expect(canvas.getByText("Charles Spurgeon - Morning")).toBeInTheDocument();
  expect(
    canvas.queryByRole("button", { name: "Back" })
  ).not.toBeInTheDocument();

  await userEvent.click(canvas.getByRole("button", { name: "Next" }));

  await waitFor(() => {
    expect(canvas.getByText("Charles Spurgeon - Evening")).toBeInTheDocument();
  });
  expect(canvas.getByRole("button", { name: "Back" })).toBeVisible();
});

Default.test(
  "moves back to the previous recording",
  async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Next" }));
    await waitFor(() => {
      expect(
        canvas.getByText("Charles Spurgeon - Evening")
      ).toBeInTheDocument();
    });

    await userEvent.click(canvas.getByRole("button", { name: "Back" }));

    await waitFor(() => {
      expect(
        canvas.getByText("Charles Spurgeon - Morning")
      ).toBeInTheDocument();
    });
  }
);

Default.test(
  "hides Next on the last recording",
  async ({ canvas, userEvent }) => {
    const nextButton = canvas.getByRole("button", { name: "Next" });
    for (let i = 0; i < 5; i++) {
      await userEvent.click(nextButton);
    }

    await waitFor(() => {
      expect(canvas.getByText("Michael Youssef")).toBeInTheDocument();
    });
    expect(nextButton).not.toBeVisible();
  }
);

Default.test("starts the seek bar at zero", async ({ canvas }) => {
  const seeker = canvas.getByRole("slider", { name: "Playback position" });

  expect(seeker).toHaveValue("0");
  expect(seeker).toHaveAttribute("min", "0");
  expect(seeker).toHaveAttribute("aria-valuetext");
});

Default.test("loads the recording", async ({ canvasElement }) => {
  await waitFor(() => {
    const audioElement = canvasElement.querySelector("audio");
    expect(audioElement).toBeInTheDocument();
    expect(audioElement?.src).toContain(".mp3");
  });
});

Default.test(
  "shows a message when a recording fails",
  async ({ canvas, canvasElement, userEvent }) => {
    await waitFor(() => {
      expect(canvasElement.querySelector("audio")).toBeInTheDocument();
    });
    failRecording(canvasElement);

    await waitFor(() => {
      expect(canvas.getByText("Not available yet. Press Next.")).toBeVisible();
    });
    expect(canvas.getByRole("button", { name: "Play" })).toBeDisabled();

    await userEvent.click(canvas.getByRole("button", { name: "Next" }));
    await waitFor(() => {
      expect(
        canvas.queryByText("Not available yet. Press Next.")
      ).not.toBeInTheDocument();
    });
  }
);

Default.test(
  "points to Back when the last recording fails",
  async ({ canvas, canvasElement }) => {
    await goToLastRecording(canvasElement);

    failRecording(canvasElement);

    await waitFor(() => {
      expect(canvas.getByText("Not available yet. Press Back.")).toBeVisible();
    });
  }
);

Default.test(
  "stops when a recording ends",
  async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Play" }));
    await waitFor(() => {
      expect(canvas.getByRole("button", { name: "Pause" })).toBeInTheDocument();
    });

    // The browser pauses the element when a recording finishes
    canvasElement.querySelector("audio")!.dispatchEvent(new Event("pause"));

    await waitFor(() => {
      expect(canvas.getByRole("button", { name: "Play" })).toBeInTheDocument();
    });
  }
);

Default.test(
  "settles after a quick second press",
  async ({ canvas, canvasElement }) => {
    await waitFor(() => {
      expect(canvasElement.querySelector("audio")).toBeInTheDocument();
    });
    const events = holdMediaEvents(canvasElement.querySelector("audio")!);
    const button = canvas.getByRole("button", { name: "Play" });

    button.click();
    await nextTask();
    button.click();
    await nextTask();
    await events.fire(10);

    expect(events.held()).toBe(0);
    expect(canvas.getByRole("button", { name: "Play" })).toBeInTheDocument();
  }
);

Default.test(
  "doesn't start the next recording after a failure",
  async ({ canvas, canvasElement, userEvent }) => {
    await waitFor(() => {
      expect(canvasElement.querySelector("audio")).toBeInTheDocument();
    });
    failRecording(canvasElement);
    await waitFor(() => {
      expect(canvas.getByText("Not available yet. Press Next.")).toBeVisible();
    });

    await userEvent.click(canvas.getByRole("button", { name: "Next" }));

    await waitFor(() => {
      expect(canvas.getByRole("button", { name: "Play" })).toBeEnabled();
    });
  }
);

Default.test(
  "shows a message when a playing recording stops loading",
  { beforeEach: startAt(new Date(2026, 11, 1, 19)) }, // Tuesday evening
  async ({ canvas, canvasElement }) => {
    await startPlaying(canvasElement);

    // Each try moves the clock on a second, so 15 seconds pass quickly
    await waitFor(
      () => {
        moveClockOn(1000);
        expect(
          canvas.getByText("Not available yet. Press Next.")
        ).toBeVisible();
      },
      { timeout: 5000 }
    );
  }
);

Default.test(
  "keeps playing a recording that moves",
  { beforeEach: startAt(new Date(2026, 11, 1, 19)) }, // Tuesday evening
  async ({ canvas, canvasElement }) => {
    const audio = await startPlaying(canvasElement);
    let position = 0;
    Object.defineProperty(audio, "currentTime", { get: () => position });

    await waitFortySeconds(() => position++);

    expect(
      canvas.queryByText("Not available yet. Press Next.")
    ).not.toBeInTheDocument();
  }
);

Default.test(
  "keeps waiting while a recording still loads",
  { beforeEach: startAt(new Date(2026, 11, 1, 19)) }, // Tuesday evening
  async ({ canvas, canvasElement }) => {
    const audio = await startPlaying(canvasElement);

    // A slow connection, with a little more arriving each second
    await waitFortySeconds(() => audio.dispatchEvent(new Event("progress")));

    expect(
      canvas.queryByText("Not available yet. Press Next.")
    ).not.toBeInTheDocument();
    expect(canvas.getByRole("button", { name: "Pause" })).toBeInTheDocument();
  }
);

Default.test(
  "doesn't fail a recording the browser hasn't started",
  { beforeEach: startAt(new Date(2026, 11, 1, 19)) }, // Tuesday evening
  async ({ canvas, userEvent }) => {
    // The test setup's play() leaves the recording paused, as when the
    // browser refuses to play it
    await userEvent.click(canvas.getByRole("button", { name: "Play" }));

    await waitFortySeconds();

    expect(
      canvas.queryByText("Not available yet. Press Next.")
    ).not.toBeInTheDocument();
  }
);

Default.test("keeps focus when Next hides", async ({ canvas, userEvent }) => {
  const nextButton = canvas.getByRole("button", { name: "Next" });
  for (let i = 0; i < 5; i++) {
    await userEvent.click(nextButton);
  }

  await waitFor(() => {
    expect(canvas.getByRole("button", { name: "Play" })).toHaveFocus();
  });
});

Default.test(
  "switches colours and remembers the choice",
  async ({ canvas, userEvent }) => {
    const colourButton = canvas.getByRole("button", { name: "Change Colour" });
    document.documentElement.classList.remove("dark");
    localStorage.removeItem("theme");

    await userEvent.click(colourButton);
    await waitFor(() => {
      expect(document.documentElement.classList.contains("dark")).toBe(true);
      expect(localStorage.getItem("theme")).toBe("dark");
    });

    await userEvent.click(colourButton);
    await waitFor(() => {
      expect(document.documentElement.classList.contains("dark")).toBe(false);
      expect(localStorage.getItem("theme")).toBe("light");
    });
  }
);

Default.test(
  "keeps Michael Youssef going over the weekend",
  { beforeEach: startAt(new Date(2026, 10, 27, 20)) }, // Friday evening
  async ({ canvas, canvasElement }) => {
    await goToLastRecording(canvasElement);
    const position = canvas.getByRole("slider", { name: "Playback position" });
    await waitFor(() => expect(position).toBeEnabled());

    // Saturday plays Friday's recording again, so it carries on as it was
    setClock(new Date(2026, 10, 28, 7));
    wakeScreen();

    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(position).toBeEnabled();
  }
);

Default.test(
  "doesn't flicker when the weekend recording is missing",
  { beforeEach: startAt(new Date(2026, 10, 27, 20)) }, // Friday evening
  async ({ canvas, canvasElement }) => {
    await goToLastRecording(canvasElement);

    // Friday's Michael Youssef file is missing, so every load of it fails
    const audio = canvasElement.querySelector("audio")!;
    audio.addEventListener("loadstart", () => {
      if (audio.src.includes("ltw")) audio.dispatchEvent(new Event("error"));
    });
    failRecording(canvasElement);
    const message = "Not available yet. Press Back.";
    await waitFor(() => expect(canvas.getByText(message)).toBeVisible());

    let messageHid = false;
    const watcher = new MutationObserver(() => {
      if (!canvas.queryByText(message)) messageHid = true;
    });
    watcher.observe(canvasElement, { childList: true, subtree: true });

    // Saturday plays the same missing file, so the message stays put
    setClock(new Date(2026, 10, 28, 7));
    wakeScreen();
    await new Promise((resolve) => setTimeout(resolve, 1000));
    watcher.disconnect();

    expect(messageHid).toBe(false);
  }
);

Default.test(
  "retries when the network comes back",
  async ({ canvas, canvasElement }) => {
    await waitFor(() => {
      expect(canvasElement.querySelector("audio")).toBeInTheDocument();
    });
    failRecording(canvasElement);
    await waitFor(() => {
      expect(canvas.getByText("Not available yet. Press Next.")).toBeVisible();
    });

    window.dispatchEvent(new Event("online"));

    await waitFor(() => {
      expect(
        canvas.queryByText("Not available yet. Press Next.")
      ).not.toBeInTheDocument();
    });
    expect(canvas.getByRole("button", { name: "Play" })).toBeEnabled();
  }
);

Default.test(
  "retries when the network comes back with the screen off",
  { beforeEach: screenOff },
  async ({ canvas, canvasElement }) => {
    await waitFor(() => {
      expect(canvasElement.querySelector("audio")).toBeInTheDocument();
    });
    failRecording(canvasElement);
    await waitFor(() => {
      expect(canvas.getByText("Not available yet. Press Next.")).toBeVisible();
    });

    window.dispatchEvent(new Event("online"));

    await waitFor(() => {
      expect(
        canvas.queryByText("Not available yet. Press Next.")
      ).not.toBeInTheDocument();
    });
    expect(canvas.getByRole("button", { name: "Play" })).toBeEnabled();
  }
);

Default.test(
  "plays a failed recording again from the lock screen",
  { beforeEach: watchLockScreen },
  async ({ canvas, canvasElement }) => {
    await waitFor(() => {
      expect(canvasElement.querySelector("audio")).toBeInTheDocument();
    });
    failRecording(canvasElement);
    await waitFor(() => {
      expect(canvas.getByText("Not available yet. Press Next.")).toBeVisible();
    });

    // The silence that keeps the lock screen controls is playing, so the
    // phone shows Pause
    const pause = lockScreen.get("pause");
    expect(pause).toBeDefined();
    pause?.({ action: "pause" });

    await waitFor(() => {
      expect(canvas.getByRole("button", { name: "Pause" })).toBeEnabled();
    });
    expect(
      canvas.queryByText("Not available yet. Press Next.")
    ).not.toBeInTheDocument();
  }
);

Default.test(
  "moves to the new day after a failure",
  { beforeEach: startAt(new Date(2026, 11, 1, 19)) }, // Tuesday evening
  async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Play" }));
    failRecording(canvasElement);
    await waitFor(() => {
      expect(canvas.getByText("Not available yet. Press Next.")).toBeVisible();
    });

    const wednesday = new Date(2026, 11, 2, 8);
    setClock(wednesday);
    wakeScreen();

    await waitFor(() => {
      expect(canvas.getByText(formatLongDate(wednesday))).toBeInTheDocument();
    });
    expect(canvas.getByRole("button", { name: "Play" })).toBeEnabled();
  }
);

Default.test(
  "Play starts the new day",
  { beforeEach: startAt(new Date(2026, 11, 1, 21)) }, // Tuesday night
  async ({ canvas, userEvent }) => {
    // Wednesday morning, with the screen on all night
    const wednesday = new Date(2026, 11, 2, 7);
    setClock(wednesday);
    await userEvent.click(canvas.getByRole("button", { name: "Play" }));

    await waitFor(() => {
      expect(canvas.getByText(formatLongDate(wednesday))).toBeInTheDocument();
    });
  }
);

Default.test(
  "Play at the end starts again",
  async ({ canvas, canvasElement, userEvent }) => {
    const position = canvas.getByRole("slider", { name: "Playback position" });
    await waitFor(() => expect(position).toBeEnabled());
    const audio = canvasElement.querySelector("audio")!;

    // Page Up skips 30 seconds, past the end of the short test recording
    fireEvent.keyDown(position, { key: "PageUp" });
    await waitFor(() => expect(audio.currentTime).toBe(audio.duration));

    await userEvent.click(canvas.getByRole("button", { name: "Play" }));

    await waitFor(() => expect(audio.currentTime).toBe(0));
  }
);

Default.test(
  "moves focus to Back when the last recording fails",
  async ({ canvas, canvasElement, userEvent }) => {
    canvas.getByRole("button", { name: "Next" }).focus();
    for (let i = 0; i < 5; i++) {
      await userEvent.keyboard("{Enter}");
    }
    await waitFor(() => {
      expect(canvas.getByRole("button", { name: "Play" })).toHaveFocus();
    });

    failRecording(canvasElement);

    await waitFor(() => {
      expect(canvas.getByRole("button", { name: "Back" })).toHaveFocus();
    });
  }
);

Default.test(
  "moves focus off the seek bar when a recording fails",
  async ({ canvas, canvasElement }) => {
    const position = canvas.getByRole("slider", { name: "Playback position" });
    await waitFor(() => expect(position).toBeEnabled());
    position.focus();

    failRecording(canvasElement);

    await waitFor(() => {
      expect(canvas.getByRole("button", { name: "Next" })).toHaveFocus();
    });
  }
);

const tuesdayNight = new Date(2026, 11, 1, 21);
const wednesdayMorning = new Date(2026, 11, 2, 7);

Default.test(
  "moves focus off the seek bar when a new day reloads it",
  { beforeEach: startAt(tuesdayNight) },
  async ({ canvas }) => {
    const position = canvas.getByRole("slider", { name: "Playback position" });
    await waitFor(() => expect(position).toBeEnabled());
    position.focus();

    setClock(wednesdayMorning);
    wakeScreen();

    await waitFor(() => {
      expect(canvas.getByRole("button", { name: "Play" })).toHaveFocus();
    });
  }
);
