#!/usr/bin/env node

import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { APP_MARK_C, APP_MARK_ONE } from "@t3tools/shared/appBrand";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as Command from "effect/cli/Command";
import sharp from "sharp";
import { encodePngIco, WINDOWS_ICON_SIZES } from "./lib/icon-export.ts";

class IconRenderError extends Schema.TaggedError<IconRenderError>()("IconRenderError", {
  size: Schema.Number,
  style: Schema.String,
  cause: Schema.Defect(),
}) {}

const render = Effect.fn("codeOneIcons.render")(function* (
  size: number,
  style: "icon" | "adaptive" | "mono" | "notification" | "welcome" = "icon",
) {
  const background = style === "icon" || style === "welcome";
  const color = background || style === "adaptive";
  const scale = background ? 0.76 : style === "notification" ? 1 : 0.57;
  // Both mobile clients draw the welcome layer into a 140 × 108 slot.
  const width = style === "welcome" ? (size * 140) / 108 : size;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${size}" viewBox="0 0 64 64">
    <defs><linearGradient id="navy" x2="0.4" y2="1">
      <stop stop-color="#193761"/><stop offset="1" stop-color="#081129"/>
    </linearGradient></defs>
    ${background ? '<rect width="64" height="64" rx="14" fill="url(#navy)"/>' : ""}
    <g transform="translate(32 32) scale(${scale}) translate(-31 -32)">
      <path d="${APP_MARK_C}" fill="#fff"/>
      <path d="${APP_MARK_ONE}" fill="${color ? "#50EDD0" : "#fff"}"/>
    </g>
  </svg>`;
  return yield* Effect.tryPromise({
    try: () => sharp(Buffer.from(svg)).png().toBuffer(),
    catch: (cause) => new IconRenderError({ size, style, cause }),
  });
});

export const exportCodeOneIcons = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = path.resolve(import.meta.dirname, "..");
  const directory = path.join(root, "assets/codeone");
  yield* fs.makeDirectory(directory, { recursive: true });
  const write = (name: string, contents: Buffer) =>
    fs.writeFile(path.join(directory, name), contents);
  const icons = yield* Effect.forEach(WINDOWS_ICON_SIZES, (size) =>
    render(size).pipe(Effect.map((contents) => ({ size, contents }))),
  );
  yield* write("icon.ico", encodePngIco(icons));
  yield* write("icon.png", yield* render(1024));
  yield* write("favicon.ico", encodePngIco(icons.filter(({ size }) => size <= 48)));
  for (const size of [16, 32, 180, 192, 512]) {
    yield* write(`icon-${size}.png`, yield* render(size));
  }
  yield* fs.writeFile(
    path.join(root, "apps/mobile/assets/welcome-motion/codeone.png"),
    yield* render(324, "welcome"),
  );
  const foreground = yield* render(432, "adaptive");
  yield* write("foreground.png", foreground);
  yield* write("monochrome.png", yield* render(432, "mono"));
  yield* write("notification.png", yield* render(96, "notification"));
  const res = path.join(root, "apps/mobile-nitro/android/app/src/main/res");
  yield* fs.writeFile(path.join(res, "drawable-nodpi/ic_launcher_foreground.png"), foreground);
  yield* fs.writeFileString(
    path.join(res, "drawable/ic_t3_wordmark.xml"),
    `<vector xmlns:android="http://schemas.android.com/apk/res/android"
  android:width="17dp"
  android:height="17dp"
  android:viewportWidth="64"
  android:viewportHeight="64">
  <path android:fillColor="#FFFFFFFF" android:pathData="${APP_MARK_C}${APP_MARK_ONE}" />
</vector>
`,
  );
});

if (import.meta.main) {
  const command = Command.make("export-codeone-icons", {}, () => exportCodeOneIcons);
  Command.run(command, { version: "0.0.0" }).pipe(
    Effect.provide(NodeServices.layer),
    NodeRuntime.runMain,
  );
}
