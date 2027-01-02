# @keystone/preset-tailwind

把 Keystone 令牌映射成 **Tailwind CSS 4** 主题变量。构建期从 `packages/tokens/tokens.json` 生成
`dist/theme.css`，产物只有一个 `@theme inline { … }` 块，所有值都是 `var(--ds-*)` 引用。

- 只支持 Tailwind 4（`@theme` 是 v4 语法，v3 的 `tailwind.config.js` 不适用）。
- 零运行时依赖：包内无 `dependencies` / `peerDependencies`，产物是纯 CSS。
- 不复制令牌值，不生成 `color-mix()` / `oklch()`。

## 安装与引入

```bash
pnpm add @keystone/preset-tailwind
```

引入顺序固定：先 Tailwind，再本文件，最后是自己的工具类。

```css
/* src/styles/index.css */
@import "tailwindcss";
@import "@keystone/preset-tailwind/theme.css";

@layer utilities {
  /* 自己的工具类 */
}
```

`@theme inline` 里的 `inline` 不能去掉：去掉后 Tailwind 会把值当成静态字面量编译进工具类，
`[data-theme]` / `[data-skin]` 切换时颜色不会跟着变（静默失效，无报错）。

Tailwind 4 的 `@import` 由 `@tailwindcss/vite` 或 `@tailwindcss/postcss` 解析，后者会按
`node_modules` 解析裸包名；如果构建链不解析包名，可改用相对路径或绝对路径引入。

## 映射内容

| Tailwind 变量 | 令牌来源 | 当前条数 |
|---|---|---|
| `--color-*` | `base.light` 的 `color.*` | 25 |
| `--spacing-*` | `shared` 的 `space.*` | 8 |
| `--radius-*` | `shared` 的 `radius.*` | 5 |
| `--text-*` | `shared` 的 `text.*` | 7 |
| `--font-sans` / `--font-mono` | `shared` 的 `font.sans` / `font.mono` | 2 |

颜色只取 `base.light` 的键集（两套底色键集一致），变量本身在运行期由主题块切换，
所以暗色不需要第二份 Tailwind 映射。

## 维护

```bash
node src/build.mjs    # 重新生成 dist/theme.css
node src/verify.mjs   # 校验产物（结构 / 数量 / 映射 / 禁用语法）
```

改了 `packages/tokens/tokens.json` 之后必须重新构建；`pnpm build` 会按依赖顺序跑所有包。
`dist/` 不进版本库，发布前由 `prepack` 生成。

## 校验覆盖

- 产物存在，且只含一个 `@theme` 块、修饰符为 `inline`。
- 各命名空间条目数量与 `tokens.json` 派生值一致。
- 每条值匹配 `^var\(--ds-[a-z0-9-]+\)$`，且被引用的变量在 `tokens.json` 中存在。
- 名称到变量的映射逐条相等（防止 `radius` 错指到 `space`）。
- 不含 `color-mix(` / `oklch(`。
