/**
 * Aurora Scoring Engine
 * 智慧練習評分引擎
 * 
 * 負責計算音準、音色、力度、運舌四個維度的分數，
 * 並生成綜合評分與統計摘要。
 */

import type {
    PerformanceSample,
    PerformanceChunk,
    SessionSummary,
    PitchStats,
    TimbreStats,
    DynamicsStats,
    ArticulationStats,
    ScoringWeights,
    PerformanceEvent,
    TimeRange
} from '../types/PracticeTypes';

import { DEFAULT_SCORING_WEIGHTS } from '../types/PracticeTypes';

// ============================================
// 工具函數 (Utility Functions)
// ============================================

function mean(arr: number[]): number {
    if (arr.length === 0) return 0;
    return arr.reduce((sum, val) => sum + val, 0) / arr.length;
}

function std(arr: number[]): number {
    if (arr.length < 2) return 0;
    const avg = mean(arr);
    const squaredDiffs = arr.map(val => Math.pow(val - avg, 2));
    return Math.sqrt(mean(squaredDiffs));
}

function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
}

function normalize(value: number, minIdeal: number, maxIdeal: number): number {
    // 回傳 0-100 分數，值在理想範圍內得滿分，偏離越遠分數越低
    if (value >= minIdeal && value <= maxIdeal) return 100;
    const midpoint = (minIdeal + maxIdeal) / 2;
    const distance = Math.abs(value - midpoint);
    const range = (maxIdeal - minIdeal) / 2;
    const penalty = Math.min(50, (distance - range) / range * 50);
    return Math.max(0, 100 - penalty);
}

// ============================================
// 評分引擎類別 (Scoring Engine Class)
// ============================================

export class ScoringEngine {
    private weights: ScoringWeights;

    constructor(weights: ScoringWeights = DEFAULT_SCORING_WEIGHTS) {
        this.weights = weights;
    }

    /**
     * 從多個 Chunk 計算完整的 Session Summary
     */
    calculateSessionSummary(chunks: PerformanceChunk[]): SessionSummary {
        // 合併所有採樣
        const allSamples: PerformanceSample[] = [];
        const allEvents: PerformanceEvent[] = [];

        for (const chunk of chunks) {
            allSamples.push(...chunk.samples);
            allEvents.push(...chunk.events);
        }

        // 計算各維度統計
        const pitchStats = this.calculatePitchStats(allSamples);
        const timbreStats = this.calculateTimbreStats(allSamples);
        const dynamicsStats = this.calculateDynamicsStats(allSamples, allEvents);
        const articulationStats = this.calculateArticulationStats(allEvents);

        // 計算各維度分數
        const pitchScore = this.calculatePitchScore(pitchStats);
        const timbreScore = this.calculateTimbreScore(timbreStats);
        const dynamicsScore = this.calculateDynamicsScore(dynamicsStats);
        const articulationScore = this.calculateArticulationScore(articulationStats);

        // 加權總分
        const totalScore =
            pitchScore * this.weights.pitch +
            timbreScore * this.weights.timbre +
            dynamicsScore * this.weights.dynamics +
            articulationScore * this.weights.articulation;

        return {
            totalScore: Math.round(totalScore * 10) / 10,
            pitchScore: Math.round(pitchScore),
            timbreScore: Math.round(timbreScore),
            dynamicsScore: Math.round(dynamicsScore),
            articulationScore: Math.round(articulationScore),
            pitchStats,
            timbreStats,
            dynamicsStats,
            articulationStats
        };
    }

    // ============================================
    // 音準分析 (Pitch Analysis)
    // ============================================

    private calculatePitchStats(samples: PerformanceSample[]): PitchStats {
        if (samples.length === 0) {
            return {
                avgCentsDeviation: 0,
                stabilityScore: 0,
                outOfTuneRatio: 1,
                maxSharpCents: 0,
                maxFlatCents: 0
            };
        }

        const centsValues = samples.map(s => s.cents);
        const absCentsValues = centsValues.map(c => Math.abs(c));

        // 計算走音比例（偏差 > 15 cents 視為走音）
        const outOfTuneCount = centsValues.filter(c => Math.abs(c) > 15).length;
        const outOfTuneRatio = outOfTuneCount / samples.length;

        // 計算穩定度（使用滑動窗口變異係數）
        const stabilityScore = this.calculateStability(samples.map(s => s.pitch));

        return {
            avgCentsDeviation: mean(absCentsValues),
            stabilityScore,
            outOfTuneRatio,
            maxSharpCents: Math.max(...centsValues),
            maxFlatCents: Math.min(...centsValues)
        };
    }

