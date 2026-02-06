import { ScoringEngine, AnalysisUtils, type AudioAnalysisData, type EngineScore, type EngineMetric } from './ScoringEngine';

// 單簧管回饋語言模板
const CLARINET_FEEDBACK = {
    oddHarmonicsExcellent: '泛音結構完美！單簧管特有的奇數泛音非常豐富。',
    oddHarmonicsGood: '泛音結構不錯，單簧管音色特徵明顯。',
    oddHarmonicsWeak: '奇數泛音不夠強，試著增加簧片振動和氣流速度。',
    evenHarmonicsWarning: '偵測到過多偶數泛音，可能嘴型控制不夠精確。',
    squeakDetected: '⚠️ 偵測到爆音！請檢查指法和簧片位置。',
    squeakControlGood: '爆音控制很好，高音區演奏穩定。',
    embouchureGood: '嘴型控制優秀，下唇壓力適中。',
    embouchureTooTight: '嘴型過緊，放鬆下唇，讓簧片自由振動。',
    embouchureTooLoose: '嘴型過鬆，加強下唇支撐力。',
    registerTransitionSmooth: '音區轉換流暢，泛音跳躍控制得很好。',
    registerTransitionRough: '音區轉換不夠平順，注意按鍵配合。',
    darkToneQuality: '音色溫暖厚實，低音區控制得很好。',
    brightToneQuality: '音色明亮清晰，高音區穿透力強。',
    overallExcellent: '整體表現優秀！單簧管演奏技巧非常專業。',
    overallGood: '表現不錯，繼續保持練習。',
    overallNeedWork: '還有進步空間，多注意嘴型和氣流控制。'
};

/**
 * Engine-Reed: 單簧管專用評分引擎
 * 核心特徵：奇數泛音主導 (f1, f3, f5 強，f2, f4 弱)
 */
export class ClarinetEngine extends ScoringEngine {
    private registerHistory: number[] = [];
    private readonly REGISTER_BUFFER_SIZE = 10;

    constructor() {
        super('單簧管分析引擎', 'Engine-Reed');
    }

