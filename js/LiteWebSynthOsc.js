/**
 * WebAudio CRT Oscillograph, Envelope Visualizer, and RAM Monitor for LiteWebSynth.
 *
 * Renders real-time audio waveforms (`sw0`), GM and GS/XG AHDSR volume envelopes,
 * SoundFont2 modulator transfer curves, zoomable PCM sample waveforms (`sw1`–`sw4`),
 * and V8 JavaScript heap memory usage (`sw5`) onto an HTML5 Canvas.
 *
 * @package    LiteWebSynth
 * @subpackage Oscillograph
 * @author     Oleg Klenitsky <https://bcr.by>
 * @copyright  2024 Oleg Klenitsky
 * @license    GPL-2.0-or-later
 * @since      1.0.0
 */

"use strict";

/**
 * Encapsulated state and configuration container for the oscillograph module.
 *
 * @since 1.0.0
 * @type {Object}
 * @property {HTMLCanvasElement|null}        canvas           Target oscillograph canvas element.
 * @property {CanvasRenderingContext2D|null} ctx              2D rendering context.
 * @property {Object|null}                   synth            Reference to the synthesizer core instance.
 * @property {HTMLElement|null}              timbreEditor     Reference to the GM Timbre Editor table.
 * @property {boolean}                       isPowerOn        Power state flag (true = active, false = off).
 * @property {string}                        currentMode      Active display mode ('sw0' through 'sw5').
 * @property {number|null}                   animationFrameId Active `requestAnimationFrame` ID.
 * @property {string}                        drawCurve        GS/XG sub-mode ('gen', 'mod', or 'smpl').
 * @property {number}                        scaleX           Horizontal timebase / zoom step (0 to 7).
 * @property {number}                        scaleY           Vertical amplitude sensitivity step (-4 to 4).
 * @property {number}                        sampleScrollX    Horizontal scroll offset in PCM samples.
 * @property {boolean}                       isDraggingSample True while dragging to pan a zoomed sample.
 * @property {number}                        lastMouseX       Last recorded pointer X coordinate during drag.
 * @property {Object}                        ram              RAM monitor history, peak, and GC detector state.
 */
const OscConfig = {
  canvas: null,
  ctx: null,
  synth: null,
  timbreEditor: null,

  isPowerOn: false,
  currentMode: 'sw0',
  animationFrameId: null,

  drawCurve: 'gen',  // gen|mod|smpl

  // Новые параметры чувствительности ползунков
  scaleX: 3,  // По умолчанию средний масштаб (fftSize = 1024)
  scaleY: 0,  // По умолчанию исходная вертикальная чувствительность (1:1)

  // Новые параметры для навигации по сэмплу
  sampleScrollX: 0,         // Текущее смещение просмотра (в отсчетах PCM)
  isDraggingSample: false,  // Флаг удержания мыши для скролла
  lastMouseX: 0,            // Последняя координата X мыши для расчета дельты

  ram: {
    history: [], maxLength: 180, maxPeak: 0, lastUsed: 0, delta: 0,
    updateTimer: 0, lastDisplayed: 0, freezeUntil: 0, lastText: " 0.0Mb", lastColor: "#CACACA"
  }
};

/**
 * Resets oscillograph zoom/amplitude sliders, clears RAM monitor history, and
 * restores the default AnalyserNode FFT size when loading new MIDI files or switching standards.
 *
 * @since 1.0.0
 * @return {void}
 */
function resetOscillographState() {
  // 1. Возвращаем ползунки в дефолтное состояние, как при первой загрузке
  OscConfig.scaleX = 3; // Сброс на fftSize = 1024
  OscConfig.scaleY = 0; // Сброс амплитуды на 1:1

  // Синхронизируем физическое положение ползунков в HTML, если они есть на экране
  const sliderX = document.getElementById('scaleX');
  const sliderY = document.getElementById('scaleY');
  if (sliderX) sliderX.value = 3;
  if (sliderY) sliderY.value = 0;

  // 2. Полностью вычищаем историю и пики RAM-монитора (sw5)
  OscConfig.ram.history = [];
  OscConfig.ram.maxPeak = 0;
  OscConfig.ram.lastUsed = 0;
  OscConfig.ram.delta = 0;
  OscConfig.ram.updateTimer = 0;
  OscConfig.ram.lastDisplayed = 0;
  OscConfig.ram.freezeUntil = 0;
  OscConfig.ram.lastText = " 0.0Mb";
  OscConfig.ram.lastColor = "#CACACA";

  // 3. Если прибор включен и работает в режиме живого звука, принудительно обновляем fftSize в ядре
  if (OscConfig.isPowerOn && OscConfig.currentMode === 'sw0') {
    const synth = OscConfig.synth;
    const analyzer = synth && synth.getAnalyzerMain ? synth.getAnalyzerMain() : null;
    if (analyzer) {
      analyzer.fftSize = 1024; // Возвращаем базовый размер буфера
    }
  } else if (!OscConfig.isPowerOn) {
    // Если прибор был выключен — просто перерисовываем чистую серую сетку off
    gridOscillograph(false);
  }
}

/**
 * Initializes the oscillograph canvas context, binds power toggle and sample
 * pan/drag mouse events, and draws the initial powered-off CRT grid.
 *
 * @since 1.0.0
 *
 * @param {HTMLCanvasElement} canvasElement  Target canvas element (`#canvas_osc`).
 * @param {Object}            synthInstance  Active synthesizer core instance.
 * @param {HTMLElement}       editorInstance GM Timbre Editor table element.
 * @return {void}
 */
