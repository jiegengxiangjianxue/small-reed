(function () {
    'use strict';
    const NS = 'http://www.w3.org/2000/svg';
    // 蓝色实线标原对象，棕色虚线标比较对象；线型及图例亦作区分。
    const BLUE = '#175D9C', BROWN = '#9A4A14', AXIS = '#48545C';
    const defs = {
        bisect: ['二分次数 n', 0, 12, 1, 4],
        sequence: ['项数 n', 1, 40, 1, 10],
        continuity: ['点值 c', -1, 3, 0.1, 1],
        taylor: ['多项式次数 N', 0, 8, 1, 3],
        slicing: ['等分数 n', 2, 30, 1, 8],
        basis: ['基向量纵坐标 a', -1, 1, 0.05, 0.5],
        kernel: ['纵向伸缩系数 a', -1, 1, 0.05, 0.5],
        distance: ['点的纵坐标 t', -2, 3, 0.1, 1],
        jordan: ['作用次数 k', 0, 10, 1, 3],
        symplectic: ['伸缩系数 a', 0.5, 3, 0.05, 1.5],
        contraction: ['迭代次数 n', 0, 10, 1, 3],
        ode: ['初值 y₀', 0.2, 2, 0.1, 1],
        uniform: ['指数 n', 1, 40, 1, 5],
        fourier: ['正弦项数 N', 1, 12, 1, 3],
        parameter: ['参数 a', 0.25, 3, 0.05, 1]
    };
    const fmt = n => Number(n.toPrecision(5)).toString();
    const close = (a, b) => Math.abs(a - b) < 1e-9;
    function calculate(kind, value) {
        switch (kind) {
        case 'bisect': {
            let lo = 1, hi = 2;
            for (let i = 0; i < value; i++) {
                const mid = (lo + hi) / 2;
                if (mid * mid < 2) lo = mid; else hi = mid;
            }
            return {lo, hi};
        }
        case 'sequence': return {term: 1 / value, inBand: value > 10};
        case 'continuity': return {point: value, continuous: value === 1};
        case 'taylor': {
            const polynomial = x => {
                let sum = 1, term = 1;
                for (let i = 1; i <= value; i++) { term *= x / i; sum += term; }
                return sum;
            };
            return {polynomial, atOne: polynomial(1)};
        }
        case 'slicing': {
            let sum = 0;
            for (let i = 1; i <= value; i++) sum += Math.PI * (i / value) ** 2 / value;
            return {sum, exact: Math.PI / 3};
        }
        case 'basis': return {degenerate: value === 0, coordinates: value === 0 ? null : [2 - 1 / value, 1 / value]};
        case 'kernel': return {axisKernel: value === 0};
        case 'distance': return {foot: [2, 0], distance: Math.abs(value)};
        case 'jordan': return {image: [value, 1]};
        case 'symplectic': return {v: [value, 1 / value], w: [0, 1 / value], area: value * (1 / value), length: Math.hypot(value, 1 / value)};
        case 'contraction': return {x: 1 - 3 ** (-value), error: 3 ** (-value)};
        case 'ode': return {atOne: value * Math.E};
        case 'uniform': return {restricted: 0.8 ** value, supremum: 1};
        case 'fourier': {
            const sum = x => {
                let total = 0;
                for (let k = 1; k <= value; k++) total += Math.sin((2 * k - 1) * x) / (2 * k - 1);
                return 4 * total / Math.PI;
            };
            return {sum};
        }
        case 'parameter': return {whole: 1 / value, tail: Math.exp(-5 * value) / value, partial: (1 - Math.exp(-5 * value)) / value};
        default: throw new Error('不支持的图形模型：' + kind);
        }
    }
    function element(tag, attributes, text) {
        const node = document.createElementNS(NS, tag);
        Object.entries(attributes || {}).forEach(([key, value]) => node.setAttribute(key, String(value)));
        if (text !== undefined) node.textContent = text;
        return node;
    }
    function draw(svg, kind, value, result) {
        while (svg.firstChild) svg.removeChild(svg.firstChild);
        const bounds = {
            bisect: [0.9, 2.1, -0.8, 1.2], sequence: [0, 41, -0.2, 1.1],
            continuity: [-1, 3, -1.2, 3.2], taylor: [-1, 1, 0, 3],
            slicing: [0, 1, 0, 3.3], basis: [-0.5, 2.5, -1.2, 1.4],
            kernel: [-0.3, 1.3, -1.3, 1.3], distance: [-0.5, 3, -2.5, 3.5],
            jordan: [-0.5, 10.5, -0.3, 1.6], symplectic: [-0.5, 3.3, -0.3, 2.3],
            contraction: [-0.1, 1.15, -0.3, 1.2], ode: [0, 1, 0, 5.8],
            uniform: [0, 1, -0.1, 1.15], fourier: [-Math.PI, Math.PI, -1.7, 1.7],
            parameter: [0, 5, 0, 1.1]
        }[kind];
        const [xmin, xmax, ymin, ymax] = bounds;
        const X = x => 54 + (x - xmin) * 466 / (xmax - xmin);
        const Y = y => 268 - (y - ymin) * 212 / (ymax - ymin);
        const line = (x1, y1, x2, y2, color, dash, width) => svg.appendChild(element('line', {
            x1: X(x1), y1: Y(y1), x2: X(x2), y2: Y(y2), stroke: color,
            'stroke-width': width || 3, ...(dash ? {'stroke-dasharray': '8 5'} : {})
        }));
        const label = (x, y, text) => svg.appendChild(element('text', {x, y, fill: '#243631', 'font-size': 16}, text));
        const dot = (x, y, color, hollow) => svg.appendChild(element('circle', {
            cx: X(x), cy: Y(y), r: 5, fill: hollow ? '#fff' : color, stroke: color, 'stroke-width': 2.5
        }));
        const poly = (points, color, dash) => svg.appendChild(element('polyline', {
            points: points.map(p => X(p[0]) + ',' + Y(p[1])).join(' '), fill: 'none', stroke: color,
            'stroke-width': 3, 'stroke-linejoin': 'round', ...(dash ? {'stroke-dasharray': '8 5'} : {})
        }));
        const curve = (fn, start, end, color, dash) => {
            const points = [];
            for (let i = 0; i <= 120; i++) { const x = start + (end - start) * i / 120; points.push([x, fn(x)]); }
            poly(points, color, dash);
        };
        const vector = (x, y, color, dash) => {
            line(0, 0, x, y, color, dash);
            dot(x, y, color, false);
        };
        if (ymin <= 0 && ymax >= 0) line(xmin, 0, xmax, 0, AXIS, false, 1);
        if (xmin <= 0 && xmax >= 0) line(0, ymin, 0, ymax, AXIS, false, 1);
        const legends = {
            bisect: ['当前区间', '目标 √2'], sequence: ['数列项', '误差带边界'],
            continuity: ['函数及实点', '极限位置'], taylor: ['原函数', '多项式'],
            slicing: ['截面积曲线', '右端矩形'], basis: ['基向量', '目标向量'],
            kernel: ['变换后方形', '原单位方形'], distance: ['点与垂线', '目标直线'],
            jordan: ['作用后向量', '初始向量'], symplectic: ['变换后向量', '原向量'],
            contraction: ['当前迭代值', '不动点'], ode: ['解 y', '导数 y′'],
            uniform: ['函数 xⁿ', '区间界 0.8'], fourier: ['有限正弦和', '分段方波'],
            parameter: ['被积函数', '截断位置']
        }[kind];
        svg.appendChild(element('line', {x1: 55, y1: 22, x2: 88, y2: 22, stroke: BLUE, 'stroke-width': 3}));
        label(94, 27, legends[0]);
        svg.appendChild(element('line', {x1: 275, y1: 22, x2: 308, y2: 22, stroke: BROWN, 'stroke-width': 3, 'stroke-dasharray': '8 5'}));
        label(314, 27, legends[1]);
        switch (kind) {
        case 'bisect':
            line(result.lo, 0, result.hi, 0, BLUE, false, 6); dot(result.lo, 0, BLUE); dot(result.hi, 0, BLUE);
            line(Math.SQRT2, -0.35, Math.SQRT2, 0.6, BROWN, true); label(55, 300, '视窗：1 至 2 附近'); break;
        case 'sequence':
            line(0, 0.1, 41, 0.1, BROWN, true); line(0, -0.1, 41, -0.1, BROWN, true);
            for (let n = 1; n <= value; n++) dot(n, 1 / n, BLUE); break;
        case 'continuity':
            line(-1, -1, 3, 3, BLUE); dot(1, 1, BROWN, true); dot(1, value, BLUE); break;
        case 'taylor': curve(Math.exp, -1, 1, BLUE); curve(result.polynomial, -1, 1, BROWN, true); break;
        case 'slicing':
            curve(x => Math.PI * x * x, 0, 1, BLUE);
            for (let i = 1; i <= value; i++) {
                const left = (i - 1) / value, right = i / value, height = Math.PI * right * right;
                poly([[left, 0], [left, height], [right, height], [right, 0]], BROWN, true);
            } break;
        case 'basis': vector(1, 0, BLUE); vector(1, value, BLUE); vector(2, 1, BROWN, true); break;
        case 'kernel':
            poly([[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]], BROWN, true);
            poly([[0, 0], [1, 0], [1, value], [0, value], [0, 0]], BLUE); break;
        case 'distance':
            line(xmin, 0, xmax, 0, BROWN, true); line(2, 0, 2, value, BLUE); dot(2, value, BLUE); dot(2, 0, BLUE, true); break;
        case 'jordan': vector(0, 1, BROWN, true); vector(value, 1, BLUE); break;
        case 'symplectic':
            vector(1, 1, BROWN, true); vector(0, 1, BROWN, true);
            vector(value, 1 / value, BLUE); vector(0, 1 / value, BLUE); break;
        case 'contraction':
            line(0, 0, result.x, 0, BLUE, false, 5); dot(result.x, 0, BLUE); line(1, -0.2, 1, 0.8, BROWN, true); break;
        case 'ode':
            curve(x => value * Math.exp(x), 0, 1, BLUE);
            curve(x => value * Math.exp(x), 0, 1, BROWN, true);
            dot(0, value, BLUE); break;
        case 'uniform': curve(x => x ** value, 0, 1, BLUE); line(0.8, -0.1, 0.8, 1.1, BROWN, true); break;
        case 'fourier':
            curve(result.sum, -Math.PI, Math.PI, BLUE);
            line(-Math.PI, -1, 0, -1, BROWN, true); line(0, 1, Math.PI, 1, BROWN, true); dot(0, 0, BROWN); break;
        case 'parameter': curve(x => Math.exp(-value * x), 0, 5, BLUE); line(5, 0, 5, Math.exp(-5 * value), BROWN, true); break;
        }
    }
    function describe(kind, value, r) {
        switch (kind) {
        case 'bisect': return 'n = ' + value + '；当前区间 [' + fmt(r.lo) + ', ' + fmt(r.hi) + ']，端点平方分别为 ' + fmt(r.lo ** 2) + '、' + fmt(r.hi ** 2) + '。';
        case 'sequence': return 'n = ' + value + '；当前项 ' + fmt(r.term) + '；' + (r.inBand ? '严格进入误差带' : value === 10 ? '位于误差带边界' : '尚未进入误差带') + '。';
        case 'continuity': return 'c = ' + fmt(value) + '；极限为 1，点值为 ' + fmt(r.point) + '；' + (r.continuous ? '在 x = 1 连续' : '在 x = 1 为可去间断') + '。空心为极限位置，实心为函数值。';
        case 'taylor': return 'N = ' + value + '；在 x = 1 处，多项式值约 ' + fmt(r.atOne) + '，原函数值约 ' + fmt(Math.E) + '。';
        case 'slicing': return 'n = ' + value + '；右端矩形和约 ' + fmt(r.sum) + '；精确体积 π⁄3 约 ' + fmt(r.exact) + '。';
        case 'basis': return 'a = ' + fmt(value) + '；' + (r.degenerate ? '两向量共线，不构成基，目标向量不能由它们线性表示。' : '目标向量坐标为 (' + fmt(r.coordinates[0]) + ', ' + fmt(r.coordinates[1]) + ')。接近零时坐标可能很大，图只显示基向量与目标向量。');
        case 'kernel': return 'a = ' + fmt(value) + '；' + (r.axisKernel ? '核为 y 轴，方形退化为线段。' : '核仅含零向量。') + ' 图中虚线为原单位方形。';
        case 'distance': return 't = ' + fmt(value) + '；垂足 (2, 0)，距离 ' + fmt(r.distance) + '。这是三维点面距离公式的二维截面。';
        case 'jordan': return 'k = ' + value + '；J 的 k 次作用将 e₂ 变为 (' + value + ', 1)。e₂ 不是特征向量；理论延伸。';
        case 'symplectic': return 'a = ' + fmt(value) + '；变换后行列式为 ' + fmt(r.area) + '，v 的欧氏长度为 ' + fmt(r.length) + '，原长度为 √2；理论延伸。';
        case 'contraction': return 'n = ' + value + '；迭代值 ' + fmt(r.x) + '，不动点为 1，误差 ' + fmt(r.error) + '；理论延伸。';
        case 'ode': return 'y₀ = ' + fmt(value) + '；y(1) = y′(1) ≈ ' + fmt(r.atOne) + '。解与导数两曲线完全重合，虚线叠在实线上。';
        case 'uniform': return 'n = ' + value + '；在 [0, 0.8] 上的最大误差为 ' + fmt(r.restricted) + '。在 [0, 1) 上误差最小上界恒为 1，端点不属于区间，故未取到，不一致收敛。';
        case 'fourier': return 'N = ' + value + '；有限正弦和在 0 处为 0，即跳点两侧极限的中值。有限和不等于方波的所有点值。';
        case 'parameter': return 'a = ' + fmt(value) + '；[0, 5] 截断积分约 ' + fmt(r.partial) + '，尾量约 ' + fmt(r.tail) + '，全积分约 ' + fmt(r.whole) + '。a ≥ 0.25 时被积函数受 e⁻⁰·²⁵ˣ 支配。';
        default: throw new Error('未知模型');
        }
    }
    function check() {
        let assertions = 0;
        const failures = [];
        function assert(name, condition) { assertions++; if (!condition) failures.push(name); }
        let b = calculate('bisect', 8);
        assert('bisect: 8 次后平方夹住 2', b.lo ** 2 <= 2 && b.hi ** 2 >= 2 && close(b.hi - b.lo, 1 / 256));
        assert('sequence: 第 10 项是边界，第 11 项在内', !calculate('sequence', 10).inBand && calculate('sequence', 11).inBand && close(calculate('sequence', 11).term, 1 / 11));
        assert('continuity: 点值为 1 才连续', calculate('continuity', 1).continuous && !calculate('continuity', 2).continuous);
        assert('taylor: 二次多项式在 1 处为 2.5', close(calculate('taylor', 2).atOne, 2.5));
        assert('slicing: 两等分右端和为 5π⁄8', close(calculate('slicing', 2).sum, 5 * Math.PI / 8));
        let basis = calculate('basis', 0.5);
        assert('basis: 坐标复原目标且零值退化', close(basis.coordinates[0] + basis.coordinates[1], 2) && close(0.5 * basis.coordinates[1], 1) && calculate('basis', 0).degenerate);
        assert('kernel: 仅零系数有非零核', calculate('kernel', 0).axisKernel && !calculate('kernel', -1).axisKernel);
        assert('distance: 负高度之距离', close(calculate('distance', -2).distance, 2) && calculate('distance', -2).foot[0] === 2);
        assert('jordan: 三次作用结果为 (3,1)', calculate('jordan', 3).image[0] === 3 && calculate('jordan', 3).image[1] === 1);
        let sym = calculate('symplectic', 2);
        assert('symplectic: 行列式为 1 且长度改变', close(sym.v[0] * sym.w[1] - sym.v[1] * sym.w[0], 1) && !close(sym.length, Math.SQRT2));
        let contraction = calculate('contraction', 2);
        assert('contraction: 第二次迭代为 8⁄9', close(contraction.x, 8 / 9) && close(contraction.error, 1 / 9));
        assert('ode: 初值 2 时 y(1)=2e', close(calculate('ode', 2).atOne, 2 * Math.E));
        let uniform = calculate('uniform', 2);
        assert('uniform: 两次方限制误差 0.64', close(uniform.restricted, 0.64) && uniform.supremum === 1);
        assert('fourier: 一项在 π⁄2 处为 4⁄π', close(calculate('fourier', 1).sum(Math.PI / 2), 4 / Math.PI) && close(calculate('fourier', 3).sum(0), 0));
        let parameter = calculate('parameter', 2);
        assert('parameter: 截断与尾量之和为 1⁄2', close(parameter.partial + parameter.tail, 0.5) && close(parameter.tail, Math.exp(-10) / 2));
        return {passed: failures.length === 0, assertions, failures};
    }
    function mount(root) {
        const kind = root.getAttribute('data-model');
        const def = defs[kind];
        if (!def) throw new Error('不支持的图形模型：' + kind);
        const svg = element('svg', {viewBox: '0 0 560 320', role: 'img', 'aria-label': def[0] + '互动图'});
        const label = document.createElement('label');
        const title = document.createElement('span');
        title.textContent = def[0] + '：';
        const input = document.createElement('input');
        input.type = 'range'; input.min = String(def[1]); input.max = String(def[2]);
        input.step = String(def[3]); input.value = String(def[4]);
        const live = document.createElement('p');
        live.className = 'live27'; live.setAttribute('aria-live', 'polite');
        label.appendChild(title); label.appendChild(input);
        root.appendChild(svg); root.appendChild(label); root.appendChild(live);
        function update() {
            let value = input.value === '' ? NaN : Number(input.value);
            let error = '';
            if (!Number.isFinite(value) || value < def[1] || value > def[2] || Math.abs((value - def[1]) / def[3] - Math.round((value - def[1]) / def[3])) > 1e-7) {
                value = def[4]; input.value = String(value);
                error = '参数无效或超出范围，已恢复默认值。';
            }
            if (Math.abs(value) < 1e-12) value = 0;
            const result = calculate(kind, value);
            draw(svg, kind, value, result);
            live.textContent = error + describe(kind, value, result);
        }
        input.addEventListener('input', () => {
            try { update(); } catch (error) { live.textContent = '图形更新失败：' + String(error.message || error); }
        });
        update();
    }
    function initialize() {
        document.querySelectorAll('.plot27[data-model]').forEach(root => {
            try { mount(root); if (root.previousElementSibling) root.previousElementSibling.classList.add('math-lab-fallback-hidden'); } catch (error) {
                const message = document.createElement('p');
                message.className = 'live27'; message.setAttribute('aria-live', 'polite');
                message.textContent = '图形加载失败：' + String(error.message || error);
                root.appendChild(message);
            }
        });
    }
    window.More27 = {check};
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize, {once: true});
    else initialize();
}());
