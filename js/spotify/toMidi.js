const Midi = window.Midi || globalThis.Midi;
const MIDI_OFFSET = 21;
const AUDIO_SAMPLE_RATE = 22050;
const AUDIO_WINDOW_LENGTH = 2;
const FFT_HOP = 256;
const ANNOTATIONS_FPS = Math.floor(AUDIO_SAMPLE_RATE / FFT_HOP);
const ANNOT_N_FRAMES = ANNOTATIONS_FPS * AUDIO_WINDOW_LENGTH;
const AUDIO_N_SAMPLES = AUDIO_SAMPLE_RATE * AUDIO_WINDOW_LENGTH - FFT_HOP;
const WINDOW_OFFSET = (FFT_HOP / AUDIO_SAMPLE_RATE) * (ANNOT_N_FRAMES - AUDIO_N_SAMPLES / FFT_HOP) +
	0.0018;
const MAX_FREQ_IDX = 87;
const CONTOURS_BINS_PER_SEMITONE = 3;
const ANNOTATIONS_BASE_FREQUENCY = 27.5;
const ANNOTATIONS_N_SEMITONES = 88;
const N_FREQ_BINS_CONTOURS = ANNOTATIONS_N_SEMITONES * CONTOURS_BINS_PER_SEMITONE;
const hzToMidi = (hz) => 12 * (Math.log2(hz) - Math.log2(440.0)) + 69;
const midiToHz = (midi) => 440.0 * 2.0 ** ((midi - 69.0) / 12.0);
const modelFrameToTime = (frame) => (frame * FFT_HOP) / AUDIO_SAMPLE_RATE -
	WINDOW_OFFSET * Math.floor(frame / ANNOT_N_FRAMES);
