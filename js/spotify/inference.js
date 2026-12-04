/**
 * TensorFlow.js Inference Engine for Spotify Basic Pitch Audio-to-MIDI Transcription.
 *
 * Handles audio windowing with boundary overlap padding, batched graph model execution,
 * frame unwrapping, and asynchronous progress reporting for browser-based polyphonic
 * pitch detection in LiteWebSynth.
 *
 * @package    LiteWebSynth
 * @subpackage PitchInferenceEngine
 * @author     Oleg Klenitsky <https://bcr.by>
 * @copyright  2024 Oleg Klenitsky
 * @license    GPL-2.0-or-later
 * @since      1.1.2
 */

import * as tf from '@tensorflow/tfjs';

/**
 * Mapping of semantic Basic Pitch output keys to TensorFlow GraphModel output tensor names.
 *
 * @since 1.1.2
 * @type {{contours: string, onsets: string, frames: string}}
 */
const OUTPUT_TO_TENSOR_NAME = {
    contours: 'Identity',
    onsets: 'Identity_2',
    frames: 'Identity_1',
};

/**
 * Expected number of audio channels for model input (mono = 1).
 *
 * @since 1.1.2
 * @type {number}
 */
const NUM_CHANNELS = 1;

/**
 * Required input audio sample rate in Hz expected by the Basic Pitch model.
 *
 * @since 1.1.2
 * @type {number}
 */
const AUDIO_SAMPLE_RATE = 22050;

/**
 * Hop size in samples between consecutive STFT/CQT analysis frames.
 *
 * @since 1.1.2
 * @type {number}
 */
const FFT_HOP = 256;

/**
 * Output annotation frame rate in frames per second (`AUDIO_SAMPLE_RATE / FFT_HOP`).
 *
 * @since 1.1.2
 * @type {number}
 */
const ANNOTATIONS_FPS = Math.floor(AUDIO_SAMPLE_RATE / FFT_HOP);

/**
 * Duration in seconds of each sliding inference window fed into the neural network.
 *
 * @since 1.1.2
 * @type {number}
 */
const AUDIO_WINDOW_LENGTH_SECONDS = 2;

/**
 * Total number of audio samples contained in a single model inference window.
 *
 * @since 1.1.2
 * @type {number}
 */
const AUDIO_N_SAMPLES = AUDIO_SAMPLE_RATE * AUDIO_WINDOW_LENGTH_SECONDS - FFT_HOP;

/**
 * Total number of overlapping boundary frames shared between adjacent inference windows.
 *
 * @since 1.1.2
 * @type {number}
 */
const N_OVERLAPPING_FRAMES = 30;

/**
 * Half of the overlapping frame count trimmed from both ends of each unwrapped output window.
 *
 * @since 1.1.2
 * @type {number}
 */
const N_OVERLAP_OVER_2 = Math.floor(N_OVERLAPPING_FRAMES / 2);

/**
 * Number of overlapping audio samples between adjacent sliding windows.
 *
 * @since 1.1.2
 * @type {number}
 */
const OVERLAP_LENGTH_FRAMES = N_OVERLAPPING_FRAMES * FFT_HOP;

/**
 * Step size in samples by which the sliding inference window advances across the audio buffer.
 *
 * @since 1.1.2
 * @type {number}
 */
const HOP_SIZE = AUDIO_N_SAMPLES - OVERLAP_LENGTH_FRAMES;

/**
 * Wrapper around the TensorFlow.js Basic Pitch graph model for polyphonic pitch,
 * onset, and pitch-contour inference on 22,050 Hz mono audio.
 *
 * @since 1.1.2
 */
export class BasicPitch {
    /**
     * Initializes the BasicPitch inference engine and loads the TensorFlow graph model.
     *
     * @since 1.1.2
     *
     * @param {string|tf.GraphModel|Promise<tf.GraphModel>} modelOrModelPath URL to the `model.json` manifest or a pre-loaded GraphModel instance/promise.
     * @throws {Error} If `OVERLAP_LENGTH_FRAMES` is not divisible by 2.
     */
    constructor(modelOrModelPath) {
        if (OVERLAP_LENGTH_FRAMES % 2 !== 0) {
            throw new Error(`OVERLAP_LENGTH_FRAMES is not divisible by 2. Is ${OVERLAP_LENGTH_FRAMES}`);
        }

        /**
         * Loaded TensorFlow.js GraphModel instance or pending load promise.
         *
         * @since 1.1.2
         * @type {tf.GraphModel|Promise<tf.GraphModel>}
         */
        this.model =
            typeof modelOrModelPath === 'string'
                ? tf.loadGraphModel(modelOrModelPath)
                : modelOrModelPath;
    }