    private calculateStability(pitches: number[]): number {
        if (pitches.length < 10) return 50;

        const windowSize = 10; // 10 個樣本 = 1 秒（假設 100ms 採樣率）
        const cvValues: number[] = [];

        for (let i = 0; i < pitches.length - windowSize; i += windowSize) {
            const window = pitches.slice(i, i + windowSize);
            if (window.length > 1) {
                const windowMean = mean(window);
                if (windowMean > 0) {
                    const cv = (std(window) / windowMean) * 100;
                    cvValues.push(cv);
                }
            }
        }

        if (cvValues.length === 0) return 50;

        const avgCv = mean(cvValues);
        // CV 越小，穩定度越高。CV = 0 得 100 分，CV = 20 得 0 分
        return clamp(100 - avgCv * 5, 0, 100);
    }

    private calculatePitchScore(stats: PitchStats): number {
        // 70% 來自音分偏差，30% 來自穩定度
        const deviationScore = Math.max(0, 100 - stats.avgCentsDeviation * 4);
        return deviationScore * 0.7 + stats.stabilityScore * 0.3;
    }

    // ============================================
    // 音色分析 (Timbre Analysis)
    // ============================================

    private calculateTimbreStats(samples: PerformanceSample[]): TimbreStats {
        if (samples.length === 0) {
            return {
                avgSpectralCentroid: 0,
                harmonicRichness: 0,
                breathinessRatio: 0,
                timbreConsistency: 0
            };
        }

        const centroids = samples.map(s => s.centroid);
        const hnrs = samples.map(s => s.hnr);

        // 計算諧波豐富度（基於 HNR）
        // HNR > 20 dB = 優秀，HNR < 10 dB = 差
        const avgHnr = mean(hnrs);
        const harmonicRichness = clamp((avgHnr - 5) / 20, 0, 1);

        // 計算氣音比例（HNR 低的樣本比例）
        const breathyCount = hnrs.filter(h => h < 10).length;
        const breathinessRatio = breathyCount / samples.length;

        // 計算音色一致性（質心的變異係數反向）
        const centroidCv = std(centroids) / mean(centroids);
        const timbreConsistency = clamp(1 - centroidCv, 0, 1);

        return {
            avgSpectralCentroid: mean(centroids),
            harmonicRichness,
            breathinessRatio,
            timbreConsistency
        };
    }

    private calculateTimbreScore(stats: TimbreStats): number {
        // 理想的頻譜質心範圍：1500-2500 Hz（長笛）
        const centroidScore = normalize(stats.avgSpectralCentroid, 1500, 2500);
        const richnessScore = stats.harmonicRichness * 100;
        const breathinessPenalty = stats.breathinessRatio * 30;
        const consistencyBonus = stats.timbreConsistency * 20;

        return clamp(
            centroidScore * 0.3 +
            richnessScore * 0.4 +
            consistencyBonus -
            breathinessPenalty,
            0, 100
        );
    }

    // ============================================
    // 力度分析 (Dynamics Analysis)
    // ============================================

    private calculateDynamicsStats(
        samples: PerformanceSample[],
        events: PerformanceEvent[]
    ): DynamicsStats {
        if (samples.length === 0) {
            return {
                dynamicRange: 0,
                crescendoAccuracy: 0,
                decrescendoAccuracy: 0,
                avgVolume: 0
            };
        }

        const rmsValues = samples.map(s => s.rms);
        const minRms = Math.min(...rmsValues);
        const maxRms = Math.max(...rmsValues);

        // 動態範圍（轉換為 dB）
        const dynamicRange = maxRms > 0 && minRms > 0
            ? 20 * Math.log10(maxRms / minRms)
            : 0;

        // 解析漸強/漸弱區間
        const crescendoRegions = this.extractDynamicsRegions(events, 'crescendo');
        const decrescendoRegions = this.extractDynamicsRegions(events, 'decrescendo');

        // 評估漸強準確度
        const crescendoAccuracy = this.evaluateDynamicsAccuracy(
            samples, crescendoRegions, 'crescendo'
        );
        const decrescendoAccuracy = this.evaluateDynamicsAccuracy(
            samples, decrescendoRegions, 'decrescendo'
        );

        return {
            dynamicRange,
            crescendoAccuracy,
            decrescendoAccuracy,
            avgVolume: mean(rmsValues)
        };
    }

