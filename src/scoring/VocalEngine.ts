import { ScoringEngine, type AudioAnalysisData, type EngineScore, type EngineMetric } from './ScoringEngine';

// 聲樂回饋語言模板
const VOCAL_FEEDBACK = {
    pitchExcellent: '音準非常精確！音高控制優秀。',
    pitchGood: '音準不錯，保持穩定。',
    pitchFlat: (cents: number) => `音準偏低 ${Math.abs(cents).toFixed(0)} cents，提高音高。`,
    pitchSharp: (cents: number) => `音準偏高 ${Math.abs(cents).toFixed(0)} cents，放鬆喉嚨。`,
    vibratoPerfect: (freq: number) => `抖音完美！頻率 ${freq.toFixed(1)}Hz 非常理想。`,
    vibratoGood: '抖音控制不錯，聲音有情感。',
    vibratoIrregular: '抖音不夠規律，試著保持穩定的頻率。',
    vibratoWeak: '可以加入抖音讓聲音更有表現力。',
    breathSupportGood: '氣息支撐穩定，音量控制得很好。',
    breathSupportWeak: '氣息支撐不足，使用腹式呼吸。',
    breathSupportUneven: '氣息不夠平穩，注意均勻呼出。',
    resonanceRich: '共鳴豐富，音色飽滿有穿透力。',
    resonanceBalanced: '共鳴平衡，音色溫暖。',
    resonanceThin: '共鳴不足，打開喉嚨，放鬆下巴。',
    vowelClear: '母音清晰，發音準確。',
    vowelMuffled: '母音模糊，注意口型和舌位。',
    overallExcellent: '整體表現優秀！聲樂技巧非常專業。',
    overallGood: '表現不錯，繼續保持練習。',
    overallNeedWork: '還有進步空間，多注意氣息和共鳴。'
};

/**
 * Engine-Voice: 聲樂專用評分引擎
 * 核心邏輯：音準穩定性、共鳴品質、氣息支撐
 */
export class VocalEngine extends ScoringEngine {
    private vibratoHistory: number[] = [];
    private volumeHistory: number[] = [];
    private readonly VIBRATO_BUFFER_SIZE = 20;
    private readonly VOLUME_BUFFER_SIZE = 30;

    constructor() {
        super('聲樂分析引擎', 'Engine-Voice');
    }

    analyze(data: AudioAnalysisData): EngineScore {
        const metrics: Record<string, EngineMetric> = {};
        const feedback: string[] = [];
        const warnings: string[] = [];

        // 1. 音準控制 (Pitch Accuracy)
        const pitchMetric = this.analyzePitchAccuracy(data);
        metrics.pitchAccuracy = pitchMetric;

        if (Math.abs(data.pitchDeviation) <= 5) {
            feedback.push(VOCAL_FEEDBACK.pitchExcellent);
        } else if (Math.abs(data.pitchDeviation) <= 10) {
            feedback.push(VOCAL_FEEDBACK.pitchGood);
        } else if (data.pitchDeviation < -10) {
            warnings.push(VOCAL_FEEDBACK.pitchFlat(data.pitchDeviation));
        } else if (data.pitchDeviation > 10) {
            warnings.push(VOCAL_FEEDBACK.pitchSharp(data.pitchDeviation));
        }

        // 2. 抖音分析 (Vibrato)
        const vibratoMetric = this.analyzeVibrato(data);
        metrics.vibrato = vibratoMetric;

        if (vibratoMetric.value >= 90) {
            const freq = this.estimateVibratoFrequency();
            feedback.push(VOCAL_FEEDBACK.vibratoPerfect(freq));
        } else if (vibratoMetric.value >= 70) {
            feedback.push(VOCAL_FEEDBACK.vibratoGood);
        } else if (vibratoMetric.value >= 40) {
            feedback.push(VOCAL_FEEDBACK.vibratoIrregular);
        } else if (vibratoMetric.value < 30) {
            feedback.push(VOCAL_FEEDBACK.vibratoWeak);
        }

        // 3. 氣息支撐 (Breath Support)
        const breathMetric = this.analyzeBreathSupport(data);
        metrics.breathSupport = breathMetric;

        if (breathMetric.value >= 80) {
            feedback.push(VOCAL_FEEDBACK.breathSupportGood);
        } else if (breathMetric.value < 60) {
            if (data.rms < 0.1) {
                warnings.push(VOCAL_FEEDBACK.breathSupportWeak);
            } else {
                warnings.push(VOCAL_FEEDBACK.breathSupportUneven);
            }
        }

        // 4. 共鳴品質 (Resonance Quality)
        const resonanceMetric = this.analyzeResonance(data);
        metrics.resonance = resonanceMetric;

        if (resonanceMetric.value >= 80) {
            feedback.push(VOCAL_FEEDBACK.resonanceRich);
        } else if (resonanceMetric.value >= 60) {
            feedback.push(VOCAL_FEEDBACK.resonanceBalanced);
        } else if (resonanceMetric.value < 50) {
            warnings.push(VOCAL_FEEDBACK.resonanceThin);
        }

        // 5. 母音清晰度 (Vowel Clarity)
        const vowelMetric = this.analyzeVowelClarity(data);
        metrics.vowelClarity = vowelMetric;

        if (vowelMetric.value >= 75) {
            feedback.push(VOCAL_FEEDBACK.vowelClear);
        } else if (vowelMetric.value < 55) {
            warnings.push(VOCAL_FEEDBACK.vowelMuffled);
        }

        // 計算總分
        const overall = this.calculateOverallScore(metrics);

        // 添加總體回饋
        if (overall >= 85) {
            feedback.unshift(VOCAL_FEEDBACK.overallExcellent);
        } else if (overall >= 70) {
            feedback.unshift(VOCAL_FEEDBACK.overallGood);
        } else {
            warnings.unshift(VOCAL_FEEDBACK.overallNeedWork);
        }

        return {
            overall,
            metrics,
            feedback,
            warnings,
            timestamp: Date.now()
        };
    }

