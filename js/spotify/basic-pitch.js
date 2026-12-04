// We import and immediately re-export the main neural network class from inference.js.
export { BasicPitch } from './inference.js';

// Import and immediately export the polyphonic matrix-to-notes converter from toMidi.js
export { outputToNotesPoly as toMidi } from './toMidi.js';
