import { ScoringEngine, AnalysisUtils, type AudioAnalysisData, type EngineScore, type EngineMetric } from './ScoringEngine';

// 直笛回饋語言模板
const RECORDER_FEEDBACK = {
    pressureHigh: (cents: number) => `氣流太衝了！音準偏高 ${Math.abs(cents).toFixed(0)} cents，請溫柔一點。`,
    pressureLow: (cents: number) => `氣流不足，音準偏低 ${Math.abs(cents).toFixed(0)} cents，稍微增加一點氣流。`,
    pressurePerfect: '氣流控制完美，音準非常穩定！',
    attackExcellent: '起音很俐落！舌頭控制得很好。',
    attackGood: '起音不錯，舌頭使用正確。',
    attackSlow: '起音太慢了，試著用舌頭 "Tu" 或 "Du" 來啟動。',
    attackBlurred: '起音模糊，避免用氣衝 "Hoo"，要用舌頭。',
    squeakDetected: '⚠️ 偵測到爆音！請減少氣流或檢查指法。',
    tonePure: (percent: number) => `音色很純淨，基頻強度 ${percent.toFixed(0)}%。`,
    toneWeak: '基頻偏弱，試著用更穩定的氣流。',
    stabilityGood: '音準穩定性優秀，氣流控制得很好。',
    stabilityPoor: '音準不夠穩定，保持均勻的氣流。',
    overallExcellent: '整體表現優秀！直笛吹奏技巧很專業。',
    overallGood: '表現不錯，繼續保持。',
    overallNeedWork: '還有進步空間，多注意氣流控制和舌頭技巧。'
};

/**
 * Engine-Duct: 直笛專用評分引擎
 * 核心邏輯：壓力穩定 (Pressure Stability)
 */
export class RecorderEngine extends ScoringEngine {
    private attackBuffer: number[] = [];
    private readonly ATTACK_ANALYSIS_DURATION = 5; // 分析最近5次起音

    constructor() {
        super('直笛分析引擎', 'Engine-Duct');
    }

