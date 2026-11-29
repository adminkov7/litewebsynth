// Импортируем и сразу экспортируем главный класс нейросети из inference.js
export { BasicPitch } from './inference.js';

// Импортируем и сразу экспортируем полифонический конвертер матриц в ноты из toMidi.js
export { outputToNotesPoly as toMidi } from './toMidi.js';