function initLiteWebSynthOsc(canvasElement, synthInstance, editorInstance) {
  OscConfig.canvas = canvasElement;
  OscConfig.ctx = canvasElement.getContext("2d");
  OscConfig.synth = synthInstance;
  OscConfig.timbreEditor = editorInstance;

  // 1. Устанавливаем статус: прибор изначально выключен
  OscConfig.isPowerOn = false;

  // 2. ГАРАНТИРОВАННЫЙ СТАРТ: Отрисовываем выключенный экран (серая сетка, режим off)
  gridOscillograph(false);

  // Отключаем контекстное меню на канвасе, чтобы правая кнопка мыши работала как скролл
  canvasElement.oncontextmenu = function(e) { e.preventDefault(); };

  canvasElement.addEventListener('mousedown', function(e) {
    // Включаем скролл ТОЛЬКО в режиме сэмпла и если прибор ВКЛЮЧЕН
    if (OscConfig.isPowerOn && OscConfig.currentMode !== 'sw0' && OscConfig.currentMode !== 'sw5' && OscConfig.drawCurve === 'smpl') {
      // Скроллим либо правой кнопкой (button === 2), либо левой, но с зажатым Shift
      if (e.button === 2 || e.shiftKey) {
        OscConfig.isDraggingSample = true;
        OscConfig.lastMouseX = e.clientX;
        canvasElement.style.cursor = 'grabbing'; // Меняем курсор на руку
        e.preventDefault();
      }
    }
  });

  window.addEventListener('mousemove', function(e) {
    if (OscConfig.isDraggingSample) {
      const deltaX = e.clientX - OscConfig.lastMouseX;
      OscConfig.lastMouseX = e.clientX;

      // Нам нужно знать, сколько сэмплов приходится на 1 пиксель при текущем зуме
      // Это значение мы рассчитаем в drawaSmplesGSXG и сохраним или высчитаем тут.
      // Для простоты: чем выше масштаб scaleX, тем медленнее (точнее) должен быть скролл
      const speedMultiplier = Math.max(1, 10 - OscConfig.scaleX) * 50;

      // Сдвигаем окно просмотра (двигаем мышь вправо -> сэмпл едет влево, т.е. вычитаем дельту)
      OscConfig.sampleScrollX -= deltaX * speedMultiplier;

      // Ограничение слева (не уходить в минус)
      if (OscConfig.sampleScrollX < 0) OscConfig.sampleScrollX = 0;

      // Запрашиваем перерисовку кадра
      const lineNumber = parseInt(OscConfig.currentMode.replace('sw', ''), 10);
      drawaSmplesGSXG(lineNumber);
    }
  });

  window.addEventListener('mouseup', function(e) {
    if (OscConfig.isDraggingSample) {
      OscConfig.isDraggingSample = false;
      canvasElement.style.cursor = 'pointer'; // Возвращаем стандартный курсор
    }
  });

  // 3. Интерактивный тумблер на самом экране холста
  canvasElement.onclick = function() {
    if (OscConfig.isPowerOn) {
      // Клик по включенному экрану -> ВЫКЛЮЧАЕМ
      OscConfig.isPowerOn = false;

      // Останавливаем анимацию, чтобы не грузить процессор
      if (OscConfig.animationFrameId) {
        cancelAnimationFrame(OscConfig.animationFrameId);
        OscConfig.animationFrameId = null;
      }

      // Перерисовываем экран в выключенный режим (false)
      gridOscillograph(false);
    } else {
      // Клик по выключенному экрану -> ВКЛЮЧАЕМ
      OscConfig.isPowerOn = true;

      // Перезапускаем сохраненный до этого режим анимации
      restartOscLoop();
    }
  };

}

/**
 * Handles mode switch clicks (`sw0`–`sw5` or `p_sw0`–`p_sw5`), synchronizes all
 * `<webaudio-switch>` controls in `#btns_osc`, and restarts the render loop.
 *
 * @since 1.0.0
 *
 * @param {string} mode Switch or label element ID (e.g., 'sw0' or 'p_sw1').
 * @return {void}
 */
function p_swX_click(mode) {
  // 1. Приводим входящий ID к единому стандарту (например, если пришло "sw1" от переключателя или текста)
  const targetMode = mode.startsWith('p_') ? mode.replace('p_', '') : mode;

  // 2. Устанавливаем текущий режим в конфигурацию осциллографа
  OscConfig.currentMode = targetMode;

  // 3. Синхронизируем визуальное состояние ВСЕХ элементов webaudio-switch в блоке #btns_osc
  const switches = document.querySelectorAll('#btns_osc webaudio-switch');
  switches.forEach(sw => {
    if (sw.id === targetMode) {
      // Включаем нужный переключатель (ставим 1, если он вдруг еще не зажат)
      if (sw.value != 1) sw.value = 1;
    } else {
      // Принудительно гасим и сбрасываем все остальные переключатели в группе
      if (sw.value != 0) sw.value = 0;
    }
  });
  // 4. Перезапускаем цикл отрисовки холста
  restartOscLoop();
}

/**
 * Cancels any pending animation frame and safely restarts the main oscillograph render loop.
 *
 * @since 1.0.0
 * @return {void}
 */
function restartOscLoop() {
  if (OscConfig.animationFrameId) {
    cancelAnimationFrame(OscConfig.animationFrameId);
    OscConfig.animationFrameId = null;
  }
  drawLoop();
}

/**
 * Main rendering dispatcher that draws the CRT background grid and routes rendering
 * to the live waveform, GM/GS/XG envelope/modulator/sample plots, or RAM monitor.
 *
 * @since 1.0.0
 * @return {void}
 */
function drawLoop() {
  if (!OscConfig.ctx) return;

  // 1. Очищаем canvas и рисуем авторскую сетку-подложку
  gridOscillograph(true);

  // Определяем текущий MIDI стандарт (дефолт GM)
  const currentMidiStandard = typeof standMidi !== 'undefined' ? standMidi : 'GM';

  // 3. Ветвление логики на основе ваших РЕАЛЬНЫХ функций
  switch (OscConfig.currentMode) {
    case 'sw0':
      // Отрисовка живого звука
      drawLiveAudioWave();
      // Перезапуск анимации
      OscConfig.animationFrameId = requestAnimationFrame(drawLoop);
      break;

    case 'sw1':
    case 'sw2':
    case 'sw3':
    case 'sw4':
      // Вычисляем номер линии/кнопки (от 1 до 4)
      const lineNumber = parseInt(OscConfig.currentMode.replace('sw', ''), 10);

      // Режимы SoundFont: рисуем по новой изолированной функции из HTML таблицы
      if (currentMidiStandard === 'GS' || currentMidiStandard === 'XG') {
        switch(OscConfig.drawCurve){
          case 'gen':
            drawAHDSRCurveGSXG(lineNumber);
            break;
          case 'mod':
            drawModulatorsGSXG(lineNumber);
            break;
          case 'smpl':
            drawaSmplesGSXG(lineNumber);
            break;
        }
      } else {
        drawAHDSRCurveGM(lineNumber);
      }
      break;

    case 'sw5':
      // Ваша родная функция монитора памяти V8
      drawRamToOscilloscope();
      // Перезапуск анимации
      OscConfig.animationFrameId = requestAnimationFrame(drawLoop);
      break;
  }
}

/**
 * Parses volume envelope generator values (`delayVolEnv` through `releaseVolEnv`)
 * from all rows of the GS/XG SoundFont Editor HTML table.
 *
 * @since 1.0.0
 * @return {Array<Object>} Array of raw generator parameter objects per instrument layer.
 */
