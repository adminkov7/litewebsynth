import * as tf from '@tensorflow/tfjs';
const OUTPUT_TO_TENSOR_NAME = {
    contours: 'Identity',
    onsets: 'Identity_2',
    frames: 'Identity_1',
};
const NUM_CHANNELS = 1;
const AUDIO_SAMPLE_RATE = 22050;
const FFT_HOP = 256;
const ANNOTATIONS_FPS = Math.floor(AUDIO_SAMPLE_RATE / FFT_HOP);
const AUDIO_WINDOW_LENGTH_SECONDS = 2;
const AUDIO_N_SAMPLES = AUDIO_SAMPLE_RATE * AUDIO_WINDOW_LENGTH_SECONDS - FFT_HOP;
const N_OVERLAPPING_FRAMES = 30;
const N_OVERLAP_OVER_2 = Math.floor(N_OVERLAPPING_FRAMES / 2);
const OVERLAP_LENGTH_FRAMES = N_OVERLAPPING_FRAMES * FFT_HOP;
const HOP_SIZE = AUDIO_N_SAMPLES - OVERLAP_LENGTH_FRAMES;
export class BasicPitch {
    constructor(modelOrModelPath) {
        if (OVERLAP_LENGTH_FRAMES % 2 !== 0) {
            throw new Error(`OVERLAP_LENGTH_FRAMES is not divisible by 2! Is ${OVERLAP_LENGTH_FRAMES}`);
        }
        this.model =
            typeof modelOrModelPath === 'string'
                ? tf.loadGraphModel(modelOrModelPath)
                : modelOrModelPath;
    }
    adjustNoteStart(notes, offsetSeconds) {
        return notes.map((note) => ({
            startTimeSeconds: note.startTimeSeconds + offsetSeconds,
            durationSeconds: note.durationSeconds,
            pitch_midi: note.pitchMidi,
            amplitude: note.amplitude,
            pitchBends: note.pitchBends,
        }));
    }
    async evaluateSingleFrame(reshapedInput, batchNumber) {
        const model = await this.model;
        const singleBatch = tf.slice(reshapedInput, batchNumber, 1);

        // Запускаем расчёт ИИ-слоя
        const results = model.execute(singleBatch, [
            OUTPUT_TO_TENSOR_NAME.frames,
            OUTPUT_TO_TENSOR_NAME.onsets,
            OUTPUT_TO_TENSOR_NAME.contours,
        ]);

        let f, o, c;

        // ИСПРАВЛЕНИЕ ФОРМАТА: Если ИИ вернул именованный объект с ключами
        if (results && !Array.isArray(results) && typeof results === 'object') {
            // Забираем данные по оригинальным именам вашей модели Google (v3.13.0)
            f = results["Identity_1:0"] || results["Identity_1"] || tf.zeros();
            o = results["Identity_2:0"] || results["Identity_2"] || tf.zeros();
            c = results["contour"] || results["Identity"] || tf.zeros();
        } else if (Array.isArray(results)) {
            // Если вернулся стандартный массив, берём данные по индексам или именам внутри
            f = results[0] || results["Identity_1:0"] || tf.zeros();
            o = results[1] || results["Identity_2:0"] || tf.zeros();
            c = results[2] || results["contour"] || tf.zeros();
        } else {
            // Абсолютная страховка от пустоты
            f = tf.zeros();
            o = tf.zeros();
            c = tf.zeros();
        }

        // Возвращаем строго структурированный массив, который ожидает цикл evaluateModel
        return [f, o, c];
    }
    // Сделали функцию асинхронной, чтобы разгрузить процессор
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

            // Каждые 20 окон делаем микро-паузу на 1 миллисекунду, чтобы оживить интерфейс браузера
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
    unwrapOutput(result) {
        let rawOutput = result;
        rawOutput = result.slice([0, N_OVERLAP_OVER_2, 0], [-1, result.shape[1] - 2 * N_OVERLAP_OVER_2, -1]);
        const outputShape = rawOutput.shape;
        return rawOutput.reshape([outputShape[0] * outputShape[1], outputShape[2]]);
    }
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

        // 1. Сначала дожидаемся полного выполнения функции prepareData (теперь она асинхронная)
        const preparedDataResult = await this.prepareData(singleChannelAudioData);

        // 2. И только потом безопасно забираем данные из массива по индексам
        const reshapedInput = preparedDataResult[0];
        const audioOriginalLength = preparedDataResult[1];

        const nOutputFramesOriginal = Math.floor(audioOriginalLength * (ANNOTATIONS_FPS / AUDIO_SAMPLE_RATE));
        let calculatedFrames = 0;

        for (let i = 0; i < reshapedInput.shape[0]; ++i) {
            percentCallback(i / reshapedInput.shape[0]);

            // 1. Сначала дожидаемся полного разрешения промиса в чистый результат
            const singleFrameResult = await this.evaluateSingleFrame(reshapedInput, i);

            // 2. И только потом безопасно забираем переменные из готового массива по индексам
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

            // Безопасное извлечение массивов данных ИИ
            const arrFrames = await unwrappedResultingFrames.array() || [];
            const arrOnsets = await unwrappedResultingOnsets.array() || [];
            const arrContours = await unwrappedResultingContours.array() || [];

            // Принудительно гарантируем, что передаются именно итерируемые массивы JavaScript
            onComplete(
                Array.isArray(arrFrames) ? arrFrames : Array.from(arrFrames),
                Array.isArray(arrOnsets) ? arrOnsets : Array.from(arrOnsets),
                Array.isArray(arrContours) ? arrContours : Array.from(arrContours)
            );

            // КРИТИЧЕСКИ ВАЖНО: Даем браузеру перерисовать прогресс-бар и сбросить таймаут зависания!
            await new Promise(resolve => setTimeout(resolve, 1));

        } // Конец цикла for
        percentCallback(1.0);
    }
}
//# sourceMappingURL=inference.js.map