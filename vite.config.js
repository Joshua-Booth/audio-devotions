/// <reference types="vitest/config" />
import stylex from "@stylexjs/unplugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import path from "node:path";
import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import { playwright } from "@vitest/browser-playwright";

/**
 * StyleX's dev CSS throws "Invalid empty selector" when a component using a
 * `defineConsts` key like `screens.wide` compiles before that key's
 * `.stylex.ts` file, and Vite shows it as an error overlay. This serves the
 * last good CSS instead, and StyleX fetches it again once that file compiles.
 * Compiling those files early with `server.warmup` hangs the first page load
 * when Vite's dependency cache is empty, and Storybook drops it anyway.
 * https://github.com/meta/stylex/issues/1497
 */
function stylexPlugin() {
  const plugin = stylex.vite();
  const { configureServer } = plugin;
  let lastGoodCss = "";
  return {
    ...plugin,
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith("/virtual:stylex.css")) return next();
        try {
          lastGoodCss = plugin.__stylexCollectCss();
        } catch (error) {
          if (!error.message?.includes("Invalid empty selector")) return next();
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
            instances: [
              {
                browser: "chromium",
                launch: {
                  args: ["--autoplay-policy=no-user-gesture-required"],
                },
              },
            ],
          },
          setupFiles: [".storybook/vitest.setup.ts"],
        },
      },
    ],
  },
});
