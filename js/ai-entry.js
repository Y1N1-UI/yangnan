/*
 * 姓名：杨楠 | 学号：24001010531 | 时间：2026-12-05 | 大模型：DeepSeek-V4-Flash / GLM-5.3-Flash（规范重构）
 * 移动端 AI 入口跳转
 * 首页 banner、理财页头像、视频页顶栏均通过 data-ai-entry 进入 AI 管家
 */
(function () {
    'use strict';
    document.querySelectorAll('[data-ai-entry]').forEach(function (node) {
        node.addEventListener('click', function () {
            window.location.href = 'ai.html';
        });
    });
})();
