import React, { useState, useEffect, useMemo } from 'react';
import {
    LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
    RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar,
    BarChart, Bar, Legend
} from 'recharts';
import { practiceSessionService } from '../services/PracticeSessionService';
import type { PracticeSession, TimbreRadarData } from '../types/PracticeTypes';

interface AdvancedAnalyticsDashboardProps {
    onClose: () => void;
}

export const AdvancedAnalyticsDashboard: React.FC<AdvancedAnalyticsDashboardProps> = ({ onClose }) => {
    const [sessions, setSessions] = useState<PracticeSession[]>([]);
    const [selectedSession, setSelectedSession] = useState<PracticeSession | null>(null);
    const [activeTab, setActiveTab] = useState<'overview' | 'session' | 'growth'>('overview');
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        setLoading(true);
        const data = practiceSessionService.loadSessionsFromLocal();
        setSessions(data.reverse()); // 最新的在前
        if (data.length > 0) {
            setSelectedSession(data[data.length - 1]); // 預設選最新的
        }
        setLoading(false);
    }, []);

    // 最近統計
    const recentStats = useMemo(() => {
        return practiceSessionService.getRecentStats(7);
    }, [sessions]);

    // 成長曲線數據
    const growthData = useMemo(() => {
        return practiceSessionService.getGrowthCurveData(4);
    }, [sessions]);

    // 音色雷達圖數據
    const timbreRadarData = useMemo((): TimbreRadarData | null => {
        if (!selectedSession) return null;
        const stats = selectedSession.summary.timbreStats;
        return {
            brightness: Math.round((1 - stats.breathinessRatio) * 100),
            richness: Math.round(stats.harmonicRichness * 100),
            clarity: Math.round(stats.timbreConsistency * 100),
            resonance: Math.round(Math.min(100, (stats.avgSpectralCentroid / 25))),
            breathiness: Math.round(stats.breathinessRatio * 100)
        };
    }, [selectedSession]);

    // 將雷達數據轉換為 Recharts 格式
    const radarChartData = useMemo(() => {
        if (!timbreRadarData) return [];
        return [
            { subject: '明亮度', A: timbreRadarData.brightness, fullMark: 100 },
            { subject: '豐滿度', A: timbreRadarData.richness, fullMark: 100 },
            { subject: '純淨度', A: timbreRadarData.clarity, fullMark: 100 },
            { subject: '共鳴度', A: timbreRadarData.resonance, fullMark: 100 },
            { subject: '氣音控制', A: 100 - timbreRadarData.breathiness, fullMark: 100 }
        ];
    }, [timbreRadarData]);

    // 共用樣式
    const cardClass = "bg-white/90 dark:bg-slate-800/90 backdrop-blur-xl border border-white/60 dark:border-slate-700 shadow-lg rounded-2xl p-6";
    const tabClass = (isActive: boolean) =>
        `px-4 py-2 rounded-full text-sm font-bold transition-all ${isActive
            ? 'bg-slate-800 text-white'
            : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700'
        }`;

    if (loading) {
        return (
            <div className="fixed inset-0 bg-slate-50/80 dark:bg-slate-900/80 backdrop-blur-xl z-50 flex items-center justify-center">
                <div className="text-lg text-slate-600 dark:text-slate-300 font-medium">載入中...</div>
            </div>
        );
    }

    return (
        <div className="fixed inset-0 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-xl z-50 overflow-auto">
            <div className="container mx-auto px-4 py-6 max-w-7xl">

                {/* Header */}
                <div className="flex items-center justify-between mb-6">
                    <div>
                        <h1 className="text-2xl font-black text-slate-800 dark:text-white">進階練習分析</h1>
                        <p className="text-sm text-slate-500 dark:text-slate-400">Advanced Analytics Dashboard</p>
                    </div>
                    <button
                        onClick={onClose}
                        className="w-10 h-10 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
                    >
                        ✕
                    </button>
                </div>

                {/* Tab Navigation */}
                <div className="flex gap-2 mb-6">
                    <button className={tabClass(activeTab === 'overview')} onClick={() => setActiveTab('overview')}>
                        總覽
                    </button>
                    <button className={tabClass(activeTab === 'session')} onClick={() => setActiveTab('session')}>
                        練習詳情
                    </button>
                    <button className={tabClass(activeTab === 'growth')} onClick={() => setActiveTab('growth')}>
                        成長曲線
                    </button>
                </div>

                {/* Overview Tab */}
                {activeTab === 'overview' && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        {/* Quick Stats Cards */}
                        <div className={cardClass}>
                            <div className="text-sm text-slate-400 dark:text-slate-500 font-bold uppercase mb-2">近 7 天練習</div>
                            <div className="text-3xl font-black text-slate-800 dark:text-white">{recentStats.totalMinutes} 分鐘</div>
                            <div className="text-sm text-slate-500 dark:text-slate-400 mt-1">{recentStats.sessionsCount} 次練習</div>
                        </div>

                        <div className={cardClass}>
                            <div className="text-sm text-slate-400 dark:text-slate-500 font-bold uppercase mb-2">平均分數</div>
                            <div className="text-3xl font-black text-emerald-600 dark:text-emerald-400">{recentStats.avgScore}</div>
                            <div className={`text-sm mt-1 font-bold ${recentStats.trend === 'improving' ? 'text-emerald-500' :
                                recentStats.trend === 'declining' ? 'text-rose-500' : 'text-slate-400'
                                }`}>
                                {recentStats.trend === 'improving' ? '📈 進步中' :
                                    recentStats.trend === 'declining' ? '📉 需加強' : '→ 穩定'}
                            </div>
                        </div>

                        <div className={cardClass}>
                            <div className="text-sm text-slate-400 dark:text-slate-500 font-bold uppercase mb-2">練習紀錄數</div>
                            <div className="text-3xl font-black text-blue-600 dark:text-blue-400">{sessions.length}</div>
                            <div className="text-sm text-slate-500 dark:text-slate-400 mt-1">總歷史紀錄</div>
                        </div>

                        {/* Recent Sessions List */}
                        <div className={`${cardClass} md:col-span-3`}>
                            <div className="text-sm text-slate-400 dark:text-slate-500 font-bold uppercase mb-4">最近練習</div>
                            {sessions.length === 0 ? (
                                <p className="text-slate-500 dark:text-slate-400 py-8 text-center">尚無練習紀錄</p>
                            ) : (
                                <div className="space-y-3">
                                    {sessions.slice(0, 5).map((session) => (
                                        <div
                                            key={session.id}
                                            onClick={() => {
                                                setSelectedSession(session);
                                                setActiveTab('session');
                                            }}
                                            className="flex items-center justify-between p-4 rounded-xl bg-slate-50 dark:bg-slate-700/50 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer transition-colors"
                                        >
                                            <div>
                                                <div className="font-bold text-slate-700 dark:text-slate-200">
                                                    {session.pieceName || '自由練習'}
                                                </div>
                                                <div className="text-xs text-slate-400 dark:text-slate-500">
                                                    {new Date(session.createdAt).toLocaleDateString('zh-TW')} · {Math.round(session.duration / 60)} 分鐘
                                                </div>
                                            </div>
                                            <div className={`text-2xl font-black ${session.summary.totalScore >= 80 ? 'text-emerald-500' :
                                                session.summary.totalScore >= 60 ? 'text-amber-500' : 'text-rose-500'
                                                }`}>
                                                {session.summary.totalScore}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* Session Detail Tab */}
                {activeTab === 'session' && selectedSession && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        {/* Score Overview */}
                        <div className={cardClass}>
                            <div className="text-sm text-slate-400 dark:text-slate-500 font-bold uppercase mb-4">成績總覽</div>
                            <div className="flex items-center gap-6 mb-6">
                                <div className={`w-24 h-24 rounded-full flex items-center justify-center text-3xl font-black ${selectedSession.summary.totalScore >= 80 ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/50 dark:text-emerald-400' :
                                    selectedSession.summary.totalScore >= 60 ? 'bg-amber-100 text-amber-600 dark:bg-amber-900/50 dark:text-amber-400' :
                                        'bg-rose-100 text-rose-600 dark:bg-rose-900/50 dark:text-rose-400'
                                    }`}>
                                    {selectedSession.summary.totalScore}
                                </div>
                                <div>
                                    <div className="font-bold text-lg text-slate-800 dark:text-white">
                                        {selectedSession.pieceName || '自由練習'}
                                    </div>
                                    <div className="text-sm text-slate-500 dark:text-slate-400">
                                        {new Date(selectedSession.createdAt).toLocaleString('zh-TW')}
                                    </div>
                                    <div className="text-sm text-slate-400 dark:text-slate-500">
                                        練習時長：{Math.round(selectedSession.duration / 60)} 分鐘
                                    </div>
                                </div>
                            </div>

                            {/* Dimension Scores */}
                            <div className="space-y-4">
                                {[
                                    { label: '音準 (40%)', score: selectedSession.summary.pitchScore, color: 'bg-emerald-500' },
                                    { label: '音色 (30%)', score: selectedSession.summary.timbreScore, color: 'bg-blue-500' },
                                    { label: '力度 (20%)', score: selectedSession.summary.dynamicsScore, color: 'bg-purple-500' },
                                    { label: '運舌 (10%)', score: selectedSession.summary.articulationScore, color: 'bg-amber-500' }
                                ].map(item => (
                                    <div key={item.label}>
                                        <div className="flex justify-between text-sm mb-1">
                                            <span className="text-slate-600 dark:text-slate-400">{item.label}</span>
                                            <span className="font-bold text-slate-800 dark:text-white">{item.score}</span>
                                        </div>
                                        <div className="h-2 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                                            <div className={`h-full ${item.color} rounded-full transition-all`} style={{ width: `${item.score}%` }} />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Timbre Radar Chart */}
                        <div className={cardClass}>
                            <div className="text-sm text-slate-400 dark:text-slate-500 font-bold uppercase mb-4">音色雷達圖</div>
                            <div className="h-[300px]">
                                <ResponsiveContainer width="100%" height="100%">
                                    <RadarChart data={radarChartData}>
                                        <PolarGrid stroke="#e2e8f0" />
                                        <PolarAngleAxis dataKey="subject" tick={{ fill: '#64748b', fontSize: 12 }} />
                                        <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fill: '#94a3b8', fontSize: 10 }} />
                                        <Radar name="音色分析" dataKey="A" stroke="#6366f1" fill="#6366f1" fillOpacity={0.4} />
                                    </RadarChart>
                                </ResponsiveContainer>
                            </div>
                        </div>

                        {/* Detailed Stats */}
                        <div className={`${cardClass} lg:col-span-2`}>
                            <div className="text-sm text-slate-400 dark:text-slate-500 font-bold uppercase mb-4">詳細統計</div>
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                {[
                                    { label: '平均偏差', value: `${selectedSession.summary.pitchStats.avgCentsDeviation.toFixed(1)} ct` },
                                    { label: '穩定度', value: `${selectedSession.summary.pitchStats.stabilityScore.toFixed(0)}%` },
                                    { label: '諧波豐富度', value: `${(selectedSession.summary.timbreStats.harmonicRichness * 100).toFixed(0)}%` },
                                    { label: '動態範圍', value: `${selectedSession.summary.dynamicsStats.dynamicRange.toFixed(1)} dB` }
                                ].map(item => (
                                    <div key={item.label} className="bg-slate-50 dark:bg-slate-700/50 rounded-xl p-4">
                                        <div className="text-xs text-slate-400 dark:text-slate-500 uppercase mb-1">{item.label}</div>
                                        <div className="text-xl font-bold text-slate-800 dark:text-white">{item.value}</div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {/* Growth Curve Tab */}
                {activeTab === 'growth' && (
                    <div className="grid grid-cols-1 gap-6">
                        <div className={cardClass}>
                            <div className="text-sm text-slate-400 dark:text-slate-500 font-bold uppercase mb-4">週度分數趨勢</div>
                            <div className="h-[300px]">
                                <ResponsiveContainer width="100%" height="100%">
                                    <LineChart data={growthData}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                                        <XAxis dataKey="week" tick={{ fill: '#64748b', fontSize: 12 }} tickFormatter={(w: number) => `第${w}週`} />
                                        <YAxis domain={[0, 100]} tick={{ fill: '#94a3b8', fontSize: 12 }} />
                                        <Tooltip contentStyle={{ backgroundColor: 'rgba(255,255,255,0.9)', border: '1px solid #e2e8f0', borderRadius: '8px' }} />
                                        <Legend />
                                        <Line type="monotone" dataKey="pitchScore" name="音準" stroke="#10b981" strokeWidth={2} dot={{ fill: '#10b981' }} />
                                        <Line type="monotone" dataKey="timbreScore" name="音色" stroke="#6366f1" strokeWidth={2} dot={{ fill: '#6366f1' }} />
                                    </LineChart>
                                </ResponsiveContainer>
                            </div>
                        </div>

                        <div className={cardClass}>
                            <div className="text-sm text-slate-400 dark:text-slate-500 font-bold uppercase mb-4">練習時間分佈</div>
                            <div className="h-[200px]">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={growthData}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                                        <XAxis dataKey="week" tick={{ fill: '#64748b', fontSize: 12 }} tickFormatter={(w: number) => `第${w}週`} />
                                        <YAxis tick={{ fill: '#94a3b8', fontSize: 12 }} />
                                        <Tooltip contentStyle={{ backgroundColor: 'rgba(255,255,255,0.9)', border: '1px solid #e2e8f0', borderRadius: '8px' }} />
                                        <Bar dataKey="practiceMinutes" name="練習時間(分鐘)" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </div>
                    </div>
                )}

            </div>
        </div>
    );
};

export default AdvancedAnalyticsDashboard;
