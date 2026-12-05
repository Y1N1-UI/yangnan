/*
 * 24001010531 杨楠 - 支付宝 AI 管家（移动端）
 * 说明：前端只调用本地后端 /api，不接触任何 API Key。
 *       对话使用 SSE 流式输出；账单/帮助中心/票据/语音为工具栏能力。
 */
(function () {
    'use strict';

    /* ================= 基础配置 ================= */
    var AI_API = (location.protocol === 'file:') ? 'http://localhost:8531/api' : '/api';
    var AI_STORAGE_KEY = 'yn531_ai_session_id';
    var state = {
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

    var el = {};

    function $(id) { return document.getElementById(String(id).replace(/^#/, '')); }

    function initEls() {
        el.chat = $('ai_chat');
        el.welcome = $('ai_welcome');
        el.input = $('ai_input');
        el.send = $('ai_send_btn');
        el.quick = $('ai_quick');
        el.toolbox = $('ai_toolbox');
        el.mask = $('ai_mask');
        el.toast = $('ai_toast');
        el.billText = $('ai_bill_text');
        el.billParse = $('ai_bill_parse');
        el.billResult = $('ai_bill_result');
        el.kbQuestion = $('ai_kb_question');
        el.kbAsk = $('ai_kb_ask');
        el.kbResult = $('ai_kb_result');
        el.kbTip = $('ai_kb_tip');
        el.kbBox = $('ai_kb_box');
        el.kbBoxText = $('ai_kb_box_text');
        el.kbFiles = $('ai_kb_files');
        el.kbUploadBtn = $('ai_kb_upload_btn');
        el.kbFileList = $('ai_kb_filelist');
        el.imageFile = $('ai_image_file');
        el.imagePreview = $('ai_image_preview');
        el.imageBtn = $('ai_image_btn');
        el.imageResult = $('ai_image_result');
        el.audioFile = $('ai_audio_file');
        el.speechBtn = $('ai_speech_btn');
        el.speechResult = $('ai_speech_result');
        el.recordBtn = $('ai_record_btn');
        el.recordTip = $('ai_record_tip');
    }

    /* ================= 工具函数 ================= */
    function toast(text) {
        el.toast.textContent = text;
        el.toast.classList.add('show');
        clearTimeout(el.toast._timer);
        el.toast._timer = setTimeout(function () { el.toast.classList.remove('show'); }, 1800);
    }

    function escapeHtml(s) {
        return String(s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function formatText(text) {
        var s = escapeHtml(text || '');
        s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
        s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
        s = s.replace(/\n/g, '<br>');
        return s;
    }

    function scrollBottom() {
        setTimeout(function () { el.chat.scrollTop = el.chat.scrollHeight; }, 30);
    }

    function updateClock() {
        var now = new Date();
        var hm = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
        var t = $('ai_time');
        if (t) t.textContent = hm;
        var list = document.querySelectorAll('.ai_panel_time');
        for (var i = 0; i < list.length; i++) list[i].textContent = hm;
    }

    /* ================= 对话渲染 ================= */
    function hideWelcome() {
        if (el.welcome) el.welcome.style.display = 'none';
    }

    function showWelcome() {
        if (el.welcome) el.welcome.style.display = '';
    }

    function addMessage(role, text) {
        hideWelcome();
        var wrap = document.createElement('div');
        wrap.className = 'ai_msg ' + role;

        var avatar = document.createElement('div');
        avatar.className = 'ai_avatar';
        var img = document.createElement('img');
        img.src = role === 'user' ? 'image/头像.png' : 'image/ai.png';
        img.alt = role === 'user' ? '我' : 'AI';
        avatar.appendChild(img);

        var bubble = document.createElement('div');
        bubble.className = 'ai_bubble';
        if (text) bubble.innerHTML = formatText(text);

        wrap.appendChild(avatar);
        wrap.appendChild(bubble);
        el.chat.appendChild(wrap);
        scrollBottom();
        return bubble;
    }

    function addNotice(text) {
        var div = document.createElement('div');
        div.className = 'ai_notice';
        div.textContent = text;
        el.chat.appendChild(div);
        scrollBottom();
    }

    function addTyping() {
        hideWelcome();
        var wrap = document.createElement('div');
        wrap.className = 'ai_msg assistant';
        wrap.id = 'ai_typing_msg';

        var avatar = document.createElement('div');
        avatar.className = 'ai_avatar';
        var img = document.createElement('img');
        img.src = 'image/ai.png';
        img.alt = 'AI';
        avatar.appendChild(img);

        var bubble = document.createElement('div');
        bubble.className = 'ai_bubble';
        bubble.innerHTML = '<div class="ai_typing"><span></span><span></span><span></span></div>';

        wrap.appendChild(avatar);
        wrap.appendChild(bubble);
        el.chat.appendChild(wrap);
        scrollBottom();
        return bubble;
    }

    function removeTyping() {
        var t = document.getElementById('ai_typing_msg');
        if (t) t.remove();
    }

    /* ================= 会话管理 ================= */
    function setSending(flag) {
        state.sending = flag;
        el.send.textContent = flag ? '停止' : '发送';
        el.send.classList.toggle('stop', flag);
    }

    function createSession() {
        return fetch(AI_API + '/yn_chat/sessions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title: 'AI管家对话', provider: state.provider })
        }).then(function (r) { return r.json(); }).then(function (res) {
            if (res.code !== 0) throw new Error(res.msg);
            state.sessionId = res.data.yn_id;
            localStorage.setItem(AI_STORAGE_KEY, state.sessionId);
            return state.sessionId;
        });
    }

    function loadHistory(sessionId) {
        return fetch(AI_API + '/yn_chat/sessions/' + sessionId + '/messages')
            .then(function (r) { return r.json(); })
            .then(function (res) {
                if (res.code !== 0) throw new Error(res.msg);
                var rows = res.data || [];
                // 兼容后端字段
                rows.forEach(function (m) {
                    if (m.yn_role === 'user' || m.yn_role === 'assistant') {
                        addMessage(m.yn_role, m.yn_content);
                    }
                });
                if (rows.length) {
                    addNotice('已恢复上次对话（会话 ' + sessionId + '），历史消息由后端持久化');
                }
            });
    }

    function bootSession() {
        var saved = localStorage.getItem(AI_STORAGE_KEY);
        if (!saved) {
            createSession().catch(function (e) {
                toast('后端未启动：' + e.message);
            });
            return;
        }
        state.sessionId = Number(saved);
        loadHistory(state.sessionId).catch(function () {
            // 会话已被删除或数据库未初始化，重新开一个
            state.sessionId = null;
            localStorage.removeItem(AI_STORAGE_KEY);
            createSession().catch(function (e) { toast('后端未启动：' + e.message); });
        });
    }

    function newChat() {
        if (state.sending && state.controller) state.controller.abort();
        state.sessionId = null;
        localStorage.removeItem(AI_STORAGE_KEY);
        var msgs = el.chat.querySelectorAll('.ai_msg, .ai_notice');
        for (var i = 0; i < msgs.length; i++) msgs[i].remove();
        showWelcome();
        createSession().then(function () { toast('已开启新对话'); }).catch(function (e) { toast(e.message); });
    }

    /* ================= 发送消息（SSE） ================= */
    function handleEvent(obj, bubbleRef) {
        if (obj.type === 'meta') {
            if (obj.sessionId) {
                state.sessionId = obj.sessionId;
                localStorage.setItem(AI_STORAGE_KEY, obj.sessionId);
            }
        } else if (obj.type === 'compress') {
            addNotice('历史对话较长，已自动压缩为摘要（' + (obj.summary ? obj.summary.length : 0) + ' 字）');
        } else if (obj.type === 'delta') {
            state.stream.text += (obj.content || '');
            bubbleRef.innerHTML = formatText(state.stream.text);
            scrollBottom();
        } else if (obj.type === 'done') {
            if (obj.reply) {
                state.stream.text = obj.reply;
                bubbleRef.innerHTML = formatText(obj.reply);
            }
            setSending(false);
            state.controller = null;
            scrollBottom();
        } else if (obj.type === 'error') {
            bubbleRef.innerHTML = formatText('出错了：' + (obj.msg || '未知错误'));
            setSending(false);
        }
    }

    function sendMessage(text) {
        var msg = String(text || '').trim();
        if (!msg) return;
        if (state.sending) return;

        if (!state.sessionId) {
            createSession().then(function () { sendMessage(msg); }).catch(function (e) {
                toast('无法创建会话：' + e.message);
            });
            return;
        }

        addMessage('user', msg);
        el.input.value = '';
        el.input.style.height = 'auto';
        setSending(true);

        var bubble = addTyping();
        state.stream = { text: '' };

        var controller = new AbortController();
        state.controller = controller;

        fetch(AI_API + '/yn_chat/stream', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sessionId: state.sessionId, message: msg, provider: state.provider }),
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
                        setSending(false);
                        if (!state.stream.text) {
                            bubble.innerHTML = formatText('（没有收到回复，请稍后重试）');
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
                        handleEvent(obj, bubble);
                    }
                    return pump();
                });
            }
            return pump();
        }).catch(function (err) {
            if (err.name === 'AbortError') {
                if (!state.stream.text) {
                    bubble.innerHTML = formatText('已停止生成。');
                } else {
                    bubble.innerHTML = formatText(state.stream.text + '\n\n（已停止生成）');
                }
            } else {
                bubble.innerHTML = formatText('请求失败：' + err.message + '\n请确认后端已启动（http://localhost:8531）。');
            }
            setSending(false);
            state.controller = null;
        });
    }

    /* ================= 工具面板 ================= */
    function openToolbox() {
        el.toolbox.classList.add('show');
        el.mask.classList.add('show');
    }

    function closeToolbox() {
        el.toolbox.classList.remove('show');
        el.mask.classList.remove('show');
    }

    function openPanel(name) {
        closeToolbox();
        var p = $('ai_panel_' + name);
        if (p) p.classList.add('show');
    }

    function closePanel(name) {
        var p = $('ai_panel_' + name);
        if (p) p.classList.remove('show');
    }

    /* ================= 智能账单 ================= */
    function renderBillResult(res) {
        if (res.code !== 0) {
            el.billResult.innerHTML = '<div class="ai_result_empty">' + escapeHtml(res.msg || '分析失败') + '</div>';
            if (res.data && res.data.errors) {
                el.billResult.innerHTML += '<div class="ai_json">' + escapeHtml(JSON.stringify(res.data, null, 2)) + '</div>';
            }
            return;
        }
        var d = res.data;
        var rows = (d.records || []).map(function (r) {
            var isIncome = r.direction === '收入';
            return '<div class="ai_bill_row">' +
                '<div class="ai_bill_icon">' + (isIncome ? '💰' : '🧾') + '</div>' +
                '<div class="ai_bill_info"><div class="ai_bill_merchant">' + escapeHtml(r.merchant) + '</div>' +
                '<div class="ai_bill_meta">' + escapeHtml(r.date) + ' · ' + escapeHtml(r.category) + '</div></div>' +
                '<div class="ai_bill_amount ' + (isIncome ? 'income' : 'expense') + '">' +
                (isIncome ? '+' : '-') + Number(r.amount).toFixed(2) + '</div></div>';
        }).join('');

        el.billResult.innerHTML =
            '<div class="ai_card_title">分析结果 <span class="ai_card_tip">第 ' + d.attempts + ' 次通过校验</span></div>' +
            '<div class="ai_total_row">' +
            '<div class="ai_total_item"><div class="num income">' + Number(d.total_income).toFixed(2) + '</div><div class="label">收入(元)</div></div>' +
            '<div class="ai_total_item"><div class="num expense">' + Number(d.total_expense).toFixed(2) + '</div><div class="label">支出(元)</div></div>' +
            '<div class="ai_total_item"><div class="num">' + (d.records || []).length + '</div><div class="label">笔数</div></div>' +
            '</div>' + rows +
            (d.summary ? '<div class="ai_card_tip" style="margin-top:8px;">' + escapeHtml(d.summary) + '</div>' : '') +
            '<span class="ai_collapse_btn" id="ai_bill_json_btn">查看完整 JSON ›</span>' +
            '<div id="ai_bill_json" style="display:none;">' +
            '<div class="ai_json">' + escapeHtml(JSON.stringify(d, null, 2)) + '</div></div>' +
            '<span class="ai_collapse_btn" id="ai_bill_prompt_btn">查看系统提示词 ›</span>' +
            '<div id="ai_bill_prompt" style="display:none;"><div class="ai_json">' + escapeHtml(d.prompt || '') + '</div></div>';

        $('ai_bill_json_btn').onclick = function () { toggleBlock('ai_bill_json', this, '查看完整 JSON'); };
        $('ai_bill_prompt_btn').onclick = function () { toggleBlock('ai_bill_prompt', this, '查看系统提示词'); };
        scrollBottom();
    }

    function toggleBlock(id, btn, label) {
        var b = $(id);
        var show = b.style.display === 'none';
        b.style.display = show ? 'block' : 'none';
        btn.textContent = (show ? '收起' : label) + (show ? ' ‹' : ' ›');
    }

    function parseBill() {
        var text = (el.billText.value || '').trim();
        if (!text) return toast('先输入一句账单描述');
        el.billParse.disabled = true;
        el.billParse.textContent = '分析中…';
        el.billResult.innerHTML = '<div class="ai_result_empty">模型正在解析并校验 JSON…</div>';
        fetch(AI_API + '/yn_bill/parse', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: text, provider: state.provider })
        }).then(function (r) { return r.json(); }).then(function (res) {
            renderBillResult(res);
        }).catch(function (e) {
            el.billResult.innerHTML = '<div class="ai_result_empty">' + escapeHtml(e.message) + '</div>';
        }).then(function () {
            el.billParse.disabled = false;
            el.billParse.textContent = '开始分析';
        });
    }

    /* ================= 帮助中心 RAG ================= */
    function fmtSize(bytes) {
        if (!bytes && bytes !== 0) return '';
        if (bytes < 1024) return bytes + 'B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + 'KB';
        return (bytes / 1024 / 1024).toFixed(1) + 'MB';
    }

    var KB_ICONS = { pdf: '📕', doc: '📘', docx: '📘', ppt: '📙', pptx: '📙', md: '📗', txt: '📃' };

    function renderKbFiles(rows) {
        rows = rows || [];
        var okCount = 0, chunkTotal = 0;
        var html = rows.map(function (f) {
            var failed = String(f.yn_status || '').indexOf('失败') === 0;
            if (!failed) { okCount++; chunkTotal += Number(f.yn_chunk_count || 0); }
            return '<div class="ai_kb_file_row">' +
                '<div class="ai_kb_file_icon">' + (KB_ICONS[f.yn_filetype] || '📄') + '</div>' +
                '<div class="ai_kb_file_info">' +
                '<div class="ai_kb_file_name">' + escapeHtml(f.yn_filename) + '</div>' +
                '<div class="ai_kb_file_meta">' + escapeHtml(f.yn_filetype || '') + ' · ' + fmtSize(Number(f.yn_filesize)) +
                (failed ? '' : ' · ' + Number(f.yn_chunk_count || 0) + ' 个分块') + '</div></div>' +
                '<span class="ai_kb_file_status' + (failed ? ' failed' : '') + '">' + escapeHtml(f.yn_status || '') + '</span>' +
                '<button class="ai_kb_file_del" data-id="' + f.yn_id + '">删除</button>' +
                '</div>';
        }).join('');
        el.kbFileList.innerHTML = html || '<div class="ai_result_empty">知识库还没有文件，先上传一个吧</div>';
        el.kbTip.textContent = '知识库共 ' + okCount + ' 个有效文件，合计 ' + chunkTotal + ' 个分块。';
        el.kbFileList.querySelectorAll('.ai_kb_file_del').forEach(function (btn) {
            btn.addEventListener('click', function () { deleteKbFile(btn.dataset.id); });
        });
    }

    function loadKbFiles() {
        fetch(AI_API + '/yn_kb/files').then(function (r) { return r.json(); }).then(function (res) {
            if (res.code !== 0) throw new Error(res.msg);
            renderKbFiles(res.data || []);
        }).catch(function (e) {
            el.kbFileList.innerHTML = '<div class="ai_result_empty">文件列表加载失败：' + escapeHtml(e.message) + '</div>';
        });
    }

    function pickKbFiles() {
        if (el.kbFiles.files && el.kbFiles.files.length) {
            state.kbPicked = Array.prototype.slice.call(el.kbFiles.files);
            var names = state.kbPicked.map(function (f) { return f.name; }).join('、');
            el.kbBoxText.textContent = '已选择 ' + state.kbPicked.length + ' 个文件：' + names;
            el.kbUploadBtn.disabled = false;
        } else {
            state.kbPicked = [];
            el.kbUploadBtn.disabled = true;
        }
    }

    function uploadKbFiles() {
        if (!state.kbPicked.length) return toast('请先选择文档');
        el.kbUploadBtn.disabled = true;
        el.kbUploadBtn.textContent = '解析入库中…';
        el.kbFileList.innerHTML = '<div class="ai_result_empty">正在上传并解析，大文件需要几秒…</div>';
        var fd = new FormData();
        state.kbPicked.forEach(function (f) { fd.append('yn_files', f, f.name); });
        fetch(AI_API + '/yn_kb/upload', { method: 'POST', body: fd })
            .then(function (r) { return r.json(); })
            .then(function (res) {
                if (res.code !== 0) return toast(res.msg || '上传失败');
                var ok = 0, fail = 0;
                (res.data || []).forEach(function (r) { if (r.ok) ok++; else fail++; });
                toast('上传完成：成功 ' + ok + ' 个' + (fail ? '，失败 ' + fail + ' 个' : ''));
                console.log('【知识库上传】服务器返回：', res.data);
            })
            .catch(function (e) { toast('上传失败：' + e.message); })
            .then(function () {
                el.kbUploadBtn.textContent = '上传并解析入库';
                el.kbBoxText.innerHTML = '点击选择本地文档<br>支持 txt / md / pdf / doc / docx / ppt / pptx（单个 ≤20MB，最多 5 个）';
                el.kbFiles.value = '';
                state.kbPicked = [];
                loadKbFiles();
            });
    }

    function deleteKbFile(id) {
        if (!id) return;
        if (!window.confirm('确定从知识库删除该文件及其全部分块吗？')) return;
        fetch(AI_API + '/yn_kb/files/' + id, { method: 'DELETE' })
            .then(function (r) { return r.json(); })
            .then(function (res) {
                toast(res.msg || (res.code === 0 ? '删除成功' : '删除失败'));
                loadKbFiles();
            })
            .catch(function (e) { toast('删除失败：' + e.message); });
    }

    function renderKbResult(res) {
        if (res.code !== 0) {
            el.kbResult.innerHTML = '<div class="ai_result_empty">' + escapeHtml(res.msg || '提问失败') + '</div>';
            return;
        }
        var d = res.data;
        var sources = (d.sources || []).map(function (s, i) {
            return '<span class="ai_source_tag">资料' + (i + 1) + ' · ' + escapeHtml(s.file) + ' 第' + s.seq + '段</span>';
        }).join('');
        el.kbResult.innerHTML =
            '<div class="ai_card_title">知识库回答 <span class="ai_card_tip">' + escapeHtml(d.model || '') + '</span></div>' +
            '<div class="ai_kb_answer">' + formatText(d.answer) + '</div>' +
            (sources ? '<div class="ai_sources">' + sources + '</div>' : '<div class="ai_card_tip" style="margin-top:6px;">未检索到资料</div>');
    }

    function askKb(question) {
        var q = String(question || '').trim();
        if (!q) return toast('先输入一个问题');
        el.kbAsk.disabled = true;
        el.kbAsk.textContent = '查询中';
        el.kbResult.innerHTML = '<div class="ai_result_empty">正在检索知识库并生成回答…</div>';
        fetch(AI_API + '/yn_kb/ask', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ question: q, provider: state.provider })
        }).then(function (r) { return r.json(); }).then(function (res) {
            renderKbResult(res);
        }).catch(function (e) {
            el.kbResult.innerHTML = '<div class="ai_result_empty">' + escapeHtml(e.message) + '</div>';
        }).then(function () {
            el.kbAsk.disabled = false;
            el.kbAsk.textContent = '提问';
        });
    }

    /* ================= 票据识别 ================= */
    function showImagePreview(file) {
        if (!file) return;
        if (!/^image\//.test(file.type)) return toast('请选择图片文件');
        state.imageFile = file;
        el.imagePreview.src = URL.createObjectURL(file);
        el.imagePreview.style.display = 'block';
        var box = $('ai_image_box');
        if (box) box.style.display = 'none';
        el.imageBtn.disabled = false;
    }

    function recognizeImage() {
        if (!state.imageFile) return toast('请先选择图片');
        el.imageBtn.disabled = true;
        el.imageBtn.textContent = '识别中…';
        el.imageResult.innerHTML = '<div class="ai_result_empty">视觉模型识别中，首次调用可能需要几秒…</div>';
        var fd = new FormData();
        fd.append('yn_image', state.imageFile, state.imageFile.name || 'ticket.png');
        fetch(AI_API + '/yn_image/recognize', { method: 'POST', body: fd })
            .then(function (r) { return r.json(); }).then(function (res) {
                if (res.code !== 0) {
                    el.imageResult.innerHTML = '<div class="ai_result_empty">' + escapeHtml(res.msg) + '</div>';
                    return;
                }
                var d = res.data.extract;
                el.imageResult.innerHTML =
                    '<div class="ai_card_title">识别结果 <span class="ai_card_tip">' + escapeHtml(res.data.model || '') + '</span></div>' +
                    '<div class="ai_bill_row"><div class="ai_bill_icon">🏪</div><div class="ai_bill_info">' +
                    '<div class="ai_bill_merchant">' + escapeHtml(d.merchant) + '</div>' +
                    '<div class="ai_bill_meta">' + escapeHtml(d.date || '日期未识别') + ' · ' + escapeHtml(d.category) + '</div></div>' +
                    '<div class="ai_bill_amount expense">' + Number(d.amount || 0).toFixed(2) + '</div></div>' +
                    '<div class="ai_card_tip" style="margin-top:6px;">' + escapeHtml(d.description || '') + '</div>' +
                    '<div class="ai_sources"><span class="ai_source_tag">置信度 ' + Number(d.confidence || 0).toFixed(2) + '</span>' +
                    (d.need_review ? '<span class="ai_source_tag" style="color:#b45309;background:#fff4e5;border-color:#ffe0b2;">建议人工复核</span>' : '') + '</div>' +
                    '<span class="ai_collapse_btn" id="ai_image_json_btn">查看 JSON ›</span>' +
                    '<div id="ai_image_json" style="display:none;"><div class="ai_json">' + escapeHtml(JSON.stringify(d, null, 2)) + '</div></div>';
                $('ai_image_json_btn').onclick = function () { toggleBlock('ai_image_json', this, '查看 JSON'); };
            }).catch(function (e) {
                el.imageResult.innerHTML = '<div class="ai_result_empty">' + escapeHtml(e.message) + '</div>';
            }).then(function () {
                el.imageBtn.disabled = false;
                el.imageBtn.textContent = '开始识别';
            });
    }

    /* ================= 语音识别 ================= */
    function setAudio(blob, name) {
        state.audioBlob = blob;
        state.audioName = name || 'record.wav';
        el.speechBtn.disabled = false;
    }

    function startRecord() {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            return toast('当前浏览器不支持录音，请选择音频文件');
        }
        navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream_) {
            state.audioStream = stream_;
            var mime = '';
            if (window.MediaRecorder && MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
                mime = 'audio/webm;codecs=opus';
            }
            state.recorder = mime ? new MediaRecorder(stream_, { mimeType: mime }) : new MediaRecorder(stream_);
            var chunks = [];
            state.recorder.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
            state.recorder.onstop = function () {
                var raw = new Blob(chunks, { type: state.recorder.mimeType || 'audio/webm' });
                state.recording = false;
                el.recordBtn.classList.remove('recording');
                el.recordBtn.textContent = '🎤';
                stream_.getTracks().forEach(function (t) { t.stop(); });
                clearInterval(state.recordTimer);
                el.recordTip.textContent = '录音完成（' + state.recordSeconds + ' 秒），正在转换为 WAV…';
                blobToWav(raw).then(function (wav) {
                    setAudio(wav, 'record.wav');
                    el.recordTip.textContent = '录音完成（' + state.recordSeconds + ' 秒），可以点击“识别并解析意图”。';
                }).catch(function (e) {
                    // 转换失败时直接上传原始录音，由后端尝试识别
                    setAudio(raw, 'record.webm');
                    el.recordTip.textContent = '录音完成（原始格式），可以点击识别。';
                });
            };
            state.recordSeconds = 0;
            el.recordTip.textContent = '正在录音… 00:00';
            state.recordTimer = setInterval(function () {
                state.recordSeconds++;
                el.recordTip.textContent = '正在录音… 00:' + String(state.recordSeconds).padStart(2, '0') + '（再点一次结束）';
            }, 1000);
            state.recorder.start();
            state.recording = true;
            el.recordBtn.classList.add('recording');
            el.recordBtn.textContent = '⏹';
        }).catch(function () {
            toast('麦克风权限被拒绝，可改用“选择音频文件”');
        });
    }

    function stopRecord() {
        if (state.recorder && state.recording) state.recorder.stop();
    }

    // 把录音转成 16kHz 单声道 WAV，保证 ASR 接口兼容
    function blobToWav(blob) {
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
            writeStr(view, 0, 'RIFF');
            view.setUint32(4, 36 + out.length * 2, true);
            writeStr(view, 8, 'WAVE');
            writeStr(view, 12, 'fmt ');
            view.setUint32(16, 16, true);
            view.setUint16(20, 1, true);
            view.setUint16(22, 1, true);
            view.setUint32(24, 16000, true);
            view.setUint32(28, 32000, true);
            view.setUint16(32, 2, true);
            view.setUint16(34, 16, true);
            writeStr(view, 36, 'data');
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

    function writeStr(view, offset, str) {
        for (var i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    }

    var INTENT_NAMES = {
        transfer: '转账', pay_bill: '生活缴费', check_bill: '查账单',
        check_balance: '查余额', recharge: '充值', other: '其他'
    };

    function recognizeSpeech() {
        if (!state.audioBlob) return toast('请先录音或选择音频');
        el.speechBtn.disabled = true;
        el.speechBtn.textContent = '识别中…';
        el.speechResult.innerHTML = '<div class="ai_result_empty">正在识别语音并解析意图…</div>';
        var fd = new FormData();
        fd.append('yn_audio', state.audioBlob, state.audioName || 'record.wav');
        fetch(AI_API + '/yn_speech/recognize', { method: 'POST', body: fd })
            .then(function (r) { return r.json(); }).then(function (res) {
                if (res.code !== 0) {
                    el.speechResult.innerHTML = '<div class="ai_result_empty">' + escapeHtml(res.msg) + '</div>';
                    return;
                }
                var d = res.data;
                var it = d.intent || {};
                el.speechResult.innerHTML =
                    '<div class="ai_card_title">识别结果 <span class="ai_card_tip">' + escapeHtml(d.asrProvider || '') + '</span></div>' +
                    '<div class="ai_transcript">“' + escapeHtml(d.text) + '”</div>' +
                    (d.intentOk ? (
                        '<div class="ai_intent_row" style="margin-top:10px;">' +
                        '<span class="ai_intent_badge">' + (INTENT_NAMES[it.intent] || it.intent) + '</span>' +
                        (it.amount ? '<span class="ai_intent_badge">' + Number(it.amount).toFixed(2) + ' 元</span>' : '') +
                        (it.need_confirm ? '<span class="ai_confirm_badge">需用户确认</span>' : '') +
                        '</div>' +
                        '<div class="ai_card_tip">对象：' + escapeHtml(it.target || '无') + '　类型：' + escapeHtml(it.bill_type || '无') + '</div>' +
                        '<div class="ai_card_tip" style="margin-top:6px;color:#1f2733;">' + escapeHtml(it.reply || '') + '</div>' +
                        '<span class="ai_collapse_btn" id="ai_speech_json_btn">查看意图 JSON ›</span>' +
                        '<div id="ai_speech_json" style="display:none;"><div class="ai_json">' + escapeHtml(JSON.stringify(it, null, 2)) + '</div></div>'
                    ) : '<div class="ai_card_tip" style="margin-top:8px;">意图解析未通过校验：' + escapeHtml((d.errors || []).join('；')) + '</div>');
                var b = $('ai_speech_json_btn');
                if (b) b.onclick = function () { toggleBlock('ai_speech_json', this, '查看意图 JSON'); };
            }).catch(function (e) {
                el.speechResult.innerHTML = '<div class="ai_result_empty">' + escapeHtml(e.message) + '</div>';
            }).then(function () {
                el.speechBtn.disabled = false;
                el.speechBtn.textContent = '识别并解析意图';
            });
    }

    /* ================= 事件绑定 ================= */
    function bind() {
        $('#ai_back_btn').addEventListener('click', function () {
            if (history.length > 1) history.back();
            else location.href = 'index.html';
        });

        $('#ai_new_chat').addEventListener('click', newChat);

        document.querySelectorAll('.ai_provider_btn').forEach(function (btn) {
            btn.addEventListener('click', function () {
                document.querySelectorAll('.ai_provider_btn').forEach(function (b) { b.classList.remove('active'); });
                btn.classList.add('active');
                state.provider = btn.dataset.provider;
                toast('已切换服务商：' + (state.provider === 'qiniu' ? '七牛 Qwen' : '硅基流动 DeepSeek'));
            });
        });

        el.send.addEventListener('click', function () {
            if (state.sending) {
                if (state.controller) state.controller.abort();
                return;
            }
            sendMessage(el.input.value);
        });

        el.input.addEventListener('input', function () {
            this.style.height = 'auto';
            this.style.height = Math.min(this.scrollHeight, 96) + 'px';
        });

        el.input.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage(el.input.value);
            }
        });

        el.quick.addEventListener('click', function (e) {
            var chip = e.target.closest('.ai_quick_chip');
            if (chip) sendMessage(chip.dataset.q);
        });

        $('#ai_tool_btn').addEventListener('click', openToolbox);
        el.mask.addEventListener('click', closeToolbox);

        document.querySelectorAll('.ai_skill_item, .ai_toolbox_item').forEach(function (item) {
            item.addEventListener('click', function () { openPanel(item.dataset.skill); });
        });

        document.querySelectorAll('.ai_panel_back').forEach(function (btn) {
            btn.addEventListener('click', function () { closePanel(btn.dataset.panel); });
        });

        // 账单
        el.billParse.addEventListener('click', parseBill);
        document.querySelectorAll('#ai_panel_bill .ai_example').forEach(function (ex) {
            ex.addEventListener('click', function () { el.billText.value = ex.dataset.text; });
        });

        // 帮助中心
        el.kbAsk.addEventListener('click', function () { askKb(el.kbQuestion.value); });
        el.kbQuestion.addEventListener('keydown', function (e) {
            if (e.key === 'Enter') askKb(el.kbQuestion.value);
        });
        document.querySelectorAll('#ai_panel_kb .ai_example').forEach(function (ex) {
            ex.addEventListener('click', function () {
                el.kbQuestion.value = ex.dataset.q;
                askKb(ex.dataset.q);
            });
        });

        // 知识库文件管理
        el.kbBox.addEventListener('click', function () { el.kbFiles.click(); });
        el.kbFiles.addEventListener('change', pickKbFiles);
        el.kbUploadBtn.addEventListener('click', uploadKbFiles);
        loadKbFiles();

        // 票据
        $('#ai_image_box').addEventListener('click', function () { el.imageFile.click(); });
        el.imageFile.addEventListener('change', function () {
            if (this.files && this.files[0]) showImagePreview(this.files[0]);
        });
        el.imagePreview.addEventListener('click', function () { el.imageFile.click(); });
        el.imageBtn.addEventListener('click', recognizeImage);

        // 语音
        el.recordBtn.addEventListener('click', function () {
            if (state.recording) stopRecord();
            else startRecord();
        });
        $('#ai_audio_pick').addEventListener('click', function () { el.audioFile.click(); });
        el.audioFile.addEventListener('change', function () {
            if (this.files && this.files[0]) {
                var f = this.files[0];
                setAudio(f, f.name || 'audio.mp3');
                el.recordTip.textContent = '已选择音频：' + f.name;
            }
        });
        el.speechBtn.addEventListener('click', recognizeSpeech);
    }

    /* ================= 初始化 ================= */
    initEls();
    updateClock();
    setInterval(updateClock, 1000);
    bind();
    bootSession();
})();