function argMax(arr) {
	return arr.length === 0
		? null
		: arr.reduce((maxIndex, currentValue, index) => arr[maxIndex] > currentValue ? maxIndex : index, -1);
}
const argMaxAxis1 = (arr) => arr.map(row => argMax(row));
function whereGreaterThanAxis1(arr2d, threshold) {
	const outputX = [];
	const outputY = [];
	for (let i = 0; i < arr2d.length; i++) {
		for (let j = 0; j < arr2d[i].length; j++) {
			if (arr2d[i][j] > threshold) {
				outputX.push(i);
				outputY.push(j);
			}
		}
	}
	return [outputX, outputY];
}
function meanStdDev(array) {
	const [sum, sumSquared, count] = array.reduce((prev, row) => {
		const [rowSum, rowSumsSquared, rowCount] = row.reduce((p, value) => [p[0] + value, p[1] + value * value, p[2] + 1], [0, 0, 0]);
		return [prev[0] + rowSum, prev[1] + rowSumsSquared, prev[2] + rowCount];
	}, [0, 0, 0]);
	const mean = sum / count;
	const std = Math.sqrt((1 / (count - 1)) * (sumSquared - (sum * sum) / count));
	return [mean, std];
}
function globalMax(array) {
	return array.reduce((prev, row) => Math.max(prev, ...row), 0);
}
function min3dForAxis0(array) {
	const minArray = array[0].map(v => v.slice());
	for (let x = 1; x < array.length; ++x) {
		for (let y = 0; y < array[0].length; ++y) {
			for (let z = 0; z < array[0][0].length; ++z) {
				minArray[y][z] = Math.min(minArray[y][z], array[x][y][z]);
			}
		}
	}
	return minArray;
}
function argRelMax(array, order = 1) {
	const result = [];
	for (let col = 0; col < array[0].length; ++col) {
		for (let row = 0; row < array.length; ++row) {
			let isRelMax = true;
			for (let comparisonRow = Math.max(0, row - order); isRelMax && comparisonRow <= Math.min(array.length - 1, row + order); ++comparisonRow) {
				if (comparisonRow !== row) {
					isRelMax = isRelMax && array[row][col] > array[comparisonRow][col];
				}
			}
			if (isRelMax) {
				result.push([row, col]);
			}
		}
	}
	return result;
}
function max3dForAxis0(array) {
	const maxArray = array[0].map(v => v.slice());
	for (let x = 1; x < array.length; ++x) {
		for (let y = 0; y < array[0].length; ++y) {
			for (let z = 0; z < array[0][0].length; ++z) {
				maxArray[y][z] = Math.max(maxArray[y][z], array[x][y][z]);
			}
		}
	}
	return maxArray;
}
function isNotNull(t) {
	return t !== null;
}
function constrainFrequency(onsets, frames, maxFreq, minFreq) {
	if (maxFreq) {
		const maxFreqIdx = hzToMidi(maxFreq) - MIDI_OFFSET;
		for (let i = 0; i < onsets.length; i++) {
			onsets[i].fill(0, maxFreqIdx);
		}
		for (let i = 0; i < frames.length; i++) {
			frames[i].fill(0, maxFreqIdx);
		}
	}
	if (minFreq) {
		const minFreqIdx = hzToMidi(minFreq) - MIDI_OFFSET;
		for (let i = 0; i < onsets.length; i++) {
			onsets[i].fill(0, 0, minFreqIdx);
		}
		for (let i = 0; i < frames.length; i++) {
			frames[i].fill(0, 0, minFreqIdx);
		}
	}
}
function getInferredOnsets(onsets, frames, nDiff = 2) {
	const diffs = Array.from(Array(nDiff).keys())
		.map(n => n + 1)
		.map(n => {
		const framesAppended = Array(n)
			.fill(Array(frames[0].length).fill(0))
			.concat(frames);
		const nPlus = framesAppended.slice(n);
		const minusN = framesAppended.slice(0, -n);
		if (nPlus.length !== minusN.length) {
			throw new Error(`nPlus length !== minusN length: ${nPlus.length} !== ${minusN.length}`);
		}
		return nPlus.map((row, r) => row.map((v, c) => v - minusN[r][c]));
	});
	let frameDiff = min3dForAxis0(diffs);
	frameDiff = frameDiff.map(row => row.map(v => Math.max(v, 0)));
	frameDiff = frameDiff.map((row, r) => (r < nDiff ? row.fill(0) : row));
	const onsetMax = globalMax(onsets);
	const frameDiffMax = globalMax(frameDiff);
	frameDiff = frameDiff.map(row => row.map(v => (onsetMax * v) / frameDiffMax));
	return max3dForAxis0([onsets, frameDiff]);
}
export async function outputToNotesPoly(frames, onsets, onsetThresh = 0.5, frameThresh = 0.3, minNoteLen = 5, inferOnsets = true, maxFreq = null, minFreq = null, melodiaTrick = true, energyTolerance = 11) {
	let inferredFrameThresh = frameThresh;
	if (inferredFrameThresh === null) {
		const [mean, std] = meanStdDev(frames);
		inferredFrameThresh = mean + std;
	}
	const nFrames = frames.length;
	constrainFrequency(onsets, frames, maxFreq, minFreq);
	let inferredOnsets = onsets;
	if (inferOnsets) {
		inferredOnsets = getInferredOnsets(onsets, frames);
	}
	const peakThresholdMatrix = inferredOnsets.map(o => o.map(() => 0));
	argRelMax(inferredOnsets).forEach(([row, col]) => {
		peakThresholdMatrix[row][col] = inferredOnsets[row][col];
	});
	const [noteStarts, freqIdxs] = whereGreaterThanAxis1(peakThresholdMatrix, onsetThresh);
	noteStarts.reverse();
	freqIdxs.reverse();
	const remainingEnergy = frames.map(frame => frame.slice());
	const noteEventsRaw = [];
	const totalNotesToProcess = noteStarts.length;

	// Запускаем плавный асинхронный перебор всех найденных нотных импульсов
	for (let idx = 0; idx < totalNotesToProcess; idx++) {
		const noteStartIdx = noteStarts[idx];
		const freqIdx = freqIdxs[idx];

		// Каждые 50 итераций даем процессору "подышать" и обновляем прогресс-бар
		if (idx % 50 === 0) {
			const pct = Math.round((idx / totalNotesToProcess) * 100);
			await new Promise(resolve => setTimeout(resolve, 1));
		}

		if (noteStartIdx >= nFrames - 1) {
			continue;
		}

		let i = noteStartIdx + 1;
		let k = 0;
		while (i < nFrames - 1 && k < energyTolerance) {
			if (remainingEnergy[i][freqIdx] < inferredFrameThresh) {
				k += 1;
			} else {
				k = 0;
			}
			i += 1;
		}
		i -= k;

		if (i - noteStartIdx <= minNoteLen) {
			continue;
		}

		for (let j = noteStartIdx; j < i; ++j) {
			remainingEnergy[j][freqIdx] = 0;
			if (freqIdx < MAX_FREQ_IDX) {
				remainingEnergy[j][freqIdx + 1] = 0;
			}
			if (freqIdx > 0) {
				remainingEnergy[j][freqIdx - 1] = 0;
			}
		}

		const amplitude = frames
			.slice(noteStartIdx, i)
			.reduce((prev, row) => prev + row[freqIdx], 0) / (i - noteStartIdx);

		noteEventsRaw.push({
			startFrame: noteStartIdx,
			durationFrames: i - noteStartIdx,
			pitchMidi: freqIdx + MIDI_OFFSET,
			amplitude: amplitude,
		});
	}

	const noteEvents = noteEventsRaw.filter(isNotNull);
	if (melodiaTrick === true) {
		let loopCounter = 0;
		let valMin      = 0;
		let valMax      = 0;
		let maxRange    = 0;
		let curVal      = 0;
		let fullText    = `AI: Calculating: ${curVal}%`;
		let wrapper     = document.querySelector('.progress-wrapperAudio');
		let progressBar = document.getElementById("progressBarAudio");

		if (progressBar) {
      progressBar.value = curVal;
      document.getElementById('percentAudio').textContent = fullText;
      document.getElementById('percentAudio-filled').textContent = fullText;
      wrapper.style.setProperty('--p', `${curVal}%`);
    }
    valMin = parseFloat(inferredFrameThresh.toFixed(2));

    valMin = parseFloat(inferredFrameThresh.toFixed(2));
		valMax = parseFloat(globalMax(remainingEnergy).toFixed(2));
		while (globalMax(remainingEnergy) > inferredFrameThresh) {

			maxRange = valMax - valMin;

			let valCur = parseFloat(globalMax(remainingEnergy).toFixed(2));

			// 1. Защита от выхода за границы
    	let safeValue = Math.max(valMin, Math.min(valMax, valCur));

    	// 2. Вычисляем инвертированное значение
	    let invertedValue = valMax - safeValue;

	    // 3. Считаем процент выполнения (от 0 до 100)
	    const percent = Math.round((invertedValue / maxRange) * 100);

	    // 4. Выводим текст в прогресс
	    progressBar.value = percent;
	    fullText = `AI: Calculating: ${percent}%`;
	    document.getElementById('percentAudio').textContent = fullText;
      document.getElementById('percentAudio-filled').textContent = fullText;
      wrapper.style.setProperty('--p', `${percent}%`);

			// Каждые 30 итераций MelodiaTrick даем браузеру обновить интерфейс
			loopCounter++;
			if (loopCounter % 30 === 0) {
				await new Promise(resolve => setTimeout(resolve, 1));
			}

			const iMidFreqIdx = remainingEnergy.reduce(function(prevCoord, currRow, rowIdx) {
				const colMaxIdx = argMax(currRow);
				return currRow[colMaxIdx] > remainingEnergy[prevCoord[0]][prevCoord[1]]
					? [rowIdx, colMaxIdx]
					: prevCoord;
			}, [0, 0]);

			const iMid = iMidFreqIdx[0];
			const freqIdx = iMidFreqIdx[1];

			remainingEnergy[iMid][freqIdx] = 0;
			let i = iMid + 1;
			let k = 0;

			while (i < nFrames - 1 && k < energyTolerance) {
				if (remainingEnergy[i][freqIdx] < inferredFrameThresh) {
					k += 1;
				} else {
					k = 0;
				}
				remainingEnergy[i][freqIdx] = 0;
				if (freqIdx < MAX_FREQ_IDX) {
					remainingEnergy[i][freqIdx + 1] = 0;
				}
				if (freqIdx > 0) {
					remainingEnergy[i][freqIdx - 1] = 0;
				}
				i += 1;
			}
			const iEnd = i - 1 - k;

			i = iMid - 1;
			k = 0;
			while (i > 0 && k < energyTolerance) {
				if (remainingEnergy[i][freqIdx] < inferredFrameThresh) {
					k += 1;
				} else {
					k = 0;
				}
				remainingEnergy[i][freqIdx] = 0;
				if (freqIdx < MAX_FREQ_IDX) {
					remainingEnergy[i][freqIdx + 1] = 0;
				}
				if (freqIdx > 0) {
					remainingEnergy[i][freqIdx - 1] = 0;
				}
				i -= 1;
			}

			const iStart = i + 1 + k;

			if (iStart < 0) {
				throw new Error("iStart is not positive!");
			}
			if (iEnd >= nFrames) {
				throw new Error("iEnd is past end of times.");
			}

			const amplitude = frames.slice(iStart, iEnd).reduce(function(sum, row) {
				return sum + row[freqIdx];
			}, 0) / (iEnd - iStart);

			if (iEnd - iStart <= minNoteLen) {
				continue;
			}

			noteEvents.push({
				startFrame: iStart,
				durationFrames: iEnd - iStart,
				pitchMidi: freqIdx + MIDI_OFFSET,
				amplitude: amplitude,
			});
		}
	}

	// Возвращаем полностью готовый массив нот
	return noteEvents;
}
const gaussian = (M, std) => Array.from(Array(M).keys()).map(n => Math.exp((-1 * (n - (M - 1) / 2) ** 2) / (2 * std ** 2)));
const midiPitchToContourBin = (pitchMidi) => 12.0 *
	CONTOURS_BINS_PER_SEMITONE *
	Math.log2(midiToHz(pitchMidi) / ANNOTATIONS_BASE_FREQUENCY);
