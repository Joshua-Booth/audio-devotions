import {
  PauseIcon,
  PlayIcon,
  SkipBackIcon,
  SkipForwardIcon,
  StopIcon,
} from "@phosphor-icons/react";
import * as stylex from "@stylexjs/stylex";
import { useLayoutEffect, useRef } from "react";
import HtmlPlayer from "react-player/HtmlPlayer";
import { createReactPlayer } from "react-player/ReactPlayer";

import { formatClock, formatLongDate, formatShortDate } from "./format";
import { SeekSlider } from "./seek-slider";
import { focusRing, visuallyHidden } from "./styles/shared";
import { colors, screens, textSize } from "./styles/tokens.stylex";
import { toggleColour } from "./theme";
import { TransportButton } from "./transport-button";
import { useAudioPlayer } from "./use-audio-player";

// ReactPlayer with only its plain HTML player, so the build leaves out the
// video players (HLS, DASH, YouTube and more) that the app never loads
const htmlPlayer = {
  key: "html",
  name: "html",
  canPlay: () => true,
  player: HtmlPlayer,
};
const ReactPlayer = createReactPlayer([htmlPlayer], htmlPlayer);

export function App() {
  const {
    attachPlayer,
    playerProps,
    title,
    date,
    playing,
    currentTime,
    duration,
    errored,
    hasPrevious,
    hasNext,
    canSeek,
    togglePlay,
    stop,
    previous,
    next,
    seekTo,
    skipBy,
  } = useAudioPlayer();
  const showPause = !errored && playing;
  const backRef = useRef<HTMLButtonElement>(null);
  const sliderRef = useRef<HTMLInputElement>(null);
  const stopRef = useRef<HTMLButtonElement>(null);
  const playRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);

  // When the focused control hides or is disabled, move focus to a button
  // that works: Play, or after a failure the button the message names. A
  // layout effect still sees focus on a control that's just been disabled.
  useLayoutEffect(() => {
    const focused = document.activeElement;
    const lostFocus =
      (!hasPrevious && focused === backRef.current) ||
      (!hasNext && focused === nextRef.current) ||
      (!canSeek && focused === sliderRef.current) ||
      (errored && [stopRef, playRef].some((ref) => focused === ref.current));
    if (!lostFocus) return;
    const target = errored ? (hasNext ? nextRef : backRef) : playRef;
    target.current?.focus();
  }, [hasPrevious, hasNext, errored, canSeek]);

  return (
    <div {...stylex.props(styles.page)}>
      <div hidden>
        <ReactPlayer
          ref={attachPlayer}
          {...playerProps}
          width="100%"
          height="100%"
        />
      </div>

      <main {...stylex.props(styles.main)}>
        <div {...stylex.props(styles.nowPlaying)}>
          <h1 {...stylex.props(styles.title)}>{title}</h1>
          <p {...stylex.props(styles.date)}>
            <span {...stylex.props(styles.shortDate)}>
              {formatShortDate(date)}
            </span>
            <span {...stylex.props(styles.longDate)}>
              {formatLongDate(date)}
            </span>
          </p>
          <p aria-live="polite" {...stylex.props(visuallyHidden.base)}>
            {errored
              ? `${title} isn't available yet. Press ${hasNext ? "Next" : "Back"}.`
              : `${title}, ${formatLongDate(date)}`}
          </p>
        </div>

        <section aria-label="Player" {...stylex.props(styles.player)}>
          <div {...stylex.props(styles.progress)}>
            <div
              {...stylex.props(styles.sameCell, errored && styles.invisible)}
            >
              <SeekSlider
                ref={sliderRef}
                currentTime={currentTime}
                duration={duration}
                disabled={!canSeek}
                onSeek={seekTo}
                onSkip={skipBy}
              />
              <p aria-hidden {...stylex.props(styles.times)}>
                <span>{formatClock(currentTime)}</span>
                <span {...stylex.props(styles.endTime)}>
                  {formatClock(duration)}
                </span>
              </p>
            </div>
            {errored && (
              <p {...stylex.props(styles.sameCell, styles.alert)}>
                {`Not available yet. Press ${hasNext ? "Next" : "Back"}.`}
              </p>
            )}
          </div>

          <div {...stylex.props(styles.buttons)}>
            <TransportButton
              control="back"
              icon={SkipBackIcon}
              label="Back"
              onClick={previous}
              invisible={!hasPrevious}
              ref={backRef}
            />
            <TransportButton
              control="stop"
              icon={StopIcon}
              label="Stop"
              onClick={stop}
              disabled={errored}
              ref={stopRef}
            />
            <TransportButton
              control="play"
              icon={showPause ? PauseIcon : PlayIcon}
              label={showPause ? "Pause" : "Play"}
              onClick={togglePlay}
              disabled={errored}
              ref={playRef}
            />
            <TransportButton
              control="next"
              icon={SkipForwardIcon}
              label="Next"
              onClick={next}
              invisible={!hasNext}
              ref={nextRef}
            />
          </div>
        </section>
      </main>

      <div {...stylex.props(styles.aboveUnlessCramped)}>
        <button
          onClick={toggleColour}
          {...stylex.props(styles.changeColour, focusRing.base)}
        >
          Change Colour
        </button>
      </div>
    </div>
  );
}

