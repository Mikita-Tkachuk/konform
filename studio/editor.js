(function () {
  'use strict';
  const STORE = 'mikita-tkachuk.studio.v1';
  const copy = obj => JSON.parse(JSON.stringify(obj));
  const icons = {
    close: 'M6 6l12 12M6 18 18 6',
    reset: 'M3.5 4v6h6M4 10a8 8 0 1 1 1 7',
    play: 'M7 4.7v14.6L19 12Z',
    pulse: 'M2 12h4l2-7 4 14 3-10 2 5h5',
    up: 'M6.5 14.5 12 9l5.5 5.5',
    down: 'M6.5 9.5 12 15l5.5-5.5',
    export: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
    import: 'M12 15V3m-5 5 5-5 5 5M4 15v5h16v-5',
    link: 'M9 15l6-6m-5-2 2-2a5 5 0 0 1 7 7l-2 2m-3 3-2 2a5 5 0 0 1-7-7l2-2',
  };
  const svg = key => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + icons[key] + '"/></svg>';

  function element(tag, parent, cls, label) {
    const node = document.createElement(tag);
    if (cls) node.className = 'ed-' + cls;
    if (label) node.textContent = label;
    parent?.append(node);
    return node;
  }
  function button(parent, icon, text, hint, callback, cls) {
    const b = element('button', parent, cls);
    b.type = 'button';
    b.title = hint;
    if (!text) b.setAttribute('aria-label', hint);
    if (icon) b.innerHTML = svg(icon);
    if (text) b.append(text);
    b.addEventListener('click', callback);
    return b;
  }
  function traverse(obj, path) {
    return path.split('.').reduce((value, key) => value[key], obj);
  }
  function write(obj, path, value) {
    const parts = path.split('.');
    const last = parts.pop();
    parts.reduce((value, key) => value[key], obj)[last] = value;
  }
  function encode(obj) {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  }
  function decode(data) {
    if (!/^[\w-]{1,16000}$/.test(data)) throw Error('Invalid settings link');
    const raw = atob(data.replaceAll('-', '+').replaceAll('_', '/'));
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, c => c.charCodeAt(0))));
  }

  window.makeEditor = function makeEditor({ settings, defaults, films, onChange, action }) {
    const baseline = copy(defaults);
    const filmNames = new Map(films.map(f => {
      const subtitle = {'02':'Опенинг', '04':'Трейлер'}[f.id];
      const duplicate = subtitle && films.some(other => other !== f && other.title === f.title);
      return [f.id, duplicate ? subtitle + ' · ' + f.title : f.title];
    }));
    const values = new Map();
    const ranges = new Map();
    const fields = new Map();
    const groups = [];
    const testButtons = [];
    const panel = element('aside', document.body);
    panel.id = 'studio-editor';
    panel.lang = 'ru';
    panel.setAttribute('aria-label', 'Настройки страницы');
    panel.inert = true;
    const header = element('div', panel, 'head');
    element('h2', header, '', 'Конструктор');
    const reset = button(header, 'reset', '', 'Вернуть исходные настройки', resetAll);
    button(header, 'close', '', 'Закрыть настройки (H)', () => toggle(false));
    const tabs = element('div', panel, 'tabs');
    tabs.setAttribute('role', 'tablist');
    const content = element('div', panel, 'content');
    const footer = element('div', panel, 'footer');
    button(footer, 'play', 'С начала', 'Запустить камеру и проекторы с начала', () => action('restart'));
    button(footer, 'import', '', 'Загрузить настройки из JSON', () => upload.click(), 'import');
    button(footer, 'link', '', 'Скопировать ссылку с настройками для просмотра без панели', share, 'share');
    button(footer, 'export', 'Сохранить', 'Скачать все настройки в JSON', download, 'export');
    const upload = element('input', footer);
    upload.type = 'file';
    upload.accept = '.json,application/json';
    upload.hidden = true;
    upload.addEventListener('change', loadFile);
    const status = element('div', footer, 'status');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    let activeTab = 0, resetTimer, statusTimer, saveTimer, pending = false;
    function toast(message, duration = 3100) {
      clearTimeout(statusTimer);
      status.textContent = message;
      if (duration) statusTimer = setTimeout(() => { status.textContent = ''; }, duration);
    }

    function showTab(index, focus) {
      groups[activeTab].scroll = content.scrollTop;
      groups.forEach(({ b, page }, i) => {
        b.setAttribute('aria-selected', String(index === i));
        b.tabIndex = index === i ? 0 : -1;
        page.hidden = index !== i;
      });
      activeTab = index;
      content.scrollTop = groups[index].scroll;
      if (focus) groups[index].b.focus();
    }
    tabs.addEventListener('keydown', e => {
      const step = { ArrowLeft:-1, ArrowRight:1 }[e.key];
      if (!step) return;
      e.preventDefault();
      showTab((activeTab + step + groups.length) % groups.length, true);
    });
    function tab(name) {
      const i = groups.length;
      const b = button(tabs, '', name, name, () => showTab(i));
      const page = element('div', content, 'pane');
      b.id = 'ed-tab-' + i;
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-controls', page.id = 'ed-pane-' + i);
      page.setAttribute('role', 'tabpanel');
      page.setAttribute('aria-labelledby', b.id);
      groups.push({ b, page, scroll:0 });
      return page;
    }
    function group(parent, name, verb, act) {
      const el = element('div', parent, 'group');
      const heading = element('div', el, 'title');
      element('h3', heading, '', name);
      if (act) {
        const test = ['fault','echo','rgb','all'].includes(act);
        const fire = button(heading, test ? 'pulse' : 'play', verb, verb, () => action(act), 'trigger');
        fire.dataset.action = act;
        if (test) testButtons.push(fire);
      }
      return el;
    }
    function masterState() {
      master.checked = settings.master;
      for (const b of testButtons) b.disabled = !settings.master;
    }
    function updateNumber(key, skipInput = false) {
      const n = traverse(settings, key);
      if (!skipInput) values.get(key).value = String(n);
      const range = ranges.get(key);
      if (range) {
        const { min, max } = fields.get(key);
        range.value = n;
        range.style.setProperty('--value', (n - min) / (max - min) * 100 + '%');
      }
    }
    function commit(key, num, skipInput) {
      const old = traverse(settings, key);
      write(settings, key, num);
      updateNumber(key, skipInput);
      if (old !== num) changed(key.split('.')[0]);
    }
    function numeric(parent, key, label, min, max, step, unit, withRange = true) {
      const id = 'ed-' + key.replaceAll('.', '-');
      const whole = key === 'trailCount' || key.endsWith('.layers');
      fields.set(key, { min, max, whole });
      const row = withRange ? element('div', parent, 'row') : parent;
      if (withRange) element('label', row, '', label).htmlFor = id;
      const wrapper = element('div', row, 'value');
      const input = element('input', wrapper);
      input.type = 'number';
      input.id = id;
      input.dataset.key = key;
      input.setAttribute('aria-label', label + ' (' + unit + ')');
      input.inputMode = whole ? 'numeric' : 'decimal';
      input.autocomplete = 'off';
      input.title = label + ' · ' + min + '–' + max + ' ' + unit;
      input.min = min;
      input.max = max;
      input.step = step;
      element('span', wrapper, '', unit);
      values.set(key, input);
      const parse = () => {
        let n = input.valueAsNumber;
        if (!Number.isFinite(n)) return traverse(settings, key);
        n = whole ? Math.round(n) : +n.toFixed(4);
        return Math.max(min, Math.min(max, n));
      };
      input.addEventListener('focus', () => input.select());
      input.addEventListener('input', () => {
        if (input.valueAsNumber === parse()) commit(key, parse(), true);
      });
      input.addEventListener('blur', () => commit(key, parse(), false));
      input.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          input.blur();
        }
      });
      if (withRange) {
        const bar = element('input', row);
        bar.type = 'range';
        bar.setAttribute('aria-label', label);
        bar.dataset.key = key;
        bar.min = min;
        bar.max = max;
        bar.step = step;
        bar.addEventListener('input', () => commit(key, bar.valueAsNumber, false));
        ranges.set(key, bar);
      }
    }
    function rows(el, list) {
      for (const args of list) numeric(el, ...args);
    }

    const scene = tab('Сцена');
    const camera = group(scene, 'Камера', 'Запустить', 'camera');
    rows(camera, [
      ['distance','Дальность старта',0,100,1,'%'],
      ['duration','Длительность проезда',0,15,.05,'с'],
      ['zoom','Конечный масштаб',85,120,1,'%'],
      ['parallax','Глубина параллакса',0,200,1,'%'],
    ]);
    rows(group(scene, 'Наведение'), [
      ['panX','Поворот по горизонтали',0,10,.1,'°'],
      ['panY','Поворот по вертикали',0,10,.1,'°'],
      ['smooth','Время сглаживания',.01,3,.01,'с'],
      ['hover','Увеличение работы',0,70,1,'%'],
    ]);
    const projectors = group(scene, 'Проекторы', 'Запустить', 'projectors');
    rows(projectors, [
      ['delay','Задержка старта',0,20,.05,'с'],
      ['interval','Шаг между работами',0,4,.01,'с'],
      ['fade','Время розжига',.05,5,.05,'с'],
    ]);
    const order = group(scene, 'Порядок включения');
    element('p', order, 'note', 'Стрелки меняют порядок. Справа укажи дополнительную задержку каждой проекции.');
    const seconds = new Intl.NumberFormat('ru-RU', {minimumFractionDigits:2, maximumFractionDigits:2});
    const sequences = new Map();
    function makeSequence(parent, orderKey, offsetsKey) {
      const sequence = element('div', parent, 'sequence');
      sequence.dataset.order = orderKey;
      const slots = new Map();
      sequences.set(orderKey, { sequence, slots });
      for (const [id, title] of filmNames) {
        const item = element('div', sequence, 'line');
        item.dataset.film = id;
        const number = element('span', item, 'index');
        const film = element('span', item, 'film');
        const name = element('span', film, 'name', title);
        name.title = title;
        const onset = element('span', film, 'onset');
        const up = button(item, 'up', '', 'Раньше · ' + title, () => move(orderKey, id, -1));
        const down = button(item, 'down', '', 'Позже · ' + title, () => move(orderKey, id, 1));
        const prefix = orderKey === 'order' ? 'Задержка проектора' : 'Задержка превью';
        numeric(item, offsetsKey+'.'+id, prefix+' · '+title, 0, 30, .05, 'с', false);
        slots.set(id, { item, number, up, down, onset });
      }
    }
    makeSequence(order, 'order', 'offsets');
    function updateOnsets() {
      const cues = createCues(settings);
      settings.order.forEach(id => {
        const {start, preview:begins} = cues[id];
        sequences.get('order').slots.get(id).onset.textContent = 'Старт ' + seconds.format(start) + ' с';
        sequences.get('signalOrder').slots.get(id).onset.textContent = 'Превью ' + seconds.format(begins) + ' с';
      });
    }
    function updateOrder(key) {
      const {sequence, slots} = sequences.get(key);
      settings[key].forEach((id, i) => {
        const {item,number,up,down} = slots.get(id);
        number.textContent = i + 1;
        up.disabled = i === 0;
        down.disabled = i === settings[key].length - 1;
        sequence.append(item);
      });
    }
    function move(key, id, step) {
      const i = settings[key].indexOf(id);
      const j = i + step;
      if (j < 0 || j >= settings[key].length) return;
      const order = settings[key].slice();
      [order[i], order[j]] = [order[j], order[i]];
      settings[key] = order;
      updateOrder(key);
      const { up, down } = sequences.get(key).slots.get(id);
      const focus = step < 0 ? up : down;
      (focus.disabled ? (up.disabled ? down : up) : focus).focus({preventScroll:true});
      changed(key);
    }

    const look = tab('Свет');
    rows(group(look, 'Проекции'), [
      ['brightness','Яркость',0,200,1,'%'],
      ['fog','Туман',0,200,1,'%'],
      ['rays','Лучи',0,200,1,'%'],
      ['reflections','Отражения',0,200,1,'%'],
      ['raster','Контраст полос',60,450,5,'%'],
    ]);
    rows(group(look, 'Вертикальные шлейфы'), [
      ['trailPower','Интенсивность',0,220,1,'%'],
      ['trailLength','Длина',0,300,1,'%'],
      ['trailWidth','Толщина',.25,5,.05,'×'],
      ['trailCount','Количество по ширине',5,400,1,'шт.'],
    ]);
    rows(group(look, 'Перспектива'), [
      ['angle','Разворот по дуге',0,60,.5,'°'],
      ['titleSize','Размер названий',65,150,1,'%'],
    ]);
    rows(group(look, 'Экспозиция'), [
      ['jump','Скачки',0,2.5,.05,'EV'],
      ['speed','Частота скачков',0,6,.1,'Гц'],
      ['flicker','Мерцание',0,35,1,'%'],
    ]);
    rows(group(look, 'Тряска'), [
      ['x','По горизонтали',0,30,.1,'пкс'],
      ['y','По вертикали',0,30,.1,'пкс'],
    ]);

    const faults = tab('Сбои');
    const masterBlock = group(faults, 'Мастер', 'Вызвать всё', 'all');
    const enable = element('label', masterBlock, 'switch', 'Сбои и расслоения');
    const master = element('input', enable);
    master.id = 'ed-master';
    master.type = 'checkbox';
    master.setAttribute('role', 'switch');
    master.addEventListener('change', () => {
      settings.master = master.checked;
      masterState();
      changed('master');
    });
    numeric(masterBlock, 'masterGain', 'Общая сила', 0, 200, 1, '%');
    element('p', masterBlock, 'note', 'Мастер также управляет мерцанием, скачками экспозиции и тряской. Полосы остаются видны.');
    const fault = group(faults, 'Сбой проекции', 'Вызвать', 'fault');
    rows(fault, [
      ['rate','Частота',0,30,.1,'/мин'],
      ['length','Длительность',.1,8,.01,'с'],
      ['spread','Разброс времени ±',0,95,1,'%'],
      ['depth','Глубина',0,100,1,'%'],
      ['fps','Частота кадров сбоя',.1,60,.1,'fps'],
    ]);
    element('p', fault, 'note', 'Направление меняется с каждым сбоем. При 0,5 fps новый кадр появляется раз в две секунды, пока длится сбой.');
    const layers = tab('Слои');
    const modes = element('div', layers, 'modes');
    const variants = ['echo', 'rgb'].map((key,i) => {
      const label = i ? 'RGB' : 'Проекция';
      const b = button(modes, '', label, label, () => switchMode(i));
      const page = element('div', layers, 'variant');
      for (const axis of ['x','y']) {
        const title = axis === 'x' ? 'Горизонталь · X' : 'Вертикаль · Y';
        const section = group(page, title, 'Вызвать', axis === 'x' ? key : null);
        for (const [field,...args] of [
          ['rate','Частота',0,60,.1,'/мин'],
          ['length','Длительность',.05,6,.05,'с'],
          ['distance','Дальность',0,500,1,'пкс'],
          ['layers','Количество слоёв',1,12,1,'шт.'],
          ['variance','Разброс параметров ±',0,95,1,'%'],
        ]) numeric(section, key+'.'+axis+'.'+field, ...args);
      }
      return { b, page };
    });
    function switchMode(index) {
      variants.forEach(({b,page}, i) => {
        b.setAttribute('aria-pressed', String(i === index));
        page.hidden = i !== index;
      });
      content.scrollTop = 0;
    }

    const signals = tab('Сигнал');
    const noSignal = group(signals, 'NO SIGNAL', 'Запустить', 'signals');
    rows(noSignal, [
      ['noSignal','Минимальное время',0,15,.05,'с'],
      ['signalStep','Шаг между превью',0,5,.01,'с'],
      ['signalFade','Время перехода',0,4,.05,'с'],
    ]);
    element('p', noSignal, 'note', 'Каждая работа показывает NO SIGNAL с момента включения проектора. Кнопка «Запустить» повторит смену сигнала без движения камеры.');
    const signalOrder = group(signals, 'Порядок появления превью');
    element('p', signalOrder, 'note', 'Стрелки меняют очередь. Задержка справа сдвигает эту работу и следующие. Под названием указано время от начала сцены.');
    makeSequence(signalOrder, 'signalOrder', 'signalOffsets');

    // Older v1 records predate the second cue list, parallax and trails.
    // Fill only these missing keys. Keep validation strict for present ones.
    const additions = ['parallax','trailPower','trailLength','trailWidth','trailCount',
      'noSignal','signalStep','signalFade','signalOrder','signalOffsets'];

    // Validate all keys against this version of the controls before applying
    // anything. No uploaded key is interpreted as an arbitrary property path.
    function validated(record) {
      if (record?.version !== 1) throw Error('Wrong version');
      const data = {...record.settings};
      if (typeof data?.master !== 'boolean') throw Error('Invalid master');
      for (const key of additions) if (!Object.hasOwn(data,key)) data[key] = baseline[key];
      const result = copy(baseline);
      for (const key of sequences.keys()) {
        const list = data[key];
        if (!Array.isArray(list) || list.length !== filmNames.size || new Set(list).size !== list.length ||
            !list.every(id => filmNames.has(id))) throw Error('Invalid playback order');
        result[key] = list.slice();
      }
      result.master = data.master;
      for (const [path, {min,max,whole}] of fields) {
        const n = traverse(data, path);
        if (!Number.isFinite(n) || n < min || n > max || (whole && !Number.isInteger(n))) throw Error('Invalid ' + path);
        write(result, path, n);
      }
      return result;
    }
    function redraw() {
      for (const key of fields.keys()) updateNumber(key);
      masterState();
      for (const key of sequences.keys()) updateOrder(key);
      updateOnsets();
    }
    function setAll(data) {
      Object.assign(settings, copy(data));
      redraw();
      changed('all');
    }
    function record() { return {version:1, settings}; }
    function flush() {
      clearTimeout(saveTimer);
      if (!pending) return;
      try {
        localStorage.setItem(STORE, JSON.stringify(record()));
        pending = false;
      } catch {
        toast('Автосохранение недоступно. Скачай настройки кнопкой «Сохранить».');
      }
    }
    function changed(key) {
      cancelReset();
      if (['order','offsets','delay','interval','signalOrder','signalOffsets','noSignal','signalStep'].includes(key)) updateOnsets();
      pending = true;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(flush, 150);
      onChange(key);
    }
    function cancelReset() {
      if (!resetTimer) return;
      clearTimeout(resetTimer);
      resetTimer = null;
      reset.innerHTML = svg('reset');
      toast('');
    }
    function resetAll() {
      if (!resetTimer) {
        reset.textContent = 'Сбросить';
        toast('Нажми «Сбросить» ещё раз, чтобы вернуть исходные настройки.', 3600);
        resetTimer = setTimeout(cancelReset, 3600);
        return;
      }
      setAll(baseline);
      toast('Исходные настройки восстановлены.');
    }
    function download() {
      flush();
      const url = URL.createObjectURL(new Blob([JSON.stringify(record(), null, 2)], {type:'application/json'}));
      const a = element('a', panel);
      a.href = url;
      a.download = 'mikita-studio-' + new Date().toISOString().slice(0,19).replaceAll(':','-') + '.json';
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      toast('Все настройки собраны в JSON. Вернуть их можно кнопкой загрузки.');
    }
    async function loadFile() {
      const file = upload.files[0];
      if (!file) return;
      upload.value = '';
      let data;
      try {
        if (file.size > 65536) throw Error('File too large');
        data = validated(JSON.parse(await file.text()));
      } catch {
        toast('Не удалось прочитать файл. Выбери JSON, сохранённый в этом конструкторе.');
        return;
      }
      setAll(data);
      toast('Настройки загружены.');
    }
    async function share() {
      const url = new URL(location.href);
      url.hash = 'view=' + encode(record());
      try {
        await navigator.clipboard.writeText(url.href);
        toast('Ссылка скопирована. Она откроет страницу с этими настройками без панели. H вернёт редактор.', 4600);
      } catch {
        toast('Скопируй выделенную ссылку. H вернёт редактор.', 0);
        const field = element('input', status);
        field.readOnly = true;
        field.value = url.href;
        field.setAttribute('aria-label', 'Ссылка для просмотра');
        field.focus();
        field.select();
        field.addEventListener('blur', () => toast(''));
      }
    }
    function loadFromStorage() {
      try {
        const raw = localStorage.getItem(STORE);
        if (!raw) return false;
        Object.assign(settings, validated(JSON.parse(raw)));
        redraw();
        return true;
      } catch { return false; }
    }
    let shared = false;
    if (location.hash.startsWith('#view=')) {
      try {
        Object.assign(settings, validated(decode(location.hash.slice(6))));
        shared = true;
      } catch { toast('Ссылка повреждена. Использованы локальные настройки.'); }
    }
    if (shared || !loadFromStorage()) redraw();
    switchMode(0);
    showTab(0);
    const isOpen = () => document.body.classList.contains('editing');
    function toggle(open = !isOpen()) {
      if (isOpen() === open) return;
      if (!open) {
        if (panel.contains(document.activeElement)) document.activeElement.blur();
        cancelReset();
        flush();
      }
      panel.inert = !open;
      document.body.classList.toggle('editing', open);
      onChange('editing');
    }
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
    return {toggle, isOpen, shared, loadFromStorage};
  };
})();