function parseTableToSFArray() {
  const table = document.getElementById('soundEditorGSXG');
  if (!table) return [];

  const tbody = table.querySelector('tbody');
  if (!tbody) return [];

  const rows = tbody.querySelectorAll('tr');
  const sfArray = [];

  rows.forEach((row) => {
    // Для каждой строки собираем объект генераторов.
    // Названия атрибутов data-gen или классов инпутов адаптируйте под ваши реальные (например: .input-attack или data-gen="attackVolEnv")
    // Ниже приведен универсальный поиск инпутов по их ID/имени/атрибуту внутри текущей строки:
    const getVal = (genName) => {
      // Ищем инпут, у которого name, id или класс совпадает с именем генератора SoundFont
      const input = row.querySelector(`input[name="${genName}"], input[id*="${genName}"], input.${genName}`);
      if (input) return input.value;

      // Если это не инпут, а просто текстовая ячейка с атрибутом (например, <td data-gen="attackVolEnv">)
      const cell = row.querySelector(`[data-gen="${genName}"]`);
      return cell ? cell.textContent.trim() : undefined;
    };

    const layerGenData = {
      delayVolEnv:   getVal('delayVolEnv'),
      attackVolEnv:  getVal('attackVolEnv'),
      holdVolEnv:    getVal('holdVolEnv'),
      decayVolEnv:   getVal('decayVolEnv'),
      sustainVolEnv: getVal('sustainVolEnv'),
      releaseVolEnv: getVal('releaseVolEnv')
    };

    sfArray.push(layerGenData);
  });

  return sfArray; // Возвращает массив [{delayVolEnv: "0", attackVolEnv: "-12000", ...}, {...}]
}

/**
 * Renders the radial CRT phosphor background gradient and 15px coordinate grid.
 *
 * @since 1.0.0
 *
 * @param {boolean} mode True for powered-on teal display, false for powered-off dark grey display.
 * @return {void}
 */
function gridOscillograph(mode) {
  const ctx = OscConfig.ctx;
  const canvas = OscConfig.canvas;
  if (!ctx || !canvas) return;

  // Сбрасываем глобальные настройки текста к дефолтным (защита от RAM-монитора)
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // Создаем ваш фирменный радиальный градиент свечения ЭЛТ-трубки
  const gradient = ctx.createRadialGradient(90, 90, 40, 90, 90, 120);

  if (true === mode) {
    // Палитра включенного прибора (Благородный бирюзовый эмбиент)
    gradient.addColorStop("0", "#3E9495");
    gradient.addColorStop(".9", "#17494A");
    gradient.addColorStop("1", "#5D5D55");

    // Запускаем CSS-анимацию fadein для включения
    canvas.setAttribute("style", "animation:fadein 1s linear 1 normal forwards; position: absolute; top:42px; left:27px; cursor:pointer;");
  } else {
    // Палитра выключенного, обесточенного прибора (Глубокий серый)
    gradient.addColorStop(".9", "#393935");
    gradient.addColorStop("1", "#5D5D55");

    // Статический стиль без анимации для выключенного состояния
    canvas.setAttribute("style", "position: absolute; top:42px; left:27px; cursor:pointer;");
  }

  // Заливаем холст градиентом подложки
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Рисуем сетку строго по вашему авторскому алгоритму
  ctx.lineWidth = 1;
  ctx.strokeStyle = "#5D5D55"; // Фирменный цвет линий сетки
  ctx.beginPath();

  // Центральная ось X
  ctx.moveTo(0, canvas.height / 2);
  ctx.lineTo(canvas.width, canvas.height / 2);

  // Горизонтальные линии (вверх и вниз от центра)
  for (let i = canvas.height / 2; i < canvas.height; i = i + 15) {
    ctx.moveTo(0, i); ctx.lineTo(canvas.width, i);
  }
  for (let i = canvas.height / 2; i > 0; i = i - 15) {
    ctx.moveTo(0, i); ctx.lineTo(canvas.width, i);
  }

  // Вертикальные линии (влево и вправо от центра)
  for (let i = canvas.width / 2; i < canvas.width; i = i + 15) {
    ctx.moveTo(i, 0); ctx.lineTo(i, canvas.height);
  }
  for (let i = canvas.width / 2; i > 0; i = i - 15) {
    ctx.moveTo(i, 0); ctx.lineTo(i, canvas.height);
  }

  ctx.stroke();
}

/**
 * Renders the real-time time-domain audio waveform (`sw0` mode) from the synthesizer's
 * main AnalyserNode, skipping trace drawing during absolute silence.
 *
 * @since 1.0.0
 * @return {void}
 */
function drawLiveAudioWave() {
  const ctx = OscConfig.ctx;
  const synth = OscConfig.synth;
  if (!synth) return;

  const analyzer = synth.getAnalyzerMain ? synth.getAnalyzerMain() : null;
  if (!analyzer) return;

  // Безопасный массив масштабов по горизонтали
  const fftSizes = new Array(4096, 2048, 1024, 512, 256, 128, 64, 32);

  // Применяем масштаб по горизонтали
  analyzer.fftSize = fftSizes[OscConfig.scaleX] || 1024;

  const bufferLength = analyzer.frequencyBinCount;
  const dataArray = new Uint8Array(bufferLength);
  analyzer.getByteTimeDomainData(dataArray);

  // 1. ДЕТЕКТОР ТИШИНЫ: Проверяем, есть ли живой сигнал в буфере
  let isAbsoluteSilence = true;
  for (let i = 0; i < bufferLength; i++) {
    // Если хотя бы один сэмпл отклонился от центральной оси (128)
    // больше чем на минимальный порог шума (например, 1), значит сигнал есть
    if (Math.abs(dataArray[i] - 128) > 1) {
      isAbsoluteSilence = false;
      break; // Сигнал обнаружен, выходим из проверки
    }
  }

  // Если в эфире полная тишина — просто выходим из функции,
  // не рисуя горизонтальную линию по центру холста
  if (isAbsoluteSilence) {
    return;
  }

  // 2. ОТРИСОВКА ЛУЧА (срабатывает только если есть звук)
  const amplitudeScales = {
    "-4": 0.15, "-3": 0.3, "-2": 0.5, "-1": 0.75,
     "0": 1.0,
     "1": 1.5,   "2": 2.0,  "3": 3.0,  "4": 4.0
  };

  const currentAmpMultiplier = amplitudeScales[OscConfig.scaleY] || 1.0;

  ctx.strokeStyle = 'white'; // Белый авторский луч
  ctx.lineWidth = 1;
  ctx.beginPath();

  const sliceWidth = 180 / bufferLength;
  let x = 0;

  for (let i = 0; i < bufferLength; i++) {
    const signal = (dataArray[i] - 128) / 128.0;
    const amplifiedSignal = signal * currentAmpMultiplier;
    const y = 90 + (amplifiedSignal * 90);
    const clampedY = Math.max(0, Math.min(180, y));

    if (i === 0) {
      ctx.moveTo(x, clampedY);
    } else {
      ctx.lineTo(x, clampedY);
    }
    x += sliceWidth;
  }

  ctx.stroke();
}

/**
 * Converts a numeric MIDI note pitch (0–127) into scientific pitch notation (e.g., 'C4').
 *
 * @since 1.0.0
 *
 * @param {number} midiNumber MIDI note number.
 * @return {string} Formatted note name and octave, or '—' if invalid.
 */