export function addPitchBendsToNoteEvents(contours, notes, nBinsTolerance = 25) {
	const windowLength = nBinsTolerance * 2 + 1;
	const freqGaussian = gaussian(windowLength, 5);
	return notes.map(note => {
		const freqIdx = Math.floor(Math.round(midiPitchToContourBin(note.pitchMidi)));
		const freqStartIdx = Math.max(freqIdx - nBinsTolerance, 0);
		const freqEndIdx = Math.min(N_FREQ_BINS_CONTOURS, freqIdx + nBinsTolerance + 1);
		const freqGuassianSubMatrix = freqGaussian.slice(Math.max(0, nBinsTolerance - freqIdx), windowLength -
			Math.max(0, freqIdx - (N_FREQ_BINS_CONTOURS - nBinsTolerance - 1)));
		const pitchBendSubmatrix = contours
			.slice(note.startFrame, note.startFrame + note.durationFrames)
			.map(d => d
			.slice(freqStartIdx, freqEndIdx)
			.map((v, col) => v * freqGuassianSubMatrix[col]));
		const pbShift = nBinsTolerance - Math.max(0, nBinsTolerance - freqIdx);
		const bends = argMaxAxis1(pitchBendSubmatrix).map(v => v - pbShift);
		return Object.assign(Object.assign({}, note), { pitchBends: bends });
	});
}
export const noteFramesToTime = (notes) => notes.map(note => {
	return {
		pitchMidi: note.pitchMidi,
		amplitude: note.amplitude,
		pitchBends: note.pitchBends,
		startTimeSeconds: modelFrameToTime(note.startFrame),
		durationSeconds: modelFrameToTime(note.startFrame + note.durationFrames) -
			modelFrameToTime(note.startFrame),
	};
});
export function generateFileData(notes) {
	const midi = new Midi();
	const track = midi.addTrack();
	notes.forEach(note => {
		track.addNote({
			midi: note.pitchMidi,
			time: note.startTimeSeconds,
			duration: note.durationSeconds,
			velocity: note.amplitude,
		});
		if (note.pitchBends !== undefined && note.pitchBends !== null) {
			note.pitchBends.forEach((bend, i) => {
				track.addPitchBend({
					time: note.startTimeSeconds +
						(i * note.durationSeconds) / note.pitchBends.length,
					value: bend,
				});
			});
		}
	});
	return Buffer.from(midi.toArray());
}
export const testables = {
	argRelMax: argRelMax,
	argMax: argMax,
	argMaxAxis1: argMaxAxis1,
	whereGreaterThanAxis1: whereGreaterThanAxis1,
	meanStdDev: meanStdDev,
	globalMax: globalMax,
	min3dForAxis0: min3dForAxis0,
	max3dForAxis0: max3dForAxis0,
	getInferredOnsets: getInferredOnsets,
	constrainFrequency: constrainFrequency,
	modelFrameToTime: modelFrameToTime,
	hzToMidi: hzToMidi,
	generateFileData: generateFileData,
	noteFramesToTime: noteFramesToTime,
	gaussian: gaussian,
	midiPitchToContourBin: midiPitchToContourBin,
	midiToHz: midiToHz,
};
//# sourceMappingURL=toMidi.js.map