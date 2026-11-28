import { preset, definitions, palettes, node, clone, validateProject, generate, History, moveNode, LIMIT } from './model.js';
import { render } from './renderer.js';
const $ = (s) => document.querySelector(s), storageKey = 'kata-fluxgrove-v1';
let project = preset(), history = new History(), selected = '', dirty = false, playing = false, showGrid = true, points = [], needsRender = true, lastTick = 0, editStart = null, saveTimer;
let storageWarning = '';
try {
    const saved = localStorage.getItem(storageKey);
    if (saved)
        project = validateProject(JSON.parse(saved));
}
catch {
    storageWarning = 'Autosave could not be restored. A fresh study is open.';
}
selected = project.nodes[1]?.id || project.nodes[0].id;
function say(message) { $('#status').textContent = message; }
function autosave() { clearTimeout(saveTimer); saveTimer = setTimeout(() => { try {
    localStorage.setItem(storageKey, JSON.stringify(project));
    say('Saved in this browser · download a project for a durable copy');
}
catch {
    say('Browser autosave unavailable · please download your project');
} }, 250); }
function recook() { points = generate(project); needsRender = true; $('#point-count').textContent = `${points.length.toLocaleString()} points`; $('#frame').value = String(project.frame); $('#frame-output').textContent = String(project.frame).padStart(3, '0'); }
function edited() { dirty = true; recook(); autosave(); updateHistory(); }
function action(fn) { history.push(project); fn(); edited(); refresh(); }
function beginEdit() { if (!editStart)
    editStart = clone(project); }
function finishEdit() { if (editStart && JSON.stringify(editStart) !== JSON.stringify(project)) {
    history.push(editStart);
    edited();
} editStart = null; updateHistory(); }
function updateHistory() { $('#undo').disabled = !history.past.length; $('#redo').disabled = !history.future.length; $('#add').disabled = project.nodes.length >= LIMIT; }
function refresh() { if (!project.nodes.some(n => n.id === selected))
    selected = project.nodes[0].id; $('#project-title').value = project.title; $('#scene-title').textContent = project.title; $('#palette').value = project.palette; $('#point-size').value = String(project.pointSize); $('#size-output').textContent = project.pointSize.toFixed(1); $('#color-preview').replaceChildren(...palettes[project.palette].map(color => { const s = document.createElement('span'); s.style.backgroundColor = color; return s; })); drawNodes(); drawInspector(); updateHistory(); }
