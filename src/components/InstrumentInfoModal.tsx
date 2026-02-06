import { INSTRUMENT_CHARACTERISTICS } from '../data/instrumentCharacteristics';
import { type InstrumentType } from '../utils/InstrumentConfig';

interface InstrumentInfoModalProps {
    instrument: InstrumentType;
    isOpen: boolean;
    onClose: () => void;
}

export function InstrumentInfoModal({ instrument, isOpen, onClose }: InstrumentInfoModalProps) {
    if (!isOpen) return null;

    // Fallback if instrument characteristic is missing (though our types should prevent this)
    const info = INSTRUMENT_CHARACTERISTICS[instrument] || INSTRUMENT_CHARACTERISTICS['flute'];

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={onClose}>
            <div
                className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full max-h-[80vh] overflow-y-auto shadow-2xl"
                onClick={(e) => e.stopPropagation()}
            >
                {/* 標題 */}
                <div className="sticky top-0 bg-gradient-to-r from-indigo-500 to-purple-500 text-white p-6 rounded-t-3xl">
                    <div className="flex items-center justify-between">
                        <div>
                            <h2 className="text-2xl font-black">{info.name} {info.englishName}</h2>
                            <p className="text-sm opacity-90 font-mono mt-1">{info.engineCode}</p>
                        </div>
                        <button
                            onClick={onClose}
                            className="text-white/80 hover:text-white transition-colors"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-6 h-6">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                            </svg>
                        </button>
                    </div>
                </div>

                {/* 內容 */}
                <div className="p-6 space-y-6">
                    {/* 發聲原理 */}
                    <InfoSection
                        icon="🎵"
                        title="發聲原理"
                        main={info.principle}
                        detail={info.principleDetail}
                    />

                    {/* 音色特徵 */}
                    <InfoSection
                        icon="🎨"
                        title="音色特徵"
                        main={info.timbre}
                        detail={info.timbreDetail}
                    />

                    {/* 音準特性 */}
                    <InfoSection
                        icon="🎯"
                        title="音準特性"
                        main={info.intonation}
                        detail={info.intonationDetail}
                    />

                    {/* 動態範圍 */}
                    <InfoSection
                        icon="📊"
                        title="動態範圍"
                        main={info.dynamics}
                        detail={info.dynamicsDetail}
                    />

                    {/* 分析重點 */}
                    <div className="bg-gradient-to-r from-purple-50 to-pink-50 dark:from-purple-900/20 dark:to-pink-900/20 rounded-2xl p-4 border border-purple-200 dark:border-purple-800">
                        <div className="flex items-start gap-3">
                            <span className="text-2xl">🔍</span>
                            <div className="flex-1">
                                <h3 className="text-sm font-bold text-purple-900 dark:text-purple-200 mb-1">AI 分析重點</h3>
                                <p className="text-sm font-bold text-purple-700 dark:text-purple-300">{info.analysisKey}</p>
                                <p className="text-xs text-purple-600 dark:text-purple-400 mt-1">{info.analysisKeyDetail}</p>
                            </div>
                        </div>
                    </div>

                    {/* 嘴型監控 */}
                    <InfoSection
                        icon="👄"
                        title="嘴型 (Embouchure)"
                        main={info.embouchure}
                        detail={info.embouchureDetail}
                    />

                    {/* 姿勢監控 */}
                    <InfoSection
                        icon="🧍"
                        title="姿勢監控"
                        main={info.postureMonitor}
                        detail={info.postureDetail}
                    />

                    {/* 常見錯誤 */}
                    <div className="bg-red-50 dark:bg-red-900/20 rounded-2xl p-4 border border-red-200 dark:border-red-800">
                        <div className="flex items-start gap-3">
                            <span className="text-2xl">⚠️</span>
                            <div className="flex-1">
                                <h3 className="text-sm font-bold text-red-900 dark:text-red-200 mb-2">常見錯誤</h3>
                                <ul className="space-y-1">
                                    {info.commonErrors.map((error, idx) => (
                                        <li key={idx} className="text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                                            <span className="text-red-400 mt-0.5">•</span>
                                            <span>{error}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        </div>
                    </div>
                </div>

                {/* 底部按鈕 */}
                <div className="sticky bottom-0 bg-slate-50 dark:bg-slate-800 p-4 rounded-b-3xl border-t border-slate-200 dark:border-slate-700">
                    <button
                        onClick={onClose}
                        className="w-full bg-gradient-to-r from-indigo-500 to-purple-500 text-white font-bold py-3 rounded-xl hover:from-indigo-600 hover:to-purple-600 transition-all"
                    >
                        開始練習
                    </button>
                </div>
            </div>
        </div>
    );
}

interface InfoSectionProps {
    icon: string;
    title: string;
    main: string;
    detail: string;
}

function InfoSection({ icon, title, main, detail }: InfoSectionProps) {
    return (
        <div className="bg-slate-50 dark:bg-slate-800 rounded-2xl p-4">
            <div className="flex items-start gap-3">
                <span className="text-2xl">{icon}</span>
                <div className="flex-1">
                    <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">{title}</h3>
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100">{main}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">{detail}</p>
                </div>
            </div>
        </div>
    );
}
