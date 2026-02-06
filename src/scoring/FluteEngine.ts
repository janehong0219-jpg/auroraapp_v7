import { ScoringEngine, AnalysisUtils, type AudioAnalysisData, type EngineScore, type EngineMetric } from './ScoringEngine';

// 長笛回饋語言模板
const FLUTE_FEEDBACK = {
    airWaste: '氣流太散了！試著把風口縮小，讓聲音更聚焦。',
    noiseHigh: '氣聲太重，嘴唇需要更精確的角度控制。',
    noiseLow: '氣聲控制得很好，音色清晰。',
    vibratoGood: (freq: number) => `抖音很穩定！頻率 ${freq.toFixed(1)}Hz 控制得很好。`,
    vibratoWeak: '可以嘗試加入抖音，讓聲音更有表情。',
    vibratoIrregular: '抖音頻率不穩定，試著保持規律的波動。',
    harmonicsWeak: '泛音不夠豐富，試著增加氣流速度。',
    harmonicsGood: '泛音非常豐富，音色有層次感！',
    airEfficiencyHigh: (eff: number) => `氣流效率優秀 (${eff.toFixed(0)}%)，能量轉換很好。`,
    airEfficiencyLow: (eff: number) => `氣流效率較低 (${eff.toFixed(0)}%)，有太多氣流浪費了。`,
    overallExcellent: '整體表現優秀！長笛控制得很專業。',
    overallGood: '表現不錯，繼續保持練習。',
    overallNeedWork: '還有進步空間，多注意氣流和嘴型控制。'
};

/**
 * Engine-AirJet: 長笛專用評分引擎
 * 核心邏輯：氣流效率 (Air Efficiency)
 */
export class FluteEngine extends ScoringEngine {
    private vibratoHistory: number[] = [];
    private readonly VIBRATO_BUFFER_SIZE = 20; // 保留最近20個音高用於抖音分析

    constructor() {
        super('長笛分析引擎', 'Engine-AirJet');
    }