    /**
     * 分析音準精確度
     */
    private analyzePitchAccuracy(data: AudioAnalysisData): EngineMetric {
        const deviation = Math.abs(data.pitchDeviation);

        let score = 100;
        if (deviation > 20) {
            score = 0;
        } else if (deviation > 10) {
            score = Math.max(0, 100 - ((deviation - 10) / 10) * 100);
        } else if (deviation > 5) {
            score = Math.max(70, 100 - ((deviation - 5) / 5) * 30);
        }

        return {
            name: '音準控制',
            value: Math.round(score),
            weight: 0.3,
            description: `偏移: ${data.pitchDeviation > 0 ? '+' : ''}${data.pitchDeviation.toFixed(1)} cents`
        };
    }

    /**
     * 分析抖音
     * 聲樂理想頻率：5-7Hz
     */
    private analyzeVibrato(data: AudioAnalysisData): EngineMetric {
        this.vibratoHistory.push(data.frequency);
        if (this.vibratoHistory.length > this.VIBRATO_BUFFER_SIZE) {
            this.vibratoHistory.shift();
        }

        if (this.vibratoHistory.length < 10) {
            return {
                name: '抖音品質',
                value: 60,
                weight: 0.2,
                description: '數據累積中'
            };
        }

        const vibratoFreq = this.estimateVibratoFrequency();
        const consistency = this.checkVibratoConsistency();

        let score = 0;
        if (vibratoFreq >= 5 && vibratoFreq <= 7) {
            score = 100; // 理想範圍
        } else if (vibratoFreq >= 4 && vibratoFreq <= 8) {
            score = 80; // 可接受
        } else if (vibratoFreq > 0) {
            score = 50; // 有抖音但不理想
        } else {
            score = 30; // 無抖音
        }

        score = Math.round(score * consistency);

        return {
            name: '抖音品質',
            value: score,
            weight: 0.2,
            description: vibratoFreq > 0 ? `${vibratoFreq.toFixed(1)}Hz` : '未偵測到抖音'
        };
    }

    /**
     * 估算抖音頻率
     */
    private estimateVibratoFrequency(): number {
        if (this.vibratoHistory.length < 10) return 0;

        let crossings = 0;
        const avg = this.vibratoHistory.reduce((a, b) => a + b, 0) / this.vibratoHistory.length;

        for (let i = 1; i < this.vibratoHistory.length; i++) {
            if ((this.vibratoHistory[i - 1] - avg) * (this.vibratoHistory[i] - avg) < 0) {
                crossings++;
            }
        }

        const samplingRate = 10; // Hz (假設)
        return (crossings / 2) / (this.vibratoHistory.length / samplingRate);
    }

