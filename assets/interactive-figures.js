(() => {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const INK = '#243631';
  const ACCENT = '#176854';
  const ALT = '#9a4a14';
  const AXIS = '#728278';
  const defs = {
    limit: {label: '靠近点的距离 δ', min: 0.05, max: 1, step: 0.05, value: 0.5},
    derivative: {label: '切点 x₀', min: -1.5, max: 1.5, step: 0.1, value: 0.5},
    integral: {label: '分割数 n', min: 2, max: 20, step: 1, value: 6},
    series: {label: '部分和项数 n', min: 1, max: 30, step: 1, value: 8},
    matrix: {label: '伸缩系数 a', min: 0.4, max: 2.5, step: 0.1, value: 1.5},
    'linear-map': {label: '核向量倍数 t', min: -2, max: 2, step: 0.1, value: 1},
    basis: {label: '剪切参数 k', min: 0, max: 1.5, step: 0.1, value: 0.5},
    geometry: {label: '点的纵坐标 t', min: -2, max: 2, step: 0.1, value: 1},
    linear: {label: '斜率 m', min: -2, max: 2, step: 0.1, value: 1},
    quadratic: {label: '系数 a', min: 0.2, max: 2, step: 0.1, value: 1},
    set: {label: '区间上界 c', min: 0.5, max: 3, step: 0.1, value: 1.5},
    structure: {label: '查看层级', min: 1, max: 3, step: 1, value: 3}
  };

  const create = (tag, attrs = {}, text) => {
    const node = document.createElementNS(NS, tag);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, String(value)));
    if (text !== undefined) node.textContent = text;
    return node;
  };

  const text = (svg, x, y, value, size = 16) => svg.appendChild(create('text', {
    x, y, fill: INK, 'font-size': size
  }, value));

  const number = value => Number(value.toPrecision(5)).toString();
  const close = (a, b) => Math.abs(a - b) < 1e-9;

  function frame(svg, bounds) {
    const [xmin, xmax, ymin, ymax] = bounds;
    const X = x => 54 + (x - xmin) * 466 / (xmax - xmin);
    const Y = y => 268 - (y - ymin) * 208 / (ymax - ymin);
    const line = (x1, y1, x2, y2, color = AXIS, width = 1, dash = '') => {
      const attrs = {x1: X(x1), y1: Y(y1), x2: X(x2), y2: Y(y2), stroke: color, 'stroke-width': width};
      if (dash) attrs['stroke-dasharray'] = dash;
      svg.appendChild(create('line', attrs));
    };
    const polyline = (points, color = ACCENT, width = 3, dash = '') => {
      const attrs = {points: points.map(([x, y]) => `${X(x)},${Y(y)}`).join(' '), fill: 'none', stroke: color, 'stroke-width': width, 'stroke-linejoin': 'round'};
      if (dash) attrs['stroke-dasharray'] = dash;
      svg.appendChild(create('polyline', attrs));
    };
    const curve = (fn, start, end, color = ACCENT, width = 3, dash = '') => {
      const points = [];
      for (let i = 0; i <= 120; i += 1) {
        const x = start + (end - start) * i / 120;
        const y = fn(x);
        if (Number.isFinite(y)) points.push([x, y]);
      }
      polyline(points, color, width, dash);
    };
    const point = (x, y, color = ACCENT, hollow = false) => svg.appendChild(create('circle', {
      cx: X(x), cy: Y(y), r: 5, fill: hollow ? '#fff' : color, stroke: color, 'stroke-width': 2
    }));
    if (ymin <= 0 && ymax >= 0) line(xmin, 0, xmax, 0);
    if (xmin <= 0 && xmax >= 0) line(0, ymin, 0, ymax);
    return {X, Y, line, polyline, curve, point};
  }

  function draw(svg, kind, value) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    svg.setAttribute('viewBox', '0 0 560 320');
    svg.setAttribute('role', 'img');
    const drawMap = {
      limit: () => {
        const g = frame(svg, [-1.2, 1.2, 0, 2.2]);
        g.curve(x => x * x + 1, -1.2, 1.2);
        g.line(0, 0, 0, 2, ALT, 2, '7 5');
        g.line(value, 0, value, value * value + 1, ALT, 2, '7 5');
        g.point(value, value * value + 1);
        g.point(0, 1, ALT, true);
        text(svg, 70, 42, 'f(x)=x²+1，x→0');
      },
      derivative: () => {
        const g = frame(svg, [-2, 2, -1, 4]);
        g.curve(x => x * x, -2, 2);
        const y0 = value * value;
        const slope = 2 * value;
        g.line(-2, y0 + slope * (-2 - value), 2, y0 + slope * (2 - value), ALT, 2, '7 5');
        g.point(value, y0);
        text(svg, 70, 42, 'f(x)=x²，切线斜率 f′(x₀)=2x₀');
      },
      integral: () => {
        const g = frame(svg, [0, 1, 0, 1.2]);
        g.curve(x => x * x, 0, 1);
        for (let i = 1; i <= value; i += 1) {
          const left = (i - 1) / value;
          const right = i / value;
          const height = right * right;
          svg.appendChild(create('rect', {
            x: g.X(left), y: g.Y(height), width: g.X(right) - g.X(left), height: g.Y(0) - g.Y(height),
            fill: 'none', stroke: ALT, 'stroke-width': 1.5, 'stroke-dasharray': '5 4'
          }));
        }
        text(svg, 70, 42, '右端矩形和逼近 ∫₀¹x²dx');
      },
      series: () => {
        const g = frame(svg, [0, 30, 0, 2]);
        const points = [];
        let sum = 0;
        for (let n = 1; n <= value; n += 1) {
          sum += 1 / (n * n);
          points.push([n, sum]);
        }
        g.line(0, Math.PI * Math.PI / 6, 30, Math.PI * Math.PI / 6, ALT, 2, '7 5');
        g.polyline(points);
        points.forEach(([x, y]) => g.point(x, y));
        text(svg, 70, 42, 'Σₖ₌₁ⁿ1/k²，极限 π²/6');
      },
      'linear-map': () => {
        const origin = {x: 140, y: 210};
        const point = {x: origin.x, y: origin.y - 32 * value};
        const drawLine = (x1, y1, x2, y2, color = AXIS, width = 2, dash = '') => {
          const attrs = {x1, y1, x2, y2, stroke: color, 'stroke-width': width};
          if (dash) attrs['stroke-dasharray'] = dash;
          svg.appendChild(create('line', attrs));
        };
        drawLine(origin.x, origin.y, 202, 241);
        drawLine(origin.x, origin.y, 140, 136);
        drawLine(origin.x, origin.y, 78, 241);
        drawLine(origin.x, 135, origin.x, 285, ALT, 2, '6 5');
        drawLine(origin.x, origin.y, point.x, point.y, ACCENT, 4);
        svg.appendChild(create('circle', {cx: point.x, cy: point.y, r: 6, fill: ACCENT}));
        text(svg, 92, 290, `p=t(-1,1,-1), t=${number(value)}`, 13);
        text(svg, 92, 126, '输入空间 R³', 14);
        text(svg, 93, 240, 'x', 12);
        text(svg, 144, 140, 'y', 12);
        text(svg, 73, 240, 'z', 12);
        drawLine(origin.x + 72, 164, 326, 164, ALT, 2);
        text(svg, 278, 153, 'T', 14);
        const imageOrigin = {x: 420, y: 220};
        drawLine(imageOrigin.x, imageOrigin.y, 480, imageOrigin.y);
        drawLine(imageOrigin.x, imageOrigin.y, imageOrigin.x, 160);
        drawLine(imageOrigin.x, imageOrigin.y, 468, imageOrigin.y, ACCENT, 3);
        drawLine(imageOrigin.x, imageOrigin.y, 468, 172, ALT, 3);
        drawLine(imageOrigin.x, imageOrigin.y, imageOrigin.x, 172, INK, 3);
        svg.appendChild(create('circle', {cx: imageOrigin.x, cy: imageOrigin.y, r: 5, fill: '#fff', stroke: INK, 'stroke-width': 2}));
        text(svg, 377, 150, '陪域 R²', 14);
        text(svg, 350, 290, 'T(p)=(0,0)；Im T=R²', 13);
        text(svg, 70, 42, 'T(x,y,z)=(x+y,y+z)');
      },
      matrix: () => {
        const g = frame(svg, [-0.2, 2.8, -0.2, 2.8]);
        const square = [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]];
        g.polyline(square, ALT, 2, '7 5');
        g.polyline(square.map(([x, y]) => [value * x, y / value]));
        text(svg, 70, 42, `diag(a,1/a)，det=1，a=${number(value)}`);
      },
      basis: () => {
        const g = frame(svg, [-0.4, 2.8, -0.3, 1.7]);
        const u = [1, 0];
        const v = [value, 1];
        const point = [2, 1];
        g.polyline([[0, 0], u, point, v, [0, 0]], ALT, 1.5, '7 5');
        g.line(0, 0, u[0], u[1], ALT, 3);
        g.line(0, 0, v[0], v[1], ACCENT, 3);
        g.line(0, 0, point[0], point[1], INK, 3);
        g.point(u[0], u[1], ALT);
        g.point(v[0], v[1]);
        g.point(point[0], point[1], INK);
        text(svg, 70, 42, `u=(1,0)，v=(${number(value)},1)，p=(2,1)`);
      },
      geometry: () => {
        const g = frame(svg, [-1, 3, -2.5, 2.5]);
        g.line(-1, 0, 3, 0, ALT, 2, '7 5');
        g.line(2, 0, 2, value);
        g.point(2, value);
        g.point(2, 0, ALT, true);
        text(svg, 70, 42, `点 P=(2,${number(value)}) 到 x 轴的距离`);
      },
      linear: () => {
        const g = frame(svg, [-2, 2, -2.5, 2.5]);
        g.curve(x => value * x + 0.5, -2, 2);
        g.point(1, value + 0.5);
        text(svg, 70, 42, `y=${number(value)}x+0.5`);
      },
      quadratic: () => {
        const g = frame(svg, [-2, 2, -1, 4.5]);
        g.curve(x => value * x * x, -2, 2);
        g.point(0, 0);
        text(svg, 70, 42, `y=${number(value)}x²`);
      },
      set: () => {
        const g = frame(svg, [0, 3.2, -1, 1]);
        g.line(0, 0, 3.2, 0, AXIS, 2);
        g.line(0, -0.08, 0, 0.08, AXIS, 2);
        g.line(value, -0.15, value, 0.15, ALT, 3, '7 5');
        svg.appendChild(create('line', {x1: g.X(0), y1: g.Y(0), x2: g.X(value), y2: g.Y(0), stroke: ACCENT, 'stroke-width': 8}));
        g.point(0, 0, ACCENT, false);
        g.point(value, 0, ALT, true);
        text(svg, 70, 42, `区间 [0,c)，c=${number(value)}；右端空心`);
      },
      structure: () => {
        const levels = [
          ['题目对象', '先圈出题目要求研究的对象'],
          ['已知条件', '再逐条核对定义域、条件与范围'],
          ['求解目标', '最后把结论写回题目要求的量']
        ];
        const shown = levels.slice(0, value);
        shown.forEach((item, index) => {
          const y = 78 + index * 66;
          svg.appendChild(create('rect', {x: 80, y, width: 400, height: 44, fill: index === value - 1 ? '#f0f5f2' : '#fff', stroke: index === value - 1 ? ACCENT : AXIS, 'stroke-width': 2}));
          svg.appendChild(create('text', {x: 100, y: y + 19, fill: INK, 'font-size': 15}, item[0]));
          svg.appendChild(create('text', {x: 210, y: y + 19, fill: INK, 'font-size': 13}, item[1]));
        });
        text(svg, 70, 42, '结构示意：不补造缺失题干');
      }
    };
    (drawMap[kind] || drawMap.limit)();
  }

  function describe(kind, value) {
    switch (kind) {
      case 'limit': return `δ=${number(value)}；取 x=δ 时，f(x)=${number(value * value + 1)}，继续缩小 δ，函数值趋近 1。`;
      case 'derivative': return `x₀=${number(value)}；切线斜率为 ${number(2 * value)}，切点为 (${number(value)},${number(value * value)})。`;
      case 'integral': {
        let sum = 0;
        for (let i = 1; i <= value; i += 1) sum += (i / value) ** 2 / value;
        return `n=${value}；右端矩形和约 ${number(sum)}，精确值为 1/3；分割越细，才有机会讨论极限。`;
      }
      case 'series': {
        let sum = 0;
        for (let i = 1; i <= value; i += 1) sum += 1 / (i * i);
        return `n=${value}；部分和约 ${number(sum)}，目标极限 π²/6≈${number(Math.PI * Math.PI / 6)}；有限项不等于极限。`;
      }
      case 'matrix': return `a=${number(value)}；两个方向分别乘 a 与 1/a，行列式为 1，单位正方形面积保持。`;
      case 'linear-map': return `t=${number(value)}；p=t(−1,1,−1)∈ker T，T(p)=(0,0)；两个标准向量的像张成 R²。`;
      case 'basis': return `k=${number(value)}；u=(1,0)、v=(k,1)、p=(2,1)，p=(2−k)u+v，因此基下坐标为 (${number(2 - value)},1)。`;
      case 'geometry': return `t=${number(value)}；垂足为 (2,0)，距离为 ${number(Math.abs(value))}。`;
      case 'linear': return `m=${number(value)}；在 x=1 处 y=${number(value + 0.5)}，改变斜率会改变直线方向。`;
      case 'quadratic': return `a=${number(value)}；顶点仍在原点，a 越大，曲线越窄。`;
      case 'set': return `c=${number(value)}；图示集合为 [0,c)，右端点不属于集合；上界与最大值要分开判断。`;
      case 'structure': return `已展开 ${value}/3 层；这张图只整理题意结构，不补造题干、数据或答案。`;
      default: return `参数=${number(value)}；请回正文核对模型条件。`;
    }
  }

  function mount(root) {
    const kind = root.dataset.visualKind;
    const def = defs[kind] || defs.limit;
    const title = root.dataset.visualTitle || '伴读图';
    const fallback = root.querySelector('.interactive-figure-fallback');
    const fallbackNote = root.querySelector('.interactive-figure-fallback-note');
    const svg = document.createElementNS(NS, 'svg');
    svg.classList.add('interactive-figure-svg');
    svg.setAttribute('aria-label', `${title}参数图`);
    const control = document.createElement('div');
    control.className = 'interactive-figure-control';
    const label = document.createElement('label');
    label.textContent = `${def.label}：`;
    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(def.min);
    input.max = String(def.max);
    input.step = String(def.step);
    input.value = String(def.value);
    const output = document.createElement('output');
    output.className = 'interactive-figure-value';
    output.textContent = String(def.value);
    label.append(input, output);
    control.append(label);
    const live = document.createElement('p');
    live.className = 'interactive-figure-live';
    live.setAttribute('aria-live', 'polite');
    live.setAttribute('aria-atomic', 'true');
    root.append(svg, control, live);
    root.classList.add('interactive-figure-ready');
    fallback?.remove();
    if (fallbackNote) fallbackNote.hidden = true;
    const update = () => {
      const value = Number(input.value);
      if (!Number.isFinite(value) || value < def.min || value > def.max) return;
      output.textContent = number(value);
      draw(svg, kind, value);
      live.textContent = describe(kind, value);
    };
    input.addEventListener('input', update);
    update();
  }

  const initialize = () => {
    document.querySelectorAll('.interactive-figure[data-visual-kind]').forEach(root => {
      try {
        mount(root);
      } catch (error) {
        const live = document.createElement('p');
        live.className = 'interactive-figure-live';
        live.textContent = `图形加载失败：${String(error.message || error)}`;
        root.append(live);
      }
    });
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize, {once: true});
  else initialize();
})();
