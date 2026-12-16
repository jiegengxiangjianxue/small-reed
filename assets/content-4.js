
(() => {
    'use strict';
    const SVG = 'http://www.w3.org/2000/svg';
    const kinds = new Set(['sequence', 'sentence', 'timeline', 'evidence', 'concept']);
    const comparison = /比较|对比|对照/;
    const own = (section, selector) => [...section.children].find(child => child.matches(selector));
    const node = (tag, className, text) => {
        const element = document.createElement(tag);
        if (className) element.className = className;
        if (text !== undefined) element.textContent = text;
        return element;
    };
    function svgNode(tag, attributes) {
        const element = document.createElementNS(SVG, tag);
        for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
        return element;
    }
    function object(value, keys, path) {
        if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error(path + ' 应为对象。');
        for (const key of Object.keys(value)) {
            if (!keys.includes(key)) throw Error(path + ' 含不支持的字段：' + key + '。');
        }
    }
    function text(value, path, empty = false) {
        if (typeof value !== 'string' || (!empty && !value.trim())) throw Error(path + ' 应为' + (empty ? '' : '非空') + '文本。');
        if (/[\^/*]|\bsqrt\b/i.test(value)) throw Error(path + ' 含未排版公式；请用真正的上标、分数字符或改写为文字，勿用 ^、/、*、sqrt。');
    }
    function array(value, path, nonempty = false) {
        if (!Array.isArray(value) || (nonempty && !value.length)) throw Error(path + ' 应为' + (nonempty ? '非空' : '') + '数组。');
    }
    function number(value, path) {
        if (typeof value !== 'number' || !Number.isFinite(value)) throw Error(path + ' 应为有限数值。');
    }
    function relations(value, count, path) {
        array(value, path);
        value.forEach((edge, index) => {
            const at = path + '[' + index + ']';
            object(edge, ['from', 'to', 'label'], at);
            for (const key of ['from', 'to']) {
                if (!Number.isInteger(edge[key]) || edge[key] < 0 || edge[key] >= count) throw Error(at + '.' + key + ' 超出节点编号范围。');
            }
            text(edge.label, at + '.label');
        });
    }
    function validate(spec, kind) {
        object(spec, ['title', 'intro', 'kind', 'states', 'chapter_id', 'after', 'guide', 'why', 'fallback'], 'spec');
        text(spec.title, 'title');
        text(spec.intro, 'intro');
        if (spec.kind !== kind) throw Error('kind 与本图 data-kind 不一致。');
        array(spec.states, 'states', true);
        for (const key of ['chapter_id', 'after', 'why', 'fallback']) {
            if (spec[key] !== undefined && typeof spec[key] !== 'string') throw Error(key + ' 应为文本。');
        }
        if (spec.guide !== undefined) {
            array(spec.guide, 'guide');
            spec.guide.forEach((item, index) => { if (typeof item !== 'string') throw Error('guide[' + index + '] 应为文本。'); });
        }
        const fields = {
            sequence: ['nodes', 'edges'], concept: ['nodes', 'edges'],
            sentence: ['tokens', 'links'], timeline: ['axis', 'tracks'],
            evidence: ['paragraphs', 'claim', 'verdict']
        };
        spec.states.forEach((state, index) => {
            const at = 'states[' + index + ']';
            object(state, ['label', 'description', ...fields[kind]], at);
            text(state.label, at + '.label');
            text(state.description, at + '.description');
            if (kind === 'sequence' || kind === 'concept') {
                array(state.nodes, at + '.nodes', true);
                state.nodes.forEach((item, i) => {
                    object(item, ['label', 'note'], at + '.nodes[' + i + ']');
                    text(item.label, at + '.nodes[' + i + '].label');
                    text(item.note, at + '.nodes[' + i + '].note', kind === 'sequence');
                });
                relations(state.edges, state.nodes.length, at + '.edges');
            } else if (kind === 'sentence') {
                array(state.tokens, at + '.tokens', true);
                state.tokens.forEach((item, i) => {
                    const place = at + '.tokens[' + i + ']';
                    object(item, ['text', 'role', 'note'], place);
                    text(item.text, place + '.text');
                    text(item.role, place + '.role');
                    text(item.note, place + '.note', true);
                });
                relations(state.links, state.tokens.length, at + '.links');
            } else if (kind === 'timeline') {
                object(state.axis, ['min', 'max', 'ticks'], at + '.axis');
                const axis = state.axis;
                number(axis.min, at + '.axis.min');
                number(axis.max, at + '.axis.max');
                if (axis.min >= axis.max || !Number.isFinite(axis.max - axis.min)) throw Error(at + ' 时间轴须满足有限跨度且 min < max。');
                const inAxis = (value, place) => {
                    number(value, place);
                    if (value < axis.min || value > axis.max) throw Error(place + ' 超出时间轴范围。');
                };
                array(axis.ticks, at + '.axis.ticks');
                const seen = new Set();
                axis.ticks.forEach((tick, i) => {
                    const place = at + '.axis.ticks[' + i + ']';
                    object(tick, ['value', 'label'], place);
                    inAxis(tick.value, place + '.value');
                    text(tick.label, place + '.label');
                    if (seen.has(tick.value)) throw Error(place + ' 的刻度值重复。');
                    seen.add(tick.value);
                });
                array(state.tracks, at + '.tracks', true);
                state.tracks.forEach((track, i) => {
                    const place = at + '.tracks[' + i + ']';
                    object(track, ['label', 'from', 'to', 'point', 'labelText'], place);
                    text(track.label, place + '.label');
                    if (track.labelText !== undefined) text(track.labelText, place + '.labelText', true);
                    const range = track.from !== undefined || track.to !== undefined;
                    if (!range && track.point === undefined) throw Error(place + ' 至少需要 point 或完整的 from、to。');
                    if (range) {
                        inAxis(track.from, place + '.from');
                        inAxis(track.to, place + '.to');
                        if (track.from > track.to) throw Error(place + ' 须满足 from ≤ to。');
                    }
                    if (track.point !== undefined) inAxis(track.point, place + '.point');
                });
            } else {
                array(state.paragraphs, at + '.paragraphs', true);
                state.paragraphs.forEach((item, i) => {
                    const place = at + '.paragraphs[' + i + ']';
                    object(item, ['text', 'highlight'], place);
                    text(item.text, place + '.text');
                    if (typeof item.highlight !== 'boolean') throw Error(place + '.highlight 应为布尔值。');
                });
                text(state.claim, at + '.claim');
                text(state.verdict, at + '.verdict');
            }
        });
    }
    function line(x1, y1, x2, y2, width = 2) {
        return svgNode('line', { x1, y1, x2, y2, 'stroke-width': width, class: 'v26-line', 'vector-effect': 'non-scaling-stroke' });
    }
    function diagram(className, viewBox) {
        return svgNode('svg', { class: className, viewBox, 'aria-hidden': 'true', focusable: 'false' });
    }
    function drawRelations(root, edges, labels, noun) {
        root.append(node('h5', 'v26-part-title', '连接关系'));
        if (!edges.length) {
            root.append(node('p', 'v26-empty', '本幅没有标出的连接关系。'));
            return;
        }
        const list = node('ol', 'v26-relations');
        edges.forEach(edge => {
            const compare = comparison.test(edge.label);
            const row = node('li', 'v26-edge ' + (compare ? 'v26-compare' : 'v26-main'));
            const middle = node('div', 'v26-edge-middle');
            const arrow = diagram('v26-arrow', '0 0 80 24');
            const shaft = line(4, 12, 69, 12);
            if (compare) shaft.setAttribute('stroke-dasharray', '7 5');
            arrow.append(shaft, svgNode('path', { d: 'M 67 5 L 77 12 L 67 19 Z', fill: 'currentColor' }));
            middle.append(node('span', 'v26-edge-label', edge.label), arrow,
                node('span', 'v26-line-label', compare ? '比较关系（虚线）' : '主关系（实线）'));
            row.append(node('div', 'v26-endpoint', noun + ' ' + (edge.from + 1) + '：' + labels[edge.from]),
                middle, node('div', 'v26-endpoint', noun + ' ' + (edge.to + 1) + '：' + labels[edge.to]));
            list.append(row);
        });
        root.append(list);
    }
    function choices(root, items, kind, context) {
        const sentence = kind === 'sentence';
        root.append(node('p', 'v26-instruction', sentence ? '点按词块，查看句法作用与解释。' : '点按节点，查看概念解释。'));
        const list = node(sentence ? 'div' : 'ol', sentence ? 'v26-tokens' : 'v26-nodes');
        const detail = node('div', 'v26-selection');
        const heading = node('p', 'v26-selection-title');
        const note = node('p', 'v26-selection-note');
        detail.append(heading, note);
        const buttons = items.map((item, index) => {
            const button = node('button', sentence ? 'v26-token' : 'v26-node-button');
            button.type = 'button';
            button.dataset[sentence ? 'v26Token' : 'v26Node'] = String(index);
            button.append(node('span', 'v26-index', String(index + 1)), node('span', 'v26-node-label', sentence ? item.text : item.label));
            button.setAttribute('aria-pressed', 'false');
            context.listen(button, 'click', () => select(index));
            if (sentence) list.append(button);
            else {
                const entry = node('li', 'v26-node');
                entry.append(button);
                list.append(entry);
            }
            return button;
        });
        function select(index) {
            const item = items[index];
            buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
            const label = sentence ? '词块 ' + (index + 1) + '：' + item.text + '。作用：' + item.role : '节点 ' + (index + 1) + '：' + item.label;
            heading.textContent = label;
            note.textContent = item.note;
            note.hidden = !item.note;
            context.announce(label + '。' + item.note);
        }
        root.append(list, detail);
        select(0);
    }
    function drawTimeline(root, state) {
        const axis = state.axis;
        const x = value => 16 + 968 * ((value - axis.min) / (axis.max - axis.min));
        root.append(node('p', 'v26-axis-summary', '时间轴范围：' + axis.min + ' 至 ' + axis.max + '。位置按数值比例绘制。'));
        const axisSvg = diagram('v26-axis v26-main', '0 0 1000 40');
        axisSvg.setAttribute('preserveAspectRatio', 'none');
        axisSvg.append(line(16, 20, 984, 20));
        const ticks = [...axis.ticks].sort((a, b) => a.value - b.value);
        [axis.min, axis.max].forEach(value => axisSvg.append(line(x(value), 6, x(value), 34)));
        ticks.forEach(tick => axisSvg.append(line(x(tick.value), 10, x(tick.value), 30)));
        root.append(axisSvg);
        if (ticks.length) {
            const key = node('ul', 'v26-ticks');
            ticks.forEach(tick => key.append(node('li', '', tick.value + '：' + tick.label)));
            root.append(key);
        }
        const list = node('ol', 'v26-tracks');
        state.tracks.forEach(track => {
            const compare = comparison.test(track.label);
            const entry = node('li', 'v26-track ' + (compare ? 'v26-compare' : 'v26-main'));
            entry.append(node('p', 'v26-track-label', track.label));
            const svg = diagram('v26-track-svg', '0 0 1000 40');
            svg.setAttribute('preserveAspectRatio', 'none');
            const baseline = line(16, 20, 984, 20, 1);
            baseline.setAttribute('class', 'v26-baseline');
            baseline.setAttribute('stroke', '#9ba9b2');
            svg.append(baseline);
            const parts = [];
            if (track.from !== undefined) {
                const interval = line(x(track.from), 20, x(track.to), 20, 5);
                if (compare) interval.setAttribute('stroke-dasharray', '7 5');
                svg.append(interval, line(x(track.from), 10, x(track.from), 30), line(x(track.to), 10, x(track.to), 30));
                parts.push('区间：' + track.from + ' 至 ' + track.to);
            }
            if (track.point !== undefined) {
                svg.append(line(x(track.point), 6, x(track.point), 34, 7));
                parts.push('时点：' + track.point);
            }
            entry.append(svg, node('p', 'v26-track-text', parts.join('；') + '。' + (track.labelText || '')),
                node('p', 'v26-line-label', compare ? '比较关系（虚线）' : '主关系（实线）'));
            list.append(entry);
        });
        root.append(list);
    }
    function drawEvidence(root, state) {
        let highlighted = 0;
        const passages = node('div', 'v26-passages');
        state.paragraphs.forEach((paragraph, index) => {
            const entry = node('div', 'v26-passage');
            entry.append(node('p', 'v26-passage-label', '第 ' + (index + 1) + ' 段' + (paragraph.highlight ? '，已标为证据' : '')));
            const body = node('p', 'v26-passage-text');
            if (paragraph.highlight) {
                body.append(node('mark', '', paragraph.text));
                highlighted++;
            } else body.textContent = paragraph.text;
            entry.append(body);
            passages.append(entry);
        });
        const conclusion = node('div', 'v26-verdict');
        conclusion.append(node('p', 'v26-claim', '待判断的说法：' + state.claim), node('p', 'v26-verdict-text', '本幅判断：' + state.verdict));
        root.append(passages, conclusion);
        return '已标出 ' + highlighted + ' 段证据。本幅判断：' + state.verdict;
    }
    function fail(section, error) {
        let stage = own(section, '.v26-stage');
        if (!stage) { stage = node('div', 'v26-stage'); section.append(stage); }
        const message = '本图未能显示：' + (error && error.message ? error.message : '图解数据或容器无效。');
        const notice = node('p', 'v26-error', message + ' 下方原有教学说明仍可阅读。');
        notice.setAttribute('role', 'alert');
        stage.querySelectorAll('.v26-error').forEach(previous => previous.remove());
        stage.prepend(notice);
        stage.setAttribute('aria-busy', 'false');
        const controls = own(section, '.v26-controls');
        if (controls) controls.replaceChildren();
        const live = own(section, '.v26-live');
        if (live) live.textContent = message;
        section.dataset.v26Status = 'error';
        return false;
    }
    function render(section, supplied) {
        if (!section || section.nodeType !== 1 || !section.matches('section.visual26')) return false;
        const kind = section.dataset.kind;
        if (!kinds.has(kind)) return false;
        try {
            let spec = supplied;
            if (spec === undefined) {
                const source = own(section, 'script.v26-spec[type="application/json"]');
                if (!source) throw Error('缺少本图的 JSON 数据。');
                try { spec = JSON.parse(source.textContent); }
                catch (_) { throw Error('本图数据不是有效的 JSON。'); }
            }
            validate(spec, kind);
            const stage = own(section, '.v26-stage');
            const controls = own(section, '.v26-controls');
            const live = own(section, '.v26-live');
            if (!stage || !controls || !live || !own(section, 'h4') || !own(section, '.v26-intro') || !own(section, 'details.v26-explain')) throw Error('缺少标题、引言、图形、控件、播报或教学说明容器。');
            live.setAttribute('aria-live', 'polite');
            live.setAttribute('aria-atomic', 'true');
            let current = 0;
            const selectLabel = node('label', 'v26-control');
            const select = node('select', 'v26-state-picker');
            select.dataset.v26State = '';
            select.setAttribute('aria-label', spec.title + '，选择一幅');
            spec.states.forEach((state, index) => {
                const option = node('option', '', '第 ' + (index + 1) + ' 幅：' + state.label);
                option.value = String(index);
                select.append(option);
            });
            selectLabel.append(node('span', '', '选择一幅'), select);
            const previous = node('button', '', '前一幅');
            const next = node('button', '', '后一幅');
            const reset = node('button', '', '复位');
            previous.dataset.v26Prev = '';
            next.dataset.v26Next = '';
            reset.dataset.v26Reset = '';
            [previous, next, reset].forEach(button => { button.type = 'button'; });
            controls.replaceChildren(selectLabel, previous, next, reset);
            const listen = (element, event, action) => element.addEventListener(event, () => {
                try { action(); } catch (error) { fail(section, error); }
            });
            function show(index) {
                if (!Number.isInteger(index) || index < 0 || index >= spec.states.length) throw Error('选择的幅次超出范围。');
                current = index;
                const state = spec.states[index];
                const prefix = '第 ' + (index + 1) + ' 幅，共 ' + spec.states.length + ' 幅。' + state.label + '。' + state.description;
                const announce = detail => { live.textContent = prefix + (detail ? ' ' + detail : ''); };
                const body = document.createDocumentFragment();
                body.append(node('p', 'v26-state-label', '第 ' + (index + 1) + ' 幅：' + state.label), node('p', 'v26-description', state.description));
                stage.setAttribute('aria-busy', 'true');
                announce('');
                if (kind === 'sequence') {
                    const list = node('ol', 'v26-nodes');
                    state.nodes.forEach((item, i) => {
                        const entry = node('li', 'v26-node v26-node-static');
                        entry.append(node('p', 'v26-node-title', (i + 1) + '：' + item.label));
                        if (item.note) entry.append(node('p', 'v26-node-note', item.note));
                        list.append(entry);
                    });
                    body.append(list);
                    drawRelations(body, state.edges, state.nodes.map(item => item.label), '节点');
                } else if (kind === 'concept' || kind === 'sentence') {
                    const sentence = kind === 'sentence';
                    const items = sentence ? state.tokens : state.nodes;
                    choices(body, items, kind, { listen, announce });
                    drawRelations(body, sentence ? state.links : state.edges, items.map(item => sentence ? item.text : item.label), sentence ? '词块' : '节点');
                } else if (kind === 'timeline') drawTimeline(body, state);
                else announce(drawEvidence(body, state));
                stage.replaceChildren(body);
                stage.setAttribute('aria-busy', 'false');
                select.value = String(index);
                previous.disabled = index === 0;
                next.disabled = index === spec.states.length - 1;
                section.dataset.v26Status = 'ready';
            }
            listen(select, 'change', () => show(Number(select.value)));
            listen(previous, 'click', () => {
                show(current - 1);
                if (previous.disabled && document.activeElement === previous) select.focus();
            });
            listen(next, 'click', () => {
                show(current + 1);
                if (next.disabled && document.activeElement === next) select.focus();
            });
            listen(reset, 'click', () => show(0));
            show(0);
            return true;
        } catch (error) { return fail(section, error); }
    }
    window.Visual26 = { render, version: '26' };
    function init() {
        document.querySelectorAll('section.visual26').forEach(section => render(section));
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
    else init();
})();

(function () {
    'use strict';

    const SVG_NS = 'http://www.w3.org/2000/svg';
    const MATH_NS = 'http://www.w3.org/1998/Math/MathML';
    // Line style and text repeat color meaning, including in grayscale print.
    const COLORS = { main: '#175D9C', compare: '#9A4A14', axis: '#626B73', text: '#243631' };
    const mounted = new WeakMap();
    let serial = 0;

    function range(key, label, min, max, step, value, unit) {
        return { key, label, min, max, step, value, unit: unit || '' };
    }

    function choice(key, label, options, value) {
        return { key, label, options, value };
    }

    const controls = {
        limitBand: [range('epsilon', 'ε', 0.05, 1, 0.05, 0.5), range('delta', 'δ', 0.01, 0.5, 0.01, 0.2)],
        secant: [range('a', '切点横坐标 a', -1, 1, 0.05, 0.5), range('h', '横向增量 h', 0.02, 1, 0.02, 0.5)],
        riemann: [range('n', '等分数 n', 2, 40, 1, 8), choice('rule', '取样点', [['left', '左端点'], ['right', '右端点'], ['midpoint', '中点']], 'midpoint')],
        improper: [range('p', '指数 p', 0.5, 2, 0.05, 1), range('R', '截断上限 R', 2, 50, 1, 10)],
        vector: [range('a', '系数 a', -2, 2, 0.1, 1), range('b', '系数 b', -2, 2, 0.1, 1)],
        determinant: [range('k', '剪切量 k', -1, 1, 0.1, 0.5), range('s', '有向伸缩 s', -1, 1, 0.1, 1)],
        projection: [range('theta', '方向角 θ', 0, 180, 1, 35, '°')],
        eigen: [range('theta', '输入方向角 θ', 0, 180, 1, 45, '°')],
        path: [range('r', '距原点 r', 0.02, 1, 0.02, 0.6), range('theta', '路径角 θ', 0, 90, 1, 45, '°')],
        polar: [range('r', '内半径 r', 0.5, 2, 0.05, 1), range('theta', '起始角 θ', 0, 180, 1, 30, '°')],
        series: [range('n', '部分和项数 n', 2, 60, 1, 12), choice('type', '级数', [['geometric', '等比级数'], ['harmonic', '调和级数']], 'geometric')],
        circulation: [choice('direction', '绕行方向', [['1', '逆时针'], ['-1', '顺时针']], '1'), range('t', '参数角 t', 0, 360, 1, 45, '°')]
    };

    function parameters(kind, input) {
        const source = input && typeof input === 'object' ? input : {};
        const result = {};
        for (const def of controls[kind]) {
            const raw = source[def.key];
            if (def.options) {
                const value = typeof raw === 'string' || typeof raw === 'number' ? String(raw) : '';
                result[def.key] = def.options.some(option => option[0] === value) ? value : def.value;
            } else {
                let value = typeof raw === 'number' && Number.isFinite(raw) ? raw : def.value;
                value = Math.min(def.max, Math.max(def.min, value));
                result[def.key] = def.step === 1 ? Math.round(value) : value;
            }
        }
        return result;
    }

    function radians(degrees) {
        return degrees * Math.PI / 180;
    }

    function direction(degrees) {
        const angle = radians(degrees);
        return [Math.cos(angle), Math.sin(angle)];
    }

    function dot(a, b) {
        return a[0] * b[0] + a[1] * b[1];
    }

    function scale(a, value) {
        return [a[0] * value, a[1] * value];
    }

    const models = {
        limitBand(input) {
            const m = parameters('limitBand', input);
            m.bound = 2 * m.delta + m.delta * m.delta;
            m.valid = m.bound <= m.epsilon;
            m.xLeft = 1 - m.delta;
            m.xRight = 1 + m.delta;
            return m;
        },
        secant(input) {
            const m = parameters('secant', input);
            m.first = [m.a, m.a * m.a];
            m.second = [m.a + m.h, (m.a + m.h) ** 2];
            m.secantSlope = 2 * m.a + m.h;
            m.tangentSlope = 2 * m.a;
            return m;
        },
        riemann(input) {
            const m = parameters('riemann', input);
            m.width = 1 / m.n;
            m.rectangles = [];
            m.sum = 0;
            for (let i = 0; i < m.n; i += 1) {
                const sample = (i + (m.rule === 'left' ? 0 : m.rule === 'right' ? 1 : 0.5)) / m.n;
                const height = sample * sample;
                m.rectangles.push({ left: i / m.n, right: (i + 1) / m.n, sample, height });
                m.sum += height * m.width;
            }
            m.exact = 1 / 3;
            m.error = m.sum - m.exact;
            m.absoluteError = Math.abs(m.error);
            return m;
        },
        improper(input) {
            const m = parameters('improper', input);
            // expm1 avoids cancellation for finite cutoffs when p is close to 1.
            m.integral = m.p === 1 ? Math.log(m.R) : Math.expm1((1 - m.p) * Math.log(m.R)) / (1 - m.p);
            m.converges = m.p > 1;
            m.infiniteIntegral = m.converges ? 1 / (m.p - 1) : null;
            m.tail = m.converges ? m.R ** (1 - m.p) / (m.p - 1) : null;
            return m;
        },
        vector(input) {
            const m = parameters('vector', input);
            m.u = [1, 0];
            m.v = [1, 1];
            m.au = [m.a, 0];
            m.bv = [m.b, m.b];
            m.w = [m.a + m.b, m.b];
            return m;
        },
        determinant(input) {
            const m = parameters('determinant', input);
            m.matrix = [[1, m.k], [0, m.s]];
            m.square = [[0, 0], [1, 0], [1, 1], [0, 1]];
            m.image = [[0, 0], [1, 0], [1 + m.k, m.s], [m.k, m.s]];
            m.orientedArea = m.s;
            m.area = Math.abs(m.s);
            m.collapsed = m.s === 0;
            return m;
        },
        projection(input) {
            const m = parameters('projection', input);
            m.u = direction(m.theta);
            m.v = [2, 1];
            m.coefficient = dot(m.v, m.u);
            m.projected = scale(m.u, m.coefficient);
            m.error = [m.v[0] - m.projected[0], m.v[1] - m.projected[1]];
            m.residual = dot(m.error, m.u);
            return m;
        },
        eigen(input) {
            const m = parameters('eigen', input);
            m.u = direction(m.theta);
            m.Au = [2 * m.u[0], m.u[1]];
            m.cross = m.u[0] * m.Au[1] - m.u[1] * m.Au[0];
            m.isEigenvector = m.theta === 0 || m.theta === 90 || m.theta === 180;
            m.eigenvalue = m.isEigenvector ? (m.theta === 90 ? 1 : 2) : null;
            return m;
        },
        path(input) {
            const m = parameters('path', input);
            const u = direction(m.theta);
            m.point = scale(u, m.r);
            m.value = Math.sin(2 * radians(m.theta)) / 2;
            m.axisPathValue = 0;
            m.diagonalPathValue = 0.5;
            return m;
        },
        polar(input) {
            const m = parameters('polar', input);
            m.dr = 0.2;
            m.dtheta = 0.2;
            m.angle = radians(m.theta);
            m.outerRadius = m.r + m.dr;
            m.exactArea = ((m.r + m.dr) ** 2 - m.r ** 2) * m.dtheta / 2;
            m.approximateArea = m.r * m.dr * m.dtheta;
            m.error = m.exactArea - m.approximateArea;
            m.jacobian = m.r;
            return m;
        },
        series(input) {
            const m = parameters('series', input);
            m.points = [];
            let sum = 0;
            for (let k = 1; k <= m.n; k += 1) {
                const term = m.type === 'geometric' ? 2 ** (-k) : 1 / k;
                sum += term;
                m.points.push([k, sum]);
            }
            m.sum = m.type === 'geometric' ? 1 - 2 ** (-m.n) : sum;
            m.lastTerm = m.type === 'geometric' ? 2 ** (-m.n) : 1 / m.n;
            m.converges = m.type === 'geometric';
            m.infiniteSum = m.converges ? 1 : null;
            m.remainder = m.converges ? 2 ** (-m.n) : null;
            return m;
        },
        circulation(input) {
            const m = parameters('circulation', input);
            m.direction = Number(m.direction);
            m.angle = radians(m.t);
            const signedAngle = m.direction * m.angle;
            m.point = [Math.cos(signedAngle), Math.sin(signedAngle)];
            m.field = [-m.point[1], m.point[0]];
            m.tangent = scale(m.field, m.direction);
            m.dot = dot(m.field, m.tangent);
            m.integral = m.direction * 2 * Math.PI;
            return m;
        }
    };

    function html(tag, text, className) {
        const node = document.createElement(tag);
        if (text !== undefined) node.textContent = String(text);
        if (className) node.className = className;
        return node;
    }

    function svgNode(tag, attrs, text) {
        const node = document.createElementNS(SVG_NS, tag);
        for (const [name, value] of Object.entries(attrs || {})) {
            if (typeof value === 'number' && !Number.isFinite(value)) throw new Error('Non-finite SVG coordinate');
            node.setAttribute(name, String(value));
        }
        if (text !== undefined) node.textContent = String(text);
        return node;
    }

    function mathNode(tag, ...parts) {
        const node = document.createElementNS(MATH_NS, tag);
        for (const part of parts) {
            if (typeof part !== 'string' && typeof part !== 'number') {
                node.append(part);
            } else if (['mtext', 'mi', 'mn', 'mo'].includes(tag)) {
                node.append(document.createTextNode(String(part)));
            } else {
                const text = document.createElementNS(MATH_NS, 'mtext');
                text.textContent = String(part);
                node.append(text);
            }
        }
        return node;
    }

    function formula(...parts) {
        return mathNode('math', mathNode('mrow', ...parts));
    }

    function fraction(top, bottom) {
        return mathNode('mfrac', top, bottom);
    }

    function power(base, exponent) {
        return mathNode('msup', mathNode('mi', base), mathNode('mrow', exponent));
    }

    function integral(lower, upper, integrand) {
        return mathNode('mrow', mathNode('msubsup', mathNode('mo', '∫'), mathNode('mrow', lower), mathNode('mrow', upper)), integrand, ' dx');
    }

    function paragraph(...parts) {
        const node = html('p', undefined, 'v26-readout');
        node.append(...parts);
        return node;
    }

    function fmt(value) {
        if (!Number.isFinite(value)) throw new Error('Non-finite model result');
        if (value === 0 || Object.is(value, -0)) return '0';
        if (Math.abs(value) < 0.0001) return value.toExponential(3).replace('-', '−');
        return String(Number(value.toPrecision(6))).replace('-', '−');
    }

    function pair(point) {
        return '(' + fmt(point[0]) + ', ' + fmt(point[1]) + ')';
    }

    function chart(bounds, equalUnits) {
        let [xmin, xmax, ymin, ymax] = bounds;
        const left = 68, top = 28, width = 462, height = 248;
        if (equalUnits) {
            const unit = Math.min(width / (xmax - xmin), height / (ymax - ymin));
            const cx = (xmin + xmax) / 2, cy = (ymin + ymax) / 2;
            xmin = cx - width / unit / 2;
            xmax = cx + width / unit / 2;
            ymin = cy - height / unit / 2;
            ymax = cy + height / unit / 2;
        }
        function x(value) {
            if (!Number.isFinite(value)) throw new Error('Non-finite x coordinate');
            return left + (value - xmin) * width / (xmax - xmin);
        }
        function y(value) {
            if (!Number.isFinite(value)) throw new Error('Non-finite y coordinate');
            return top + height - (value - ymin) * height / (ymax - ymin);
        }
        const id = 'math26-clip-' + (++serial);
        const svg = svgNode('svg', { viewBox: '0 0 560 330', role: 'img', focusable: 'false', class: 'v26-math' });
        svg.style.width = '100%';
        svg.style.height = 'auto';
        svg.style.display = 'block';
        const defs = svgNode('defs');
        const clip = svgNode('clipPath', { id });
        clip.append(svgNode('rect', { x: left, y: top, width, height }));
        defs.append(clip);
        const ink = svgNode('g', { 'clip-path': 'url(#' + id + ')' });
        const words = svgNode('g', { fill: COLORS.text, 'font-size': 40, 'font-family': 'system-ui, sans-serif' });
        svg.append(defs, ink, words);
        const readout = html('div', undefined, 'v26-math-readouts');
        const c = { svg, ink, words, readout, x, y, xmin, xmax, ymin, ymax, summary: '' };
        c.label = function (point, text, dx, dy, anchor) {
            words.append(svgNode('text', { x: x(point[0]) + (dx || 0), y: y(point[1]) + (dy || 0), 'text-anchor': anchor || 'start' }, text));
        };
        c.path = function (points, style, closed, fill) {
            if (!points.length) return;
            const data = points.map((point, i) => (i ? 'L' : 'M') + x(point[0]) + ' ' + y(point[1])).join(' ') + (closed ? ' Z' : '');
            const compare = style === 'compare';
            const attrs = { d: data, fill: fill ? COLORS[style || 'main'] : 'none', stroke: COLORS[style || 'main'], 'stroke-width': style === 'axis' ? 2 : 3, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' };
            if (compare) attrs['stroke-dasharray'] = '10 7';
            if (fill) attrs['fill-opacity'] = 0.12;
            ink.append(svgNode('path', attrs));
        };
        c.line = function (a, b, style) { c.path([a, b], style); };
        c.point = function (point, style, open) {
            ink.append(svgNode('circle', { cx: x(point[0]), cy: y(point[1]), r: open ? 7 : 5.5, fill: open ? '#FFFFFF' : COLORS[style || 'main'], stroke: COLORS[style || 'main'], 'stroke-width': 2.5 }));
        };
        c.arrow = function (a, b, style) {
            c.line(a, b, style);
            const ax = x(a[0]), ay = y(a[1]), bx = x(b[0]), by = y(b[1]);
            const length = Math.hypot(bx - ax, by - ay);
            if (length < 1) { c.point(b, style); return; }
            const ux = (bx - ax) / length, uy = (by - ay) / length;
            const size = Math.min(12, length * 0.45);
            const points = [[bx - size * ux + size * 0.5 * uy, by - size * uy - size * 0.5 * ux], [bx, by], [bx - size * ux - size * 0.5 * uy, by - size * uy + size * 0.5 * ux]];
            ink.append(svgNode('polyline', { points: points.map(p => p.join(',')).join(' '), fill: 'none', stroke: COLORS[style || 'main'], 'stroke-width': 3 }));
        };
        c.rect = function (x0, x1, y0, y1, style) {
            c.path([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], style, true, true);
        };
        c.axes = function (xs, ys) {
            const zeroX = Math.max(xmin, Math.min(xmax, 0)), zeroY = Math.max(ymin, Math.min(ymax, 0));
            c.line([xmin, zeroY], [xmax, zeroY], 'axis');
            c.line([zeroX, ymin], [zeroX, ymax], 'axis');
            for (const value of xs) {
                ink.append(svgNode('line', { x1: x(value), x2: x(value), y1: y(zeroY) - 4, y2: y(zeroY) + 4, stroke: COLORS.axis }));
                const labelY = y(zeroY) + 44 <= 319 ? y(zeroY) + 44 : y(zeroY) - 12;
                words.append(svgNode('text', { x: x(value), y: labelY, 'text-anchor': 'middle' }, fmt(value)));
            }
            for (const value of ys) {
                if (value === 0 && xs.includes(0)) continue;
                c.label([zeroX, value], fmt(value), -12, 12, 'end');
            }
        };
        c.key = function (text) { readout.append(paragraph(text)); };
        return c;
    }

    function sample(start, end, count, fn) {
        return Array.from({ length: count + 1 }, (_, i) => {
            const t = start + (end - start) * i / count;
            return fn(t);
        });
    }

    function add(a, b) {
        return [a[0] + b[0], a[1] + b[1]];
    }

    const renderers = {
        limitBand(m) {
            const c = chart([-0.08, 2.1, -0.2, 4.45]);
            c.axes([0, 1, 2], [1, 4]);
            c.rect(c.xmin, c.xmax, 1 - m.epsilon, 1 + m.epsilon, 'compare');
            c.rect(m.xLeft, m.xRight, c.ymin, c.ymax, 'main');
            c.path(sample(0, 2.1, 100, x => [x, x * x]));
            c.point([1, 1], 'main', true);
            c.point([m.xLeft, m.xLeft ** 2], 'compare', true);
            c.point([m.xRight, m.xRight ** 2], 'compare', true);
            c.summary = 'ε=' + fmt(m.epsilon) + '，δ=' + fmt(m.delta) + '。2δ+δ²=' + fmt(m.bound) + (m.valid ? '≤ε；此δ足以保证去心邻域落入误差带。' : '>ε；此δ不能保证整个去心邻域落入误差带。');
            c.readout.append(paragraph(c.summary));
            c.key('蓝实线：f(x)=x²；蓝色竖带：1−δ<x<1+δ，须去掉x=1；棕色虚线横带：1−ε<y<1+ε。空心圆标边界，不计端点。');
            return c;
        },
        secant(m) {
            const c = chart([-1.8, 2.5, -3.2, 6.6]);
            c.axes([0, 1, 2], [0, 4]);
            c.path(sample(c.xmin, c.xmax, 100, x => [x, x * x]));
            c.path(sample(c.xmin, c.xmax, 1, x => [x, m.a * m.a + m.tangentSlope * (x - m.a)]), 'axis');
            c.ink.lastChild.setAttribute('stroke-dasharray', '3 6');
            c.path(sample(c.xmin, c.xmax, 1, x => [x, m.a * m.a + m.secantSlope * (x - m.a)]), 'compare');
            c.point(m.first);
            c.point(m.second, 'compare');
            c.summary = 'a=' + fmt(m.a) + '，h=' + fmt(m.h) + '。割线斜率2a+h=' + fmt(m.secantSlope) + '；切线斜率2a=' + fmt(m.tangentSlope) + '；两者相差h=' + fmt(m.h) + '。';
            c.readout.append(paragraph(c.summary));
            c.key('蓝实线：f(x)=x²；棕虚线：过两点的割线；灰点线：在(a,a²)处的切线。h始终为正，拖近0可比较两种斜率。');
            return c;
        },
        riemann(m) {
            const c = chart([-0.08, 1.1, -0.12, 1.18]);
            c.axes([0, 1], [1]);
            for (const rect of m.rectangles) {
                c.rect(rect.left, rect.right, 0, rect.height, 'compare');
                c.point([rect.sample, rect.height], 'compare');
            }
            c.path(sample(0, 1, 80, x => [x, x * x]));
            c.summary = 'n=' + m.n + '，' + ({ left: '左端点', right: '右端点', midpoint: '中点' })[m.rule] + '取样。矩形和≈' + fmt(m.sum) + '；和减精确面积≈' + fmt(m.error) + '；绝对误差≈' + fmt(m.absoluteError) + '。';
            c.readout.append(paragraph(formula(integral('0', '1', power('x', '2')), ' = ', fraction('1', '3')), '；', c.summary));
            c.key('蓝实线：f(x)=x²；棕虚线矩形：宽均为区间长度除以n，顶边过取样点。矩形从y=0起算，有限矩形和保留误差。');
            return c;
        },
        improper(m) {
            const c = chart([0, m.R * 1.08, -0.12, 1.18]);
            c.axes([1, m.R], [1]);
            const curve = sample(1, m.R, 120, x => [x, x ** (-m.p)]);
            c.path([[1, 0], ...curve, [m.R, 0]], 'compare', true, true);
            c.path(curve);
            c.line([m.R, 0], [m.R, m.R ** (-m.p)], 'compare');
            const numerator = mathNode('mrow', power('R', '1−p'), ' − 1');
            const finite = m.p === 1 ? formula(integral('1', 'R', power('x', '−p')), ' = ln R') : formula(integral('1', 'R', power('x', '−p')), ' = ', fraction(numerator, '1−p'));
            c.summary = 'p=' + fmt(m.p) + '，R=' + fmt(m.R) + '。有限截断积分≈' + fmt(m.integral) + '。' + (m.converges ? 'p>1，无穷积分收敛，值≈' + fmt(m.infiniteIntegral) + '；尚余尾部≈' + fmt(m.tail) + '。' : 'p≤1，无穷积分发散；当前有限读数不是无穷积分值。');
            c.readout.append(paragraph(finite, '；', c.summary));
            if (m.converges) c.readout.append(paragraph('无穷积分精确值：', formula(fraction('1', 'p−1')), '。'));
            c.key('蓝实线：x的−p次幂；棕虚线区域：从1截到R的面积。横轴随R伸缩，请据数值比较面积；是否收敛须另判R趋于无穷。');
            return c;
        },
        vector(m) {
            const c = chart([-4.4, 4.4, -2.5, 2.5], true);
            c.axes([-2, 0, 2], [-2, 2]);
            c.path([[0, 0], m.au, m.w, m.bv], 'compare', true, true);
            c.arrow([0, 0], m.au, 'compare');
            c.arrow([0, 0], m.bv, 'compare');
            c.arrow([0, 0], m.w);
            c.point(m.w);
            c.summary = 'u=(1, 0)，v=(1, 1)；a=' + fmt(m.a) + '，b=' + fmt(m.b) + '。au=' + pair(m.au) + '，bv=' + pair(m.bv) + '，w=au+bv=' + pair(m.w) + '。';
            c.readout.append(paragraph(c.summary));
            c.key('棕虚线：au、bv及平行四边形；蓝实线箭头：和向量w。横纵同尺度；零系数使一条边退化为点。');
            return c;
        },
        determinant(m) {
            const c = chart([-1.5, 2.5, -1.4, 1.6], true);
            c.axes([-1, 0, 1, 2], [-1, 1]);
            c.path(m.square, 'compare', true);
            c.path(m.image, 'main', true, true);
            c.arrow([0, 0], [1, 0]);
            c.arrow([0, 0], [m.k, m.s]);
            c.summary = 'A的两行为(1, ' + fmt(m.k) + ')、(0, ' + fmt(m.s) + ')。有向面积det A=s=' + fmt(m.orientedArea) + '；普通面积|s|=' + fmt(m.area) + '。' + (m.collapsed ? 's=0，方格塌缩为线段，矩阵不可逆。' : m.s < 0 ? 's<0，定向反转。' : 's>0，定向保持。');
            c.readout.append(paragraph(c.summary));
            c.key('棕虚线：原单位方格；蓝实线：变换后的方格及两列向量。横纵同尺度；k只剪切，不改变有向面积s。');
            return c;
        },
        projection(m) {
            const c = chart([-2.6, 2.8, -1.7, 2.2], true);
            c.axes([0, 2], [1]);
            c.line(scale(m.u, -3), scale(m.u, 3), 'axis');
            c.arrow([0, 0], m.v);
            c.arrow([0, 0], m.projected, 'compare');
            c.line(m.projected, m.v, 'compare');
            c.point(m.projected, 'compare', true);
            const errorLength = Math.hypot(...m.error);
            if (errorLength > 0.00001) {
                const alongError = scale(m.error, 0.16 / errorLength);
                const alongLine = scale(m.u, 0.16);
                c.path([add(m.projected, alongLine), add(add(m.projected, alongLine), alongError), add(m.projected, alongError)], 'axis');
            }
            c.summary = 'θ=' + m.theta + '°；u=' + pair(m.u) + '，v=(2, 1)。投影=' + pair(m.projected) + '；误差=' + pair(m.error) + '；误差·u=' + fmt(m.residual) + '≈0。';
            c.readout.append(paragraph(formula('projᵤ v = (v·u)u'), '；', c.summary));
            c.key('蓝实线：v；棕虚线箭头：投影；棕虚线段：投影端点至v的误差。灰线为u张成的直线，直角记号表垂直；横纵同尺度。');
            return c;
        },
        eigen(m) {
            const c = chart([-2.5, 2.5, -0.7, 2.3], true);
            c.axes([-2, 0, 2], [1, 2]);
            c.line(scale(m.u, -3), scale(m.u, 3), 'axis');
            c.arrow([0, 0], m.Au);
            c.arrow([0, 0], m.u, 'compare');
            c.point(m.Au);
            c.point(m.u, 'compare', true);
            c.summary = 'A=diag(2, 1)，θ=' + m.theta + '°。输入u=' + pair(m.u) + '；输出Au=' + pair(m.Au) + '。' + (m.isEigenvector ? '两者共线，u为特征向量，特征值λ=' + m.eigenvalue + '。' : '两者不共线，此u不是特征向量。');
            c.readout.append(paragraph(c.summary));
            c.key('蓝实线：Au；棕虚线：单位输入u；灰线：u所在直线。0°、90°、180°时共线；u始终长为1，不取零向量。横纵同尺度。');
            return c;
        },
        path(m) {
            const c = chart([-0.15, 1.15, -0.1, 1.15], true);
            c.axes([0, 1], [1]);
            c.line([0, 0], [1, 0], 'compare');
            c.line([0, 0], [Math.SQRT1_2, Math.SQRT1_2], 'compare');
            c.line([0, 0], scale(direction(m.theta), 1));
            c.point([0, 0], 'axis', true);
            c.point(m.point);
            c.summary = 'r=' + fmt(m.r) + '，θ=' + m.theta + '°；点(x, y)=' + pair(m.point) + '；f≈' + fmt(m.value) + '。固定θ改变半径只检验一条路径。沿0°路径恒为0，沿45°路径恒为0.5，故原点处二重极限不存在。';
            c.readout.append(paragraph(formula('f = ', fraction('xy', mathNode('mrow', power('x', '2'), ' + ', power('y', '2'))), ' = ', fraction('sin(2θ)', '2')), '；', c.summary));
            c.key('蓝实线：当前径向路径；棕虚线：0°、45°两条比较路径。原点空心表示不在定义域；横纵同尺度。');
            return c;
        },
        polar(m) {
            const c = chart([-2.5, 2.5, -0.55, 2.65], true);
            c.axes([-2, 0, 2], [1, 2]);
            const inner = sample(m.angle, m.angle + m.dtheta, 30, t => [m.r * Math.cos(t), m.r * Math.sin(t)]);
            const outer = sample(m.angle, m.angle + m.dtheta, 30, t => [m.outerRadius * Math.cos(t), m.outerRadius * Math.sin(t)]);
            c.line([0, 0], outer[0], 'axis');
            c.line([0, 0], outer[outer.length - 1], 'axis');
            const tangent = [-Math.sin(m.angle), Math.cos(m.angle)];
            const edge = scale(tangent, m.r * m.dtheta);
            c.path([inner[0], outer[0], add(outer[0], edge), add(inner[0], edge)], 'compare', true);
            c.path([...outer, ...inner.slice().reverse()], 'main', true, true);
            c.summary = 'r=' + fmt(m.r) + '，θ=' + m.theta + '°；dr=0.2，dθ=0.2弧度。真实扇片面积≈' + fmt(m.exactArea) + '；近似面积r·dr·dθ≈' + fmt(m.approximateArea) + '；真实减近似≈' + fmt(m.error) + '。';
            const areaTop = mathNode('mrow', power('(r+dr)', '2'), ' − ', power('r', '2'));
            c.readout.append(paragraph('真实面积：', formula(fraction(areaTop, '2'), ' dθ'), '；', c.summary));
            c.key('蓝实线扇片：真实区域；棕虚线小矩形：径长dr、切向长r·dθ的近似。横纵同尺度；角增量用弧度，面积伸缩因子J=r。');
            return c;
        },
        series(m) {
            const c = chart([0, m.n + 1, -0.15, 5]);
            c.axes([0, m.n], [1, 4]);
            if (m.type === 'geometric') c.line([0, 1], [m.n + 1, 1], 'compare');
            else c.path(sample(1, m.n, m.n - 1, k => [k, 1 / k]), 'compare');
            c.path(m.points);
            for (const point of m.points) c.point(point);
            c.summary = 'n=' + m.n + '；部分和≈' + fmt(m.sum) + '；第n项≈' + fmt(m.lastTerm) + '。' + (m.converges ? '等比级数的无穷和为1；当前余项≈' + fmt(m.remainder) + '。有限部分和仍小于1，显示小数经过舍入。' : '调和级数发散，虽然第n项趋于0；项趋于0不足以保证级数收敛。');
            if (m.type === 'geometric') {
                c.readout.append(paragraph(formula('Sₙ = 1 − ', power('2', '−n')), '；', c.summary));
            } else {
                c.readout.append(paragraph(formula('Hₙ = ', fraction('1', '1'), ' + ', fraction('1', '2'), ' + ⋯ + ', fraction('1', 'n')), '；', c.summary));
            }
            c.key('蓝实线与点：从第1项起的部分和；' + (m.converges ? '棕虚线：无穷和1。' : '棕虚线：单项数值。') + '横轴显示前n项，纵轴固定为0至5附近，部分和从零基线比较。');
            return c;
        },
        circulation(m) {
            const c = chart([-2.4, 2.4, -2.1, 2.4], true);
            c.axes([-1, 0, 1], [-1, 1]);
            c.path(sample(0, 2 * Math.PI, 100, t => [Math.cos(t), Math.sin(t)]), 'axis', true);
            for (let i = 0; i < 8; i += 1) {
                const p = direction(i * 45);
                c.arrow(p, add(p, scale([-p[1], p[0]], 0.32)), 'axis');
            }
            const signedAngle = m.direction * m.angle;
            c.path(sample(0, signedAngle, Math.max(2, Math.ceil(m.t / 4)), t => [Math.cos(t), Math.sin(t)]));
            c.arrow(m.point, add(m.point, m.field));
            c.arrow(m.point, add(m.point, m.tangent), 'compare');
            c.point(m.point);
            c.summary = (m.direction === 1 ? '逆时针' : '顺时针') + '，界面角t=' + m.t + '°，点=' + pair(m.point) + '。按弧度参数求导，F·r′=' + m.direction + '；完整一周积分=' + (m.direction === 1 ? '2π' : '−2π') + '≈' + fmt(m.integral) + '。';
            c.readout.append(paragraph(c.summary));
            c.key('F=(−y, x)。蓝实线箭头：当前F；棕虚线箭头：切向r′；同向时两箭头重合。灰箭头：圆周各点向量场；蓝圆弧：已走路径。r(t)=(cos t, ±sin t)，0≤t≤2π，求导中的t用弧度，控件仅以度显示。');
            return c;
        }
    };

    function validSpec(section, spec) {
        if (!spec || typeof spec !== 'object' || Array.isArray(spec)) return false;
        return Object.prototype.hasOwnProperty.call(models, spec.kind) && section.dataset.kind === spec.kind;
    }

    function markError(section, live) {
        section.dataset.v26Math = 'fallback';
        if (live) live.textContent = '交互暂不可用，请读静态图及下方说明。';
    }

    function mount(section, spec) {
        if (!section || !section.querySelector || !section.dataset || !validSpec(section, spec)) return null;
        if (mounted.has(section)) return mounted.get(section);
        const stage = section.querySelector('.v26-stage');
        const host = section.querySelector('.v26-controls');
        const live = section.querySelector('.v26-live');
        if (!stage || !host || !live) { markError(section, live); return null; }
        const originalStage = Array.from(stage.childNodes);
        const originalControls = Array.from(host.childNodes);
        const kind = spec.kind;
        const heading = section.querySelector('h4');
        const title = typeof spec.title === 'string' ? spec.title : heading ? heading.textContent : kind;
        let state = parameters(kind, {});
        let stopped = false;
        const inputs = new Map();
        const outputs = new Map();
        const container = document.createDocumentFragment();
        const prefix = 'math26-control-' + (++serial) + '-';

        function restoreFallback() {
            stopped = true;
            stage.replaceChildren(...originalStage);
            host.replaceChildren(...originalControls);
            markError(section, live);
            mounted.delete(section);
        }

        function update() {
            if (stopped) return false;
            try {
                state = parameters(kind, state);
                const model = models[kind](state);
                const view = renderers[kind](model);
                const svgTitle = svgNode('title', { id: prefix + 'title' }, title);
                const description = svgNode('desc', { id: prefix + 'description' }, view.summary);
                view.svg.prepend(svgTitle, description);
                view.svg.setAttribute('aria-labelledby', prefix + 'title ' + prefix + 'description');
                for (const def of controls[kind]) {
                    const input = inputs.get(def.key), output = outputs.get(def.key);
                    input.value = String(state[def.key]);
                    const display = def.options ? def.options.find(option => option[0] === state[def.key])[1] : fmt(state[def.key]) + def.unit;
                    output.textContent = display;
                    if (!def.options) input.setAttribute('aria-valuetext', display);
                }
                stage.replaceChildren(view.svg, view.readout);
                live.textContent = view.summary;
                section.dataset.v26Math = 'mounted';
                return true;
            } catch (error) {
                restoreFallback();
                return false;
            }
        }

        try {
            for (const def of controls[kind]) {
                const row = html('div', undefined, 'v26-control');
                const label = html('label', def.label);
                const input = html(def.options ? 'select' : 'input');
                input.id = prefix + def.key;
                input.name = def.key;
                input.dataset.param = def.key;
                label.htmlFor = input.id;
                if (def.options) {
                    for (const [value, text] of def.options) {
                        const option = html('option', text);
                        option.value = value;
                        input.append(option);
                    }
                } else {
                    input.type = 'range';
                    input.min = String(def.min);
                    input.max = String(def.max);
                    input.step = String(def.step);
                }
                input.value = String(def.value);
                const output = html('output');
                output.htmlFor = input.id;
                output.setAttribute('for', input.id);
                output.setAttribute('aria-live', 'off');
                inputs.set(def.key, input);
                outputs.set(def.key, output);
                function changed() {
                    if (stopped) return;
                    const raw = def.options ? input.value : input.valueAsNumber;
                    state[def.key] = raw;
                    update();
                }
                input.addEventListener('input', changed);
                input.addEventListener('change', changed);
                row.append(label, input, output);
                container.append(row);
            }
            const reset = html('button', '复位');
            reset.type = 'button';
            reset.dataset.v26Reset = '';
            reset.addEventListener('click', function () {
                state = parameters(kind, {});
                update();
            });
            container.append(reset);
            host.replaceChildren(container);
            live.setAttribute('aria-live', 'polite');
            live.setAttribute('aria-atomic', 'true');
            if (!update()) return null;
            const controller = {
                kind,
                getState() { return Object.assign({}, state); },
                render: update,
                reset() { state = parameters(kind, {}); return update(); }
            };
            mounted.set(section, controller);
            return controller;
        } catch (error) {
            restoreFallback();
            return null;
        }
    }

    function initialize() {
        for (const section of document.querySelectorAll('section.visual26')) {
            if (!Object.prototype.hasOwnProperty.call(models, section.dataset.kind)) continue;
            try {
                const specNode = section.querySelector('script.v26-spec[type="application/json"]');
                if (!specNode) { markError(section, section.querySelector('.v26-live')); continue; }
                const spec = JSON.parse(specNode.textContent);
                if (!validSpec(section, spec)) { markError(section, section.querySelector('.v26-live')); continue; }
                mount(section, spec);
            } catch (error) {
                markError(section, section.querySelector('.v26-live'));
            }
        }
    }

    function selfCheck() {
        let assertions = 0;
        function assert(condition, message) {
            assertions += 1;
            if (!condition) throw new Error('Math26 self-check: ' + message);
        }
        function close(a, b) { return Math.abs(a - b) < 1e-10; }
        function finiteTree(value) {
            if (typeof value === 'number') return Number.isFinite(value);
            return value === null || typeof value !== 'object' || Object.values(value).every(finiteTree);
        }
        assert(models.limitBand({ epsilon: 0.5, delta: 0.2 }).valid, 'limit band sufficient condition');
        assert(!models.limitBand({ epsilon: 0.05, delta: 0.5 }).valid, 'limit band rejects wide neighborhood');
        assert(close(models.secant({ a: -1, h: 0.02 }).secantSlope, -1.98), 'secant slope');
        const left = models.riemann({ n: 2, rule: 'left' });
        const right = models.riemann({ n: 2, rule: 'right' });
        const mid = models.riemann({ n: 2, rule: 'midpoint' });
        assert(close(left.sum, 0.125) && close(right.sum, 0.625) && close(mid.sum, 0.3125), 'three Riemann rules');
        assert(close(models.improper({ p: 1, R: 50 }).integral, Math.log(50)), 'logarithmic cutoff');
        assert(!models.improper({ p: 1, R: 50 }).converges && models.improper({ p: 1, R: 50 }).infiniteIntegral === null, 'cutoff differs from improper integral');
        assert(close(models.improper({ p: 2, R: 2 }).integral, 0.5), 'power cutoff');
        assert(close(models.improper({ p: 1 + 1e-12, R: 10 }).integral, Math.log(10)), 'stable cutoff near p=1');
        assert(models.vector({ a: -2, b: 2 }).w[0] === 0, 'vector addition');
        assert(models.determinant({ k: 1, s: 0 }).collapsed, 'determinant collapse');
        assert(models.determinant({ k: -1, s: -1 }).orientedArea === -1, 'oriented area');
        for (const theta of [0, 35, 90, 180]) assert(Math.abs(models.projection({ theta }).residual) < 1e-12, 'projection orthogonality');
        for (const theta of [0, 90, 180]) assert(models.eigen({ theta }).isEigenvector, 'eigen direction');
        assert(!models.eigen({ theta: 45 }).isEigenvector, 'non-eigen direction');
        assert(close(models.path({ r: 0.02, theta: 45 }).value, models.path({ r: 1, theta: 45 }).value), 'fixed-path radius independence');
        assert(models.path({ theta: 0 }).value !== models.path({ theta: 45 }).value, 'path counterexample');
        const polar = models.polar({ r: 1, theta: 30 });
        assert(close(polar.exactArea, 0.044) && close(polar.approximateArea, 0.04), 'polar exact and approximate areas');
        assert(close(models.series({ n: 2, type: 'geometric' }).sum, 0.75), 'geometric partial sum starts at k=1');
        assert(close(models.series({ n: 2, type: 'harmonic' }).sum, 1.5) && !models.series({ type: 'harmonic' }).converges, 'harmonic series');
        for (const sign of [1, -1]) {
            for (const t of [0, 45, 90, 360]) {
                const m = models.circulation({ direction: sign, t });
                assert(close(m.dot, sign) && close(m.integral, sign * 2 * Math.PI), 'radian derivative and circulation orientation');
            }
        }
        for (const kind of Object.keys(models)) {
            const low = {}, high = {}, invalid = {};
            for (const def of controls[kind]) {
                low[def.key] = def.options ? def.options[0][0] : def.min;
                high[def.key] = def.options ? def.options[def.options.length - 1][0] : def.max;
                invalid[def.key] = def.options ? 'unrecognized' : NaN;
            }
            assert(finiteTree(models[kind](low)) && finiteTree(models[kind](high)) && finiteTree(models[kind](invalid)), kind + ' finite boundaries');
            const out = {};
            for (const def of controls[kind]) if (!def.options) out[def.key] = def.max + 100;
            const clamped = models[kind](out);
            assert(controls[kind].every(def => def.options || clamped[def.key] <= def.max), kind + ' clamp');
        }
        return { passed: true, assertions, kinds: Object.keys(models) };
    }

    window.Math26 = { mount, models, selfCheck };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize, { once: true });
    else initialize();
}());

