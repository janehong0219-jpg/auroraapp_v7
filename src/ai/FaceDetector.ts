import * as faceLandmarksDetection from '@tensorflow-models/face-landmarks-detection';
import '@tensorflow/tfjs-core';
import '@tensorflow/tfjs-backend-webgl';

export class FaceDetector {
    private static instance: FaceDetector | null = null;
    private detector: faceLandmarksDetection.FaceLandmarksDetector | null = null;
    private isLoading: boolean = false;

    private constructor() { } // Private constructor

    public static getInstance(): FaceDetector {
        if (!FaceDetector.instance) {
            FaceDetector.instance = new FaceDetector();
        }
        return FaceDetector.instance;
    }

    async init() {
        if (this.detector) {
            console.log('Face Mesh model already loaded.');
            return;
        }

        if (this.isLoading) {
            console.log('Face Mesh model is loading...');
            // Wait until loaded
            while (this.isLoading) {
                await new Promise(resolve => setTimeout(resolve, 100));
            }
            return;
        }

        this.isLoading = true;
        console.log('Loading Face Mesh model...');
        try {
            const model = faceLandmarksDetection.SupportedModels.MediaPipeFaceMesh;
            const detectorConfig: faceLandmarksDetection.MediaPipeFaceMeshMediaPipeModelConfig = {
                runtime: 'mediapipe', // Use MediaPipe runtime for better performance
                solutionPath: 'https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh',
                refineLandmarks: true, // For iris tracking and better lip contours
                maxFaces: 1
            };

            this.detector = await faceLandmarksDetection.createDetector(model, detectorConfig);
            console.log('Face Mesh model loaded.');
        } catch (error) {
            console.error('Failed to load Face Mesh model:', error);
            throw error;
        } finally {
            this.isLoading = false;
        }
    }

    async estimateFaces(video: HTMLVideoElement) {
        if (!this.detector) return null;
        return await this.detector.estimateFaces(video, {
            flipHorizontal: false // We usually flip the video element via CSS
        });
    }
}