function midiNoteToName(midiNumber) {
  if (midiNumber === undefined || midiNumber === null || isNaN(midiNumber)) return '—';
  const notes = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const octave = Math.floor(midiNumber / 12) - 1;
  const noteIndex = midiNumber % 12;
  return `${notes[noteIndex]}${octave}`;
}

/**
 * Renders a zoomable, pannable peak-to-peak PCM waveform for the selected SoundFont
 * zone (`sw1`–`sw4` in `smpl` mode), complete with loop start/end markers and zoom HUD.
 *
 * @since 1.0.0
 * @async
 * @param {number} lineNumber Instrument zone row index (1 to 4).
 * @return {Promise<void>}
 */
async function drawaSmplesGSXG(lineNumber) {
  let dataNote = soundFont.getKeyData(curBank, curProg, curNote);
  if (!dataNote) return;

  const ctx = OscConfig.ctx;
  const table = document.getElementById('soundEditorGSXG');

  if (!table) return;

  // Получаем цвета луча по номеру линии
  const colors = { 1: "red", 2: "blue", 3: "green", 4: "brown" };
  const color = colors[lineNumber] || "#00E5FF";

  ctx.textAlign = 'left';

  // 2. ПАРСИНГ ДАННЫХ ИЗ СТРОКИ ТАБЛИЦЫ ДОМ
  const tbody = table.querySelector('tbody');
  if (!tbody) return;
  const rows = tbody.querySelectorAll('tr');

  // lineNumber идет от 1 до 4, поэтому индекс строки равен lineNumber - 1
  const row = rows[lineNumber - 1];
  if (!row) return;

    const width = OscConfig.canvas.width;
    const height = OscConfig.canvas.height;
    const midY = height / 2;

    // 2. Безопасно извлекаем объект сэмпла из полученных данных dataNote
    const sampleObj = await dataNote.sample;

    if (!sampleObj || typeof sampleObj.getAudioData !== 'function') {
      console.warn("Аудио-данные для выбранной зоны не найдены");
      // Рисуем заглушку, чтобы канвас не оставался пустым
      ctx.fillStyle = '#333';
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Нет аудио данных', width / 2, height / 2);
      return;
    }

    // Получаем PCM-данные выбранного сэмпла
    const pcmData = await sampleObj.getAudioData();
    if (!pcmData || pcmData.length === 0) {
        ctx.clearRect(0, 0, width, height);
        gridOscillograph(true);
        return;
    }

    const totalSamples = pcmData.length;

    // === 1. МАТЕМАТИКА МАСШТАБИРОВАНИЯ X (ЗУМ И СКРОЛЛ) ===
    // scaleX от 0 (весь сэмпл) до 7 (максимальный зум - 512 отсчетов)
    const baseViewPercent = 0.1; // диапазон: 0.01 - 0.5
    let visibleSamplesCount = Math.floor(totalSamples * baseViewPercent);

    if (OscConfig.scaleX > 0) {
        const minWindow = 512; // Минимальное окно при максимальном зуме (в отсчетах)
        const steps = 7;

        // Экспоненциальный зум от нашей растянутой базы до максимальных 512 отсчетов
        const factor = Math.pow(minWindow / (totalSamples * baseViewPercent), OscConfig.scaleX / steps);
        visibleSamplesCount = Math.max(minWindow, Math.floor(totalSamples * baseViewPercent * factor));
    }

    // Рассчитываем шаг: сколько отсчетов PCM приходится на 1 пиксель канваса
    const samplesPerPixel = visibleSamplesCount / width;

    // Ограничиваем скролл (sampleScrollX), чтобы экран не улетал за пределы сэмпла
    OscConfig.sampleScrollX = Math.max(0, Math.min(OscConfig.sampleScrollX, totalSamples - visibleSamplesCount));
    const startIndex = Math.floor(OscConfig.sampleScrollX);

    // === 2. МАТЕМАТИКА МАСШТАБИРОВАНИЯ Y (АМПЛИТУДА) ===
    // Используем ваш массив amplitudeScales. Если scaleY вне диапазона, берем 1.0
    const amplitudeScales = { "-4": 0.15, "-3": 0.3, "-2": 0.5, "-1": 0.75, "0": 1.0, "1": 1.5, "2": 2.0, "3": 3.0, "4": 4.0 };
    const currentAmpMultiplier = amplitudeScales[OscConfig.scaleY] || 1.0;

    // Определяем делитель в зависимости от битности данных (для Float32Array делитель 1)
    const amplitudeDivider = (pcmData instanceof Float32Array) ? 1 : 128;

    // Перерисовываем фоновую сетку (бирюзовый экран) перед нанесением графиков
    ctx.clearRect(0, 0, width, height);
    gridOscillograph(true);
    // === 3. АЛГОРИТМ Peak-to-Peak ОТРИСОВКИ ВОЛНЫ ===
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.fillStyle = 'rgba(0, 240, 255, 0.15)'; // Легкая заливка
    ctx.lineWidth = 1;

    // Массивы для хранения верхнего и нижнего контура волны
    const topPoints = [];
    const bottomPoints = [];

    for (let x = 0; x < width; x++) {
        const startIdx = startIndex + Math.floor(x * samplesPerPixel);
        const endIdx = startIndex + Math.floor((x + 1) * samplesPerPixel);

        let min = 32767;
        let max = -32768;
        let hasData = false;

        for (let i = startIdx; i < endIdx; i++) {
            if (i >= totalSamples) break;
            const val = pcmData[i];
            if (val < min) min = val;
            if (val > max) max = val;
            hasData = true;
        }

        if (!hasData) {
            min = 0;
            max = 0;
        }

        // Если мы растягиваем график, переключаемся на точечную отрисовку периода
        if (samplesPerPixel < 3.0) {
            const sampleIdx = startIndex + Math.floor(x * samplesPerPixel);
            if (sampleIdx < totalSamples) {
                const exactVal = pcmData[sampleIdx];
                min = exactVal;
                max = exactVal;
            }
        }

        const normMin = (min / 32768) * currentAmpMultiplier;
        const normMax = (max / 32768) * currentAmpMultiplier;

        // ПРАВИЛЬНАЯ ГЕОМЕТРИЯ: Максимум идет вверх (вычитаем), минимум идет вниз (прибавляем)
        const minY = midY - (normMax * midY);
        const maxY = midY - (normMin * midY);

        topPoints.push({ x: x, y: minY });
        bottomPoints.push({ x: x, y: maxY });
    }

    if (topPoints.length > 0) {
        // Начинаем рисовать верхний контур слева направо
        ctx.moveTo(topPoints[0].x, topPoints[0].y);
        for (let x = 1; x < topPoints.length; x++) {
            ctx.lineTo(topPoints[x].x, topPoints[x].y);
        }

        // Переходим на нижний контур и ведем его справа налево для замыкания фигуры
        for (let x = bottomPoints.length - 1; x >= 0; x--) {
            ctx.lineTo(bottomPoints[x].x, bottomPoints[x].y);
        }

        ctx.closePath();
        ctx.fill();   // Создает объемный силуэт волны
        ctx.stroke(); // Рисует четкую бирюзовую линию
    }

    // Линейно соединяем верхний контур слева направо
    ctx.moveTo(topPoints[0].x, topPoints[0].y);
    for (let x = 1; x < width; x++) {
        ctx.lineTo(topPoints[x].x, topPoints[x].y);
    }

    // Соединяем нижний контур справа налево, замыкая фигуру
    for (let x = width - 1; x >= 0; x--) {
        ctx.lineTo(bottomPoints[x].x, bottomPoints[x].y);
    }

    ctx.closePath();
    ctx.fill();   // Заливаем тело волны полупрозрачным цветом (убирает эффект "точек")
    ctx.stroke(); // Прорисовываем четкую внешнюю линию контура

    // === 4. ОТРИСОВКА МАРКЕРОВ ЦИКЛИЧЕСКОЙ ПЕТЛИ (LOOP START / END) ===
    const getSmplVal = (smplName) => {
        // Объект 'row' должен быть определен выше в вашей функции на основе lineNumber
        const input = row.querySelector(`input[name="${smplName}"], input[id*="${smplName}"], input.${smplName}`);
        return input ? input.value : undefined;
    };

    // Забираем значения и принудительно приводим к числам для корректных расчетов
    const startLoop = parseInt(getSmplVal('startLoop'), 10);
    const endLoop = parseInt(getSmplVal('endLoop'), 10);

    const drawLoopMarker = (sampleIdx, label) => {
        // Если значение не распарсилось в число, маркер не рисуем
        if (isNaN(sampleIdx)) return;

        // Пересчитываем индекс сэмпла в координату X экрана с учетом скролла и зума
        const x = Math.floor((sampleIdx - startIndex) / samplesPerPixel);

        // Рисуем маркер, только если он попадает в видимую область экрана 180px
        if (x >= 0 && x <= width) {
            ctx.beginPath();
            ctx.strokeStyle = 'rgba(255, 68, 68, 0.85)'; // Красный цвет
            ctx.lineWidth = 1;
            ctx.setLineDash([4, 4]); // Пунктир, чтобы не перекрывать волну
            ctx.moveTo(x, 0);
            ctx.lineTo(x, height);
            ctx.stroke();
            ctx.setLineDash([]); // Сбрасываем пунктир

            // Подпись маркера сверху
            ctx.font = '9px sans-serif';
            ctx.fillStyle = 'rgba(255, 68, 68, 0.9)';
            ctx.textAlign = (x > width - 35) ? 'right' : 'left'; // Сдвиг текста у края
            ctx.fillText(label, (x > width - 35) ? x - 4 : x + 4, 12);
        }
    };

    drawLoopMarker(startLoop, 'L-Start');
    drawLoopMarker(endLoop, 'L-End');

    // === 5. ОТРИСОВКА ИНДИКАТОРА [ ZOOM / POSITION ] С ЖЕЛТЫМ МАРКЕРОМ ===
    ctx.font = 'normal 11px sans-serif';
    ctx.textBaseline = 'middle';

    // Вычисляем текущие значения масштаба и позиции
    const currentCenterSample = startIndex + (visibleSamplesCount / 2);
    const positionPercent = Math.min(100, Math.max(0, ((currentCenterSample / totalSamples) * 100))).toFixed(0) + '%';
    const zoomX = (totalSamples / visibleSamplesCount).toFixed(1) + 'x';

    const textPart1 = `Zoom: `;
    const textPart2 = `  |  Pos: `;

    ctx.textAlign = 'left';
    // Находим суммарную длину строки для точного центрирования
    const totalWidth = ctx.measureText(textPart1).width +
                       ctx.measureText(zoomX).width +
                       ctx.measureText(textPart2).width +
                       ctx.measureText(positionPercent).width;

    let startX = (width - totalWidth) / 2;
    const targetY = 165; // Позиция по вертикали в нижней зоне холста 180x180

    // Печатаем по сегментам с чередованием цветов
    ctx.fillStyle = '#CACACA'; // Серый
    ctx.fillText(textPart1, startX, targetY);
    startX += ctx.measureText(textPart1).width;

    ctx.fillStyle = '#FFFFFF'; // Белый
    ctx.fillText(zoomX, startX, targetY);
    startX += ctx.measureText(zoomX).width;

    ctx.fillStyle = '#CACACA'; // Серый
    ctx.fillText(textPart2, startX, targetY);
    startX += ctx.measureText(textPart2).width;

    ctx.fillStyle = '#FFEB3B'; // Наш желтый маркер
    ctx.fillText(positionPercent, startX, targetY);
}