    private extractDynamicsRegions(
        events: PerformanceEvent[],
        type: 'crescendo' | 'decrescendo'
    ): TimeRange[] {
        const regions: TimeRange[] = [];
        const startEvents = events.filter(e => e.value === `${type}_start`);
        const endEvents = events.filter(e => e.value === `${type}_end`);

        for (const start of startEvents) {
            const matchingEnd = endEvents.find(e => e.t > start.t);
            if (matchingEnd) {
                regions.push({ start: start.t, end: matchingEnd.t });
            }
        }

        return regions;
    }

    private evaluateDynamicsAccuracy(
        samples: PerformanceSample[],
        regions: TimeRange[],
        type: 'crescendo' | 'decrescendo'
    ): number {
        if (regions.length === 0) return 1; // 沒有要求，預設滿分

        const accuracies: number[] = [];

        for (const region of regions) {
            const regionSamples = samples.filter(
                s => s.t >= region.start && s.t <= region.end
            );

            if (regionSamples.length < 2) continue;

            const rmsValues = regionSamples.map(s => s.rms);

            // 檢查是否單調遞增/遞減
            let correctDirection = 0;
            for (let i = 1; i < rmsValues.length; i++) {
                if (type === 'crescendo' && rmsValues[i] >= rmsValues[i - 1]) {
                    correctDirection++;
                } else if (type === 'decrescendo' && rmsValues[i] <= rmsValues[i - 1]) {
                    correctDirection++;
                }
            }

            const accuracy = correctDirection / (rmsValues.length - 1);
            accuracies.push(accuracy);
        }

        return accuracies.length > 0 ? mean(accuracies) : 1;
    }

    private calculateDynamicsScore(stats: DynamicsStats): number {
        // 動態範圍得分（理想範圍 20-40 dB）
        const rangeScore = normalize(stats.dynamicRange, 20, 40);

        // 準確度得分
        const accuracyScore = (stats.crescendoAccuracy + stats.decrescendoAccuracy) / 2 * 100;

        return rangeScore * 0.4 + accuracyScore * 0.6;
    }

    // ============================================
    // 運舌分析 (Articulation Analysis)
    // ============================================

    private calculateArticulationStats(events: PerformanceEvent[]): ArticulationStats {
        const staccatoEvents = events.filter(e => e.type === 'articulation' && e.value === 'staccato');
        const legatoEvents = events.filter(e => e.type === 'articulation' && e.value === 'legato');

        // 簡化：如果有事件就給基礎分
        const staccatoPrecision = staccatoEvents.length > 0 ? 70 : 50;
        const legatoSmoothness = legatoEvents.length > 0 ? 70 : 50;
        const attackClarity = 60; // 需要更複雜的分析

        return {
            staccatoPrecision,
            legatoSmoothness,
            attackClarity
        };
    }

    private calculateArticulationScore(stats: ArticulationStats): number {
        return (stats.staccatoPrecision + stats.legatoSmoothness + stats.attackClarity) / 3;
    }

    // ============================================
    // 警示區間檢測 (Warning Region Detection)
    // ============================================

    detectWarningRegions(samples: PerformanceSample[]): TimeRange[] {
        const warnings: TimeRange[] = [];
        let warningStart: number | null = null;

        for (let i = 0; i < samples.length; i++) {
            const sample = samples[i];
            const isWarning = Math.abs(sample.cents) > 20 || sample.hnr < 8;

            if (isWarning && warningStart === null) {
                warningStart = sample.t;
            } else if (!isWarning && warningStart !== null) {
                warnings.push({ start: warningStart, end: sample.t });
                warningStart = null;
            }
        }

        // 處理結尾的警告區間
        if (warningStart !== null && samples.length > 0) {
            warnings.push({ start: warningStart, end: samples[samples.length - 1].t });
        }

        return warnings;
    }

    detectHighlightRegions(samples: PerformanceSample[]): TimeRange[] {
        const highlights: TimeRange[] = [];
        let highlightStart: number | null = null;

        for (let i = 0; i < samples.length; i++) {
            const sample = samples[i];
            const isExcellent = Math.abs(sample.cents) < 5 && sample.hnr > 18;

            if (isExcellent && highlightStart === null) {
                highlightStart = sample.t;
            } else if (!isExcellent && highlightStart !== null) {
                // 至少持續 500ms 才算亮點
                if (sample.t - highlightStart >= 500) {
                    highlights.push({ start: highlightStart, end: sample.t });
                }
                highlightStart = null;
            }
        }

        return highlights;
    }
}

// 導出預設實例
export const scoringEngine = new ScoringEngine();
