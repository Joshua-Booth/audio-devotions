import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";

import { type Devotion, getDevotions } from "./sources";

// A real .wav file, so ReactPlayer keeps rendering an <audio> element for it
const KEEP_ALIVE_SILENCE = "/silence.wav";

// How often to check for a new day and try a failed recording again
const CHECK_INTERVAL_MS = 30_000;

// Pressing Play this close to the end starts the recording again
const END_SLACK_SECONDS = 0.25;

// Safari and Firefox can sit on a dropped connection without failing, even
// while saying they're playing. So a playing recording that hasn't moved, and
// hasn't loaded any more, for this long counts as failed.
const STALL_TIMEOUT_MS = 15_000;
const STALL_CHECK_MS = 1000;

const isSameDay = (a?: Devotion, b?: Devotion) =>
  a?.date.toDateString() === b?.date.toDateString();

export function useAudioPlayer() {
  const [devotions, setDevotions] = useState(() => getDevotions());
  const [currentIndex, setCurrentIndex] = useState(0);
  const [url, setUrl] = useState(devotions[0]?.url);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(Number.NaN);
  const [errored, setErrored] = useState(false);

  const playerRef = useRef<HTMLVideoElement | null>(null);
  // Where a recording that failed part-way picks up once it loads again
  const resumeAtRef = useRef(0);
  // Set when more of the recording arrives, and cleared by the stall check
  const loadedMoreRef = useRef(false);

  // Derived values
  const { name: title, date } = devotions[currentIndex]!;
  const hasPrevious = currentIndex > 0;
  const hasNext = currentIndex < devotions.length - 1;
  const canSeek = !errored && Number.isFinite(duration) && duration > 0;

  const reset = useCallback((newUrl: string) => {
    resumeAtRef.current = 0;
    setUrl(newUrl);
    setCurrentTime(0);
    setDuration(Number.NaN);
    setErrored(false);
  }, []);

  // Today's devotions, switching to them first if the day has changed
  const todaysDevotions = useCallback(() => {
    const today = getDevotions();
    if (isSameDay(today[0], devotions[0])) return devotions;
    setDevotions(today);
    return today;
  }, [devotions]);

  const load = useCallback(
    (index: number) => {
      const newUrl = todaysDevotions()[index]?.url;
      if (!newUrl) return;
      setCurrentIndex(index);
      reset(newUrl);
    },
    [todaysDevotions, reset]
  );

  // On a new day, loads today's recording and says whether it did. Michael
  // Youssef plays Friday's file all weekend, so a recording whose file stays
  // the same carries on as it was, even one that failed.
  const moveToNewDay = useCallback(() => {
    const newUrl = todaysDevotions()[currentIndex]!.url;
    if (newUrl === devotions[currentIndex]!.url) return false;
    reset(newUrl);
    return true;
  }, [todaysDevotions, devotions, currentIndex, reset]);

  const handleError = useCallback(() => {
    const position = playerRef.current?.currentTime ?? 0;
    if (position > 0) resumeAtRef.current = position;
    setErrored(true);
    setPlaying(false);
    setCurrentTime(0);
    setDuration(Number.NaN);
    setUrl(KEEP_ALIVE_SILENCE);
  }, []);

  // ReactPlayer renders its <audio> inside Suspense, so it can start loading
  // (and fire loadedmetadata or error) before React is listening. Catch up
  // with the element once it's attached.
  const attachPlayer = useCallback(
    (node: HTMLVideoElement | null) => {
      playerRef.current = node;
      if (!node) return;
      if (node.error) {
        handleError();
      } else if (Number.isFinite(node.duration)) {
        setDuration(node.duration);
      }
    },
    [handleError]
  );

  // Moves to a new day, and tries a failed recording again. The message stays
  // up while a retry loads, so a missing file doesn't flicker.
  const checkIn = useEffectEvent(() => {
    if (!playing && moveToNewDay()) return;
    if (errored) setUrl(devotions[currentIndex]!.url);
  });

  // Fails a playing recording once it stops moving and stops loading. A slow
  // connection still loads, and a paused element isn't trying to play.
  useEffect(() => {
    if (!playing || errored) return;
    let position = Number.NaN;
    let lastActive = Date.now();
    const timer = setInterval(() => {
      const player = playerRef.current;
      if (
        !player ||
        player.paused ||
        player.currentTime !== position ||
        loadedMoreRef.current
      ) {
        position = player?.currentTime ?? Number.NaN;
        loadedMoreRef.current = false;
        lastActive = Date.now();
      } else if (Date.now() - lastActive >= STALL_TIMEOUT_MS) {
        handleError();
      }
    }, STALL_CHECK_MS);
    return () => clearInterval(timer);
  }, [playing, errored, url, handleError]);

  // Checks in when the screen wakes, every so often on screen, and when the
  // network comes back, even with the screen off. Off screen, a timer would
  // keep retrying a missing file, and each retry stops the silence that keeps
  // the lock screen controls.
  useEffect(() => {
    const onScreen = () => {
      if (document.visibilityState === "visible") checkIn();
    };
    const networkBack = () => checkIn();
    const timer = setInterval(onScreen, CHECK_INTERVAL_MS);
    document.addEventListener("visibilitychange", onScreen);
    window.addEventListener("online", networkBack);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onScreen);
      window.removeEventListener("online", networkBack);
    };
  }, []);

  const play = useCallback(() => {
    // On a new day, Play starts today's recording rather than yesterday's
    moveToNewDay();
    const player = playerRef.current;
    if (player && player.currentTime >= player.duration - END_SLACK_SECONDS) {
      player.currentTime = 0;
      setCurrentTime(0);
    }
    setPlaying(true);
  }, [moveToNewDay]);

  const togglePlay = () => {
    if (errored) return;
    if (playing) setPlaying(false);
    else play();
  };

  const stop = () => {
    setPlaying(false);
    if (playerRef.current) playerRef.current.currentTime = 0;
    setCurrentTime(0);
  };

  const seekTo = useCallback((seconds: number) => {
    const player = playerRef.current;
    if (!player || !Number.isFinite(player.duration)) return;
    const clamped = Math.min(Math.max(seconds, 0), player.duration);
    player.currentTime = clamped;
    setCurrentTime(clamped);
  }, []);

  const skipBy = (delta: number) =>
    seekTo((playerRef.current?.currentTime ?? 0) + delta);

  const previous = useCallback(
    () => load(currentIndex - 1),
    [currentIndex, load]
  );
  const next = useCallback(() => load(currentIndex + 1), [currentIndex, load]);

  const keepingAlive = url === KEEP_ALIVE_SILENCE;

  const readDuration = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    const player = e.target as HTMLVideoElement;
    if (keepingAlive || !Number.isFinite(player.duration)) return;
    setDuration(player.duration);
    if (!errored) return;
    // A retry loaded, so clear the message and pick up where it dropped
    setErrored(false);
    if (resumeAtRef.current > 0) {
      player.currentTime = resumeAtRef.current;
      setCurrentTime(resumeAtRef.current);
      resumeAtRef.current = 0;
    }
  };

  const playerProps = {
    src: url,
    playing: keepingAlive || playing,
    loop: keepingAlive,
    preload: "metadata",
    onTimeUpdate: (e: React.SyntheticEvent<HTMLVideoElement>) => {
      if (!errored) setCurrentTime((e.target as HTMLVideoElement).currentTime);
    },
    onDurationChange: readDuration,
    onLoadedMetadata: readDuration,
    // Follow the element, so a recording stops when it ends (instead of
    // ReactPlayer restarting it) and pausing from headphones sticks. Skip an
    // event the element has since undone. After a second press that lands
    // before the first press's event, following it would start play() and
    // pause() calls that never end.
    onPlay: (e: React.SyntheticEvent<HTMLVideoElement>) => {
      if (!errored && !(e.target as HTMLVideoElement).paused) setPlaying(true);
    },
    onPause: (e: React.SyntheticEvent<HTMLVideoElement>) => {
      if (!errored && (e.target as HTMLVideoElement).paused) setPlaying(false);
    },
    onProgress: () => {
      loadedMoreRef.current = true;
    },
    onError: () => {
      if (keepingAlive) return;
      if (!errored) {
        console.warn(`[Audio Devotions] Failed to load: ${title}`, url);
      }
      handleError();
    },
  };

  // Tries a failed recording again, and plays it once it loads
  const playAgain = () => {
    if (!moveToNewDay()) setUrl(devotions[currentIndex]!.url);
    setPlaying(true);
  };

  // Play and Pause on the lock screen and headphones. After a failure the
  // silence that keeps those controls is playing, so the phone sends Pause
  // for a press that means Play.
  const pressPlay = useEffectEvent(() => (errored ? playAgain() : play()));
  const pressPause = useEffectEvent(() =>
    errored && !playing ? playAgain() : setPlaying(false)
  );

  useEffect(() => {
    if (!("mediaSession" in navigator)) return;

    navigator.mediaSession.metadata = new MediaMetadata({
      title,
      artist: "Audio Devotions",
    });

    navigator.mediaSession.setActionHandler("play", () => pressPlay());
    navigator.mediaSession.setActionHandler("pause", () => pressPause());
    navigator.mediaSession.setActionHandler("nexttrack", hasNext ? next : null);
    navigator.mediaSession.setActionHandler(
      "previoustrack",
      hasPrevious ? previous : null
    );

    return () => {
      navigator.mediaSession.setActionHandler("play", null);
      navigator.mediaSession.setActionHandler("pause", null);
      navigator.mediaSession.setActionHandler("nexttrack", null);
      navigator.mediaSession.setActionHandler("previoustrack", null);
    };
  }, [title, hasNext, hasPrevious, next, previous]);

  return {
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
  };
}