/**
 * Animates the real-time transfer curve and lagged input/output crosshair for a
 * SoundFont2 modulator (`sw1`–`sw4` in `mod` mode) based on curve type, polarity, and direction.
 *
 * @since 1.0.0
 *
 * @param {number} lineNumber Instrument zone row index (1 to 4).
 * @return {void}
 */
function drawModulatorsGSXG(lineNumber){
  const ctx = OscConfig.ctx;
  const table = document.getElementById('soundEditorGSXG');

  if (!table) return;

  // Получаем цвета луча по номеру линии
  const colors = { 1: "red", 2: "blue", 3: "green", 4: "brown" };
  const color = colors[lineNumber] || "#00E5FF";

  ctx.textAlign = 'left';

  // 2. ПАРСИНГ ДАННЫХ ИЗ СТРОКИ ТАБЛИЦЫ ДОМ
  const tbody = table.querySelector('tbody');
  if (!tbody) return;
  const rows = tbody.querySelectorAll('tr');

  // lineNumber идет от 1 до 4, поэтому индекс строки равен lineNumber - 1
  const row = rows[lineNumber - 1];
  if (!row) return;

  // Хелпер для чтения значений инпутов из строки
  const getModVal = (modName) => {
    const input = row.querySelector(`input[id*="${modName}"][id*="${OscConfig.modSrc}"]`);
    if("type" === modName || "index" === modName){
      return input ? input.value : undefined;
    }else{
      return input ? input.checked : undefined;
    }
  };

  // Переводим сырые данные в физические секунды и уровень для отрисовки
  let type      = getModVal('type');
  let index     = getModVal('index');
  let polarity  = getModVal('polarity');
  let direction = getModVal('direction');
  let palette   = getModVal('palette');

  let inputSlider = document.getElementById('mod-input-source');
  let inputVal = document.getElementById('span-source-val');

  let amountSlider = document.getElementById('mod-input-amount');
  let amountVal = document.getElementById('span-amount-val');

  let lagSlider = document.getElementById('mod-input-lag');
  let lagVal = document.getElementById('span-lag-val');

  let outputVal = document.getElementById('span-output-val');

  //Проверка готовности интерфейса
  if(!inputSlider){
    informPanelEditor.style.color = '#FF6B6B';
    informPanelEditor.innerHTML = "Select any prm of Modelators fiield";
    return;
  }

  let currentTargetX = parseInt(inputSlider.value) / 127;
  let animatedX = currentTargetX;
  let lastTime = performance.now();

  function draw() {
    let w = OscConfig.canvas.width;
    let h = OscConfig.canvas.height;
    let midY = h / 2;

    gridOscillograph(true);

    // if (!inputSlider) return;
    let sliderValue = parseInt(inputSlider.value);

    // if (!amountSlider) return;
    let amountPct = parseInt(amountSlider.value);

    // if (!lagSlider) return;
    let lagMs = parseInt(lagSlider.value);

    let now = performance.now();
    let deltaTime = now - lastTime;
    lastTime = now;

    let percent = Math.round((sliderValue / 127) * 100);
    inputVal.textContent = sliderValue + ' (' + percent + '%)';
    amountVal.textContent = (amountPct >= 0 ? '+' : '') + amountPct + '%';
    lagVal.textContent = lagMs + ' мс';

    // Функция расчета трансформации SF2
    function getCurveY(xVal) {
      let xNorm = xVal;
      if (direction) xNorm = 1 - xNorm;

      let yNorm = xNorm;
      if (type === '1') yNorm = Math.pow(xNorm, 2);                     //Concave
      if (type === '2') yNorm = Math.sin(xNorm * Math.PI / 2);          //Convex
      if (type === '3') yNorm = (1 - Math.cos(xNorm * Math.PI)) / 2;    //Switch

      if (true === polarity) {
        yNorm = yNorm * 2 - 1;
      }

      return yNorm * (amountPct / 100);
    }

    // 2. Отрисовка сигнальной кривой
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();

    for (let i = 0; i <= w; i++) {
      let x = i / w;
      let y = getCurveY(x);
      let canvasY = midY - (y * midY);

      if (i === 0) ctx.moveTo(i, canvasY);
      else ctx.lineTo(i, canvasY);
    }
    ctx.stroke();

    // 3. Генератор скольжения (Lag)
    let targetX = (sliderValue === 64) ? 0.5 : sliderValue / 127;

    if (lagMs === 0) {
      animatedX = targetX;
    } else {
      let factor = deltaTime / lagMs;
      if (factor > 1) factor = 1;
      animatedX += (targetX - animatedX) * factor;
    }

    let finalY = getCurveY(animatedX);

    if (polarity && Math.abs(finalY) < 0.001) {
      finalY = 0;
    }

    if (outputVal) {
      outputVal.textContent = finalY.toFixed(2);
    }

    const canvasPtX = animatedX * w;
    const canvasPtY = midY - (finalY * midY);

    // 4. Отрисовка линий прицела
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'white';
    ctx.setLineDash([4, 4]);

    ctx.beginPath();
    ctx.moveTo(canvasPtX, canvasPtY);
    ctx.lineTo(canvasPtX, midY);

    ctx.moveTo(canvasPtX, canvasPtY);
    ctx.lineTo(polarity ? w / 2 : 0, canvasPtY);
    ctx.stroke();

    ctx.setLineDash([]);

    // 5. Индикаторная точка
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(canvasPtX, canvasPtY, 5, 0, Math.PI * 2);
    ctx.fill();

    // Проверяем: если режим или вкладка сменились, останавливаем поток анимации
    if (OscConfig.currentMode === ('sw' + lineNumber) && OscConfig.drawCurve === 'mod') {
      requestAnimationFrame(draw);
    }
  }
  draw();
}