    /**
     * Shifts the start timestamps of detected note events by a fixed chunk offset
     * and normalizes note property names for the MIDI builder.
     *
     * @since 1.1.2
     *
     * @param {Array<Object>} notes         Array of note event objects returned by `noteFramesToTime`.
     * @param {number}        offsetSeconds Time offset in seconds to add to each note's start time.
     * @return {Array<{startTimeSeconds: number, durationSeconds: number, pitch_midi: number, amplitude: number, pitchBends: Array<number>|undefined}>} Adjusted note event objects.
     */
    adjustNoteStart(notes, offsetSeconds) {
        return notes.map((note) => ({
            startTimeSeconds: note.startTimeSeconds + offsetSeconds,
            durationSeconds: note.durationSeconds,
            pitch_midi: note.pitchMidi,
            amplitude: note.amplitude,
            pitchBends: note.pitchBends,
        }));
    }

    /**
     * Executes neural network inference on a single windowed audio batch and normalizes
     * the returned output tensors into `[frames, onsets, contours]` order.
     *
     * @since 1.1.2
     * @async
     * @param {tf.Tensor3D} reshapedInput Stacked 3D input tensor of shape `[numWindows, AUDIO_N_SAMPLES, 1]`.
     * @param {number}      batchNumber   Zero-based window index to slice and evaluate.
     * @return {Promise<Array<tf.Tensor>>} Three-element array containing `[frames, onsets, contours]` tensors.
     */
    async evaluateSingleFrame(reshapedInput, batchNumber) {
        const model = await this.model;
        const singleBatch = tf.slice(reshapedInput, batchNumber, 1);

        // Launching AI-layer computation
        const results = model.execute(singleBatch, [
            OUTPUT_TO_TENSOR_NAME.frames,
            OUTPUT_TO_TENSOR_NAME.onsets,
            OUTPUT_TO_TENSOR_NAME.contours,
        ]);

        let f, o, c;

        // FORMAT CORRECTION: If the AI returned a named object with keys
        if (results && !Array.isArray(results) && typeof results === 'object') {
            // Retrieving data for the original names of your Google model (v3.13.0)
            f = results["Identity_1:0"] || results["Identity_1"] || tf.zeros();
            o = results["Identity_2:0"] || results["Identity_2"] || tf.zeros();
            c = results["contour"] || results["Identity"] || tf.zeros();
        } else if (Array.isArray(results)) {
            // If a standard array is returned, access the data using the indices or names contained within it.
            f = results[0] || results["Identity_1:0"] || tf.zeros();
            o = results[1] || results["Identity_2:0"] || tf.zeros();
            c = results[2] || results["contour"] || tf.zeros();
        } else {
            // An absolute safeguard against emptiness
            f = tf.zeros();
            o = tf.zeros();
            c = tf.zeros();
        }

        // We return a strictly structured array, which the `evaluateModel` loop expects.
        return [f, o, c];
    }

    /**
     * Pads a mono PCM audio array and slices it into overlapping 2-second tensors
     * while yielding periodically to keep the browser UI responsive.
     *
     * @since 1.1.2
     * @async
     * @param {Float32Array} singleChannelAudioData Mono audio samples at 22,050 Hz.
     * @return {Promise<[tf.Tensor3D, number]>} Tuple containing the stacked 3D window tensor and the original sample count.
     */
    async prepareData(singleChannelAudioData) {
        const paddingLength = Math.floor(OVERLAP_LENGTH_FRAMES / 2);
        const totalSamples = paddingLength + singleChannelAudioData.length;

        const wavSamples = new Float32Array(totalSamples);
        wavSamples.set(singleChannelAudioData, paddingLength);

        const windows = [];
        let offset = 0;
        let iteration = 0;

        while (offset + AUDIO_N_SAMPLES <= wavSamples.length) {
            const chunk = wavSamples.subarray(offset, offset + AUDIO_N_SAMPLES);
            const chunkTensor = tf.tensor(chunk, [AUDIO_N_SAMPLES, 1]);
            windows.push(chunkTensor);
            offset += HOP_SIZE;

            // Every 20 windows, we insert a 1-millisecond micro-pause to keep the browser interface responsive.
            iteration++;
            if (iteration % 20 === 0) {
                await new Promise(resolve => setTimeout(resolve, 1));
            }
        }

        if (offset < wavSamples.length) {
            const chunk = new Float32Array(AUDIO_N_SAMPLES);
            const remaining = wavSamples.subarray(offset);
            chunk.set(remaining);
            const chunkTensor = tf.tensor(chunk, [AUDIO_N_SAMPLES, 1]);
            windows.push(chunkTensor);
        }

        const final3DTensor = tf.stack(windows);
        return [final3DTensor, singleChannelAudioData.length];
    }

    /**
     * Trims overlapping boundary frames from a model output tensor and flattens
     * the batch and time dimensions into a 2D `[frames, bins]` matrix.
     *
     * @since 1.1.2
     *
     * @param {tf.Tensor3D} result Raw 3D model output tensor of shape `[batch, time, bins]`.
     * @return {tf.Tensor2D} Unwrapped 2D tensor with boundary overlaps removed.
     */
    unwrapOutput(result) {
        let rawOutput = result;
        rawOutput = result.slice([0, N_OVERLAP_OVER_2, 0], [-1, result.shape[1] - 2 * N_OVERLAP_OVER_2, -1]);
        const outputShape = rawOutput.shape;
        return rawOutput.reshape([outputShape[0] * outputShape[1], outputShape[2]]);
    }