const styles = stylex.create({
  page: {
    display: "flex",
    flexDirection: "column",
    minHeight: "100dvh",
    gap: { default: "0.75rem", [screens.large]: "1.5rem" },
    paddingLeft: {
      default: "max(env(safe-area-inset-left), 0.75rem)",
      [screens.wide]: "max(env(safe-area-inset-left), 2rem)",
    },
    paddingRight: {
      default: "max(env(safe-area-inset-right), 0.75rem)",
      [screens.wide]: "max(env(safe-area-inset-right), 2rem)",
    },
    paddingTop: {
      default: "max(env(safe-area-inset-top), 0.75rem)",
      [screens.large]: "max(env(safe-area-inset-top), 1rem)",
    },
    paddingBottom: {
      default: "max(env(safe-area-inset-bottom), 1rem)",
      [screens.large]: "max(env(safe-area-inset-bottom), 1.5rem)",
    },
    backgroundColor: colors.page,
    color: colors.ink,
  },
  aboveUnlessCramped: {
    order: { default: -1, [screens.cramped]: 0 },
  },
  changeColour: {
    minHeight: "3.5rem",
    paddingInline: "1rem",
    borderRadius: "1.25rem",
    borderWidth: 4,
    borderStyle: "solid",
    borderColor: colors.keyEdge,
    backgroundColor: { default: colors.key, ":hover": colors.keyHover },
    color: colors.keyInk,
    fontSize: textSize.secondary,
    lineHeight: 1,
    fontWeight: 700,
  },
  // On short, wide screens, the buttons are taller to fit each icon above its
  // label, so the gaps above them shrink to make room
  main: {
    display: "flex",
    flexDirection: "column",
    flexGrow: 1,
    gap: {
      default: "0.75rem",
      [screens.sideways]: "0.5rem",
      [screens.large]: "1.5rem",
    },
  },
  nowPlaying: {
    marginBlock: "auto",
    textAlign: "center",
  },
  title: {
    fontSize: {
      default: textSize.primary,
      [screens.roomyPhone]: "3.5rem",
      [screens.large]: "6rem",
    },
    lineHeight: 1,
    fontWeight: 800,
    textWrap: "balance",
    overflowWrap: "anywhere",
    hyphens: "auto",
  },
  date: {
    marginTop: {
      default: "0.75rem",
      [screens.sideways]: "0.5rem",
      [screens.large]: "1rem",
    },
    fontSize: textSize.primary,
    lineHeight: 1.25,
    fontWeight: 700,
  },
  shortDate: {
    display: { default: "inline", [screens.wide]: "none" },
  },
  longDate: {
    display: { default: "none", [screens.wide]: "inline" },
  },
  alert: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    paddingInline: { default: "0.5rem", [screens.wide]: "1.5rem" },
    paddingBlock: "0.5rem",
    borderRadius: "2rem",
    borderWidth: 5,
    borderStyle: "solid",
    borderColor: colors.alertEdge,
    backgroundColor: colors.alert,
    color: colors.alertInk,
    // Two lines fit in the slider and times' space, but three would push the
    // buttons down. Where the second line ("yet. Press Next." or "Back.",
    // 7.45em at most) won't fit inside the page's and alert's padding and the
    // border, the text shrinks until it does. This only happens below 40rem
    // wide, where the page's padding is 0.75rem.
    fontSize: `min(${textSize.primary}, (100vw - 2.5rem - 10px) / 7.5)`,
    lineHeight: 1,
    fontWeight: 700,
    textAlign: "center",
    textWrap: "balance",
  },
  player: {
    display: "flex",
    flexDirection: "column",
    gap: {
      default: "0.75rem",
      [screens.sideways]: "0.5rem",
      [screens.large]: "1.5rem",
    },
  },
  // When a recording fails, the alert takes the place of the slider and
  // times, so it doesn't push the buttons down
  progress: {
    display: "grid",
  },
  sameCell: {
    gridArea: "1 / 1",
    minWidth: 0,
  },
  invisible: {
    visibility: "hidden",
  },
  times: {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "space-between",
    columnGap: "1rem",
    marginTop: { default: "0.25rem", [screens.large]: "0.5rem" },
    fontSize: textSize.primary,
    lineHeight: 1.25,
    fontWeight: 700,
    fontVariantNumeric: "tabular-nums",
  },
  // Stays on the right when the times wrap onto two lines
  endTime: {
    marginInlineStart: "auto",
  },
  buttons: {
    display: "grid",
    // In one row, Play keeps room for "Pause", its widest label, and the
    // others share what's left
    gridTemplateColumns: {
      default: "repeat(2, minmax(0, 1fr))",
      [screens.narrowest]: "minmax(0, 1fr)",
      [screens.sideways]:
        "minmax(0, 1fr) minmax(0, 1fr) minmax(9.5rem, 1fr) minmax(0, 1fr)",
      [screens.large]:
        "minmax(0, 1fr) minmax(0, 1fr) minmax(9.5rem, 1fr) minmax(0, 1fr)",
    },
    gridTemplateAreas: {
      default: "'stop play' 'back next'",
      [screens.narrowest]: "'stop' 'play' 'back' 'next'",
      [screens.sideways]: "'back stop play next'",
      [screens.large]: "'back stop play next'",
    },
    gap: { default: "0.75rem", [screens.large]: "1rem" },
  },
});
