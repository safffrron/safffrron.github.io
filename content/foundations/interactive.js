export function init(article) {
  setupMap(article.querySelector('#study-map'));
  setupPicker(article.querySelector('#study-picker'));
}

function setupMap(figure) {
  const frame = figure.querySelector('.map-window');
  const canvas = figure.querySelector('.map-canvas');
  const svg = canvas.querySelector('svg');
  const nodes = new Map();
  for (const link of canvas.querySelectorAll('a')) {
    const id = link.hash.split('/').pop();
    nodes.set(id, link);
    link.addEventListener('click', event => {
      if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
        history.replaceState(null, '', '#blogs/if-i-could-start-over/map');
      }
    });
  }

  // Rows follow the original diagram, with space for the long cross-subject links.
  const layout = [
    ['algorithms', 'calculus', 'linear-algebra'],
    ['optimisation', 'analysis', 'probability'],
    ['gpu', 'theory', 'information'],
    [null, 'ml', 'dynamics'],
    ['efficiency', 'generative', 'rl'],
    [null, 'world'],
    [null, 'capstone']
  ];
  layout.forEach((row, y) => row.forEach((name, x) => {
    if (name) nodes.get(name).style.gridArea = (y + 1) + ' / ' + (x + 1);
  }));

  // Extra lanes run between columns or along the outside of the diagram.
  const edges = [
    ['algorithms', 'gpu', 'left'],
    ['calculus', 'optimisation'], ['linear-algebra', 'optimisation'],
    ['calculus', 'probability'], ['linear-algebra', 'probability'],
    ['calculus', 'dynamics', 'right'], ['linear-algebra', 'dynamics', 'right'],
    ['optimisation', 'gpu'], ['optimisation', 'ml', 'innerLeft'],
    ['analysis', 'theory'], ['probability', 'theory'], ['probability', 'information'],
    ['probability', 'ml', 'innerRight'], ['gpu', 'efficiency'],
    ['theory', 'ml'], ['information', 'generative', 'innerRight'],
    ['ml', 'efficiency'], ['ml', 'generative'], ['ml', 'rl'], ['dynamics', 'rl'],
    ['generative', 'world'], ['rl', 'world'], ['efficiency', 'capstone', 'lowerLeft'], ['world', 'capstone']
  ];
  for (const id of ['efficiency', 'world', 'capstone']) nodes.get(id).classList.add('destination');

  const optional = new Set(['optimisation/gpu', 'analysis/theory', 'theory/ml', 'dynamics/rl']);
  const paths = edges.map(([from, to]) => {
    const path = document.createElementNS(svg.namespaceURI, 'path');
    if (optional.has(from + '/' + to)) path.setAttribute('stroke-dasharray', '3 2');
    svg.append(path);
    return path;
  });
  function renderEdges() {
    if (!canvas.offsetWidth) return;
    const bounds = canvas.getBoundingClientRect();
    const boxes = {};
    for (const [id, element] of nodes) {
      const rect = element.getBoundingClientRect();
      boxes[id] = {
        x: rect.left - bounds.left + rect.width / 2,
        top: rect.top - bounds.top, bottom: rect.bottom - bounds.top,
        left: rect.left - bounds.left, right: rect.right - bounds.left
      };
    }
    const gap = (boxes.analysis.top - boxes.calculus.bottom) / 2;
    const lanes = {
      left: boxes.algorithms.left / 2,
      lowerLeft: boxes.efficiency.x,
      right: (bounds.width + boxes.probability.right) / 2,
      innerLeft: (boxes.algorithms.right + boxes.calculus.left) / 2,
      innerRight: (boxes.calculus.right + boxes.probability.left) / 2
    };
    edges.forEach(([from, to, lane], i) => {
      const a = boxes[from], b = boxes[to];
      // Give incoming arrows separate ports, including the optional prerequisites.
      const incoming = edges.filter(edge => edge[1] === to);
      const outgoing = edges.filter(edge => edge[0] === from);
      const port = (box, list) => box.x + (box.right - box.left) *
        ((list.indexOf(edges[i]) + 1) / (list.length + 1) - .5);
      const x = port(a, outgoing), end = port(b, incoming);
      const y = a.bottom, stop = b.top - 2;
      let d = 'M' + x + ' ' + y;
      if (lane) {
        const mid = lanes[lane];
        const turn = y + gap * (lane === 'right' ? 1.5 : .65);
        const exit = b.top - gap * (lane === 'innerRight' ? 1.3 : .7);
        d += ' V' + turn + ' H' + mid + ' V' + exit + ' H' + end + ' V' + stop;
      } else {
        const mid = (y + stop) / 2;
        d += ' C' + x + ' ' + mid + ' ' + end + ' ' + mid + ' ' + end + ' ' + stop;
      }
      paths[i].setAttribute('d', d + ' m-3 -4 l3 4 3 -4');
    });
  }
  new ResizeObserver(renderEdges).observe(canvas);
  renderEdges();

  const buttons = figure.querySelectorAll('[data-path]');
  for (const button of buttons) {
    button.onclick = () => {
      const chosen = button.dataset.path;
      for (const other of buttons) other.setAttribute('aria-pressed', other === button);
      const visible = new Set(['capstone']);
      function addParents(id) {
        if (visible.has(id)) return;
        visible.add(id);
        for (const [parent, child] of edges) if (child === id) addParents(parent);
      }
      if (chosen !== 'all') addParents(chosen);
      const dim = id => chosen !== 'all' && !visible.has(id);
      for (const [id, link] of nodes) link.classList.toggle('off-path', dim(id));
      edges.forEach(([a, b], i) => paths[i].classList.toggle('off-path', dim(a) || dim(b)));
    };
  }
  let zoom = 100;
  const reset = figure.querySelector('[data-zoom="0"]');
  for (const button of figure.querySelectorAll('[data-zoom]')) {
    button.onclick = () => {
      const x = (frame.scrollLeft + frame.clientWidth / 2) / frame.scrollWidth;
      const y = (frame.scrollTop + frame.clientHeight / 2) / frame.scrollHeight;
      const step = Number(button.dataset.zoom);
      zoom = step ? zoom + 25 * step : 100;
      canvas.style.setProperty('--scale', zoom / 100);
      reset.textContent = zoom + '%';
      figure.querySelector('[data-zoom="-1"]').disabled = zoom <= 75;
      figure.querySelector('[data-zoom="1"]').disabled = zoom >= 200;
      frame.scrollLeft = step ? x * frame.scrollWidth - frame.clientWidth / 2 : 0;
      frame.scrollTop = step ? y * frame.scrollHeight - frame.clientHeight / 2 : 0;
    };
  }
}