/**
 * Draws the linear AHDSR (Attack, Hold, Decay, Sustain, Release) volume envelope
 * curve and numeric parameter readout for a GM oscillator row (`sw1`–`sw4`).
 *
 * @since 1.0.0
 *
 * @param {number} lineNumber Oscillator row index (1 to 4).
 * @return {void}
 */
function drawAHDSRCurveGM(lineNumber) {
  const ctx = OscConfig.ctx;
  const table = document.getElementById('soundeditorGM'); // Подключаем таблицу GM

  if (!table) return;

  // Получаем цвета луча по номеру линии
  const colors = { 1: "red", 2: "blue", 3: "green", 4: "brown" };
  const color = colors[lineNumber] || "#00E5FF";

  ctx.textAlign = 'left';

  // 1. ОТРИСОВКА ОСЕЙ КООРДИНАТ (Ваш фирменный стиль)
  ctx.beginPath();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "white";

  // Ось X (Время)
  ctx.moveTo(15, 90); ctx.lineTo(180, 90);
  ctx.lineTo(170, 88); ctx.lineTo(170, 92); ctx.lineTo(180, 90);
  ctx.fillStyle = "#C3C3C3";
  ctx.font = "normal 10px sans-serif";
  ctx.fillText("sec", 160, 100);

  // Ось Y (Уровень)
  ctx.moveTo(15, 90); ctx.lineTo(15, 15);
  ctx.lineTo(15, 5);  ctx.lineTo(13, 15); ctx.lineTo(17, 15); ctx.lineTo(15, 5);
  ctx.fillText("dB", 1, 10);
  ctx.stroke();

  // 2. ПАРСИНГ ДАННЫХ ИЗ СТРОКИ ТАБЛИЦЫ DOM (#soundeditorGM)
  const tbody = table.querySelector('tbody');
  if (!tbody) return;
  const rows = tbody.querySelectorAll('tr');

  // lineNumber идет от 1 до 4, поэтому индекс строки в tbody равен lineNumber - 1
  const row = rows[lineNumber];
  if (!row) return;

  // Хелпер для точного чтения значений инпутов из текущей строки <tr>
  // Ищет инпут по его атрибуту name, id или классу (a, h, d, s, r)
  const getVal = (paramName) => {
    const input = row.querySelector(`input[name="${paramName}"], input[id*="${paramName}"], input.${paramName}`);
    return input ? parseFloat(input.value) : 0;
  };

  // Извлекаем чистые значения напрямую из HTML-инпутов строки
  const aVal = getVal('a') || 0; // Время атаки в секундах
  const hVal = getVal('h') || 0; // Время удержания в секундах
  const dVal = getVal('d') || 0; // Время спада в секундах
  const sVal = getVal('s') || 0; // Уровень сустейна (0.0 - 1.0)
  const rVal = getVal('r') || 0; // Время затухания в секундах

  // 3. МАТЕМАТИЧЕСКИЙ РАСЧЕТ РЕАЛЬНЫХ ТОЧЕК
  const timeScale = 50;
  const startX = 15; // Начало координат по оси X

  // Вычисляем точные координаты X для каждой стадии
  const attackX  = startX + (aVal * timeScale);
  const holdX    = attackX + (hVal * timeScale);
  const decayX   = holdX + (dVal * timeScale);
  const sustainX = decayX + 30; // Фиксированная длина полки сустейна (30px) для наглядности
  const releaseX = sustainX + (rVal * timeScale);

  // Ограничиваем график по правому краю холста (175px), чтобы линии не вылетали за стрелочку
  const clampX = (x) => Math.min(175, x);

  // Вычисляем координату Y для уровня Sustain (рабочий диапазон от 15px до 90px = 75px высоты)
  const sustainY = 90 - (Math.max(0, Math.min(1, sVal)) * 75);

  // 4. ОТРИСОВКА РЕАЛЬНОЙ КРИВОЙ AHDSR (Линейная классическая для GM)
  ctx.beginPath();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2; // Утолщаем линию луча для красоты

  ctx.moveTo(startX, 90);                         // 1. Старт из нуля (15, 90)
  ctx.lineTo(clampX(attackX), 15);                // 2. Пик Атаки (громкость 100% = Y 15)
  ctx.lineTo(clampX(holdX), 15);                  // 3. Конец Удержания (Hold)
  ctx.lineTo(clampX(decayX), sustainY);           // 4. Спад до уровня Сустейна (Decay)
  ctx.lineTo(clampX(sustainX), sustainY);         // 5. Удержание ноты (Sustain)
  ctx.lineTo(clampX(releaseX), 90);               // 6. Полное затухание в ноль (Release)
  ctx.stroke();

  // 5. Код текстового блока для GM и GS/XG
  ctx.fillStyle = "#C3C3C3";
  ctx.font = "normal 12px sans-serif";

  ctx.fillText("Attack :", 15, 118);  ctx.fillText(aVal.toFixed(2) + " s", 75, 118);
  ctx.fillText("Hold :", 15, 131);    ctx.fillText(hVal.toFixed(2) + " s", 75, 131);
  ctx.fillText("Decay :", 15, 143);   ctx.fillText(dVal.toFixed(2) + " s", 75, 143);
  ctx.fillText("Sustain :", 15, 156); ctx.fillText(sVal.toFixed(2), 75, 156);
  ctx.fillText("Release :", 15, 169); ctx.fillText(rVal.toFixed(2) + " s", 75, 169);
}

