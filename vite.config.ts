/// <reference types="vitest/config" />
import stylex from "@stylexjs/unplugin";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin, type ServerHook } from "vite";
import fs from "node:fs";
import path from "node:path";
import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import { playwright } from "@vitest/browser-playwright";

// StyleX types its Vite plugin as `any`. This names the parts used below,
// including two internals that StyleX doesn't publish.
type StylexPlugin = Plugin & {
  configureServer: ServerHook;
  __stylexCollectCss: () => string;
  __stylexGetSharedStore: () => { rulesById: Map<string, unknown> };
};

/**
 * StyleX's dev CSS throws "Invalid empty selector" when a component using a
 * `defineConsts` key like `screens.wide` compiles before that key's
 * `.stylex.ts` file, and Vite shows it as an error overlay. Until every
 * `.stylex.ts` file has compiled, this serves the last good CSS instead, and
 * StyleX fetches it again once they have. After that, the error is a real
 * broken key, so it shows as usual.
 * Compiling those files early with `server.warmup` hangs the first page load
 * when Vite's dependency cache is empty, and Storybook drops it anyway.
 * https://github.com/meta/stylex/issues/1497
 */
function stylexPlugin(): Plugin {
  const plugin: StylexPlugin = stylex.vite();
  const { configureServer } = plugin;
  let lastGoodCss = "";
  return {
    ...plugin,
    configureServer(server) {
      const { root } = server.config;
      const constFiles = fs
        .globSync("src/**/*.stylex.ts", { cwd: root })
        .map((file) => path.join(root, file));
      const { rulesById } = plugin.__stylexGetSharedStore();

      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith("/virtual:stylex.css")) return next();
        try {
          lastGoodCss = plugin.__stylexCollectCss();
        } catch (error) {
          const isStartupRace =
            error instanceof Error &&
            error.message.includes("Invalid empty selector") &&
            !constFiles.every((file) => rulesById.has(file));
          if (!isStartupRace) return next();
        }
        res.setHeader("Content-Type", "text/css");
        res.setHeader("Cache-Control", "no-store");
        res.end(lastGoodCss);
      });
      return configureServer.call(this, server);
    },
  };
}

// More info at: https://storybook.js.org/docs/next/writing-tests/integrations/vitest-addon
export default defineConfig({
  plugins: [stylexPlugin(), react()],
  build: {
    outDir: "build",
    sourcemap: true,
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["src/**/*.test.ts"],
        },
      },
      {
        extends: true,
        plugins: [
          storybookTest({
            configDir: path.join(import.meta.dirname, ".storybook"),
          }),
        ],
        test: {
          name: "storybook",
          browser: {
            enabled: true,
            headless: true,
            provider: playwright({}),
            instances: [{ browser: "chromium" }],
          },
          setupFiles: [".storybook/vitest.setup.ts"],
        },
      },
    ],
  },
});