// Public Knowledge Base snapshot: topic ID, title, subject, study guide or puzzle goal.
function setupPicker(panel) {
  const select = panel.querySelector('select');
  const draw = panel.querySelector('button');
  const title = panel.querySelector('.draw-title');
  const video = panel.querySelector('.draw-video');
  async function load() {
    draw.disabled = true;
    try {
      const response = await fetch(new URL('./topics.json', import.meta.url));
      if (!response.ok) throw Error(response.status);
      const topics = await response.json();
      const subjects = [...new Set(topics.map(topic => topic[2]))].sort();
      for (const subject of subjects) select.add(new Option(subject, subject));
      select.disabled = false;
      let pool = [];
      let last;
      function pick() {
        if (!pool.length) {
          pool = topics.filter(topic => !select.value || topic[2] === select.value);
        }
        let index = Math.floor(Math.random() * pool.length);
        if (pool[index] === last && pool.length > 1) index = (index + 1) % pool.length;
        last = pool.splice(index, 1)[0];
        const [id, name, subject, guide] = last;
        panel.querySelector('.draw-meta').textContent = subject + ' · #' + id;
        title.textContent = name;
        panel.querySelector('.draw-guide').textContent = guide;
        video.href = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(subject + ' ' + name + ' lecture');
        video.hidden = false;
      }
      select.onchange = () => { pool = []; pick(); };
      draw.onclick = pick;
      draw.textContent = 'Draw again';
      pick();
    } catch {
      title.textContent = 'Couldn’t load the topics. Try again or open The Knowledge Base.';
      draw.textContent = 'Retry';
      draw.onclick = load;
    }
    draw.disabled = false;
  }
  load();
}
