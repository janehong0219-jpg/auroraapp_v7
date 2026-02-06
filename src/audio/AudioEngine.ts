import { RecorderAudioProcessor } from './RecorderAudioProcessor';

export interface AudioEngineOptions {
    highPassCutoff?: number;      // 高通濾波器截止頻率 (Hz)
    lowPassCutoff?: number;       // 低通濾波器截止頻率 (Hz) - 新增
    noiseGateThreshold?: number;  // 噪音門限
    instrumentMode?: 'flute' | 'vocal' | 'recorder' | 'general';  // 樂器模式
}

export class AudioEngine {
    public context: AudioContext | null = null;
    private workletNode: AudioWorkletNode | null = null;
    private stream: MediaStream | null = null;
    private recorderProcessor: RecorderAudioProcessor | null = null; // Recorder 專用處理器
    private onAudioDataCallback: ((data: Float32Array, pitch?: number, rms?: number) => void) | null = null;

    // 噪音抑制相關
    private highPassFilter: BiquadFilterNode | null = null;
    private lowPassFilter: BiquadFilterNode | null = null;  // 新增低通濾波器
    private noiseGateThreshold: number = 0.01;

    constructor() {
        this.context = null;
    }

    async init(
        onAudioData: (data: Float32Array, pitch?: number, rms?: number) => void,
        options: AudioEngineOptions = {}
    ) {
        this.onAudioDataCallback = onAudioData;

        // 根據樂器模式設定濾波器參數
        const instrumentMode = options.instrumentMode || 'flute';
        let highPassFreq = options.highPassCutoff || 150;
        let lowPassFreq = options.lowPassCutoff || 3000;
        let threshold = options.noiseGateThreshold !== undefined ? options.noiseGateThreshold : 0.02;

        // 長笛專用設定
        if (instrumentMode === 'flute') {
            if (options.highPassCutoff === undefined) highPassFreq = 200;
            if (options.lowPassCutoff === undefined) lowPassFreq = 2500;
            if (options.noiseGateThreshold === undefined) threshold = 0.025;
        }

        this.noiseGateThreshold = threshold;

        try {
            // 初始化 Context (如果還沒初始化，或需要特定的 Context)
            // 為了配合 RecorderAudioProcessor，我們可能需要先取得使用者權限
            this.stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: false
                }
            });

            // 針對直笛模式 (recorder) 使用專用處理器
            let processingSource: MediaStream | null = null;

            if (instrumentMode === 'recorder') {
                console.log('🔄 啟動直笛專用濾波器 (Recorder Isolation Filter)...');
                this.recorderProcessor = new RecorderAudioProcessor();
                // 連接並取得處理後的 Stream
                processingSource = await this.recorderProcessor.connect(this.stream);
                // 使用處理器內部的 Context (如果它有暴露) 或者我們這裡創建新的 AudioContext
                // 由於 RecorderAudioProcessor 內部建立了 AudioContext 但輸出是 Stream，
                // 我們可以用該 Stream 在我們的主要 Context 中繼續處理 (Pitch Detection 等)。
                // 注意：AudioContext 必須是用戶互動觸發 resume，這裡假設 init 是由點擊觸發。
            } else {
                processingSource = this.stream;
            }

            this.context = new AudioContext();
            await this.context.audioWorklet.addModule('/audio-processor.js');

            const source = this.context.createMediaStreamSource(processingSource);

            this.workletNode = new AudioWorkletNode(this.context, 'audio-processor');

            // 傳遞噪音門限和樂器模式到 worklet
            this.workletNode.port.postMessage({
                type: 'init-settings',
                threshold: this.noiseGateThreshold,
                instrumentMode: instrumentMode
            });

            this.workletNode.port.onmessage = (event) => {
                if (event.data.type === 'audio-data' && this.onAudioDataCallback) {
                    this.onAudioDataCallback(event.data.buffer, event.data.pitch, event.data.rms);
                }
            };

            // 建立處理鏈
            if (instrumentMode === 'recorder') {
                // 如果是直笛模式，RecorderAudioProcessor 已經做了濾波和降噪
                // 我們只需直接連到分析用的 Worklet
                // Source (Clean Stream) -> Worklet (Analysis)
                source.connect(this.workletNode);
                console.log('✅ Audio Engine 已初始化 (直笛專用模式 - 已透過 RecorderAudioProcessor 淨化)');
            } else {
                // 標準模式：Source -> HighPass -> LowPass -> Worklet
                this.highPassFilter = this.context.createBiquadFilter();
                this.highPassFilter.type = 'highpass';
                this.highPassFilter.frequency.value = highPassFreq;
                this.highPassFilter.Q.value = 1.0;

                this.lowPassFilter = this.context.createBiquadFilter();
                this.lowPassFilter.type = 'lowpass';
                this.lowPassFilter.frequency.value = lowPassFreq;
                this.lowPassFilter.Q.value = 1.0;

                source.connect(this.highPassFilter);
                this.highPassFilter.connect(this.lowPassFilter);
                this.lowPassFilter.connect(this.workletNode);

                console.log('✅ Audio Engine 已初始化 (標準模式)');
                console.log(`   - 高通: ${highPassFreq} Hz, 低通: ${lowPassFreq} Hz`);
            }

            console.log(`   - 噪音門限: ${(this.noiseGateThreshold * 100).toFixed(1)}%`);

        } catch (error) {
            console.error('❌ Audio Engine 初始化失敗:', error);
            // 清理資源，避免 Context 殘留
            this.stop();
            throw error;
        }
    }

    /**
     * 動態調整高通濾波器截止頻率
     * @param frequency 截止頻率 (Hz)，建議範圍: 50-300
     */
    setHighPassCutoff(frequency: number) {
        if (this.highPassFilter && this.context) {
            this.highPassFilter.frequency.setValueAtTime(
                frequency,
                this.context.currentTime
            );
            console.log(`🔧 高通濾波器已調整至: ${frequency} Hz`);
        }
    }

    /**
     * 動態調整低通濾波器截止頻率
     * @param frequency 截止頻率 (Hz)，建議範圍: 2000-4000
     */
    setLowPassCutoff(frequency: number) {
        if (this.lowPassFilter && this.context) {
            this.lowPassFilter.frequency.setValueAtTime(
                frequency,
                this.context.currentTime
            );
            console.log(`🔧 低通濾波器已調整至: ${frequency} Hz`);
        }
    }

    /**
     * 動態調整噪音門限
     * @param threshold 門限值 (0.0-1.0)，建議範圍: 0.005-0.05
     */
    setNoiseGateThreshold(threshold: number) {
        this.noiseGateThreshold = threshold;
        if (this.workletNode) {
            this.workletNode.port.postMessage({
                type: 'set-threshold',
                threshold: threshold
            });
            console.log(`🔧 噪音門限已調整至: ${(threshold * 100).toFixed(1)}%`);
        }
    }

    /**
     * 控制直笛專用濾波器開關
     */
    setRecorderFilterEnabled(enabled: boolean) {
        if (this.recorderProcessor) {
            // enabled = true means active (NOT bypassed)
            // enabled = false means bypassed
            this.recorderProcessor.setBypass(!enabled);
            console.log(`🔧 直笛濾波器: ${enabled ? '開啟' : '關閉 (Bypass)'}`);
        }
    }

    suspend() {
        this.context?.suspend();
    }

    resume() {
        this.context?.resume();
    }

    stop() {
        this.context?.close();
        this.recorderProcessor?.close(); // 清理直笛專用處理器
        this.stream?.getTracks().forEach(track => track.stop());
    }
}