/**
 * Converts SoundFont2 timecents and centibels into physical seconds and decibels,
 * then plots the logarithmic AHDSR envelope curve for a GS/XG layer (`sw1`–`sw4`).
 *
 * @since 1.0.0
 *
 * @param {number} lineNumber Instrument zone row index (1 to 4).
 * @return {void}
 */
function drawAHDSRCurveGSXG(lineNumber) {
  const ctx = OscConfig.ctx;
  const table = document.getElementById('soundEditorGSXG');
  if (!table) return;

  // Получаем цвета луча по номеру линии
  const colors = { 1: "red", 2: "blue", 3: "green", 4: "brown" };
  const color = colors[lineNumber] || "#00E5FF";
  ctx.textAlign = 'left';

  // 1. ОТРИСОВКА ОСЕЙ КООРДИНАТ (Ваш фирменный стиль)
  ctx.beginPath();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "white";
  // Ось X (Время)
  ctx.moveTo(15, 90); ctx.lineTo(180, 90); ctx.lineTo(170, 88); ctx.lineTo(170, 92); ctx.lineTo(180, 90);
  ctx.fillStyle = "#C3C3C3";
  ctx.font = "normal 10px sans-serif";
  ctx.fillText("sec", 160, 100);
  // Ось Y (Уровень)
  ctx.moveTo(15, 90); ctx.lineTo(15, 15); ctx.lineTo(15, 5); ctx.lineTo(13, 15); ctx.lineTo(17, 15); ctx.lineTo(15, 5);
  ctx.fillText("dB", 1, 10);
  ctx.stroke();

  // 2. ПАРСИНГ ДАННЫХ ИЗ СТРОКИ ТАБЛИЦЫ ДОМ
  const tbody = table.querySelector('tbody');
  if (!tbody) return;
  const rows = tbody.querySelectorAll('tr');
  const row = rows[lineNumber - 1];
  if (!row) return;

  // Хелпер для чтения значений инпутов из строки
  const getGenVal = (genName) => {
    const input = row.querySelector(`input[name="${genName}"], input[id*="${genName}"], input.${genName}`);
    return input ? input.value : undefined;
  };

  // Конвертеры SoundFont (timecents -> секунды, centidibels -> linear)
  const tcToSec = (val, defCents) => {
    if (val === undefined || val === null || val === "") return Math.pow(2, defCents / 1200);
    let cents = parseFloat(val);
    if (isNaN(cents)) cents = defCents;
    if (cents <= -32768) return 0.0;
    return Math.pow(2, cents / 1200);
  };

  const cbToGain = (val, defCb) => {
    if (val === undefined || val === null || val === "") val = defCb;
    let cb = parseFloat(val);
    if (isNaN(cb)) cb = defCb;
    if (cb <= 0) return 1.0;
    const db = cb / 10;
    if (db >= 100) return 0.0;
    return Math.pow(10, -db / 20);
  };

  // Переводим сырые данные в физические секунды и уровень для отрисовки
  const dlyVal = tcToSec(getGenVal('delayVolEnv'), -12000); // Фаза задержки SoundFont
  const aVal = tcToSec(getGenVal('attackVolEnv'), -12000);
  const hVal = tcToSec(getGenVal('holdVolEnv'), -12000);
  const dVal = tcToSec(getGenVal('decayVolEnv'), -12000);
  const sVal = cbToGain(getGenVal('sustainVolEnv'), 0);
  const rVal = tcToSec(getGenVal('releaseVolEnv'), -12000);

  // 3. МАТЕМАТИЧЕСКИЙ РАСЧЕТ РЕАЛЬНЫХ ТОЧЕК
  const timeScale = 50;
  const startX = 15; // Вычисляем координаты X с учетом dlyVal
  const delayX = startX + (dlyVal * timeScale);
  const attackX = delayX + (aVal * timeScale);
  const holdX = attackX + (hVal * timeScale);
  const decayX = holdX + (dVal * timeScale);
  const sustainX = decayX + 30; // Фиксированная длина полки сустейна (30px)
  const releaseX = sustainX + (rVal * timeScale);

  const clampX = (x) => Math.min(175, x);

  // ИЗМЕНЕНИЕ: Расчет Y теперь идет строго в логарифмических децибелах (0 cB = Y:15, 1000 cB = Y:90)
  const rawSustainCb = parseFloat(getGenVal('sustainVolEnv'));
  const sustainCb = isNaN(rawSustainCb) ? 0 : Math.max(0, Math.min(1000, rawSustainCb));
  const sustainY = 15 + ((sustainCb / 1000) * 75);

  // 4. ОТРИСОВКА РЕАЛЬНОЙ КРИВОЙ AHDSR (В шкале децибел спад строго линейный)
  ctx.beginPath();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.moveTo(startX, 90);

  if (dlyVal > 0) ctx.lineTo(clampX(delayX), 90);
  ctx.lineTo(clampX(attackX), 15);
  ctx.lineTo(clampX(holdX), 15);

  // ИЗМЕНЕНИЕ: В дБ-шкале затухание SoundFont является прямой линией, а не Безье curve
  ctx.lineTo(clampX(decayX), sustainY);
  ctx.lineTo(clampX(sustainX), sustainY);
  ctx.lineTo(clampX(releaseX), 90);
  ctx.stroke();

  // 5. Код текстового блока для GM и GS/XG
  ctx.fillStyle = "#C3C3C3";
  ctx.font = "normal 12px sans-serif";
  ctx.fillText("Attack :", 15, 118);
  ctx.fillText(aVal.toFixed(2) + " s", 75, 118);
  ctx.fillText("Hold :", 15, 131);
  ctx.fillText(hVal.toFixed(2) + " s", 75, 131);
  ctx.fillText("Decay :", 15, 143);
  ctx.fillText(dVal.toFixed(2) + " s", 75, 143);
  ctx.fillText("Sustain :", 15, 156);
  // ИЗМЕНЕНИЕ: Выводим значение в честных децибелах (например, -96.0 dB), чтобы соответствовать графику
  ctx.fillText("-" + (sustainCb / 10).toFixed(1) + " dB", 75, 156);
  ctx.fillText("Release :", 15, 169);
  ctx.fillText(rVal.toFixed(2) + " s", 75, 169);
}

