// 評分引擎基礎介面定義

export interface AudioAnalysisData {
    frequency: number;           // 基頻 (Hz)
    harmonics: number[];         // 泛音陣列 (能量值)
    rms: number;                 // 音量 (RMS)
    spectralCentroid: number;    // 頻譜中心 (Hz)
    pitchStability: number;      // 音準穩定性
    pitchDeviation: number;      // 音準偏移 (cents)
    timeData: Float32Array;      // 時域數據（用於起音分析）
}

export interface EngineMetric {
    name: string;
    value: number;      // 0-100
    weight: number;     // 權重
    description: string;
}

export interface EngineScore {
    overall: number;                    // 總分 0-100
    metrics: Record<string, EngineMetric>;
    feedback: string[];                 // 建議回饋
    warnings: string[];                 // 警告訊息
    timestamp: number;
}

export abstract class ScoringEngine {
    protected engineName: string;
    protected engineCode: string;

    constructor(name: string, code: string) {
        this.engineName = name;
        this.engineCode = code;
    }

    // 主要分析方法（由子類實作）
    abstract analyze(data: AudioAnalysisData): EngineScore;

    // 獲取引擎名稱
    getName(): string {
        return this.engineName;
    }

    // 獲取引擎代號
    getCode(): string {
        return this.engineCode;
    }

    // 輔助方法：計算加權總分
    protected calculateOverallScore(metrics: Record<string, EngineMetric>): number {
        let totalWeight = 0;
        let weightedSum = 0;

        Object.values(metrics).forEach(metric => {
            weightedSum += metric.value * metric.weight;
            totalWeight += metric.weight;
        });

        return totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 0;
    }

    // 輔助方法：根據分數獲取等級
    protected getGrade(score: number): string {
        if (score >= 90) return 'A+';
        if (score >= 80) return 'A';
        if (score >= 70) return 'B';
        if (score >= 60) return 'C';
        if (score >= 50) return 'D';
        return 'F';
    }
}

// 分析工具函數
export class AnalysisUtils {
    // 計算雜訊比 (Noise-to-Harmonic Ratio)
    static calculateNoiseRatio(harmonics: number[], rms: number): number {
        if (harmonics.length === 0 || rms === 0) return 1;

        const harmonicEnergy = harmonics.reduce((sum, h) => sum + h, 0);
        const totalEnergy = rms * rms;
        const noiseEnergy = Math.max(0, totalEnergy - harmonicEnergy);

        return harmonicEnergy > 0 ? noiseEnergy / harmonicEnergy : 1;
    }

    // 計算氣流效率
    static calculateAirEfficiency(harmonics: number[], rms: number): number {
        if (rms === 0) return 0;

        const harmonicEnergy = harmonics.reduce((sum, h) => sum + h, 0);
        const totalEnergy = rms * rms;

        return totalEnergy > 0 ? harmonicEnergy / totalEnergy : 0;
    }

    // 計算泛音豐富度評分
    static calculateHarmonicRichness(harmonics: number[]): number {
        if (harmonics.length < 4) return 0;

        // 檢查泛音是否逐漸衰減（理想情況）
        let score = 100;

        for (let i = 1; i < Math.min(harmonics.length, 8); i++) {
            const ratio = harmonics[i] / harmonics[i - 1];

            // 理想衰減率：0.6-0.8
            if (ratio < 0.5) score -= 5;  // 衰減太快
            if (ratio > 0.9) score -= 10; // 衰減太少
        }

        return Math.max(0, score);
    }

    // 偵測起音時間（音頻開頭到達穩定狀態的時間，單位：ms）
    static detectAttackTime(timeData: Float32Array, sampleRate: number = 44100): number {
        const threshold = 0.1; // 10% 的最大振幅
        const maxAmplitude = Math.max(...Array.from(timeData).map(Math.abs));
        const targetAmplitude = maxAmplitude * 0.8; // 達到80%視為穩定

        let attackSample = 0;
        for (let i = 0; i < timeData.length; i++) {
            if (Math.abs(timeData[i]) >= targetAmplitude) {
                attackSample = i;
                break;
            }
        }

        return (attackSample / sampleRate) * 1000; // 轉換為毫秒
    }

    // 偵測高頻爆音
    static detectSqueak(harmonics: number[], fundamentalFreq: number): boolean {
        if (harmonics.length < 8) return false;

        // 檢查 > 4000Hz 的能量
        const highFreqStart = Math.ceil(4000 / fundamentalFreq);
        if (highFreqStart >= harmonics.length) return false;

        const totalEnergy = harmonics.reduce((sum, h) => sum + h, 0);
        const highFreqEnergy = harmonics.slice(highFreqStart).reduce((sum, h) => sum + h, 0);

        // 如果高頻能量 > 20%，視為爆音
        return (highFreqEnergy / totalEnergy) > 0.2;
    }

    // 計算基頻強度（用於直笛）
    static calculateFundamentalStrength(harmonics: number[]): number {
        if (harmonics.length === 0) return 0;

        const totalEnergy = harmonics.reduce((sum, h) => sum + h, 0);
        return totalEnergy > 0 ? (harmonics[0] / totalEnergy) * 100 : 0;
    }
}
