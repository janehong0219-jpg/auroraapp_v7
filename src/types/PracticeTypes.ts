/**
 * Aurora Practice Tracking System - Type Definitions
 * 智慧練習追蹤系統 - 類型定義
 */

// ============================================
// 1. 基礎類型 (Base Types)
// ============================================

export type InstrumentType = 'flute' | 'recorder' | 'clarinet' | 'saxophone' | 'vocal' | 'oboe' | 'harmonica';

export interface TimeRange {
    start: number;  // milliseconds
    end: number;    // milliseconds
}

// ============================================
// 2. 即時採樣數據 (Real-time Sample Data)
// ============================================

export interface PerformanceSample {
    /** 時間戳（相對於練習開始，毫秒） */
    t: number;
    /** 檢測到的音高 (Hz) */
    pitch: number;
    /** 音分偏差 (-50 to +50 cents) */
    cents: number;
    /** RMS 音量 (0-1) */
    rms: number;
    /** 頻譜質心 (Hz) */
    centroid: number;
    /** 諧波信噪比 (dB) */
    hnr: number;
    /** 檢測到的音符名稱 */
    note: string;
}

export interface PerformanceEvent {
    /** 時間戳（毫秒） */
    t: number;
    /** 事件類型 */
    type: 'articulation' | 'dynamics' | 'breath' | 'error';
    /** 事件值 */
    value: string;
}

// ============================================
// 3. 數據塊 (Performance Chunk)
// ============================================

export interface PerformanceChunk {
    /** 所屬練習 Session ID */
    sessionId: string;
    /** 塊索引 (0-based) */
    chunkIndex: number;
    /** 塊開始時間（毫秒） */
    startTime: number;
    /** 塊結束時間（毫秒） */
    endTime: number;
    /** 採樣數據陣列 */
    samples: PerformanceSample[];
    /** 事件陣列（如斷奏、漸強標記） */
    events: PerformanceEvent[];
}

// ============================================
// 4. 統計摘要 (Statistics Summary)
// ============================================

export interface PitchStats {
    /** 平均音分偏差 */
    avgCentsDeviation: number;
    /** 穩定度分數 (0-100) */
    stabilityScore: number;
    /** 走音比例 (0-1) */
    outOfTuneRatio: number;
    /** 最大正偏差 */
    maxSharpCents: number;
    /** 最大負偏差 */
    maxFlatCents: number;
}

export interface TimbreStats {
    /** 平均頻譜質心 (Hz) */
    avgSpectralCentroid: number;
    /** 諧波豐富度 (0-1) */
    harmonicRichness: number;
    /** 氣音比例 (0-1) */
    breathinessRatio: number;
    /** 音色一致性 (0-1) */
    timbreConsistency: number;
}

export interface DynamicsStats {
    /** 動態範圍 (dB) */
    dynamicRange: number;
    /** 漸強準確度 (0-1) */
    crescendoAccuracy: number;
    /** 漸弱準確度 (0-1) */
    decrescendoAccuracy: number;
    /** 平均音量 (0-1) */
    avgVolume: number;
}

export interface ArticulationStats {
    /** 斷奏清晰度 (0-100) */
    staccatoPrecision: number;
    /** 連奏流暢度 (0-100) */
    legatoSmoothness: number;
    /** 起音清晰度 (0-100) */
    attackClarity: number;
}

// ============================================
// 5. 練習總結 (Session Summary)
// ============================================

export interface SessionSummary {
    /** 總分 (0-100) */
    totalScore: number;
    /** 音準分數 (0-100) */
    pitchScore: number;
    /** 音色分數 (0-100) */
    timbreScore: number;
    /** 力度分數 (0-100) */
    dynamicsScore: number;
    /** 運舌分數 (0-100) */
    articulationScore: number;

    /** 音準統計 */
    pitchStats: PitchStats;
    /** 音色統計 */
    timbreStats: TimbreStats;
    /** 力度統計 */
    dynamicsStats: DynamicsStats;
    /** 運舌統計 (可選) */
    articulationStats?: ArticulationStats;
}

// ============================================
// 6. 練習 Session (Practice Session)
// ============================================

export interface PracticeSession {
    /** Session ID */
    id: string;
    /** 用戶 ID */
    userId: string;
    /** 創建時間 (ISO 8601) */
    createdAt: string;
    /** 練習時長（秒） */
    duration: number;
    /** 樂器類型 */
    instrument: InstrumentType;
    /** 曲目 ID (可選) */
    pieceId?: string;
    /** 曲目名稱 (可選) */
    pieceName?: string;
    /** 練習模式 */
    practiceMode: 'free' | 'guided' | 'challenge';

    /** 練習摘要 */
    summary: SessionSummary;

    /** 元數據 */
    metadata: {
        sampleRate: number;
        chunkIntervalMs: number;
        totalChunks: number;
        appVersion: string;
    };
}

// ============================================
// 7. 成長追蹤 (Growth Metrics)
// ============================================

export interface DailyAggregate {
    /** 當日練習總時長（分鐘） */
    totalPracticeMinutes: number;
    /** 練習次數 */
    sessionsCount: number;
    /** 平均音準分數 */
    avgPitchScore: number;
    /** 平均音色分數 */
    avgTimbreScore: number;
    /** 長音穩定度 */
    longToneStability: number;
}

export interface WeeklyTrend {
    /** 音準進步幅度 */
    pitchImprovement: number;
    /** 音色進步幅度 */
    timbreImprovement: number;
    /** 練習一致性 (0-1) */
    consistencyScore: number;
}

export interface GrowthMetrics {
    /** 用戶 ID */
    userId: string;
    /** 日期 (YYYY-MM-DD) */
    date: string;
    /** 年度第幾週 */
    weekOfYear: number;

    /** 每日統計 */
    dailyAggregates: DailyAggregate;
    /** 週趨勢 */
    weeklyTrends: WeeklyTrend;
}

// ============================================
// 8. 評分權重配置 (Scoring Weights)
// ============================================

export interface ScoringWeights {
    pitch: number;      // 預設 0.40
    timbre: number;     // 預設 0.30
    dynamics: number;   // 預設 0.20
    articulation: number; // 預設 0.10
}

export const DEFAULT_SCORING_WEIGHTS: ScoringWeights = {
    pitch: 0.40,
    timbre: 0.30,
    dynamics: 0.20,
    articulation: 0.10
};

// ============================================
// 9. 報表數據 (Report Data)
// ============================================

export interface PitchHeatmapPoint {
    time: number;
    cents: number;
    note: string;
}

export interface VolumeEnvelopePoint {
    time: number;
    rms: number;
    expectedRms?: number;  // 如果有參考曲目
}

export interface TimbreRadarData {
    brightness: number;    // 0-100
    richness: number;      // 0-100
    clarity: number;       // 0-100
    resonance: number;     // 0-100
    breathiness: number;   // 0-100 (越低越好)
}

export interface SessionReport {
    session: PracticeSession;
    pitchHeatmap: PitchHeatmapPoint[];
    volumeEnvelope: VolumeEnvelopePoint[];
    timbreRadar: TimbreRadarData;
    warningRegions: TimeRange[];  // 氣虛/走音警示區間
    highlights: TimeRange[];      // 表現優秀區間
}
