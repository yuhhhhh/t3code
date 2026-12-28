<p align="center">
  <img src="./assets/codeone/icon-192.png" width="80" height="80" alt="CodeOne" />
</p>

<h1 align="center">CodeOne</h1>

<p align="center">All Your AI Coding Agents. One App.</p>

CodeOne is an **unofficial fork** of [T3 Code](https://github.com/pingdotgg/t3code). It is independent of T3 Tools, Inc., which does not maintain or endorse this fork.

CodeOne brings your coding agents into one workspace. Start a thread on your computer, review the changes, then approve the next step from your phone. You can use your existing subscriptions with Claude Code, Codex, OpenCode, GitHub Copilot and other [ACP agents](./docs/user/providers-acp.md).

## Download a test build

Go to [Actions → Build CodeOne](https://github.com/yuhhhhh/t3code/actions/workflows/codeone.yml), open a successful run and download the appropriate ZIP under **Artifacts**. Sign in to GitHub to download artifacts. They expire after 14 days.

| Artifact                      | Installer           | Target                           |
| ----------------------------- | ------------------- | -------------------------------- |
| `CodeOne-Windows-x64`         | `CodeOne-Setup.exe` | Windows x64, native backend only |
| `CodeOne-macOS-Apple-Silicon` | `CodeOne.dmg`       | Apple Silicon                    |
| `CodeOne-macOS-Intel`         | `CodeOne.dmg`       | Intel Mac                        |
| `CodeOne-Android`             | `CodeOne.apk`       | Android arm64-v8a and x86_64     |

These builds are for testing. Windows has no publisher signature, macOS has no Developer ID signature or notarization, and Android uses Expo's test signing key. Use a separate test device or profile. The fork retains upstream application identifiers and data paths, so installations can conflict. Android cannot update an app signed by a different key.

## Build from source

The [workflow](./.github/workflows/codeone.yml) builds on pushes to `work` or `main` and tags beginning with `v`. Use **Run workflow** for all platforms, desktop only or Android only. A fork may need GitHub Actions enabled first. The workflow only uploads artifacts. It does not publish a release or require signing secrets.

For local builds, follow the [development setup](./docs/operations/00_development.md#first-checkout). Run `vp run dist:desktop:win:x64` on Windows or `vp run dist:desktop:dmg:arm64` or `vp run dist:desktop:dmg:x64` on a Mac with Xcode 26 or later. The Android job builds the React Native app in `apps/mobile` from source with Expo and Gradle. It disables upstream over-the-air updates.

Desktop builds from the workflow include CodeOne Server for Linux x64, Linux arm64 and Apple Silicon macOS. For a local desktop build with SSH support, place the matching `CodeOne-Server-*` artifacts from the same commit in `release/codeone-ssh/` before packaging. Extract the artifact ZIPs so the `.tar.gz` files sit directly in that folder. Combine the included checksum files with `cat SHA256SUMS-* > SHA256SUMS` in that folder. You can include just the platforms you use. If the archive is missing, SSH setup reports an error.

Run `vp run icons:codeone` to regenerate the release icons from [the shared mark](./packages/shared/src/appBrand.ts).

## First run

Install and sign in to at least one agent on your computer. For example, run `claude auth login` with [Claude Code](https://claude.com/product/claude-code) or `codex login` with [Codex CLI](https://developers.openai.com/codex/cli). The [provider setup guide](./docs/user/install.md#providers) covers other agents.

For remote development, go to **Settings → Environments → Add environment → SSH**. Install and sign in to your agent on the remote machine. CodeOne uploads its own server over SSH, and you can quit the desktop app while the agent works. See [Desktop-managed SSH](./docs/user/remote-access.md#desktop-managed-ssh) for requirements and how to stop the server.

Most of the following documentation comes from the upstream project. Its store listings and official downloads refer to T3 Code.

## Documentation

- [Install and first run](./docs/user/install.md)
- [Feishu bot setup (中文)](./docs/user/feishu.md)
- [Remote access from a phone or another machine](./docs/user/remote-access.md)
- [Permission modes](./docs/user/permission-modes.md)
- [Source control](./docs/user/source-control.md)
- [Connect outside agents over MCP](./docs/user/outside-agents.md)
- [FAQ](./docs/user/faq.md)

[All docs](./docs/README.md) has the full list.

## License

The source code in this repository is licensed under the [MIT License](./LICENSE).

## Trademarks and forks

The MIT license applies **only to the source code**. It does not grant any rights to T3 Tools, Inc.'s trademarks, branding, or trade dress, including the **T3 Code** name, wordmark, logos, and application icons.

If you fork, redistribute, or build on T3 Code's source code:

- **Use your own branding.** Replace the T3 Code name, wordmark, logos, and application icons in any public fork, redistributed build, website, package, or app store listing.
- **Be explicitly clear that your project is unofficial.** Do not use the T3 Code name, wordmark, logo, or branding in your own projects without making it unmistakably clear that your project is unofficial and not affiliated with or endorsed by T3 Tools, Inc.

Using the upstream name, wordmark, logo, or branding in a way that suggests official status or affiliation is trademark infringement and unlawful. **Any project indicating or implying that it is an official version of T3 Code when it is not will be pursued to the full extent of the law.**

See [TRADEMARK.md](./TRADEMARK.md) for the full trademark and branding policy.
