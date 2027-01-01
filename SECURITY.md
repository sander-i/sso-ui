# 安全策略（Security Policy）

## 支持的版本

| 版本 | 安全更新支持 |
|---|---|
| `main` / `1.0.x` | 支持 |

## 报告安全漏洞

**请勿通过公开的 GitHub Issue、Discussion 或 Pull Request 报告安全漏洞。**

如发现 sso-ui 的潜在安全漏洞，请通过 GitHub **Private Vulnerability Reporting** 提交私密报告：

- [提交私密安全公告](https://github.com/sander-i/sso-ui/security/advisories/new)

报告中请尽量包含：

- 漏洞类型与受影响的页面 / 组件 / 接口路径
- 复现步骤或最小 PoC（请勿附带真实凭据或生产数据）
- 潜在影响范围与严重程度评估
- 如有可能，附上修复建议

## 响应预期

本项目由维护者尽力维护：

- 通常在收到报告后 **7 个工作日内**确认并给出初步评估。
- 确认有效后尽快准备修复版本，并协调披露时间。

## 部署安全提示

- 真实环境地址与内部接口令牌仅通过 `.env.*` / 环境变量注入，不得提交到版本库。
- 生产环境由 Nginx 注入 `X-Internal-Token`，不要在前端产物中携带内部令牌。
- 请勿在 Issue、PR 或日志中粘贴真实令牌、Cookie 或生产环境配置。