    analyze(data: AudioAnalysisData): EngineScore {
        const metrics: Record<string, EngineMetric> = {};
        const feedback: string[] = [];
        const warnings: string[] = [];

        // 1. 雜訊比分析 (Noise-to-Harmonic Ratio)
        const noiseMetric = this.analyzeNoiseRatio(data);
        metrics.noiseRatio = noiseMetric;

        if (noiseMetric.value < 50) {
            warnings.push(FLUTE_FEEDBACK.noiseHigh);
        } else if (noiseMetric.value >= 80) {
            feedback.push(FLUTE_FEEDBACK.noiseLow);
        }

        // 2. 抖音分析 (Vibrato Analysis)
        const vibratoMetric = this.analyzeVibrato(data);
        metrics.vibrato = vibratoMetric;

        if (vibratoMetric.value >= 80) {
            const estimatedFreq = this.estimateVibratoFrequency();
            feedback.push(FLUTE_FEEDBACK.vibratoGood(estimatedFreq));
        } else if (vibratoMetric.value >= 50) {
            feedback.push(FLUTE_FEEDBACK.vibratoIrregular);
        } else if (vibratoMetric.value < 30) {
            feedback.push(FLUTE_FEEDBACK.vibratoWeak);
        }

        // 3. 氣流效率 (Air Efficiency)
        const efficiencyMetric = this.analyzeAirEfficiency(data);
        metrics.airEfficiency = efficiencyMetric;

        if (efficiencyMetric.value >= 70) {
            feedback.push(FLUTE_FEEDBACK.airEfficiencyHigh(efficiencyMetric.value));
        } else if (efficiencyMetric.value < 40) {
            warnings.push(FLUTE_FEEDBACK.airEfficiencyLow(efficiencyMetric.value));
            warnings.push(FLUTE_FEEDBACK.airWaste);
        }

        // 4. 泛音豐富度 (Harmonic Richness)
        const harmonicMetric = this.analyzeHarmonicRichness(data);
        metrics.harmonicRichness = harmonicMetric;

        if (harmonicMetric.value >= 75) {
            feedback.push(FLUTE_FEEDBACK.harmonicsGood);
        } else if (harmonicMetric.value < 50) {
            warnings.push(FLUTE_FEEDBACK.harmonicsWeak);
        }

        // 計算總分
        const overall = this.calculateOverallScore(metrics);

        // 添加總體回饋
        if (overall >= 85) {
            feedback.unshift(FLUTE_FEEDBACK.overallExcellent);
        } else if (overall >= 70) {
            feedback.unshift(FLUTE_FEEDBACK.overallGood);
        } else {
            warnings.unshift(FLUTE_FEEDBACK.overallNeedWork);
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
     * 分析雜訊比
     * 低音區容許更高雜訊比（0.4-0.5），高音區要求更低（< 0.3）
     */
    private analyzeNoiseRatio(data: AudioAnalysisData): EngineMetric {
        const noiseRatio = AnalysisUtils.calculateNoiseRatio(data.harmonics, data.rms);

        // 根據頻率調整標準（低音區較寬鬆）
        let threshold = 0.3;
        if (data.frequency < 400) {
            threshold = 0.5; // 低音區
        } else if (data.frequency < 800) {
            threshold = 0.4; // 中音區
        }

        // 轉換為分數 (雜訊比越低越好)
        let score = 100;
        if (noiseRatio > threshold) {
            score = Math.max(0, 100 - ((noiseRatio - threshold) / threshold) * 100);
        }

        return {
            name: '雜訊比控制',
            value: Math.round(score),
            weight: 0.25,
            description: `氣聲 vs 音樂聲比例: ${(noiseRatio * 100).toFixed(1)}%`
        };
    }

    /**
     * 分析抖音
     * 標準頻率：5-6Hz
     */
    private analyzeVibrato(data: AudioAnalysisData): EngineMetric {
        // 將當前音高加入歷史記錄
        this.vibratoHistory.push(data.frequency);
        if (this.vibratoHistory.length > this.VIBRATO_BUFFER_SIZE) {
            this.vibratoHistory.shift();
        }

        // 需要足夠的歷史數據才能分析
        if (this.vibratoHistory.length < 10) {
            return {
                name: '抖音分析',
                value: 50,
                weight: 0.2,
                description: '數據不足，需要持續演奏'
            };
        }

        // 計算音高變化頻率
        const vibratoFreq = this.estimateVibratoFrequency();

        // 評分標準
        let score = 0;
        if (vibratoFreq >= 5 && vibratoFreq <= 6) {
            score = 100; // 理想範圍
        } else if (vibratoFreq >= 4 && vibratoFreq <= 7) {
            score = 75; // 可接受範圍
        } else if (vibratoFreq > 0) {
            score = 40; // 有抖音但不理想
        } else {
            score = 20; // 無抖音
        }

        // 檢查抖音規律性（振幅一致性）
        const consistency = this.checkVibratoConsistency();
        score = Math.round(score * consistency);

        return {
            name: '抖音品質',
            value: score,
            weight: 0.2,
            description: vibratoFreq > 0 ? `頻率: ${vibratoFreq.toFixed(1)}Hz` : '未偵測到抖音'
        };
    }

    /**
     * 估算抖音頻率（簡化版本）
     */
    private estimateVibratoFrequency(): number {
        if (this.vibratoHistory.length < 10) return 0;

        // 計算過零點數量（音高上升下降的週期）
        let crossings = 0;
        const avg = this.vibratoHistory.reduce((a, b) => a + b, 0) / this.vibratoHistory.length;

        for (let i = 1; i < this.vibratoHistory.length; i++) {
            if ((this.vibratoHistory[i - 1] - avg) * (this.vibratoHistory[i] - avg) < 0) {
                crossings++;
            }
        }

        // 假設取樣率約每100ms一次（10Hz），計算實際頻率
        const samplingRate = 10; // Hz
        const estimatedFreq = (crossings / 2) / (this.vibratoHistory.length / samplingRate);

        return estimatedFreq;
    }

    /**
     * 檢查抖音一致性
     */
    private checkVibratoConsistency(): number {
        if (this.vibratoHistory.length < 10) return 1;

        const avg = this.vibratoHistory.reduce((a, b) => a + b, 0) / this.vibratoHistory.length;
        const deviations = this.vibratoHistory.map(f => Math.abs(f - avg));
        const avgDeviation = deviations.reduce((a, b) => a + b, 0) / deviations.length;

        // 一致性高的抖音，偏差應該相對穩定
        const variance = deviations.reduce((sum, d) => sum + Math.pow(d - avgDeviation, 2), 0) / deviations.length;
        const consistency = Math.max(0, 1 - (Math.sqrt(variance) / avgDeviation));

        return consistency;
    }

    /**
     * 分析氣流效率
     */
    private analyzeAirEfficiency(data: AudioAnalysisData): EngineMetric {
        const efficiency = AnalysisUtils.calculateAirEfficiency(data.harmonics, data.rms);
        const efficiencyPercent = efficiency * 100;

        // 評分標準
        let score = 0;
        if (efficiency >= 0.7) {
            score = 100;
        } else if (efficiency >= 0.4) {
            score = 40 + ((efficiency - 0.4) / 0.3) * 60;
        } else {
            score = (efficiency / 0.4) * 40;
        }

        return {
            name: '氣流效率',
            value: Math.round(score),
            weight: 0.25,
            description: `能量轉換率: ${efficiencyPercent.toFixed(1)}%`
        };
    }

    /**
     * 分析泛音豐富度
     */
    private analyzeHarmonicRichness(data: AudioAnalysisData): EngineMetric {
        const richness = AnalysisUtils.calculateHarmonicRichness(data.harmonics);

        return {
            name: '泛音豐富度',
            value: Math.round(richness),
            weight: 0.3,
            description: `泛音層次: ${Math.min(data.harmonics.length, 8)} 階`
        };
    }

    /**
     * 重置抖音歷史（切換樂曲時使用）
     */
    resetVibratoHistory(): void {
        this.vibratoHistory = [];
    }
}