    /**
     * Runs end-to-end Basic Pitch inference across an entire 22,050 Hz mono audio buffer
     * or Float32Array, streaming unwrapped frame matrices and progress updates via callbacks.
     *
     * @since 1.1.2
     * @async
     * @param {AudioBuffer|Float32Array} resampledBuffer Mono 22,050 Hz AudioBuffer or raw PCM Float32Array.
     * @param {function(Array<Array<number>>, Array<Array<number>>, Array<Array<number>>): void} onComplete Callback receiving `(frames, onsets, contours)` arrays for each processed window.
     * @param {function(number): void} percentCallback Callback receiving normalized completion progress (`0.0` to `1.0`).
     * @return {Promise<void>}
     * @throws {Error} If an `AudioBuffer` is passed with a sample rate other than 22,050 Hz or more than 1 channel.
     */
    async evaluateModel(resampledBuffer, onComplete, percentCallback) {
        let singleChannelAudioData;
        if (resampledBuffer instanceof Float32Array) {
            singleChannelAudioData = resampledBuffer;
        }
        else {
            if (resampledBuffer.sampleRate !== AUDIO_SAMPLE_RATE) {
                throw new Error(`Input audio buffer is not at correct sample rate! ` +
                    `Is ${resampledBuffer.sampleRate}. Should be ${AUDIO_SAMPLE_RATE}`);
            }
            if (resampledBuffer.numberOfChannels !== NUM_CHANNELS) {
                throw new Error(`Input audio buffer is not mono! ` +
                    `Number of channels is ${resampledBuffer.numberOfChannels}. Should be ${NUM_CHANNELS}`);
            }
            singleChannelAudioData = resampledBuffer.getChannelData(0);
        }

        // 1. First, we wait for the `prepareData` function to complete fully (it is now asynchronous).
        const preparedDataResult = await this.prepareData(singleChannelAudioData);

        // 2. And only then do we safely retrieve data from the array using indices.
        const reshapedInput = preparedDataResult[0];
        const audioOriginalLength = preparedDataResult[1];

        const nOutputFramesOriginal = Math.floor(audioOriginalLength * (ANNOTATIONS_FPS / AUDIO_SAMPLE_RATE));
        let calculatedFrames = 0;

        for (let i = 0; i < reshapedInput.shape[0]; ++i) {
            percentCallback(i / reshapedInput.shape[0]);

            // 1. First, we wait for the promise to fully resolve into a final result.
            const singleFrameResult = await this.evaluateSingleFrame(reshapedInput, i);

            // 2. And only then do we safely retrieve the variables from the prepared array using their indices.
            const resultingFrames = singleFrameResult[0];
            const resultingOnsets = singleFrameResult[1];
            const resultingContours = singleFrameResult[2];

            let unwrappedResultingFrames = this.unwrapOutput(resultingFrames);
            let unwrappedResultingOnsets = this.unwrapOutput(resultingOnsets);
            let unwrappedResultingContours = this.unwrapOutput(resultingContours);
            const calculatedFramesTmp = unwrappedResultingFrames.shape[0];
            if (calculatedFrames >= nOutputFramesOriginal) {
                continue;
            }
            if (calculatedFramesTmp + calculatedFrames >= nOutputFramesOriginal) {
                const framesToOutput = nOutputFramesOriginal - calculatedFrames;
                unwrappedResultingFrames = unwrappedResultingFrames.slice([0, 0], [framesToOutput, -1]);
                unwrappedResultingOnsets = unwrappedResultingOnsets.slice([0, 0], [framesToOutput, -1]);
                unwrappedResultingContours = unwrappedResultingContours.slice([0, 0], [framesToOutput, -1]);
            }
            calculatedFrames += calculatedFramesTmp;

            // Secure extraction of AI datasets
            const arrFrames = await unwrappedResultingFrames.array() || [];
            const arrOnsets = await unwrappedResultingOnsets.array() || [];
            const arrContours = await unwrappedResultingContours.array() || [];

            // We strictly ensure that the data passed are indeed iterable JavaScript arrays.
            onComplete(
                Array.isArray(arrFrames) ? arrFrames : Array.from(arrFrames),
                Array.isArray(arrOnsets) ? arrOnsets : Array.from(arrOnsets),
                Array.isArray(arrContours) ? arrContours : Array.from(arrContours)
            );

            // CRITICALLY IMPORTANT: Allow the browser to redraw the progress bar and reset the hang timeout.
            await new Promise(resolve => setTimeout(resolve, 1));

        }
        percentCallback(1.0);
    }
}
//# sourceMappingURL=inference.js.map
