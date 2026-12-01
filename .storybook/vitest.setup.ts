// Mock HTMLMediaElement.play() to avoid autoplay policy errors in tests
// The browser blocks autoplay without user interaction, causing unhandled rejections
HTMLMediaElement.prototype.play = function () {
  return Promise.resolve();
};

HTMLMediaElement.prototype.pause = function () {
  // No-op for tests
};

// Play a local file in place of each publisher's recording, so the tests don't
// depend on their servers. The original URL stays in the query, so each
// recording still has its own src.
const toLocal = (src: string) =>
  src.startsWith("https://")
    ? `/silence.wav?recording=${encodeURIComponent(src)}`
    : src;

const srcProperty = Object.getOwnPropertyDescriptor(
  HTMLMediaElement.prototype,
  "src"
)!;
Object.defineProperty(HTMLMediaElement.prototype, "src", {
  ...srcProperty,
  set(src: string) {
    srcProperty.set!.call(this, toLocal(src));
  },
});

HTMLMediaElement.prototype.setAttribute = function (name, value) {
  Element.prototype.setAttribute.call(
    this,
    name,
    name === "src" ? toLocal(value) : value
  );
};
