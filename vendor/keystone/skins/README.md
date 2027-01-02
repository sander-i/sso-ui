# @keystone/skins

Keystone 节日皮肤数据包。**按需安装**：只有需要切换节日皮肤的仓才装这个包，其余仓只需 `@keystone/tokens`。

- `default` 皮肤**不在本包内**，它随 `@keystone/tokens` 交付（就是 `:root` 的浅色底）。
- 本包只提供纯数据与 CSS，**节日触发能力（按日期/运营配置自动切换）属于 M4**，不在本包范围。
- 零运行时依赖，产物在构建期生成，值全部是静态字面量（不含 `color-mix()` / `oklch()`）。

## 安装与引入

```bash
pnpm add @keystone/skins
```

```js
// 桌面 / H5：在 tokens.css 之后引入
import '@keystone/tokens/tokens.css'
import '@keystone/skins/skins.css'
```

```html
<html data-theme="dark" data-skin="spring-festival">
```

uni-app / 小程序：皮肤值由根容器 class 提供（特异性 `0,3,0`，压过 `page` 的 `0,0,1`）：

```vue
<view :class="`ds-root ds-skin-${skin} ds-${theme}`">...</view>
```

## 内置皮肤

| id | 名称 |
|---|---|
| `national-day` | 国庆 |
| `mid-autumn` | 中秋 |
| `spring-festival` | 春节 |

数据真源是 `skins.json`，每套皮肤只写 `{ name, light, dark }` 覆盖项，键必须存在于 `tokens.base.<theme>`，不新增令牌、不改作用点。

## 导出

| 入口 | 内容 |
|---|---|
| `@keystone/skins/skins.css` | 每套皮肤 4 个块：web 的 `[data-skin][data-theme]` 与 uni 的 `.ds-root.ds-skin-<id>.ds-<theme>`，内容均为「底色基数 + 皮肤覆盖」的完整集 |
| `@keystone/skins/skins.ts` | `skins`（解析后的完整集）、`SkinName`、`Skin` |
| `@keystone/skins/skins.json` | 原始覆盖数据 |

`skins.ts` 的 `light` / `dark` 是**解析后的完整集**（`tokens.base.<theme>` + 皮肤覆盖），与 CSS 每个块的值逐条一致，可直接用于运行时取色。

## 开发命令

```bash
node src/build.mjs    # skins.json + ../tokens/tokens.json -> dist/skins.css / dist/skins.ts
node src/verify.mjs   # 数据红线 + 产物层叠 + uni 根容器特异性校验
pnpm build && pnpm verify
```

`dist/` 不进版本库；发布前由 `prepack` 重新生成。**不要手改 `dist/`**。