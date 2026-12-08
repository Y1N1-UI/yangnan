---
name: push-github
description: 提交并推送当前项目到 GitHub 远程仓库 git@github.com:y1n1-ui/yangnan.git（SSH 公钥已配置）。当用户说"提交到github""push到github""提交commit到GitHub"时使用。发布 GitHub Pages 站点需额外执行 subtree 推送。
---

# 提交项目到 GitHub

将当前工作区 `d:\gjwy\24001010531-yangnan` 的全部变更提交并推送到 GitHub 仓库 `git@github.com:y1n1-ui/yangnan.git`（远程名 `github`，SSH 公钥认证，无需账号密码）。工作分支为 `yn531-alipay-ai`。

## 步骤

1. 暂存全部变更：`git add -A`
2. 用 `git status --short` 确认待提交内容，若为空则告知用户没有可提交的变更并结束。
3. 提交：`git commit -m "<简洁中文提交信息>"`，提交信息概括本次改动内容。
4. 用 `git rev-parse --abbrev-ref HEAD` 取当前分支名。
5. 推送：`git push github <当前分支名>`（例如 `git push github yn531-alipay-ai`）。
6. 向用户报告：提交哈希、变更文件数、推送前后的提交区间。

## 更新 GitHub Pages 站点（可选）

只有当用户同时要求更新 https://y1n1-ui.github.io/yangnan/ 时，才在完成第 5 步后追加执行：

```
git subtree push --prefix=frontend github gh-pages
```

该命令把 `frontend/` 目录内容作为 `gh-pages` 分支根目录推送，Pages 会在 1~2 分钟内自动重新部署。

## 注意事项

- 认证走 SSH 公钥（本机已配置，账号 Y1N1-UI）；若推送报 `Permission denied (publickey)`，不要尝试改用 HTTPS 提交，直接报告用户 SSH 密钥问题。
- 遇到 LF/CRLF warning 属正常，忽略即可。
- 若推送被拒绝（非认证问题），先执行 `git pull --rebase github <当前分支名>` 再重试，不要 force-push。
- 不要修改远程配置：`github` 远程已指向 git@github.com:y1n1-ui/yangnan.git，`origin` 指向 Gitee，两者互不混用。