function drawNodes() { const wrap = $('#nodes'); wrap.replaceChildren(); project.nodes.forEach((n, i) => { const d = definitions[n.type], button = document.createElement('button'); button.className = `node ${n.id === selected ? 'selected' : ''} ${n.enabled ? '' : 'bypassed'}`; button.dataset.id = n.id; button.setAttribute('aria-pressed', String(n.id === selected)); button.setAttribute('aria-label', `${i + 1}. ${d.label}${!n.enabled ? ' (bypassed)' : ''}`); button.innerHTML = `<span class="node-top"><span class="node-icon">${d.icon}</span><span class="node-index">${String(i + 1).padStart(2, '0')}</span></span><strong>${d.label}</strong><small>${n.enabled ? (n.type === 'source' ? n.params.shape : 'point operator') : 'bypassed'}</small>`; button.addEventListener('click', () => { selected = n.id; drawNodes(); drawInspector(); }); wrap.append(button); }); const output = document.createElement('div'); output.className = 'node output-node'; output.innerHTML = '<span class="node-top"><span class="node-icon">◈</span><span class="node-index">OUT</span></span><strong>Point render</strong><small>live output</small>'; wrap.append(output); $('#node-status').textContent = `${project.nodes.length} operator${project.nodes.length > 1 ? 's' : ''} · 1 output`; }
function drawInspector() {
    const n = project.nodes.find(n => n.id === selected), d = definitions[n.type], index = project.nodes.indexOf(n), wrap = $('#inspector');
    wrap.innerHTML = `<div class="inspector-head"><span class="inspector-icon">${d.icon}</span><div><h2>${d.label}</h2><span class="inspector-id">OPERATOR / ${String(index + 1).padStart(2, '0')}</span></div></div><p class="node-desc">${d.description}</p>`;
    if (n.type === 'source') {
        const label = document.createElement('label');
        label.className = 'field-label';
        label.htmlFor = 'shape';
        label.textContent = 'Source shape';
        const select = document.createElement('select');
        select.id = 'shape';
        for (const shape of ['torus', 'sphere', 'helix', 'grid']) {
            const o = document.createElement('option');
            o.value = shape;
            o.textContent = shape[0].toUpperCase() + shape.slice(1);
            select.append(o);
        }
        select.value = n.params.shape;
        select.onchange = () => action(() => { n.params.shape = select.value; });
        wrap.append(label, select);
    }
    for (const [key, [label, min, max, step]] of Object.entries(d.params)) {
        const field = document.createElement('div');
        field.className = 'range-field';
        field.innerHTML = `<label class="range-label" for="param-${key}">${label}<output id="value-${key}">${n.params[key]}</output></label><input id="param-${key}" type="range" min="${min}" max="${max}" step="${step}" value="${n.params[key]}" aria-label="${label}">`;
        const input = field.querySelector('input');
        input.addEventListener('pointerdown', beginEdit);
        input.addEventListener('keydown', beginEdit);
        input.addEventListener('input', () => { beginEdit(); n.params[key] = Number(input.value); field.querySelector('output').textContent = input.value; recook(); });
        input.addEventListener('change', finishEdit);
        input.addEventListener('blur', finishEdit);
        wrap.append(field);
    }
    if (index > 0) {
        const buttons = document.createElement('div');
        buttons.className = 'node-buttons';
        buttons.innerHTML = `<button id="bypass" aria-pressed="${!n.enabled}">${n.enabled ? 'Bypass' : 'Enable'}</button><button id="earlier" aria-label="Move operator earlier" title="Move earlier" ${index === 1 ? 'disabled' : ''}>←</button><button id="later" aria-label="Move operator later" title="Move later" ${index === project.nodes.length - 1 ? 'disabled' : ''}>→</button><button id="remove" class="danger">Remove</button>`;
        wrap.append(buttons);
        $('#bypass').onclick = () => action(() => n.enabled = !n.enabled);
        $('#earlier').onclick = () => action(() => moveNode(project, n.id, -1));
        $('#later').onclick = () => action(() => moveNode(project, n.id, 1));
        $('#remove').onclick = () => action(() => { project.nodes.splice(index, 1); selected = project.nodes[Math.max(0, index - 1)].id; });
    }
    else {
        const btn = document.createElement('button');
        btn.textContent = '↻ New seed';
        btn.style.marginTop = '7px';
        btn.onclick = () => action(() => n.params.seed = n.params.seed % 9999 + 1);
        wrap.append(btn);
    }
}
function stop() { playing = false; $('#play').textContent = '▶︎'; $('#play').setAttribute('aria-label', 'Play animation'); $('#play').setAttribute('aria-pressed', 'false'); }
function load(next) { finishEdit(); action(() => { project = next; selected = project.nodes[1]?.id || project.nodes[0].id; }); stop(); document.querySelectorAll('[data-preset]').forEach(b => b.classList.toggle('active', b.dataset.preset === project.palette)); }
function confirmReplace() { return !dirty || confirm('Replace this study? Unsaved edits stay available through Undo, but download a project to keep a durable copy.'); }
for (const button of document.querySelectorAll('[data-preset]'))
    button.addEventListener('click', () => { if (confirmReplace())
        load(preset(button.dataset.preset)); });
$('#new').onclick = () => { if (confirmReplace())
    load(preset('blank')); };
$('#project-title').addEventListener('change', () => { const title = $('#project-title').value.trim() || 'Untitled study'; action(() => project.title = title); });
$('#palette').onchange = () => { const value = $('#palette').value; action(() => project.palette = value); };
$('#point-size').addEventListener('pointerdown', beginEdit);
$('#point-size').addEventListener('keydown', beginEdit);
$('#point-size').addEventListener('input', () => { beginEdit(); project.pointSize = Number($('#point-size').value); $('#size-output').textContent = project.pointSize.toFixed(1); needsRender = true; });
$('#point-size').addEventListener('change', finishEdit);
$('#point-size').addEventListener('blur', finishEdit);
$('#add').onclick = () => $('#operator-dialog').showModal();
for (const [type, d] of Object.entries(definitions).filter(([k]) => k !== 'source')) {
    const b = document.createElement('button');
    b.innerHTML = `<span>${d.icon}</span>${d.label}`;
    b.addEventListener('click', () => { if (project.nodes.length >= LIMIT)
        return; action(() => { const n = node(type); project.nodes.push(n); selected = n.id; }); $('#operator-dialog').close(); $('#nodes').scrollLeft = $('#nodes').scrollWidth; say(`${d.label} added to the recipe`); });
    $('#operator-options').append(b);
}
$('#help').onclick = () => $('#help-dialog').showModal();
$('#undo').onclick = () => { finishEdit(); stop(); project = history.undo(project); dirty = true; recook(); refresh(); autosave(); };
$('#redo').onclick = () => { finishEdit(); stop(); project = history.redo(project); dirty = true; recook(); refresh(); autosave(); };
$('#play').onclick = () => { playing = !playing; $('#play').textContent = playing ? 'Ⅱ' : '▶︎'; $('#play').setAttribute('aria-label', playing ? 'Pause animation' : 'Play animation'); $('#play').setAttribute('aria-pressed', String(playing)); if (!playing)
    autosave(); };
