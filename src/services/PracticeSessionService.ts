/**
 * Aurora Practice Session Service
 * 練習記錄服務
 * 
 * 負責將練習數據儲存到本地 (LocalStorage/IndexedDB) 或 Firestore，
 * 並提供查詢、聚合與成長追蹤功能。
 */

import type {
    PracticeSession,
    PerformanceChunk,
    GrowthMetrics,
    PerformanceSample
} from '../types/PracticeTypes';
import { ScoringEngine } from './ScoringEngine';

// ============================================
// 本地儲存鍵名
// ============================================
const STORAGE_KEYS = {
    SESSIONS: 'aurora_practice_sessions',
    CHUNKS: 'aurora_performance_chunks',
    GROWTH: 'aurora_growth_metrics'
};

// ============================================
// 工具函數
// ============================================

function generateId(): string {
    return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

function getDateString(date: Date = new Date()): string {
    return date.toISOString().split('T')[0];
}

function getWeekOfYear(date: Date): number {
    const start = new Date(date.getFullYear(), 0, 1);
    const diff = date.getTime() - start.getTime();
    const oneWeek = 1000 * 60 * 60 * 24 * 7;
    return Math.ceil(diff / oneWeek);
}

// ============================================
// Practice Session Service
// ============================================

export class PracticeSessionService {
    private scoringEngine: ScoringEngine;
    private currentSessionId: string | null = null;
    private chunkBuffer: PerformanceChunk[] = [];
    private sampleBuffer: PerformanceSample[] = [];
    private sessionStartTime: number = 0;
    private chunkIndex: number = 0;

    // 配置
    private readonly CHUNK_DURATION_MS = 5000; // 每 5 秒一個 Chunk
    private readonly SAMPLE_INTERVAL_MS = 100;  // 每 100ms 採樣

    constructor() {
        this.scoringEngine = new ScoringEngine();
    }

    // ============================================
    // Session 生命週期
    // ============================================

    /**
     * 開始新的練習 Session
     */
    startSession(_instrument: string, _pieceId?: string, _pieceName?: string): string {
        this.currentSessionId = generateId();
        this.sessionStartTime = Date.now();
        this.chunkBuffer = [];
        this.sampleBuffer = [];
        this.chunkIndex = 0;

        console.log(`[PracticeSession] Started: ${this.currentSessionId}`);
        return this.currentSessionId;
    }

    /**
     * 添加即時採樣數據
     */
    addSample(sample: Omit<PerformanceSample, 't'>): void {
        if (!this.currentSessionId) {
            console.warn('[PracticeSession] No active session');
            return;
        }

        const fullSample: PerformanceSample = {
            ...sample,
            t: Date.now() - this.sessionStartTime
        };

        this.sampleBuffer.push(fullSample);

        // 檢查是否需要切換到新的 Chunk
        if (this.sampleBuffer.length * this.SAMPLE_INTERVAL_MS >= this.CHUNK_DURATION_MS) {
            this.flushChunk();
        }
    }

    /**
     * 將當前緩衝區的數據打包成 Chunk
     */
    private flushChunk(): void {
        if (this.sampleBuffer.length === 0 || !this.currentSessionId) return;

        const chunk: PerformanceChunk = {
            sessionId: this.currentSessionId,
            chunkIndex: this.chunkIndex,
            startTime: this.sampleBuffer[0].t,
            endTime: this.sampleBuffer[this.sampleBuffer.length - 1].t,
            samples: [...this.sampleBuffer],
            events: [] // 事件需要從外部添加
        };

        this.chunkBuffer.push(chunk);
        this.sampleBuffer = [];
        this.chunkIndex++;

        console.log(`[PracticeSession] Chunk ${chunk.chunkIndex} created with ${chunk.samples.length} samples`);
    }

    /**
     * 結束練習 Session 並計算總結
     */
    endSession(
        instrument: string = 'flute',
        pieceId?: string,
        pieceName?: string
    ): PracticeSession | null {
        if (!this.currentSessionId) {
            console.warn('[PracticeSession] No active session to end');
            return null;
        }

        // 清空剩餘的緩衝區
        this.flushChunk();

        // 計算總結
        const summary = this.scoringEngine.calculateSessionSummary(this.chunkBuffer);
        const duration = Math.round((Date.now() - this.sessionStartTime) / 1000);

        const session: PracticeSession = {
            id: this.currentSessionId,
            userId: 'local_user', // 本地模式
            createdAt: new Date().toISOString(),
            duration,
            instrument: instrument as any,
            pieceId,
            pieceName,
            practiceMode: 'free',
            summary,
            metadata: {
                sampleRate: 44100,
                chunkIntervalMs: this.SAMPLE_INTERVAL_MS,
                totalChunks: this.chunkBuffer.length,
                appVersion: '1.0.0'
            }
        };

        // 儲存到 LocalStorage
        this.saveSessionToLocal(session);
        this.saveChunksToLocal(this.chunkBuffer);

        // 更新成長指標
        this.updateGrowthMetrics(session);

        // 重置狀態
        const savedSession = session;
        this.currentSessionId = null;
        this.chunkBuffer = [];
        this.sampleBuffer = [];

        console.log(`[PracticeSession] Ended: ${savedSession.id}, Score: ${summary.totalScore}`);
        return savedSession;
    }

    // ============================================
    // 本地儲存操作
    // ============================================

    private saveSessionToLocal(session: PracticeSession): void {
        try {
            const existing = this.loadSessionsFromLocal();
            existing.push(session);

            // 只保留最近 100 筆
            if (existing.length > 100) {
                existing.splice(0, existing.length - 100);
            }

            localStorage.setItem(STORAGE_KEYS.SESSIONS, JSON.stringify(existing));
        } catch (error) {
            console.error('[PracticeSession] Failed to save session:', error);
        }
    }

    private saveChunksToLocal(chunks: PerformanceChunk[]): void {
        try {
            // 為了節省空間，只儲存最近 10 個 Session 的 Chunks
            const existing = JSON.parse(localStorage.getItem(STORAGE_KEYS.CHUNKS) || '{}');

            if (chunks.length > 0) {
                existing[chunks[0].sessionId] = chunks;
            }

            // 限制總數
            const sessionIds = Object.keys(existing);
            if (sessionIds.length > 10) {
                delete existing[sessionIds[0]];
            }

            localStorage.setItem(STORAGE_KEYS.CHUNKS, JSON.stringify(existing));
        } catch (error) {
            console.error('[PracticeSession] Failed to save chunks:', error);
        }
    }

    loadSessionsFromLocal(): PracticeSession[] {
        try {
            const data = localStorage.getItem(STORAGE_KEYS.SESSIONS);
            return data ? JSON.parse(data) : [];
        } catch {
            return [];
        }
    }

    loadChunksForSession(sessionId: string): PerformanceChunk[] {
        try {
            const data = localStorage.getItem(STORAGE_KEYS.CHUNKS);
            const all = data ? JSON.parse(data) : {};
            return all[sessionId] || [];
        } catch {
            return [];
        }
    }

    // ============================================
    // 成長追蹤
    // ============================================

    private updateGrowthMetrics(session: PracticeSession): void {
        try {
            const today = getDateString();
            const existing = this.loadGrowthMetrics();

            let todayMetrics = existing.find(m => m.date === today);

            if (!todayMetrics) {
                todayMetrics = {
                    userId: 'local_user',
                    date: today,
                    weekOfYear: getWeekOfYear(new Date()),
                    dailyAggregates: {
                        totalPracticeMinutes: 0,
                        sessionsCount: 0,
                        avgPitchScore: 0,
                        avgTimbreScore: 0,
                        longToneStability: 0
                    },
                    weeklyTrends: {
                        pitchImprovement: 0,
                        timbreImprovement: 0,
                        consistencyScore: 0
                    }
                };
                existing.push(todayMetrics);
            }

            // 更新每日統計
            const agg = todayMetrics.dailyAggregates;
            const prevCount = agg.sessionsCount;

            agg.totalPracticeMinutes += Math.round(session.duration / 60);
            agg.sessionsCount += 1;

            // 加權平均更新分數
            agg.avgPitchScore = (agg.avgPitchScore * prevCount + session.summary.pitchScore) / agg.sessionsCount;
            agg.avgTimbreScore = (agg.avgTimbreScore * prevCount + session.summary.timbreScore) / agg.sessionsCount;
            agg.longToneStability = (agg.longToneStability * prevCount + session.summary.pitchStats.stabilityScore) / agg.sessionsCount;

            // 計算週趨勢（與上週比較）
            this.calculateWeeklyTrends(existing, todayMetrics);

            localStorage.setItem(STORAGE_KEYS.GROWTH, JSON.stringify(existing));
        } catch (error) {
            console.error('[PracticeSession] Failed to update growth metrics:', error);
        }
    }

    private calculateWeeklyTrends(allMetrics: GrowthMetrics[], currentMetrics: GrowthMetrics): void {
        const currentWeek = currentMetrics.weekOfYear;
        const lastWeekMetrics = allMetrics.filter(m => m.weekOfYear === currentWeek - 1);

        if (lastWeekMetrics.length === 0) return;

        const lastWeekAvgPitch = lastWeekMetrics.reduce((sum, m) => sum + m.dailyAggregates.avgPitchScore, 0) / lastWeekMetrics.length;
        const lastWeekAvgTimbre = lastWeekMetrics.reduce((sum, m) => sum + m.dailyAggregates.avgTimbreScore, 0) / lastWeekMetrics.length;

        currentMetrics.weeklyTrends.pitchImprovement = currentMetrics.dailyAggregates.avgPitchScore - lastWeekAvgPitch;
        currentMetrics.weeklyTrends.timbreImprovement = currentMetrics.dailyAggregates.avgTimbreScore - lastWeekAvgTimbre;

        // 計算一致性（本週練習天數 / 7）
        const thisWeekMetrics = allMetrics.filter(m => m.weekOfYear === currentWeek);
        currentMetrics.weeklyTrends.consistencyScore = thisWeekMetrics.length / 7;
    }

    loadGrowthMetrics(): GrowthMetrics[] {
        try {
            const data = localStorage.getItem(STORAGE_KEYS.GROWTH);
            return data ? JSON.parse(data) : [];
        } catch {
            return [];
        }
    }

    // ============================================
    // 查詢與聚合
    // ============================================

    /**
     * 獲取最近 N 天的練習統計
     */
    getRecentStats(days: number = 7): {
        totalMinutes: number;
        sessionsCount: number;
        avgScore: number;
        trend: 'improving' | 'stable' | 'declining';
    } {
        const sessions = this.loadSessionsFromLocal();
        const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;

        const recentSessions = sessions.filter(
            s => new Date(s.createdAt).getTime() > cutoff
        );

        if (recentSessions.length === 0) {
            return { totalMinutes: 0, sessionsCount: 0, avgScore: 0, trend: 'stable' };
        }

        const totalMinutes = recentSessions.reduce((sum, s) => sum + s.duration / 60, 0);
        const avgScore = recentSessions.reduce((sum, s) => sum + s.summary.totalScore, 0) / recentSessions.length;

        // 計算趨勢
        let trend: 'improving' | 'stable' | 'declining' = 'stable';
        if (recentSessions.length >= 3) {
            const firstHalf = recentSessions.slice(0, Math.floor(recentSessions.length / 2));
            const secondHalf = recentSessions.slice(Math.floor(recentSessions.length / 2));

            const firstAvg = firstHalf.reduce((sum, s) => sum + s.summary.totalScore, 0) / firstHalf.length;
            const secondAvg = secondHalf.reduce((sum, s) => sum + s.summary.totalScore, 0) / secondHalf.length;

            if (secondAvg - firstAvg > 3) trend = 'improving';
            else if (firstAvg - secondAvg > 3) trend = 'declining';
        }

        return {
            totalMinutes: Math.round(totalMinutes),
            sessionsCount: recentSessions.length,
            avgScore: Math.round(avgScore * 10) / 10,
            trend
        };
    }

    /**
     * 獲取成長曲線數據（週度）
     */
    getGrowthCurveData(weeks: number = 4): Array<{
        week: number;
        pitchScore: number;
        timbreScore: number;
        practiceMinutes: number;
    }> {
        const metrics = this.loadGrowthMetrics();
        const currentWeek = getWeekOfYear(new Date());

        const result: Array<{
            week: number;
            pitchScore: number;
            timbreScore: number;
            practiceMinutes: number;
        }> = [];

        for (let i = weeks - 1; i >= 0; i--) {
            const targetWeek = currentWeek - i;
            const weekMetrics = metrics.filter(m => m.weekOfYear === targetWeek);

            if (weekMetrics.length > 0) {
                const avgPitch = weekMetrics.reduce((sum, m) => sum + m.dailyAggregates.avgPitchScore, 0) / weekMetrics.length;
                const avgTimbre = weekMetrics.reduce((sum, m) => sum + m.dailyAggregates.avgTimbreScore, 0) / weekMetrics.length;
                const totalMinutes = weekMetrics.reduce((sum, m) => sum + m.dailyAggregates.totalPracticeMinutes, 0);

                result.push({
                    week: targetWeek,
                    pitchScore: Math.round(avgPitch),
                    timbreScore: Math.round(avgTimbre),
                    practiceMinutes: totalMinutes
                });
            } else {
                result.push({
                    week: targetWeek,
                    pitchScore: 0,
                    timbreScore: 0,
                    practiceMinutes: 0
                });
            }
        }

        return result;
    }
}

// 導出單例
export const practiceSessionService = new PracticeSessionService();

// 也導出類別以供測試
export { loadSessionsFromLocal };

function loadSessionsFromLocal(): PracticeSession[] {
    try {
        const data = localStorage.getItem(STORAGE_KEYS.SESSIONS);
        return data ? JSON.parse(data) : [];
    } catch {
        return [];
    }
}
