# vendor/keystone

本目录内嵌了 `sso-ui` 依赖的 6 个 `@keystone/*` 包运行时源码/产物，使仓库只需依赖公共 npm registry 即可独立安装与构建，不再依赖内网私有 registry。

| 包 | 版本 | 上游来源 |
| --- | --- | --- |
| `@keystone/adapter-element` | 0.3.3 | keystone 设计系统（`packages/adapter-element`） |
| `@keystone/preset-tailwind` | 0.1.0 | keystone 设计系统（`packages/preset-tailwind`） |
| `@keystone/runtime-core` | 0.2.0 | keystone 设计系统（`packages/runtime-core`） |
| `@keystone/runtime-web` | 0.4.0 | keystone 设计系统（`packages/runtime-web`） |
| `@keystone/skins` | 0.1.0 | keystone 设计系统（`packages/skins`） |
| `@keystone/tokens` | 0.2.1 | keystone 设计系统（`packages/tokens`） |

说明：

- 内容与 2026-12 本仓库实际安装并验证的发布包一致（仅保留运行时文件，无自测脚本与备份）。
- 上游包原本标注 `UNLICENSED`；版权人（sander）在本仓库内将其以 MIT 许可随附，并补齐 `SPDX-License-Identifier: MIT` 头，与 `sso-ui` 主仓许可证一致。
- `runtime-web` 对 `runtime-core` 的依赖已改为 `file:../runtime-core`，以便 npm / pnpm 都能直接解析。
- 若后续 keystone 正式发布到公共 npm，可将 `package.json` 中的 `file:vendor/keystone/...` 改回 semver 版本并移除本目录。