/**
 * Plots real-time JavaScript heap memory consumption (`performance.memory`), peak
 * usage line, and Garbage Collector (GC) memory reclamation events (`sw5` mode).
 *
 * @since 1.0.0
 * @return {void}
 */
function drawRamToOscilloscope() {
  const ctx = OscConfig.ctx;
  const rState = OscConfig.ram;

  const memory = (window.performance && window.performance.memory) ? window.performance.memory : null;

  // If the browser does not support the Memory API (for example, Firefox or iOS Safari)
  if (!memory) {
    ctx.font = 'normal 12px sans-serif';
    ctx.fillStyle = '#ff5555';
    ctx.textAlign = 'center';
    ctx.fillText("RAM Monitor unsupported", 90, 85);
    ctx.fillText("in this browser", 90, 105);

    drawRamSeparator(ctx);
    return;
  }

  // Переводим байты в Мегабайты
  const usedMB = memory.usedJSHeapSize / 1024 / 1024;
  const limitMB = memory.jsHeapSizeLimit / 1024 / 1024;

  // We calculate the change (delta) in memory between frames.
  if (rState.lastUsed > 0) {
    rState.delta = usedMB - rState.lastUsed;
  }
  rState.lastUsed = usedMB;

  // We are recording the peak value
  if (usedMB > rState.maxPeak) {
    rState.maxPeak = usedMB;
  }

  // Marking a milestone in history
  rState.history.push(usedMB);
  if (rState.history.length > rState.maxLength) {
    rState.history.shift();
  }

  // Scaling Y to fit the canvas workspace (top 10 cells = 150px)
  const getY = (mbValue) => {
    const y = 150 - (mbValue / limitMB) * 150;
    return Math.max(0, Math.min(150, y));
  };

  // 1. Rendering the grid scale (1 cell = 10% of the V8 heap limit)
  const mbPerCell = (limitMB / 10).toFixed(0);
  ctx.font = 'normal 10px sans-serif';
  ctx.fillStyle = '#CACACA';
  ctx.textAlign = 'left';
  ctx.fillText(`1[#] ≈ ${mbPerCell} Mb`, 55, 13);

  // 2. Memory peak value line (red dashed line spanning the full width)
  if (rState.maxPeak > 0) {
    const peakY = getY(rState.maxPeak);
    ctx.strokeStyle = 'red';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(0, peakY);
    ctx.lineTo(180, peakY);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 3. Plotting the RAM dynamics graph (yellow line)
  if (rState.history.length > 1) {
    ctx.strokeStyle = 'yellow';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < rState.history.length; i++) {
      // The index 'i' acts directly as the X coordinate (with a step of 1px)
      if (i === 0) {
        ctx.moveTo(i, getY(rState.history[i]));
      } else {
        ctx.lineTo(i, getY(rState.history[i]));
      }
    }
    ctx.stroke();
  }

  drawRamSeparator(ctx);

  if (rState.updateTimer <= 0) {
    rState.lastDisplayed = usedMB;
    rState.updateTimer = 30;
  } else {
    rState.updateTimer--;
  }

  ctx.font = 'normal 12px sans-serif';
  ctx.fillStyle = (usedMB > 1000) ? '#ff5555' : '#CACACA';
  ctx.fillText(`RAM: ${rState.lastDisplayed.toFixed(0)}Mb`, 5, 165);

  ctx.fillStyle = '#CACACA';
  ctx.fillText(`PEAK: ${rState.maxPeak.toFixed(0)} Mb`, 90, 165);

  // 5. Logic of the Garbage Collector detector
  const currentTime = Date.now();

  if (currentTime >= rState.freezeUntil) {
    if (rState.delta < -1.0) {
      rState.lastText = `GC ${rState.delta.toFixed(1)}Mb`;
      rState.lastColor = '#55ff55';
      rState.freezeUntil = currentTime + 3000;
    } else if (rState.delta > 1.0) {
      // Идет активное наполнение буферов или сэмплов
      rState.lastText = `+${rState.delta.toFixed(1)}Mb`;
      rState.lastColor = '#CACACA';
      rState.freezeUntil = currentTime + 2000;
    } else {
      rState.lastText = ` 0.0Mb`;
      rState.lastColor = '#CACACA';
    }
  }

  // Выводим результат детектора строго по центру нижней строки
  ctx.fillStyle = rState.lastColor;
  ctx.textAlign = 'center';
  ctx.fillText(rState.lastText, 90, 176);
}

/**
 * Draws a horizontal divider line at Y = 150px separating the RAM graph from the numeric footer.
 *
 * @since 1.0.0
 *
 * @param {CanvasRenderingContext2D} ctx Active 2D canvas rendering context.
 * @return {void}
 */
function drawRamSeparator(ctx) {
  ctx.strokeStyle = '#939393';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 150);
  ctx.lineTo(180, 150);
  ctx.stroke();
}
