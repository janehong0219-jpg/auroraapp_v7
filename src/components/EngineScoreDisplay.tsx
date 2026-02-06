import { type EngineScore } from '../scoring/ScoringEngine';

interface EngineScoreDisplayProps {
    engineName: string;
    engineCode: string;
    score: EngineScore | null;
}

export function EngineScoreDisplay({ engineName, engineCode, score }: EngineScoreDisplayProps) {
    if (!score) {
        return (
            <div className="bg-slate-50/50 dark:bg-slate-900/50 rounded-2xl p-4 border border-slate-200 dark:border-slate-800">
                <div className="text-center text-slate-400 dark:text-slate-500 text-sm">
                    開始演奏以查看評分...
                </div>
            </div>
        );
    }

    const getScoreColor = (value: number) => {
        if (value >= 85) return 'text-emerald-500';
        if (value >= 70) return 'text-blue-500';
        if (value >= 60) return 'text-amber-500';
        return 'text-red-500';
    };

    const getScoreGradient = (value: number) => {
        if (value >= 85) return 'from-emerald-500 to-cyan-400';
        if (value >= 70) return 'from-blue-500 to-indigo-400';
        if (value >= 60) return 'from-amber-500 to-orange-400';
        return 'from-red-500 to-pink-400';
    };

    return (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm">
            {/* 標題區 */}
            <div className="flex items-center justify-between mb-6">
                <div>
                    <h4 className="text-lg font-bold text-slate-800 dark:text-slate-200">{engineName}</h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">{engineCode}</p>
                </div>

                {/* 總分顯示 */}
                <div className="text-center">
                    <div className={`text-4xl font-black ${getScoreColor(score.overall)}`}>
                        {score.overall}
                    </div>
                    <div className="text-xs text-slate-400 dark:text-slate-500 uppercase tracking-wider font-bold">Score</div>
                </div>
            </div>

            {/* 詳細指標 */}
            <div className="space-y-3 mb-6">
                {Object.entries(score.metrics).map(([key, metric]) => (
                    <div key={key}>
                        <div className="flex justify-between items-center mb-1.5">
                            <span className="text-xs font-bold text-slate-600 dark:text-slate-400">{metric.name}</span>
                            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">{metric.value}/100</span>
                        </div>
                        <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                            <div
                                className={`h-full bg-gradient-to-r ${getScoreGradient(metric.value)} rounded-full transition-all duration-500`}
                                style={{ width: `${metric.value}%` }}
                            ></div>
                        </div>
                        <div className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">
                            {metric.description}
                        </div>
                    </div>
                ))}
            </div>

            {/* 警告訊息 */}
            {score.warnings.length > 0 && (
                <div className="mb-4 space-y-2">
                    {score.warnings.map((warning, idx) => (
                        <div key={idx} className="flex items-start gap-2 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl p-3">
                            <span className="text-amber-500 flex-shrink-0 mt-0.5">⚠️</span>
                            <p className="text-xs text-amber-700 dark:text-amber-300 font-medium leading-relaxed">{warning}</p>
                        </div>
                    ))}
                </div>
            )}

            {/* 回饋建議 */}
            {score.feedback.length > 0 && (
                <div className="space-y-2">
                    {score.feedback.map((fb, idx) => (
                        <div key={idx} className="flex items-start gap-2 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-xl p-3">
                            <span className="text-blue-500 flex-shrink-0 mt-0.5">💡</span>
                            <p className="text-xs text-blue-700 dark:text-blue-300 font-medium leading-relaxed">{fb}</p>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
