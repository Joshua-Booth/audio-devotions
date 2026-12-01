import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fireEvent, within, userEvent, waitFor } from "storybook/test";
import { App } from "./app";
import { formatLongDate } from "./format";
import { setYellowOnBlack } from "./theme";

const meta: Meta<typeof App> = {
  component: App,
  parameters: {
    a11y: { test: "error" },
  },
};

export default meta;
type Story = StoryObj<typeof App>;

const RealDate = Date;
let clockTime: number | undefined;

// A Date that reads the time `setClock` sets, so a story can move to another day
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

// Starts a story at the given local time, and puts the real clock back after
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

export const Default: Story = {};

export const YellowOnBlack: Story = {
  beforeEach: () => {
    setYellowOnBlack(true);
    return () => setYellowOnBlack(false);
  },
};

export const StylesAreApplied: Story = {
  tags: ["!dev"],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const title = canvas.getByRole("heading", { level: 1 });
    const play = canvas.getByRole("button", { name: "Play" });

    await waitFor(() => {
      expect(getComputedStyle(title).fontWeight).toBe("800");
      expect(getComputedStyle(play).borderTopWidth).toBe("5px");
    });
  },
};

export const PlayPauseToggle: Story = {
  tags: ["!dev"],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Initially should show Play button
    const playButton = canvas.getByRole("button", { name: "Play" });
    expect(playButton).toBeInTheDocument();

    // Click to play
    await userEvent.click(playButton);

    // Should now show Pause button
    await waitFor(() => {
      expect(canvas.getByRole("button", { name: "Pause" })).toBeInTheDocument();
    });

    // Click to pause
    const pauseButton = canvas.getByRole("button", { name: "Pause" });
    await userEvent.click(pauseButton);

    // Should show Play button again
    await waitFor(() => {
      expect(canvas.getByRole("button", { name: "Play" })).toBeInTheDocument();
    });
  },
};

export const StopButton: Story = {
  tags: ["!dev"],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    const playButton = canvas.getByRole("button", { name: "Play" });
    const stopButton = canvas.getByRole("button", { name: "Stop" });

    // Start playing
    await userEvent.click(playButton);

    await waitFor(() => {
      expect(canvas.getByRole("button", { name: "Pause" })).toBeInTheDocument();
    });

    // Click stop
    await userEvent.click(stopButton);

    // Should show Play button (stopped state)
    await waitFor(() => {
      expect(canvas.getByRole("button", { name: "Play" })).toBeInTheDocument();
    });
  },
};

export const NavigateForward: Story = {
  tags: ["!dev"],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Initial title should be "Charles Spurgeon - Morning"
    expect(canvas.getByText("Charles Spurgeon - Morning")).toBeInTheDocument();

    expect(
      canvas.queryByRole("button", { name: "Back" })
    ).not.toBeInTheDocument();

    await userEvent.click(canvas.getByRole("button", { name: "Next" }));

    // Should now show "Charles Spurgeon - Evening"
    await waitFor(() => {
      expect(
        canvas.getByText("Charles Spurgeon - Evening")
      ).toBeInTheDocument();
    });

    expect(canvas.getByRole("button", { name: "Back" })).toBeVisible();
  },
};

export const NavigateBackward: Story = {
  tags: ["!dev"],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Navigate forward first
    await userEvent.click(canvas.getByRole("button", { name: "Next" }));

    await waitFor(() => {
      expect(
        canvas.getByText("Charles Spurgeon - Evening")
      ).toBeInTheDocument();
    });

    // Navigate backward
    await userEvent.click(canvas.getByRole("button", { name: "Back" }));

    // Should be back to "Charles Spurgeon - Morning"
    await waitFor(() => {
      expect(
        canvas.getByText("Charles Spurgeon - Morning")
      ).toBeInTheDocument();
    });
  },
};

export const NavigateToLastItem: Story = {
  tags: ["!dev"],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    const nextButton = canvas.getByRole("button", { name: "Next" });

    // Navigate through all 6 sources (click forward 5 times)
    for (let i = 0; i < 5; i++) {
      await userEvent.click(nextButton);
    }

    // Should be at "Michael Youssef"
    await waitFor(() => {
      expect(canvas.getByText("Michael Youssef")).toBeInTheDocument();
    });

    expect(nextButton).not.toBeVisible();
  },
};

export const SeekerInteraction: Story = {
  tags: ["!dev"],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    const seeker = canvas.getByRole("slider", { name: "Playback position" });

    expect(seeker).toHaveValue("0");
    expect(seeker).toHaveAttribute("min", "0");
    expect(seeker).toHaveAttribute("aria-valuetext");
  },
};

export const AudioElementLoads: Story = {
  tags: ["!dev"],
  play: async ({ canvasElement }) => {
    // Verify the audio element exists with a source
    await waitFor(() => {
      const audioElement = canvasElement.querySelector("audio");
      expect(audioElement).toBeInTheDocument();
      expect(audioElement?.src).toContain(".mp3");
    });
  },
};

export const ShowsMessageWhenRecordingFails: Story = {
  tags: ["!dev"],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await waitFor(() => {
      expect(canvasElement.querySelector("audio")).toBeInTheDocument();
    });
    canvasElement.querySelector("audio")!.dispatchEvent(new Event("error"));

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
  },
};

