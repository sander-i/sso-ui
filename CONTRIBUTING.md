# 贡献指南（Contributing Guide）

感谢关注 **sso-ui**！欢迎通过 Issue 与 Pull Request 参与改进。

## 开发环境

- Node.js >= 20（推荐 22）
- pnpm 10+
- Python 3.10+（仅素材处理 `scripts/cutout.py` / `scripts/wall_thumbs.py` 需要）

## 分支与提交规范

- 默认分支为 `main`，请基于 `main` 创建功能 / 修复分支（如 `feat/...`、`fix/...`、`docs/...`）。
- 推荐使用 Conventional Commits 提交格式，例如：
  - `feat(theme): support holiday skins`
  - `fix(login): keep form visible when keyboard opens`
  - `docs: clarify environment variables`
- 严禁提交真实密钥、令牌、证书私钥、`.env` 文件或包含个人敏感信息 / 内网地址的配置与文档。

## 本地开发与验证

```bash
cp .env.example .env.dev     # 按本地环境调整接口地址
pnpm install
pnpm dev                     # http://localhost:8688
```

提交 PR 前请按改动范围运行对应检查：

```bash
pnpm type-check
pnpm run test:api-base
pnpm run test:runtime
pnpm run test:resolve-golden
pnpm build:dev
```

## 代码与文档约定

- **Vue / TypeScript**：使用 Vue 3 `<script setup lang="ts">`；接口参数与组件 Props 需声明明确类型。
- **环境变量**：新增配置项需同步更新 `.env.example` 与 `README.md`。
- **主题 / 样式**：新增主题令牌请同步维护主题类型与测试基线。
- **许可证头**：新增手写源文件请在文件头标注 `SPDX-License-Identifier: MIT`。

## Pull Request 流程

1. 聚焦单一主题，变更尽量小而清晰。
2. 完整填写 [PR 模板](.github/PULL_REQUEST_TEMPLATE.md)，贴出实际执行的测试结果，未验证项请如实说明。
3. 确保 CI 通过。

## 行为准则

参与本项目即表示你同意遵守 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)。

## 授权说明

向本项目提交的任何贡献，默认按仓库根目录 [LICENSE](LICENSE)（MIT License）授权。
