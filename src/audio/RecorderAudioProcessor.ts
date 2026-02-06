export class RecorderAudioProcessor {
    private context: AudioContext;
    private source: MediaStreamAudioSourceNode | null = null;
    private highPassFilter: BiquadFilterNode;
    private lowPassFilter: BiquadFilterNode;
    private noiseGateNode: AudioWorkletNode | null = null;
    private destination: MediaStreamAudioDestinationNode;
    private bypass: boolean = false;
    // bypass is tracked via setBypass but not used in class logic directly except for state.
    // However, linter complains it's unused if I don't read it.
    // I will remove the property if it's not strictly needed for class logic, 
    // but useful for debugging. To fix lint, I'll just remove the unused constants THRESHOLD_DB etc.

    constructor() {
        // Initialize AudioContext
        // We use a new context or reuse one if passed, but typically a new processor might manage its own graph parts
        // For better integration, we'll assume we create a context or it can be passed in constructor if needed.
        // Here we create one for standalone usage, but ideally it should share context.
        // Given constraints, I'll instantiate one but provide a way to access destination stream.
        this.context = new AudioContext();

        // 1. Create Filters

        // High-Pass Filter: 450Hz
        // Why 450Hz? 
        // soprano recorder lowest note is C5 (~523Hz). 
        // Setting cutoff at 450Hz effectively removes low-frequency noise (AC, hum, traffic, male voice fundamentals)
        // without affecting the instrument's fundamental frequencies.
        this.highPassFilter = this.context.createBiquadFilter();
        this.highPassFilter.type = 'highpass';
        this.highPassFilter.frequency.value = 450;
        this.highPassFilter.Q.value = 0.7; // Butterworth q-factor for flat passband

        // Low-Pass Filter: 8000Hz
        // Why 8000Hz?
        // Recorder harmonics extend high, but energy above 8kHz is mostly breath noise (hiss) 
        // and doesn't contribute significantly to the perceived tone quality or pitch detection.
        // Cutting here cleans up the "air" noise.
        this.lowPassFilter = this.context.createBiquadFilter();
        this.lowPassFilter.type = 'lowpass';
        this.lowPassFilter.frequency.value = 8000;
        this.lowPassFilter.Q.value = 0.7;

        this.destination = this.context.createMediaStreamDestination();
    }

    /**
     * Initializes the AudioWorklet for the Noise Gate.
     * Must be called before connecting a stream.
     */
    async init(): Promise<void> {
        if (this.context.state === 'suspended') {
            await this.context.resume();
        }

        // Define AudioWorklet code inline to avoid external file dependencies using Blob
        const noiseGateWorkletCode = `
            class RecorderNoiseGate extends AudioWorkletProcessor {
                constructor() {
                    super();
                    this.threshold = Math.pow(10, -60 / 20); // Default -60dB (Lowered to ensure signal passes)
                    this.releaseTime = 0.1;
                    this.sampleRate = sampleRate; // Global sampleRate
                    this.currentGain = 0;
                    this.bypass = false;

                    this.port.onmessage = (event) => {
                        if (event.data.type === 'set-bypass') {
                            this.bypass = event.data.value;
                        }
                        if (event.data.type === 'set-threshold') {
                            this.threshold = Math.pow(10, event.data.value / 20);
                        }
                    };
                }

                process(inputs, outputs, parameters) {
                    const input = inputs[0];
                    const output = outputs[0];
                    if (!input || !output || input.length === 0) return true;

                    // Support stereo input, process each channel
                    for (let channel = 0; channel < input.length; channel++) {
                        const inputChannel = input[channel];
                        const outputChannel = output[channel];
                        
                        // If bypassed, simple copy
                        if (this.bypass) {
                            outputChannel.set(inputChannel);
                            continue;
                        }

                        // Calculate RMS for this block
                        let sum = 0;
                        for (let i = 0; i < inputChannel.length; i++) {
                            sum += inputChannel[i] * inputChannel[i];
                        }
                        const rms = Math.sqrt(sum / inputChannel.length);

                        // Determine target gain
                        let targetGain = 0;
                        if (rms > this.threshold) {
                            targetGain = 1;
                        }

                        // Apply gain with smoothing
                        if (targetGain > this.currentGain) {
                            this.currentGain = targetGain; // Attack (Instant)
                        } else {
                            // Release (Exponential Decay)
                            const releaseCoeff = Math.exp(-128 / (this.releaseTime * this.sampleRate)); 
                            this.currentGain = targetGain + (this.currentGain - targetGain) * releaseCoeff;
                        }

                        // Apply gain
                        if (this.currentGain < 0.0001) {
                             outputChannel.fill(0);
                        } else {
                            for (let i = 0; i < inputChannel.length; i++) {
                                outputChannel[i] = inputChannel[i] * this.currentGain;
                            }
                        }
                    }

                    return true;
                }
            }
            registerProcessor('recorder-noise-gate', RecorderNoiseGate);
        `;

        const blob = new Blob([noiseGateWorkletCode], { type: 'application/javascript' });
        const url = URL.createObjectURL(blob);

        try {
            await this.context.audioWorklet.addModule(url);
            this.noiseGateNode = new AudioWorkletNode(this.context, 'recorder-noise-gate');
        } catch (e) {
            console.error("Failed to load NoiseGate worklet", e);
            // Cleanup context to prevent leaks
            await this.close();
            throw e;
        }
    }

    /**
     * Connects a MediaStream (microphone) to the processing chain.
     * @param stream The microphone MediaStream
     * @returns The processed MediaStream
     */
    async connect(stream: MediaStream): Promise<MediaStream> {
        if (!this.noiseGateNode) {
            await this.init();
        }

        // Disconnect existing source if any
        if (this.source) {
            this.source.disconnect();
        }

        this.source = this.context.createMediaStreamSource(stream);

        // Build Graph:
        // Source -> HighPass -> LowPass -> NoiseGate -> Destination

        // 1. Source -> HighPass
        this.source.connect(this.highPassFilter);

        // 2. HighPass -> LowPass
        this.highPassFilter.connect(this.lowPassFilter);

        // 3. LowPass -> NoiseGate (Worklet)
        if (this.noiseGateNode) {
            this.lowPassFilter.connect(this.noiseGateNode);
            // 4. NoiseGate -> Destination
            this.noiseGateNode.connect(this.destination);
        } else {
            // Fallback if no worklet (shouldn't happen due to init guard)
            this.lowPassFilter.connect(this.destination);
        }

        return this.destination.stream;
    }

    /**
     * Disconnects and cleans up nodes.
     */
    disconnect(): void {
        this.source?.disconnect();
        this.highPassFilter.disconnect();
        this.lowPassFilter.disconnect();
        this.noiseGateNode?.disconnect();
        // We don't close context here usually as it might be shared or reused,
        // but since we created it, we could close it if we want to fully shut down.
        // For 'disconnect', we typically just stop processing.
        this.source = null;
    }

    resume(): void {
        if (this.context.state === 'suspended') {
            this.context.resume();
        }
    }

    /**
     * Closes the AudioContext to free up system resources.
     */
    async close(): Promise<void> {
        this.disconnect();
        if (this.context.state !== 'closed') {
            await this.context.close();
        }
    }

    /**
     * Toggles the bypass mode of the noise gate.
     * @param bypass If true, audio passes through without gating.
     */
    setBypass(bypass: boolean): void {
        this.bypass = bypass; // Update internal state
        if (this.noiseGateNode) {
            this.noiseGateNode.port.postMessage({
                type: 'set-bypass',
                value: bypass
            });
        }
    }
}