    analyze(data: AudioAnalysisData): EngineScore {
        const metrics: Record<string, EngineMetric> = {};
        const feedback: string[] = [];
        const warnings: string[] = [];

        // 1. 氣壓監控 (Breath Pressure Monitor)
        const pressureMetric = this.analyzeBreathPressure(data);
        metrics.breathPressure = pressureMetric;

        if (Math.abs(data.pitchDeviation) <= 5) {
            feedback.push(RECORDER_FEEDBACK.pressurePerfect);
        } else if (data.pitchDeviation > 10) {
            warnings.push(RECORDER_FEEDBACK.pressureHigh(data.pitchDeviation));
        } else if (data.pitchDeviation < -10) {
            warnings.push(RECORDER_FEEDBACK.pressureLow(data.pitchDeviation));
        }

        // 2. 起音偵測 (Attack Detection)
        const attackMetric = this.analyzeAttack(data);
        metrics.attack = attackMetric;

        if (attackMetric.value >= 90) {
            feedback.push(RECORDER_FEEDBACK.attackExcellent);
        } else if (attackMetric.value >= 70) {
            feedback.push(RECORDER_FEEDBACK.attackGood);
        } else if (attackMetric.value < 40) {
            warnings.push(RECORDER_FEEDBACK.attackSlow);
        } else {
            warnings.push(RECORDER_FEEDBACK.attackBlurred);
        }

        // 3. 爆音偵測 (Anti-Squeak)
        const squeakMetric = this.detectSqueak(data);
        metrics.squeakControl = squeakMetric;

        if (squeakMetric.value < 50) {
            warnings.unshift(RECORDER_FEEDBACK.squeakDetected); // 放在最前面
        }

        // 4. 音色純淨度 (Tone Purity)
        const purityMetric = this.analyzeTonePurity(data);
        metrics.tonePurity = purityMetric;

        const fundamentalStrength = AnalysisUtils.calculateFundamentalStrength(data.harmonics);
        if (purityMetric.value >= 80) {
            feedback.push(RECORDER_FEEDBACK.tonePure(fundamentalStrength));
        } else if (purityMetric.value < 50) {
            warnings.push(RECORDER_FEEDBACK.toneWeak);
        }

        // 5. 音準穩定性
        if (data.pitchStability < 5) {
            feedback.push(RECORDER_FEEDBACK.stabilityGood);
        } else if (data.pitchStability > 15) {
            warnings.push(RECORDER_FEEDBACK.stabilityPoor);
        }

        // 計算總分
        const overall = this.calculateOverallScore(metrics);

        // 添加總體回饋
        if (overall >= 85) {
            feedback.unshift(RECORDER_FEEDBACK.overallExcellent);
        } else if (overall >= 70) {
            feedback.unshift(RECORDER_FEEDBACK.overallGood);
        } else {
            warnings.unshift(RECORDER_FEEDBACK.overallNeedWork);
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
     * 分析氣壓（通過音準偏移判斷）
     * 直笛最大痛點：氣太強會偏高，氣太弱會偏低
     */
    private analyzeBreathPressure(data: AudioAnalysisData): EngineMetric {
        const deviation = Math.abs(data.pitchDeviation);

        // 評分標準（音準偏移越小越好）
        let score = 100;
        if (deviation > 20) {
            score = 0; // 嚴重偏移
        } else if (deviation > 10) {
            score = Math.max(0, 100 - ((deviation - 10) / 10) * 100);
        } else if (deviation > 5) {
            score = Math.max(70, 100 - ((deviation - 5) / 5) * 30);
        }

        return {
            name: '氣壓控制',
            value: Math.round(score),
            weight: 0.35, // 直笛最重要的指標
            description: `音準偏移: ${data.pitchDeviation > 0 ? '+' : ''}${data.pitchDeviation.toFixed(1)} cents`
        };
    }

    /**
     * 分析起音品質
     * 直笛講究舌頭 (Tu/Du)，不能用氣衝 (Hoo)
     */
    private analyzeAttack(data: AudioAnalysisData): EngineMetric {
        const attackTime = AnalysisUtils.detectAttackTime(data.timeData);

        // 記錄起音時間到緩衝區
        this.attackBuffer.push(attackTime);
        if (this.attackBuffer.length > this.ATTACK_ANALYSIS_DURATION) {
            this.attackBuffer.shift();
        }

        // 評分標準
        let score = 0;
        if (attackTime < 20) {
            score = 100; // 非常俐落
        } else if (attackTime < 50) {
            score = 60 + ((50 - attackTime) / 30) * 40;
        } else if (attackTime < 100) {
            score = 30 + ((100 - attackTime) / 50) * 30;
        } else {
            score = Math.max(0, 30 - ((attackTime - 100) / 100) * 30);
        }

        // 檢查一致性（舌頭技巧穩定性）
        if (this.attackBuffer.length >= 3) {
            const consistency = this.checkAttackConsistency();
            score = score * (0.7 + 0.3 * consistency); // 一致性占30%權重
        }

        return {
            name: '起音品質',
            value: Math.round(score),
            weight: 0.25,
            description: `起音時間: ${attackTime.toFixed(1)}ms`
        };
    }

    /**
     * 檢查起音一致性
     */
    private checkAttackConsistency(): number {
        if (this.attackBuffer.length < 2) return 1;

        const avg = this.attackBuffer.reduce((a, b) => a + b, 0) / this.attackBuffer.length;
        const variance = this.attackBuffer.reduce((sum, t) => sum + Math.pow(t - avg, 2), 0) / this.attackBuffer.length;
        const stdDev = Math.sqrt(variance);

        // 標準差越小，一致性越高
        const consistency = Math.max(0, 1 - (stdDev / avg));
        return consistency;
    }

    /**
     * 偵測爆音
     * 直笛超容易「嗶」一聲，需監測高頻突波
     */
    private detectSqueak(data: AudioAnalysisData): EngineMetric {
        const hasSqueak = AnalysisUtils.detectSqueak(data.harmonics, data.frequency);

        // 如果偵測到爆音，扣50分
        const score = hasSqueak ? 0 : 100;

        return {
            name: '爆音控制',
            value: score,
            weight: 0.2,
            description: hasSqueak ? '偵測到高頻爆音' : '無爆音'
        };
    }

    /**
     * 分析音色純淨度
     * 直笛特色：基頻強勢，泛音少
     */
    private analyzeTonePurity(data: AudioAnalysisData): EngineMetric {
        const fundamentalStrength = AnalysisUtils.calculateFundamentalStrength(data.harmonics);

        // 直笛理想：基頻 > 60%
        let score = 0;
        if (fundamentalStrength >= 70) {
            score = 100;
        } else if (fundamentalStrength >= 60) {
            score = 80 + ((fundamentalStrength - 60) / 10) * 20;
        } else if (fundamentalStrength >= 50) {
            score = 50 + ((fundamentalStrength - 50) / 10) * 30;
        } else {
            score = (fundamentalStrength / 50) * 50;
        }

        return {
            name: '音色純淨度',
            value: Math.round(score),
            weight: 0.2,
            description: `基頻強度: ${fundamentalStrength.toFixed(1)}%`
        };
    }

    /**
     * 重置起音緩衝（切換樂曲時使用）
     */
    resetAttackBuffer(): void {
        this.attackBuffer = [];
    }
}