    /**
     * 檢查抖音一致性
     */
    private checkVibratoConsistency(): number {
        if (this.vibratoHistory.length < 10) return 1;

        const avg = this.vibratoHistory.reduce((a, b) => a + b, 0) / this.vibratoHistory.length;
        const deviations = this.vibratoHistory.map(f => Math.abs(f - avg));
        const avgDeviation = deviations.reduce((a, b) => a + b, 0) / deviations.length;

        if (avgDeviation === 0) return 1;

        const variance = deviations.reduce((sum, d) => sum + Math.pow(d - avgDeviation, 2), 0) / deviations.length;
        return Math.max(0, 1 - (Math.sqrt(variance) / avgDeviation));
    }

    /**
     * 分析氣息支撐
     * 通過音量穩定性評估
     */
    private analyzeBreathSupport(data: AudioAnalysisData): EngineMetric {
        this.volumeHistory.push(data.rms);
        if (this.volumeHistory.length > this.VOLUME_BUFFER_SIZE) {
            this.volumeHistory.shift();
        }

        if (this.volumeHistory.length < 10) {
            return {
                name: '氣息支撐',
                value: 70,
                weight: 0.25,
                description: '數據累積中'
            };
        }

        // 計算音量變異度
        const avg = this.volumeHistory.reduce((a, b) => a + b, 0) / this.volumeHistory.length;
        const variance = this.volumeHistory.reduce(
            (sum, v) => sum + Math.pow(v - avg, 2),
            0
        ) / this.volumeHistory.length;
        const stdDev = Math.sqrt(variance);
        const coefficientOfVariation = avg > 0 ? stdDev / avg : 1;

        // CV 越低，穩定性越好
        let score = 100;
        if (coefficientOfVariation > 0.3) {
            score = 40;
        } else if (coefficientOfVariation > 0.2) {
            score = 60;
        } else if (coefficientOfVariation > 0.1) {
            score = 80;
        }

        return {
            name: '氣息支撐',
            value: Math.round(score),
            weight: 0.25,
            description: `穩定度: ${((1 - coefficientOfVariation) * 100).toFixed(0)}%`
        };
    }

    /**
     * 分析共鳴品質
     * 通過泛音豐富度和平衡度評估
     */
    private analyzeResonance(data: AudioAnalysisData): EngineMetric {
        if (data.harmonics.length < 3) {
            return {
                name: '共鳴品質',
                value: 50,
                weight: 0.15,
                description: '數據不足'
            };
        }

        const f1 = data.harmonics[0] || 0.001;
        const f2 = data.harmonics[1] || 0;
        const f3 = data.harmonics[2] || 0;

        // 聲樂理想：泛音適度豐富，比例平衡
        const harmonicEnergy = (f2 + f3) / f1;

        let score = 0;
        if (harmonicEnergy >= 0.4 && harmonicEnergy <= 0.9) {
            score = 100; // 理想範圍
        } else if (harmonicEnergy >= 0.2 && harmonicEnergy <= 1.2) {
            score = 70; // 可接受
        } else if (harmonicEnergy < 0.2) {
            score = 40; // 共鳴不足
        } else {
            score = 50; // 共鳴過強
        }

        return {
            name: '共鳴品質',
            value: Math.round(score),
            weight: 0.15,
            description: `泛音能量比: ${harmonicEnergy.toFixed(2)}`
        };
    }

    /**
     * 分析母音清晰度
     * 通過頻譜質心穩定性評估
     */
    private analyzeVowelClarity(data: AudioAnalysisData): EngineMetric {
        // 母音清晰度與共振峰有關，我們用頻譜質心作為簡化指標
        const centroid = data.spectralCentroid;
        const frequency = data.frequency;

        // 計算質心比例（相對於基頻）
        const centroidRatio = centroid / frequency;

        // 理想範圍因母音而異，這裡使用寬鬆標準
        let score = 100;
        if (centroidRatio < 1.5 || centroidRatio > 5) {
            score = 50; // 可能母音不清晰
        } else if (centroidRatio < 2 || centroidRatio > 4) {
            score = 70;
        }

        // 結合音準穩定性
        if (data.pitchStability > 10) {
            score *= 0.7;
        }

        return {
            name: '母音清晰度',
            value: Math.round(score),
            weight: 0.1,
            description: `頻譜質心比: ${centroidRatio.toFixed(2)}`
        };
    }

    /**
     * 重置歷史數據
     */
    resetHistory(): void {
        this.vibratoHistory = [];
        this.volumeHistory = [];
    }
}
