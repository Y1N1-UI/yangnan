---
name: commit-project
description: 提交并推送当前项目到 Gitee 远程仓库 https://gitee.com/yang--nan/yang.git。当用户说"提交项目""提交到gitee""push到远程"时使用。不用于 GitHub Pages 发布。
---

# 提交项目到 Gitee

将当前工作区 `d:\gjwy\24001010531-yangnan` 的全部变更提交并推送到 Gitee 仓库 `https://gitee.com/yang--nan/yang.git`（远程名 `origin`，工作分支 `yn531-alipay-ai`）。

## 步骤

1. 暂存全部变更：`git add -A`
2. 用 `git status --short` 确认待提交内容，若为空则告知用户没有可提交的变更并结束。
3. 提交：`git commit -m "<简洁中文提交信息>"`，提交信息概括本次改动内容（如"理财页股票卡改用素材图并优化图标尺寸"）。
4. 推送：`git push origin`（远程 `origin` 即 Gitee，不要用 `git push gitee`）。
5. 向用户报告：提交哈希、变更文件数、推送前后的提交区间。

## 注意事项

- 遇到 LF/CRLF warning 属正常，忽略即可。
- 若推送被拒绝，先执行 `git pull --rebase origin yn531-alipay-ai` 再重试推送，不要 force-push。
- 不要修改远程配置；`origin` 已指向 Gitee，`github` 远程仅用于 Pages 发布，与本 skill 无关。
- 若用户同时要求更新 GitHub Pages 站点，另行执行 `git subtree push --prefix=frontend github gh-pages`，不属于本 skill 范围。
