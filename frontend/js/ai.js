/*
 * 姓名：杨楠 | 学号：24001010531 | 时间：2026-12-05 | 大模型：DeepSeek-V4-Flash / GLM-5.3-Flash（规范重构）
 * 支付宝 AI 管家（移动端）
 * 说明：前端只调用本地后端 /api，不接触任何 API Key。
 *       对话使用 SSE 流式输出；账单/帮助中心/票据/语音为工具栏能力。
 */
(function () {
    'use strict';

    /* ================= 基础配置 ================= */
    var yn_ai_API = (location.protocol === 'file:') ? 'http://localhost:8531/api' : '/api';
    var yn_ai_STORAGE_KEY = 'yn531_yn_ai_session_id';
    var yn_state = {
        sessionId: null,
        provider: 'siliconflow',
        sending: false,
        controller: null,
        imageFile: null,
        audioBlob: null,
        recording: false,
        recorder: null,
        recordTimer: null,
        recordSeconds: 0,
        stream: null,
        kbPicked: []
    };

    var yn_el = {};

    function yn_getEl(id) { return document.getElementById(String(id).replace(/^#/, '')); }

    function yn_initEls() {
        yn_el.chat = yn_getEl('yn_ai_chat');
        yn_el.welcome = yn_getEl('yn_ai_welcome');
        yn_el.input = yn_getEl('yn_ai_input');
        yn_el.send = yn_getEl('yn_ai_send_btn');
        yn_el.quick = yn_getEl('yn_ai_quick');
        yn_el.toolbox = yn_getEl('yn_ai_toolbox');
        yn_el.mask = yn_getEl('yn_ai_mask');
        yn_el.toast = yn_getEl('yn_ai_toast');
        yn_el.billText = yn_getEl('yn_ai_bill_text');
        yn_el.billParse = yn_getEl('yn_ai_bill_parse');
        yn_el.billResult = yn_getEl('yn_ai_bill_result');
        yn_el.kbQuestion = yn_getEl('yn_ai_kb_question');
        yn_el.kbAsk = yn_getEl('yn_ai_kb_ask');
        yn_el.kbResult = yn_getEl('yn_ai_kb_result');
        yn_el.kbTip = yn_getEl('yn_ai_kb_tip');
        yn_el.kbBox = yn_getEl('yn_ai_kb_box');
        yn_el.kbBoxText = yn_getEl('yn_ai_kb_box_text');
        yn_el.kbFiles = yn_getEl('yn_ai_kb_files');
        yn_el.kbUploadBtn = yn_getEl('yn_ai_kb_upload_btn');
        yn_el.kbFileList = yn_getEl('yn_ai_kb_filelist');
        yn_el.imageFile = yn_getEl('yn_ai_image_file');
        yn_el.imagePreview = yn_getEl('yn_ai_image_preview');
        yn_el.imageBtn = yn_getEl('yn_ai_image_btn');
        yn_el.imageResult = yn_getEl('yn_ai_image_result');
        yn_el.audioFile = yn_getEl('yn_ai_audio_file');
        yn_el.speechBtn = yn_getEl('yn_ai_speech_btn');
        yn_el.speechResult = yn_getEl('yn_ai_speech_result');
        yn_el.recordBtn = yn_getEl('yn_ai_record_btn');
        yn_el.recordTip = yn_getEl('yn_ai_record_tip');
    }

    /* ================= 工具函数 ================= */
    function yn_toast(text) {
        yn_el.toast.textContent = text;
        yn_el.toast.classList.add('show');
        clearTimeout(yn_el.toast._timer);
        yn_el.toast._timer = setTimeout(function () { yn_el.toast.classList.remove('show'); }, 1800);
    }

    function yn_escapeHtml(s) {
        return String(s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function yn_formatText(text) {
        var s = yn_escapeHtml(text || '');
        s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
        s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
        s = s.replace(/\n/g, '<br>');
        return s;
    }

    function yn_scrollBottom() {
        setTimeout(function () { yn_el.chat.scrollTop = yn_el.chat.scrollHeight; }, 30);
    }

    function yn_updateClock() {
        var yn_now = new Date();
        var hm = String(yn_now.getHours()).padStart(2, '0') + ':' + String(yn_now.getMinutes()).padStart(2, '0');
        var t = yn_getEl('yn_ai_time');
        if (t) t.textContent = hm;
        var list = document.querySelectorAll('.yn_ai_panel_time');
        for (var i = 0; i < list.length; i++) list[i].textContent = hm;
    }

    /* ================= 对话渲染 ================= */
    function yn_hideWelcome() {
        if (yn_el.welcome) yn_el.welcome.style.display = 'none';
    }

    function yn_showWelcome() {
        if (yn_el.welcome) yn_el.welcome.style.display = '';
    }

    function yn_addMessage(role, text) {
        yn_hideWelcome();
        var wrap = document.createElement('div');
        wrap.className = 'yn_ai_msg ' + role;

        var avatar = document.createElement('div');
        avatar.className = 'yn_ai_avatar';
        var img = document.createElement('img');
        img.src = role === 'user' ? 'images/头像.png' : 'images/ai.png';
        img.alt = role === 'user' ? '我' : 'AI';
        avatar.appendChild(img);

        var bubble = document.createElement('div');
        bubble.className = 'yn_ai_bubble';
        if (text) bubble.innerHTML = yn_formatText(text);

        wrap.appendChild(avatar);
        wrap.appendChild(bubble);
        yn_el.chat.appendChild(wrap);
        yn_scrollBottom();
        return bubble;
    }

    function yn_addNotice(text) {
        var div = document.createElement('div');
        div.className = 'yn_ai_notice';
        div.textContent = text;
        yn_el.chat.appendChild(div);
        yn_scrollBottom();
    }

    function yn_addTyping() {
        yn_hideWelcome();
        var wrap = document.createElement('div');
        wrap.className = 'yn_ai_msg assistant';
        wrap.id = 'yn_ai_typing_msg';

        var avatar = document.createElement('div');
        avatar.className = 'yn_ai_avatar';
        var img = document.createElement('img');
        img.src = 'images/ai.png';
        img.alt = 'AI';
        avatar.appendChild(img);

        var bubble = document.createElement('div');
        bubble.className = 'yn_ai_bubble';
        bubble.innerHTML = '<div class="yn_ai_typing"><span></span><span></span><span></span></div>';

        wrap.appendChild(avatar);
        wrap.appendChild(bubble);
        yn_el.chat.appendChild(wrap);
        yn_scrollBottom();
        return bubble;
    }

    function yn_removeTyping() {
        var t = document.getElementById('yn_ai_typing_msg');
        if (t) t.remove();
    }

    /* ================= 会话管理 ================= */
    function yn_setSending(flag) {
        yn_state.sending = flag;
        yn_el.send.textContent = flag ? '停止' : '发送';
        yn_el.send.classList.toggle('stop', flag);
    }

    function yn_createSession() {
        return fetch(yn_ai_API + '/yn_chat/sessions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title: 'AI管家对话', provider: yn_state.provider })
        }).then(function (r) { return r.json(); }).then(function (res) {
            if (res.code !== 0) throw new Error(res.msg);
            yn_state.sessionId = res.data.yn_id;
            localStorage.setItem(yn_ai_STORAGE_KEY, yn_state.sessionId);
            return yn_state.sessionId;
        });
    }

    function yn_loadHistory(sessionId) {
        return fetch(yn_ai_API + '/yn_chat/sessions/' + sessionId + '/messages')
            .then(function (r) { return r.json(); })
            .then(function (res) {
                if (res.code !== 0) throw new Error(res.msg);
                var rows = res.data || [];
                // 兼容后端字段
                rows.forEach(function (m) {
                    if (m.yn_role === 'user' || m.yn_role === 'assistant') {
                        yn_addMessage(m.yn_role, m.yn_content);
                    }
                });
                if (rows.length) {
                    yn_addNotice('已恢复上次对话（会话 ' + sessionId + '），历史消息由后端持久化');
                }
            });
    }

    function yn_bootSession() {
        var saved = localStorage.getItem(yn_ai_STORAGE_KEY);
        if (!saved) {
            yn_createSession().catch(function (e) {
                yn_toast('后端未启动：' + e.message);
            });
            return;
        }
        yn_state.sessionId = Number(saved);
        yn_loadHistory(yn_state.sessionId).catch(function () {
            // 会话已被删除或数据库未初始化，重新开一个
            yn_state.sessionId = null;
            localStorage.removeItem(yn_ai_STORAGE_KEY);
            yn_createSession().catch(function (e) { yn_toast('后端未启动：' + e.message); });
        });
    }

    function yn_newChat() {
        if (yn_state.sending && yn_state.controller) yn_state.controller.abort();
        yn_state.sessionId = null;
        localStorage.removeItem(yn_ai_STORAGE_KEY);
        var msgs = yn_el.chat.querySelectorAll('.yn_ai_msg, .yn_ai_notice');
        for (var i = 0; i < msgs.length; i++) msgs[i].remove();
        yn_showWelcome();
        yn_createSession().then(function () { yn_toast('已开启新对话'); }).catch(function (e) { yn_toast(e.message); });
    }

    /* ================= 发送消息（SSE） ================= */
    function yn_handleEvent(obj, bubbleRef) {
        if (obj.type === 'meta') {
            if (obj.sessionId) {
                yn_state.sessionId = obj.sessionId;
                localStorage.setItem(yn_ai_STORAGE_KEY, obj.sessionId);
            }
        } else if (obj.type === 'compress') {
            yn_addNotice('历史对话较长，已自动压缩为摘要（' + (obj.summary ? obj.summary.length : 0) + ' 字）');
        } else if (obj.type === 'delta') {
            yn_state.stream.text += (obj.content || '');
            bubbleRef.innerHTML = yn_formatText(yn_state.stream.text);
            yn_scrollBottom();
        } else if (obj.type === 'done') {
            if (obj.reply) {
                yn_state.stream.text = obj.reply;
                bubbleRef.innerHTML = yn_formatText(obj.reply);
            }
            yn_setSending(false);
            yn_state.controller = null;
            yn_scrollBottom();
        } else if (obj.type === 'error') {
            bubbleRef.innerHTML = yn_formatText('出错了：' + (obj.msg || '未知错误'));
            yn_setSending(false);
        }
    }

    function yn_sendMessage(text) {
        var msg = String(text || '').trim();
        if (!msg) return;
        if (yn_state.sending) return;

        if (!yn_state.sessionId) {
            yn_createSession().then(function () { yn_sendMessage(msg); }).catch(function (e) {
                yn_toast('无法创建会话：' + e.message);
            });
            return;
        }

        yn_addMessage('user', msg);
        yn_el.input.value = '';
        yn_el.input.style.height = 'auto';
        yn_setSending(true);

        var bubble = yn_addTyping();
        yn_state.stream = { text: '' };

        var controller = new AbortController();
        yn_state.controller = controller;

        fetch(yn_ai_API + '/yn_chat/stream', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sessionId: yn_state.sessionId, message: msg, provider: yn_state.provider }),
            signal: controller.signal
        }).then(function (resp) {
            if (!resp.ok || !resp.body) throw new Error('HTTP ' + resp.status);
            var reader = resp.body.getReader();
            var decoder = new TextDecoder('utf-8');
            var buffer = '';
            var started = false;

            function pump() {
                return reader.read().then(function (r) {
                    if (r.done) {
                        yn_setSending(false);
                        if (!yn_state.stream.text) {
                            bubble.innerHTML = yn_formatText('（没有收到回复，请稍后重试）');
                        }
                        return;
                      }
                    buffer += decoder.decode(r.value, { stream: true });
                    var idx;
                    while ((idx = buffer.indexOf('\n\n')) >= 0) {
                        var chunk = buffer.slice(0, idx);
                        buffer = buffer.slice(idx + 2);
                        var line = chunk.trim();
                        if (!line || line.indexOf('data:') !== 0) continue;
                        var obj;
                        try { obj = JSON.parse(line.slice(5).trim()); } catch (e) { continue; }
                        if (!started && obj.type === 'delta') {
                            started = true;
                            bubble.innerHTML = '';
                        }
                        yn_handleEvent(obj, bubble);
                    }
                    return pump();
                });
            }
            return pump();
        }).catch(function (err) {
            if (err.name === 'AbortError') {
                if (!yn_state.stream.text) {
                    bubble.innerHTML = yn_formatText('已停止生成。');
                } else {
                    bubble.innerHTML = yn_formatText(yn_state.stream.text + '\n\n（已停止生成）');
                }
            } else {
                bubble.innerHTML = yn_formatText('请求失败：' + err.message + '\n请确认后端已启动（http://localhost:8531）。');
            }
            yn_setSending(false);
            yn_state.controller = null;
        });
    }

    /* ================= 工具面板 ================= */
    function yn_openToolbox() {
        yn_el.toolbox.classList.add('show');
        yn_el.mask.classList.add('show');
    }

    function yn_closeToolbox() {
        yn_el.toolbox.classList.remove('show');
        yn_el.mask.classList.remove('show');
    }

    function yn_openPanel(name) {
        yn_closeToolbox();
        var p = yn_getEl('yn_ai_panel_' + name);
        if (p) p.classList.add('show');
    }

    function yn_closePanel(name) {
        var p = yn_getEl('yn_ai_panel_' + name);
        if (p) p.classList.remove('show');
    }

    /* ================= 智能账单 ================= */
    function yn_renderBillResult(res) {
        if (res.code !== 0) {
            yn_el.billResult.innerHTML = '<div class="yn_ai_result_empty">' + yn_escapeHtml(res.msg || '分析失败') + '</div>';
            if (res.data && res.data.errors) {
                yn_el.billResult.innerHTML += '<div class="yn_ai_json">' + yn_escapeHtml(JSON.stringify(res.data, null, 2)) + '</div>';
            }
            return;
        }
        var d = res.data;
        var rows = (d.records || []).map(function (r) {
            var isIncome = r.direction === '收入';
            return '<div class="yn_ai_bill_row">' +
                '<div class="yn_ai_bill_icon">' + (isIncome ? '💰' : '🧾') + '</div>' +
                '<div class="yn_ai_bill_info"><div class="yn_ai_bill_merchant">' + yn_escapeHtml(r.merchant) + '</div>' +
                '<div class="yn_ai_bill_meta">' + yn_escapeHtml(r.date) + ' · ' + yn_escapeHtml(r.category) + '</div></div>' +
                '<div class="yn_ai_bill_amount ' + (isIncome ? 'income' : 'expense') + '">' +
                (isIncome ? '+' : '-') + Number(r.amount).toFixed(2) + '</div></div>';
        }).join('');

        yn_el.billResult.innerHTML =
            '<div class="yn_ai_card_title">分析结果 <span class="yn_ai_card_tip">第 ' + d.attempts + ' 次通过校验</span></div>' +
            '<div class="yn_ai_total_row">' +
            '<div class="yn_ai_total_item"><div class="num income">' + Number(d.total_income).toFixed(2) + '</div><div class="label">收入(元)</div></div>' +
            '<div class="yn_ai_total_item"><div class="num expense">' + Number(d.total_expense).toFixed(2) + '</div><div class="label">支出(元)</div></div>' +
            '<div class="yn_ai_total_item"><div class="num">' + (d.records || []).length + '</div><div class="label">笔数</div></div>' +
            '</div>' + rows +
            (d.summary ? '<div class="yn_ai_card_tip" style="margin-top:8px;">' + yn_escapeHtml(d.summary) + '</div>' : '') +
            '<span class="yn_ai_collapse_btn" id="yn_ai_bill_json_btn">查看完整 JSON ›</span>' +
            '<div id="yn_ai_bill_json" style="display:none;">' +
            '<div class="yn_ai_json">' + yn_escapeHtml(JSON.stringify(d, null, 2)) + '</div></div>' +
            '<span class="yn_ai_collapse_btn" id="yn_ai_bill_prompt_btn">查看系统提示词 ›</span>' +
            '<div id="yn_ai_bill_prompt" style="display:none;"><div class="yn_ai_json">' + yn_escapeHtml(d.prompt || '') + '</div></div>';

        yn_getEl('yn_ai_bill_json_btn').onclick = function () { yn_toggleBlock('yn_ai_bill_json', this, '查看完整 JSON'); };
        yn_getEl('yn_ai_bill_prompt_btn').onclick = function () { yn_toggleBlock('yn_ai_bill_prompt', this, '查看系统提示词'); };
        yn_scrollBottom();
    }

    function yn_toggleBlock(id, btn, label) {
        var b = yn_getEl(id);
        var show = b.style.display === 'none';
        b.style.display = show ? 'block' : 'none';
        btn.textContent = (show ? '收起' : label) + (show ? ' ‹' : ' ›');
    }

    function yn_parseBill() {
        var text = (yn_el.billText.value || '').trim();
        if (!text) return yn_toast('先输入一句账单描述');
        yn_el.billParse.disabled = true;
        yn_el.billParse.textContent = '分析中…';
        yn_el.billResult.innerHTML = '<div class="yn_ai_result_empty">模型正在解析并校验 JSON…</div>';
        fetch(yn_ai_API + '/yn_bill/parse', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: text, provider: yn_state.provider })
        }).then(function (r) { return r.json(); }).then(function (res) {
            yn_renderBillResult(res);
        }).catch(function (e) {
            yn_el.billResult.innerHTML = '<div class="yn_ai_result_empty">' + yn_escapeHtml(e.message) + '</div>';
        }).then(function () {
            yn_el.billParse.disabled = false;
            yn_el.billParse.textContent = '开始分析';
        });
    }

    /* ================= 帮助中心 RAG ================= */
    function yn_fmtSize(bytes) {
        if (!bytes && bytes !== 0) return '';
        if (bytes < 1024) return bytes + 'B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + 'KB';
        return (bytes / 1024 / 1024).toFixed(1) + 'MB';
    }

    var yn_KB_ICONS = { pdf: '📕', doc: '📘', docx: '📘', ppt: '📙', pptx: '📙', md: '📗', txt: '📃' };

    function yn_renderKbFiles(rows) {
        rows = rows || [];
        var okCount = 0, chunkTotal = 0;
        var html = rows.map(function (f) {
            var failed = String(f.yn_status || '').indexOf('失败') === 0;
            if (!failed) { okCount++; chunkTotal += Number(f.yn_chunk_count || 0); }
            return '<div class="yn_ai_kb_file_row">' +
                '<div class="yn_ai_kb_file_icon">' + (yn_KB_ICONS[f.yn_filetype] || '📄') + '</div>' +
                '<div class="yn_ai_kb_file_info">' +
                '<div class="yn_ai_kb_file_name">' + yn_escapeHtml(f.yn_filename) + '</div>' +
                '<div class="yn_ai_kb_file_meta">' + yn_escapeHtml(f.yn_filetype || '') + ' · ' + yn_fmtSize(Number(f.yn_filesize)) +
                (failed ? '' : ' · ' + Number(f.yn_chunk_count || 0) + ' 个分块') + '</div></div>' +
                '<span class="yn_ai_kb_file_status' + (failed ? ' failed' : '') + '">' + yn_escapeHtml(f.yn_status || '') + '</span>' +
                '<button class="yn_ai_kb_file_del" data-id="' + f.yn_id + '">删除</button>' +
                '</div>';
        }).join('');
        yn_el.kbFileList.innerHTML = html || '<div class="yn_ai_result_empty">知识库还没有文件，先上传一个吧</div>';
        yn_el.kbTip.textContent = '知识库共 ' + okCount + ' 个有效文件，合计 ' + chunkTotal + ' 个分块。';
        yn_el.kbFileList.querySelectorAll('.yn_ai_kb_file_del').forEach(function (btn) {
            btn.addEventListener('click', function () { yn_deleteKbFile(btn.dataset.id); });
        });
    }

    function yn_loadKbFiles() {
        fetch(yn_ai_API + '/yn_kb/files').then(function (r) { return r.json(); }).then(function (res) {
            if (res.code !== 0) throw new Error(res.msg);
            yn_renderKbFiles(res.data || []);
        }).catch(function (e) {
            yn_el.kbFileList.innerHTML = '<div class="yn_ai_result_empty">文件列表加载失败：' + yn_escapeHtml(e.message) + '</div>';
        });
    }

    function yn_pickKbFiles() {
        if (yn_el.kbFiles.files && yn_el.kbFiles.files.length) {
            yn_state.kbPicked = Array.prototype.slice.call(yn_el.kbFiles.files);
            var names = yn_state.kbPicked.map(function (f) { return f.name; }).join('、');
            yn_el.kbBoxText.textContent = '已选择 ' + yn_state.kbPicked.length + ' 个文件：' + names;
            yn_el.kbUploadBtn.disabled = false;
        } else {
            yn_state.kbPicked = [];
            yn_el.kbUploadBtn.disabled = true;
        }
    }

    function yn_uploadKbFiles() {
        if (!yn_state.kbPicked.length) return yn_toast('请先选择文档');
        yn_el.kbUploadBtn.disabled = true;
        yn_el.kbUploadBtn.textContent = '解析入库中…';
        yn_el.kbFileList.innerHTML = '<div class="yn_ai_result_empty">正在上传并解析，大文件需要几秒…</div>';
        var fd = new FormData();
        yn_state.kbPicked.forEach(function (f) { fd.append('yn_files', f, f.name); });
        fetch(yn_ai_API + '/yn_kb/upload', { method: 'POST', body: fd })
            .then(function (r) { return r.json(); })
            .then(function (res) {
                if (res.code !== 0) return yn_toast(res.msg || '上传失败');
                var ok = 0, fail = 0;
                (res.data || []).forEach(function (r) { if (r.ok) ok++; else fail++; });
                yn_toast('上传完成：成功 ' + ok + ' 个' + (fail ? '，失败 ' + fail + ' 个' : ''));
                console.log('【知识库上传】服务器返回：', res.data);
            })
            .catch(function (e) { yn_toast('上传失败：' + e.message); })
            .then(function () {
                yn_el.kbUploadBtn.textContent = '上传并解析入库';
                yn_el.kbBoxText.innerHTML = '点击选择本地文档<br>支持 txt / md / pdf / doc / docx / ppt / pptx（单个 ≤20MB，最多 5 个）';
                yn_el.kbFiles.value = '';
                yn_state.kbPicked = [];
                yn_loadKbFiles();
            });
    }

    function yn_deleteKbFile(id) {
        if (!id) return;
        if (!window.confirm('确定从知识库删除该文件及其全部分块吗？')) return;
        fetch(yn_ai_API + '/yn_kb/files/' + id, { method: 'DELETE' })
            .then(function (r) { return r.json(); })
            .then(function (res) {
                yn_toast(res.msg || (res.code === 0 ? '删除成功' : '删除失败'));
                yn_loadKbFiles();
            })
            .catch(function (e) { yn_toast('删除失败：' + e.message); });
    }

    function yn_renderKbResult(res) {
        if (res.code !== 0) {
            yn_el.kbResult.innerHTML = '<div class="yn_ai_result_empty">' + yn_escapeHtml(res.msg || '提问失败') + '</div>';
            return;
        }
        var d = res.data;
        var sources = (d.sources || []).map(function (s, i) {
            return '<span class="yn_ai_source_tag">资料' + (i + 1) + ' · ' + yn_escapeHtml(s.file) + ' 第' + s.seq + '段</span>';
        }).join('');
        yn_el.kbResult.innerHTML =
            '<div class="yn_ai_card_title">知识库回答 <span class="yn_ai_card_tip">' + yn_escapeHtml(d.model || '') + '</span></div>' +
            '<div class="yn_ai_kb_answer">' + yn_formatText(d.answer) + '</div>' +
            (sources ? '<div class="yn_ai_sources">' + sources + '</div>' : '<div class="yn_ai_card_tip" style="margin-top:6px;">未检索到资料</div>');
    }

    function yn_askKb(question) {
        var q = String(question || '').trim();
        if (!q) return yn_toast('先输入一个问题');
        yn_el.kbAsk.disabled = true;
        yn_el.kbAsk.textContent = '查询中';
        yn_el.kbResult.innerHTML = '<div class="yn_ai_result_empty">正在检索知识库并生成回答…</div>';
        fetch(yn_ai_API + '/yn_kb/ask', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ question: q, provider: yn_state.provider })
        }).then(function (r) { return r.json(); }).then(function (res) {
            yn_renderKbResult(res);
        }).catch(function (e) {
            yn_el.kbResult.innerHTML = '<div class="yn_ai_result_empty">' + yn_escapeHtml(e.message) + '</div>';
        }).then(function () {
            yn_el.kbAsk.disabled = false;
            yn_el.kbAsk.textContent = '提问';
        });
    }

    /* ================= 票据识别 ================= */
    function yn_showImagePreview(file) {
        if (!file) return;
        if (!/^image\//.test(file.type)) return yn_toast('请选择图片文件');
        yn_state.imageFile = file;
        yn_el.imagePreview.src = URL.createObjectURL(file);
        yn_el.imagePreview.style.display = 'block';
        var box = yn_getEl('yn_ai_image_box');
        if (box) box.style.display = 'none';
        yn_el.imageBtn.disabled = false;
    }

    function yn_recognizeImage() {
        if (!yn_state.imageFile) return yn_toast('请先选择图片');
        yn_el.imageBtn.disabled = true;
        yn_el.imageBtn.textContent = '识别中…';
        yn_el.imageResult.innerHTML = '<div class="yn_ai_result_empty">视觉模型识别中，首次调用可能需要几秒…</div>';
        var fd = new FormData();
        fd.append('yn_image', yn_state.imageFile, yn_state.imageFile.name || 'ticket.png');
        fetch(yn_ai_API + '/yn_image/recognize', { method: 'POST', body: fd })
            .then(function (r) { return r.json(); }).then(function (res) {
                if (res.code !== 0) {
                    yn_el.imageResult.innerHTML = '<div class="yn_ai_result_empty">' + yn_escapeHtml(res.msg) + '</div>';
                    return;
                }
                var d = res.data.extract;
                yn_el.imageResult.innerHTML =
                    '<div class="yn_ai_card_title">识别结果 <span class="yn_ai_card_tip">' + yn_escapeHtml(res.data.model || '') + '</span></div>' +
                    '<div class="yn_ai_bill_row"><div class="yn_ai_bill_icon">🏪</div><div class="yn_ai_bill_info">' +
                    '<div class="yn_ai_bill_merchant">' + yn_escapeHtml(d.merchant) + '</div>' +
                    '<div class="yn_ai_bill_meta">' + yn_escapeHtml(d.date || '日期未识别') + ' · ' + yn_escapeHtml(d.category) + '</div></div>' +
                    '<div class="yn_ai_bill_amount expense">' + Number(d.amount || 0).toFixed(2) + '</div></div>' +
                    '<div class="yn_ai_card_tip" style="margin-top:6px;">' + yn_escapeHtml(d.description || '') + '</div>' +
                    '<div class="yn_ai_sources"><span class="yn_ai_source_tag">置信度 ' + Number(d.confidence || 0).toFixed(2) + '</span>' +
                    (d.need_review ? '<span class="yn_ai_source_tag" style="color:#b45309;background:#fff4e5;border-color:#ffe0b2;">建议人工复核</span>' : '') + '</div>' +
                    '<span class="yn_ai_collapse_btn" id="yn_ai_image_json_btn">查看 JSON ›</span>' +
                    '<div id="yn_ai_image_json" style="display:none;"><div class="yn_ai_json">' + yn_escapeHtml(JSON.stringify(d, null, 2)) + '</div></div>';
                yn_getEl('yn_ai_image_json_btn').onclick = function () { yn_toggleBlock('yn_ai_image_json', this, '查看 JSON'); };
            }).catch(function (e) {
                yn_el.imageResult.innerHTML = '<div class="yn_ai_result_empty">' + yn_escapeHtml(e.message) + '</div>';
            }).then(function () {
                yn_el.imageBtn.disabled = false;
                yn_el.imageBtn.textContent = '开始识别';
            });
    }

    /* ================= 语音识别 ================= */
    function yn_setAudio(blob, name) {
        yn_state.audioBlob = blob;
        yn_state.audioName = name || 'record.wav';
        yn_el.speechBtn.disabled = false;
    }

    function yn_startRecord() {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            return yn_toast('当前浏览器不支持录音，请选择音频文件');
        }
        navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream_) {
            yn_state.audioStream = stream_;
            var mime = '';
            if (window.MediaRecorder && MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
                mime = 'audio/webm;codecs=opus';
            }
            yn_state.recorder = mime ? new MediaRecorder(stream_, { mimeType: mime }) : new MediaRecorder(stream_);
            var chunks = [];
            yn_state.recorder.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
            yn_state.recorder.onstop = function () {
                var raw = new Blob(chunks, { type: yn_state.recorder.mimeType || 'audio/webm' });
                yn_state.recording = false;
                yn_el.recordBtn.classList.remove('recording');
                yn_el.recordBtn.textContent = '🎤';
                stream_.getTracks().forEach(function (t) { t.stop(); });
                clearInterval(yn_state.recordTimer);
                yn_el.recordTip.textContent = '录音完成（' + yn_state.recordSeconds + ' 秒），正在转换为 WAV…';
                yn_blobToWav(raw).then(function (wav) {
                    yn_setAudio(wav, 'record.wav');
                    yn_el.recordTip.textContent = '录音完成（' + yn_state.recordSeconds + ' 秒），可以点击“识别并解析意图”。';
                }).catch(function (e) {
                    // 转换失败时直接上传原始录音，由后端尝试识别
                    yn_setAudio(raw, 'record.webm');
                    yn_el.recordTip.textContent = '录音完成（原始格式），可以点击识别。';
                });
            };
            yn_state.recordSeconds = 0;
            yn_el.recordTip.textContent = '正在录音… 00:00';
            yn_state.recordTimer = setInterval(function () {
                yn_state.recordSeconds++;
                yn_el.recordTip.textContent = '正在录音… 00:' + String(yn_state.recordSeconds).padStart(2, '0') + '（再点一次结束）';
            }, 1000);
            yn_state.recorder.start();
            yn_state.recording = true;
            yn_el.recordBtn.classList.add('recording');
            yn_el.recordBtn.textContent = '⏹';
        }).catch(function () {
            yn_toast('麦克风权限被拒绝，可改用“选择音频文件”');
        });
    }

    function yn_stopRecord() {
        if (yn_state.recorder && yn_state.recording) yn_state.recorder.stop();
    }

    // 把录音转成 16kHz 单声道 WAV，保证 ASR 接口兼容
    function yn_blobToWav(blob) {
        var Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return Promise.reject(new Error('no AudioContext'));
        var ctx = new Ctx();
        return blob.arrayBuffer().then(function (ab) {
            return ctx.decodeAudioData(ab);
        }).then(function (audio) {
            var src = audio.getChannelData(0);
            var ratio = audio.sampleRate / 16000;
            var len = Math.floor(src.length / ratio);
            var out = new Float32Array(len);
            for (var i = 0; i < len; i++) {
                var start = Math.floor(i * ratio);
                var end = Math.min(Math.floor((i + 1) * ratio), src.length);
                var sum = 0;
                for (var j = start; j < end; j++) sum += src[j];
                out[i] = sum / Math.max(1, end - start);
            }
            var buffer = new ArrayBuffer(44 + out.length * 2);
            var view = new DataView(buffer);
            yn_writeStr(view, 0, 'RIFF');
            view.setUint32(4, 36 + out.length * 2, true);
            yn_writeStr(view, 8, 'WAVE');
            yn_writeStr(view, 12, 'fmt ');
            view.setUint32(16, 16, true);
            view.setUint16(20, 1, true);
            view.setUint16(22, 1, true);
            view.setUint32(24, 16000, true);
            view.setUint32(28, 32000, true);
            view.setUint16(32, 2, true);
            view.setUint16(34, 16, true);
            yn_writeStr(view, 36, 'data');
            view.setUint32(40, out.length * 2, true);
            var offset = 44;
            for (var k = 0; k < out.length; k++, offset += 2) {
                var s = Math.max(-1, Math.min(1, out[k]));
                view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
            }
            ctx.close();
            return new Blob([view], { type: 'audio/wav' });
        });
    }

    function yn_writeStr(view, offset, str) {
        for (var i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    }

    var yn_INTENT_NAMES = {
        transfer: '转账', pay_bill: '生活缴费', check_bill: '查账单',
        check_balance: '查余额', recharge: '充值', other: '其他'
    };

    function yn_recognizeSpeech() {
        if (!yn_state.audioBlob) return yn_toast('请先录音或选择音频');
        yn_el.speechBtn.disabled = true;
        yn_el.speechBtn.textContent = '识别中…';
        yn_el.speechResult.innerHTML = '<div class="yn_ai_result_empty">正在识别语音并解析意图…</div>';
        var fd = new FormData();
        fd.append('yn_audio', yn_state.audioBlob, yn_state.audioName || 'record.wav');
        fetch(yn_ai_API + '/yn_speech/recognize', { method: 'POST', body: fd })
            .then(function (r) { return r.json(); }).then(function (res) {
                if (res.code !== 0) {
                    yn_el.speechResult.innerHTML = '<div class="yn_ai_result_empty">' + yn_escapeHtml(res.msg) + '</div>';
                    return;
                }
                var d = res.data;
                var it = d.intent || {};
                yn_el.speechResult.innerHTML =
                    '<div class="yn_ai_card_title">识别结果 <span class="yn_ai_card_tip">' + yn_escapeHtml(d.asrProvider || '') + '</span></div>' +
                    '<div class="yn_ai_transcript">“' + yn_escapeHtml(d.text) + '”</div>' +
                    (d.intentOk ? (
                        '<div class="yn_ai_intent_row" style="margin-top:10px;">' +
                        '<span class="yn_ai_intent_badge">' + (yn_INTENT_NAMES[it.intent] || it.intent) + '</span>' +
                        (it.amount ? '<span class="yn_ai_intent_badge">' + Number(it.amount).toFixed(2) + ' 元</span>' : '') +
                        (it.need_confirm ? '<span class="yn_ai_confirm_badge">需用户确认</span>' : '') +
                        '</div>' +
                        '<div class="yn_ai_card_tip">对象：' + yn_escapeHtml(it.target || '无') + '　类型：' + yn_escapeHtml(it.bill_type || '无') + '</div>' +
                        '<div class="yn_ai_card_tip" style="margin-top:6px;color:#1f2733;">' + yn_escapeHtml(it.reply || '') + '</div>' +
                        '<span class="yn_ai_collapse_btn" id="yn_ai_speech_json_btn">查看意图 JSON ›</span>' +
                        '<div id="yn_ai_speech_json" style="display:none;"><div class="yn_ai_json">' + yn_escapeHtml(JSON.stringify(it, null, 2)) + '</div></div>'
                    ) : '<div class="yn_ai_card_tip" style="margin-top:8px;">意图解析未通过校验：' + yn_escapeHtml((d.errors || []).join('；')) + '</div>');
                var b = yn_getEl('yn_ai_speech_json_btn');
                if (b) b.onclick = function () { yn_toggleBlock('yn_ai_speech_json', this, '查看意图 JSON'); };
            }).catch(function (e) {
                yn_el.speechResult.innerHTML = '<div class="yn_ai_result_empty">' + yn_escapeHtml(e.message) + '</div>';
            }).then(function () {
                yn_el.speechBtn.disabled = false;
                yn_el.speechBtn.textContent = '识别并解析意图';
            });
    }

    /* ================= 事件绑定 ================= */
    function yn_bind() {
        yn_getEl('#yn_ai_back_btn').addEventListener('click', function () {
            if (history.length > 1) history.back();
            else location.href = 'index.html';
        });

        yn_getEl('#yn_ai_new_chat').addEventListener('click', yn_newChat);

        document.querySelectorAll('.yn_ai_provider_btn').forEach(function (btn) {
            btn.addEventListener('click', function () {
                document.querySelectorAll('.yn_ai_provider_btn').forEach(function (b) { b.classList.remove('active'); });
                btn.classList.add('active');
                yn_state.provider = btn.dataset.provider;
                yn_toast('已切换服务商：' + (yn_state.provider === 'qiniu' ? '七牛 Qwen' : '硅基流动 DeepSeek'));
            });
        });

        yn_el.send.addEventListener('click', function () {
            if (yn_state.sending) {
                if (yn_state.controller) yn_state.controller.abort();
                return;
            }
            yn_sendMessage(yn_el.input.value);
        });

        yn_el.input.addEventListener('input', function () {
            this.style.height = 'auto';
            this.style.height = Math.min(this.scrollHeight, 96) + 'px';
        });

        yn_el.input.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                yn_sendMessage(yn_el.input.value);
            }
        });

        yn_el.quick.addEventListener('click', function (e) {
            var chip = e.target.closest('.yn_ai_quick_chip');
            if (chip) yn_sendMessage(chip.dataset.q);
        });

        yn_getEl('#yn_ai_tool_btn').addEventListener('click', yn_openToolbox);
        yn_el.mask.addEventListener('click', yn_closeToolbox);

        document.querySelectorAll('.yn_ai_skill_item, .yn_ai_toolbox_item').forEach(function (item) {
            item.addEventListener('click', function () { yn_openPanel(item.dataset.skill); });
        });

        document.querySelectorAll('.yn_ai_panel_back').forEach(function (btn) {
            btn.addEventListener('click', function () { yn_closePanel(btn.dataset.panel); });
        });

        // 账单
        yn_el.billParse.addEventListener('click', yn_parseBill);
        document.querySelectorAll('#yn_ai_panel_bill .yn_ai_example').forEach(function (ex) {
            ex.addEventListener('click', function () { yn_el.billText.value = ex.dataset.text; });
        });

        // 帮助中心
        yn_el.kbAsk.addEventListener('click', function () { yn_askKb(yn_el.kbQuestion.value); });
        yn_el.kbQuestion.addEventListener('keydown', function (e) {
            if (e.key === 'Enter') yn_askKb(yn_el.kbQuestion.value);
        });
        document.querySelectorAll('#yn_ai_panel_kb .yn_ai_example').forEach(function (ex) {
            ex.addEventListener('click', function () {
                yn_el.kbQuestion.value = ex.dataset.q;
                yn_askKb(ex.dataset.q);
            });
        });

        // 知识库文件管理
        yn_el.kbBox.addEventListener('click', function () { yn_el.kbFiles.click(); });
        yn_el.kbFiles.addEventListener('change', yn_pickKbFiles);
        yn_el.kbUploadBtn.addEventListener('click', yn_uploadKbFiles);
        yn_loadKbFiles();

        // 票据
        yn_getEl('#yn_ai_image_box').addEventListener('click', function () { yn_el.imageFile.click(); });
        yn_el.imageFile.addEventListener('change', function () {
            if (this.files && this.files[0]) yn_showImagePreview(this.files[0]);
        });
        yn_el.imagePreview.addEventListener('click', function () { yn_el.imageFile.click(); });
        yn_el.imageBtn.addEventListener('click', yn_recognizeImage);

        // 语音
        yn_el.recordBtn.addEventListener('click', function () {
            if (yn_state.recording) yn_stopRecord();
            else yn_startRecord();
        });
        yn_getEl('#yn_ai_audio_pick').addEventListener('click', function () { yn_el.audioFile.click(); });
        yn_el.audioFile.addEventListener('change', function () {
            if (this.files && this.files[0]) {
                var f = this.files[0];
                yn_setAudio(f, f.name || 'audio.mp3');
                yn_el.recordTip.textContent = '已选择音频：' + f.name;
            }
        });
        yn_el.speechBtn.addEventListener('click', yn_recognizeSpeech);
    }

    /* ================= 初始化 ================= */
    yn_initEls();
    yn_updateClock();
    setInterval(yn_updateClock, 1000);
    yn_bind();
    yn_bootSession();
})();