    analyze(data: AudioAnalysisData): EngineScore {
        const metrics: Record<string, EngineMetric> = {};
        const feedback: string[] = [];
        const warnings: string[] = [];

        // 1. 奇數泛音分析 (Odd Harmonics Dominance)
        const oddHarmonicsMetric = this.analyzeOddHarmonics(data);
        metrics.oddHarmonics = oddHarmonicsMetric;

        if (oddHarmonicsMetric.value >= 85) {
            feedback.push(CLARINET_FEEDBACK.oddHarmonicsExcellent);
        } else if (oddHarmonicsMetric.value >= 70) {
            feedback.push(CLARINET_FEEDBACK.oddHarmonicsGood);
        } else if (oddHarmonicsMetric.value < 50) {
            warnings.push(CLARINET_FEEDBACK.oddHarmonicsWeak);
        }

        // 2. 偶數泛音抑制檢測
        const evenHarmonicsRatio = this.calculateEvenHarmonicsRatio(data);
        if (evenHarmonicsRatio > 0.4) {
            warnings.push(CLARINET_FEEDBACK.evenHarmonicsWarning);
        }

        // 3. 爆音偵測 (Squeak Detection)
        const squeakMetric = this.detectSqueak(data);
        metrics.squeakControl = squeakMetric;

        if (squeakMetric.value < 30) {
            warnings.unshift(CLARINET_FEEDBACK.squeakDetected);
        } else if (squeakMetric.value >= 90) {
            feedback.push(CLARINET_FEEDBACK.squeakControlGood);
        }

        // 4. 嘴型控制 (Embouchure Control)
        const embouchureMetric = this.analyzeEmbouchure(data);
        metrics.embouchure = embouchureMetric;

        if (embouchureMetric.value >= 80) {
            feedback.push(CLARINET_FEEDBACK.embouchureGood);
        } else {
            const noiseRatio = AnalysisUtils.calculateNoiseRatio(data.harmonics, data.rms);
            if (noiseRatio > 0.5) {
                warnings.push(CLARINET_FEEDBACK.embouchureTooLoose);
            } else if (data.pitchDeviation > 15) {
                warnings.push(CLARINET_FEEDBACK.embouchureTooTight);
            }
        }

        // 5. 音區穩定性 (Register Stability)
        const registerMetric = this.analyzeRegisterStability(data);
        metrics.registerStability = registerMetric;

        if (registerMetric.value >= 80) {
            feedback.push(CLARINET_FEEDBACK.registerTransitionSmooth);
        } else if (registerMetric.value < 60) {
            warnings.push(CLARINET_FEEDBACK.registerTransitionRough);
        }

        // 6. 音色品質描述
        const spectralBalance = data.spectralCentroid / data.frequency;
        if (spectralBalance < 2.5) {
            feedback.push(CLARINET_FEEDBACK.darkToneQuality);
        } else if (spectralBalance > 3.5) {
            feedback.push(CLARINET_FEEDBACK.brightToneQuality);
        }

        // 計算總分
        const overall = this.calculateOverallScore(metrics);

        // 添加總體回饋
        if (overall >= 85) {
            feedback.unshift(CLARINET_FEEDBACK.overallExcellent);
        } else if (overall >= 70) {
            feedback.unshift(CLARINET_FEEDBACK.overallGood);
        } else {
            warnings.unshift(CLARINET_FEEDBACK.overallNeedWork);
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
     * 分析奇數泛音主導性
     * 單簧管特徵：f3 >> f2, f5 >> f4
     */
    private analyzeOddHarmonics(data: AudioAnalysisData): EngineMetric {
        if (data.harmonics.length < 4) {
            return {
                name: '奇數泛音結構',
                value: 50,
                weight: 0.35,
                description: '數據不足，需要更穩定的演奏'
            };
        }

        const f1 = data.harmonics[0] || 0.001;
        const f2 = data.harmonics[1] || 0;
        const f3 = data.harmonics[2] || 0;
        const f4 = data.harmonics[3] || 0;
        const f5 = data.harmonics[4] || 0;

        // 理想比例：f3/f1 應該高 (0.5-0.8)，f2/f1 應該低 (< 0.3)
        const f3Ratio = f3 / f1;
        const f2Ratio = f2 / f1;

        let score = 0;

        // 評估 f3 強度
        if (f3Ratio >= 0.5 && f3Ratio <= 0.8) {
            score += 50; // 理想範圍
        } else if (f3Ratio >= 0.3 && f3Ratio < 0.5) {
            score += 30; // 可接受但偏弱
        } else if (f3Ratio > 0.8) {
            score += 35; // 稍強但仍可接受
        } else {
            score += 10; // 太弱
        }

        // 評估 f2 抑制
        if (f2Ratio <= 0.2) {
            score += 50; // 理想抑制
        } else if (f2Ratio <= 0.3) {
            score += 35; // 可接受
        } else if (f2Ratio <= 0.5) {
            score += 20; // 偏高
        } else {
            score += 5; // 過高
        }

        // 額外獎勵：f5 也應該比 f4 強
        if (data.harmonics.length >= 5 && f5 > f4 * 1.2) {
            score = Math.min(100, score + 10);
        }

        return {
            name: '奇數泛音結構',
            value: Math.round(score),
            weight: 0.35,
            description: `f3/f1: ${f3Ratio.toFixed(2)}, f2/f1: ${f2Ratio.toFixed(2)}`
        };
    }

    /**
     * 計算偶數泛音比例（用於警告）
     */
    private calculateEvenHarmonicsRatio(data: AudioAnalysisData): number {
        if (data.harmonics.length < 4) return 0;

        const f2 = data.harmonics[1] || 0;
        const f4 = data.harmonics[3] || 0;
        const evenSum = f2 + f4;

        const f1 = data.harmonics[0] || 0.001;
        const f3 = data.harmonics[2] || 0;
        const oddSum = f1 + f3;

        return oddSum > 0 ? evenSum / oddSum : 0;
    }

    /**
     * 偵測爆音
     * 單簧管高音區容易產生尖銳爆音
     */
    private detectSqueak(data: AudioAnalysisData): EngineMetric {
        const hasSqueak = AnalysisUtils.detectSqueak(data.harmonics, data.frequency);

        // 額外檢測：高音區 (> 1000Hz) 更加敏感
        let sensitivityMultiplier = 1;
        if (data.frequency > 1000) {
            sensitivityMultiplier = 1.5;
        }

        const score = hasSqueak ? Math.max(0, 50 - (50 * sensitivityMultiplier)) : 100;

        return {
            name: '爆音控制',
            value: Math.round(score),
            weight: 0.2,
            description: hasSqueak ? '偵測到高頻爆音' : '無爆音'
        };
    }

    /**
     * 分析嘴型控制
     * 通過音準穩定性和雜訊比評估
     */
    private analyzeEmbouchure(data: AudioAnalysisData): EngineMetric {
        const stability = data.pitchStability;
        const noiseRatio = AnalysisUtils.calculateNoiseRatio(data.harmonics, data.rms);

        let score = 100;

        // 音準穩定性影響 (60%)
        if (stability > 10) {
            score -= 30;
        } else if (stability > 5) {
            score -= 15;
        }

        // 雜訊比影響 (40%)
        if (noiseRatio > 0.4) {
            score -= 25;
        } else if (noiseRatio > 0.3) {
            score -= 10;
        }

        return {
            name: '嘴型控制',
            value: Math.max(0, Math.round(score)),
            weight: 0.25,
            description: `穩定性: ${stability.toFixed(1)}Hz, 雜訊比: ${(noiseRatio * 100).toFixed(1)}%`
        };
    }

    /**
     * 分析音區穩定性
     * 單簧管換音區時容易不穩
     */
    private analyzeRegisterStability(data: AudioAnalysisData): EngineMetric {
        this.registerHistory.push(data.frequency);
        if (this.registerHistory.length > this.REGISTER_BUFFER_SIZE) {
            this.registerHistory.shift();
        }

        if (this.registerHistory.length < 5) {
            return {
                name: '音區穩定性',
                value: 70,
                weight: 0.2,
                description: '數據累積中'
            };
        }

        // 檢測音區跳躍（超過12個半音的變化）
        let hasLargeJump = false;
        for (let i = 1; i < this.registerHistory.length; i++) {
            const ratio = this.registerHistory[i] / this.registerHistory[i - 1];
            const semitones = Math.abs(12 * Math.log2(ratio));
            if (semitones > 12) {
                hasLargeJump = true;
                break;
            }
        }

        // 計算音高變化的平滑度
        const variance = this.calculateFrequencyVariance();
        let score = 100;

        if (hasLargeJump) {
            score -= 20; // 有大跳躍扣20分
        }

        if (variance > 1000) {
            score -= 30;
        } else if (variance > 500) {
            score -= 15;
        }

        return {
            name: '音區穩定性',
            value: Math.max(0, Math.round(score)),
            weight: 0.2,
            description: `頻率變異: ${variance.toFixed(0)}`
        };
    }

    /**
     * 計算頻率變異度
     */
    private calculateFrequencyVariance(): number {
        if (this.registerHistory.length < 2) return 0;

        const avg = this.registerHistory.reduce((a, b) => a + b, 0) / this.registerHistory.length;
        const variance = this.registerHistory.reduce(
            (sum, freq) => sum + Math.pow(freq - avg, 2),
            0
        ) / this.registerHistory.length;

        return variance;
    }

    /**
     * 重置音區歷史（切換樂曲時使用）
     */
    resetRegisterHistory(): void {
        this.registerHistory = [];
    }
}