export const PointsBackWhenLastRecordingFails: Story = {
  tags: ["!dev"],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    const nextButton = canvas.getByRole("button", { name: "Next" });
    for (let i = 0; i < 5; i++) {
      await userEvent.click(nextButton);
    }
    await waitFor(() => {
      expect(canvas.getByText("Michael Youssef")).toBeInTheDocument();
    });

    canvasElement.querySelector("audio")!.dispatchEvent(new Event("error"));

    await waitFor(() => {
      expect(canvas.getByText("Not available yet. Press Back.")).toBeVisible();
    });
  },
};

export const StopsWhenRecordingEnds: Story = {
  tags: ["!dev"],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await userEvent.click(canvas.getByRole("button", { name: "Play" }));
    await waitFor(() => {
      expect(canvas.getByRole("button", { name: "Pause" })).toBeInTheDocument();
    });

    // The browser pauses the element when a recording finishes
    canvasElement.querySelector("audio")!.dispatchEvent(new Event("pause"));

    await waitFor(() => {
      expect(canvas.getByRole("button", { name: "Play" })).toBeInTheDocument();
    });
  },
};

export const FailureDoesNotStartNextRecording: Story = {
  tags: ["!dev"],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await waitFor(() => {
      expect(canvasElement.querySelector("audio")).toBeInTheDocument();
    });
    canvasElement.querySelector("audio")!.dispatchEvent(new Event("error"));
    await waitFor(() => {
      expect(canvas.getByText("Not available yet. Press Next.")).toBeVisible();
    });

    await userEvent.click(canvas.getByRole("button", { name: "Next" }));

    await waitFor(() => {
      expect(canvas.getByRole("button", { name: "Play" })).toBeEnabled();
    });
  },
};

export const KeepsFocusWhenNextHides: Story = {
  tags: ["!dev"],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    const nextButton = canvas.getByRole("button", { name: "Next" });
    for (let i = 0; i < 5; i++) {
      await userEvent.click(nextButton);
    }

    await waitFor(() => {
      expect(canvas.getByRole("button", { name: "Play" })).toHaveFocus();
    });
  },
};

export const ChangeColourTheme: Story = {
  tags: ["!dev"],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    const colourButton = canvas.getByRole("button", { name: "Change Colour" });

    // Ensure we start in light mode
    document.documentElement.classList.remove("dark");
    localStorage.removeItem("theme");

    // Click to change to dark mode
    await userEvent.click(colourButton);

    // Document should have dark class
    await waitFor(() => {
      expect(document.documentElement.classList.contains("dark")).toBe(true);
      expect(localStorage.getItem("theme")).toBe("dark");
    });

    // Click again to revert to light mode
    await userEvent.click(colourButton);

    await waitFor(() => {
      expect(document.documentElement.classList.contains("dark")).toBe(false);
      expect(localStorage.getItem("theme")).toBe("light");
    });
  },
};

export const KeepsMichaelYoussefOverTheWeekend: Story = {
  tags: ["!dev"],
  beforeEach: startAt(new Date(2026, 10, 27, 20)), // Friday evening
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await goToLastRecording(canvasElement);
    const position = canvas.getByRole("slider", { name: "Playback position" });
    await waitFor(() => expect(position).toBeEnabled());

    // Saturday plays Friday's recording again, so it carries on as it was
    setClock(new Date(2026, 10, 28, 7));
    wakeScreen();

    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(position).toBeEnabled();
  },
};

export const MissingWeekendRecordingDoesNotFlicker: Story = {
  tags: ["!dev"],
  beforeEach: startAt(new Date(2026, 10, 27, 20)), // Friday evening
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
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
  },
};

export const RetriesWhenTheNetworkComesBack: Story = {
  tags: ["!dev"],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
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
  },
};

export const MovesToTheNewDayAfterAFailure: Story = {
  tags: ["!dev"],
  beforeEach: startAt(new Date(2026, 11, 1, 19)), // Tuesday evening
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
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
  },
};

export const PlayStartsTheNewDay: Story = {
  tags: ["!dev"],
  beforeEach: startAt(new Date(2026, 11, 1, 21)), // Tuesday night
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Wednesday morning, with the screen on all night
    const wednesday = new Date(2026, 11, 2, 7);
    setClock(wednesday);
    await userEvent.click(canvas.getByRole("button", { name: "Play" }));

    await waitFor(() => {
      expect(canvas.getByText(formatLongDate(wednesday))).toBeInTheDocument();
    });
  },
};

export const PlayAtTheEndStartsAgain: Story = {
  tags: ["!dev"],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const position = canvas.getByRole("slider", { name: "Playback position" });
    await waitFor(() => expect(position).toBeEnabled());
    const audio = canvasElement.querySelector("audio")!;

    // Page Up skips 30 seconds, past the end of the short test recording
    fireEvent.keyDown(position, { key: "PageUp" });
    await waitFor(() => expect(audio.currentTime).toBe(audio.duration));

    await userEvent.click(canvas.getByRole("button", { name: "Play" }));

    await waitFor(() => expect(audio.currentTime).toBe(0));
  },
};

export const FocusMovesToBackWhenLastRecordingFails: Story = {
  tags: ["!dev"],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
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
  },
};

export const FocusMovesFromTheSliderWhenRecordingFails: Story = {
  tags: ["!dev"],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const position = canvas.getByRole("slider", { name: "Playback position" });
    await waitFor(() => expect(position).toBeEnabled());
    position.focus();

    failRecording(canvasElement);

    await waitFor(() => {
      expect(canvas.getByRole("button", { name: "Next" })).toHaveFocus();
    });
  },
};
