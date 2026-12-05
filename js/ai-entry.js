/*
 * 24001010531 杨楠 - 移动端 AI 入口跳转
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
