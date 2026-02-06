import { ScoringEngine } from './ScoringEngine';
import { FluteEngine } from './FluteEngine';
import { RecorderEngine } from './RecorderEngine';
import { ClarinetEngine } from './ClarinetEngine';
import { VocalEngine } from './VocalEngine';

/**
 * ScoringFactory - 根據樂器類型返回對應的評分引擎
 */
export class ScoringFactory {
    private static engineCache: Map<string, ScoringEngine> = new Map();

    /**
     * 獲取指定樂器的評分引擎
     * @param instrumentId 樂器ID (例如: 'flute', 'recorder', 'clarinet', 'vocal')
     * @returns ScoringEngine 實例
     */
    static getEngine(instrumentId: string): ScoringEngine {
        // 檢查緩存
        if (this.engineCache.has(instrumentId)) {
            return this.engineCache.get(instrumentId)!;
        }

        // 根據樂器ID創建對應引擎
        let engine: ScoringEngine;

        switch (instrumentId.toLowerCase()) {
            case 'flute':
                engine = new FluteEngine();
                break;

            case 'recorder':
                engine = new RecorderEngine();
                break;

            case 'clarinet':
            case 'saxophone':
            case 'oboe':
            case 'bassoon':
                // 單簧管、薩克斯風、雙簧管、低音管都使用 ClarinetEngine
                // 因為它們都是簧片樂器，有相似的泛音特性
                engine = new ClarinetEngine();
                break;

            case 'vocal':
            case 'voice':
                engine = new VocalEngine();
                break;

            case 'trumpet':
                // 小號可以使用長笛引擎作為基礎（都注重氣流效率）
                engine = new FluteEngine();
                break;

            default:
                // 預設使用長笛引擎
                console.warn(`未知樂器類型: ${instrumentId}，使用預設引擎 (FluteEngine)`);
                engine = new FluteEngine();
                break;
        }

        // 緩存引擎實例
        this.engineCache.set(instrumentId, engine);

        return engine;
    }

    /**
     * 清除引擎緩存
     * 當需要重置引擎狀態時使用
     */
    static clearCache(): void {
        this.engineCache.clear();
    }

    /**
     * 重置特定引擎的狀態
     * @param instrumentId 樂器ID
     */
    static resetEngine(instrumentId: string): void {
        this.engineCache.delete(instrumentId);
    }

    /**
     * 獲取所有支援的樂器列表
     */
    static getSupportedInstruments(): string[] {
        return [
            'flute',
            'recorder',
            'clarinet',
            'saxophone',
            'oboe',
            'bassoon',
            'trumpet',
            'vocal'
        ];
    }

    /**
     * 檢查樂器是否被支援
     */
    static isSupported(instrumentId: string): boolean {
        return this.getSupportedInstruments().includes(instrumentId.toLowerCase());
    }
}