$('#frame').oninput = () => { stop(); project.frame = Number($('#frame').value); recook(); };
$('#frame').onchange = autosave;
$('#rewind').onclick = () => { stop(); project.frame = 0; recook(); autosave(); };
$('#grid').onclick = () => { showGrid = !showGrid; $('#grid').setAttribute('aria-pressed', String(showGrid)); needsRender = true; };
function resetView() { project.camera = { yaw: .62, pitch: .34, zoom: 1 }; needsRender = true; autosave(); }
$('#reset-view').onclick = resetView;
const canvas = $('#scene');
let drag = null;
canvas.addEventListener('pointerdown', e => { canvas.focus(); drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => { if (!drag)
    return; project.camera.yaw += (e.clientX - drag.x) * .008; project.camera.pitch = Math.max(-1.2, Math.min(1.2, project.camera.pitch + (e.clientY - drag.y) * .008)); drag = { x: e.clientX, y: e.clientY }; needsRender = true; });
for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
    canvas.addEventListener(event, () => { if (drag) {
        drag = null;
        autosave();
    } });
canvas.addEventListener('wheel', e => { e.preventDefault(); project.camera.zoom = Math.max(.4, Math.min(2.5, project.camera.zoom - e.deltaY * .001)); needsRender = true; autosave(); }, { passive: false });
canvas.addEventListener('keydown', e => { const c = project.camera; if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '-', '=', 'Home'].includes(e.key)) {
    e.preventDefault();
    if (e.key === 'ArrowLeft')
        c.yaw -= .1;
    if (e.key === 'ArrowRight')
        c.yaw += .1;
    if (e.key === 'ArrowUp')
        c.pitch = Math.max(-1.2, c.pitch - .1);
    if (e.key === 'ArrowDown')
        c.pitch = Math.min(1.2, c.pitch + .1);
    if (e.key === '+' || e.key === '=')
        c.zoom = Math.min(2.5, c.zoom + .1);
    if (e.key === '-')
        c.zoom = Math.max(.4, c.zoom - .1);
    if (e.key === 'Home')
        resetView();
    needsRender = true;
    autosave();
} });
function download(data, name, type) { const blob = data instanceof Blob ? data : new Blob([data], { type }); const a = document.createElement('a'), url = URL.createObjectURL(blob); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 20000); }
const filename = () => project.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'fluxgrove-study';
$('#save').onclick = () => { finishEdit(); download(JSON.stringify(project, null, 2), `${filename()}.fluxgrove`, 'application/json'); dirty = false; say('Project download requested · keep the file for a durable backup'); };
$('#export').onclick = () => { const out = document.createElement('canvas'); out.width = 1600; out.height = 1000; render(out, points, project, { ratio: 2, grid: showGrid }); out.toBlob(blob => { if (blob) {
    download(blob, `${filename()}-${String(project.frame).padStart(3, '0')}.png`, 'image/png');
    say('1600 × 1000 PNG download requested');
}
else
    say('PNG export failed. Please try again.'); }, 'image/png'); };
$('#open').onclick = () => $('#file').click();
$('#file').onchange = async () => { const file = $('#file').files[0]; if (!file)
    return; try {
    if (file.size > 512000)
        throw new Error('Project files must be smaller than 500 KB.');
    const next = validateProject(JSON.parse(await file.text()));
    if (confirmReplace()) {
        load(next);
        say('Project opened · all points generated locally');
    }
}
catch (error) {
    say(error instanceof SyntaxError ? 'That file is not valid JSON.' : error.message);
}
finally {
    $('#file').value = '';
} };
document.addEventListener('keydown', e => { const typing = e.target.matches('input,select,textarea'); if ($('dialog[open]'))
    return; if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    $('#save').click();
}
else if (!typing && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    $(e.shiftKey ? '#redo' : '#undo').click();
}
else if (!typing && e.code === 'Space' && !e.target.matches('button')) {
    e.preventDefault();
    $('#play').click();
} });
new ResizeObserver(() => { const rect = canvas.getBoundingClientRect(), ratio = Math.min(devicePixelRatio || 1, 2); canvas.width = Math.max(1, Math.round(rect.width * ratio)); canvas.height = Math.max(1, Math.round(rect.height * ratio)); render(canvas, points, project, { ratio, grid: showGrid }); needsRender = false; }).observe(canvas);
function loop(now) { if (playing && now - lastTick >= 1000 / 30) {
    project.frame = (project.frame + 1) % 241;
    recook();
    lastTick = now;
} if (needsRender) {
    render(canvas, points, project, { ratio: Math.min(devicePixelRatio || 1, 2), grid: showGrid });
    needsRender = false;
} requestAnimationFrame(loop); }
refresh();
recook();
if (storageWarning)
    say(storageWarning);
requestAnimationFrame(loop);
