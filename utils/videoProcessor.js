// utils/videoProcessor.js
const ffmpeg = require('fluent-ffmpeg');
const fs = require('fs').promises;
const path = require('path');
const crypto = require('crypto');
const config = require('../config');
const logger = require('./logger');
const { promisify } = require('util');
const { exec } = require('child_process');
const execAsync = promisify(exec);

class VideoProcessor {
    constructor() {
        this.tempDir = config.TEMP_DIR;
        this.supportedFormats = ['mp4', 'avi', 'mov', 'mkv', 'webm', 'flv', 'wmv'];
        this.outputFormats = ['mp4', 'avi', 'mov', 'webm'];
    }

    /**
     * Generate unique filename
     * @param {string} prefix 
     * @param {string} extension 
     * @returns {string}
     */
    generateFilename(prefix = 'processed', extension = 'mp4') {
        const timestamp = Date.now();
        const random = Math.random().toString(36).substring(2, 8);
        return `${prefix}_${timestamp}_${random}.${extension}`;
    }

    /**
     * Compress video with specified quality preset
     * @param {string} inputPath 
     * @param {Object} preset 
     * @param {Function} onProgress 
     * @returns {Promise<{outputPath: string, originalSize: number, compressedSize: number}>}
     */
    async compressVideo(inputPath, preset, onProgress) {
        const filename = this.generateFilename('compressed', 'mp4');
        const outputPath = path.join(this.tempDir, filename);

        return new Promise(async (resolve, reject) => {
            try {
                await fs.mkdir(this.tempDir, { recursive: true });
                const originalStats = await fs.stat(inputPath);

                const command = ffmpeg(inputPath)
                    .outputOptions([
                        `-crf ${preset.crf}`,
                        `-preset ${preset.preset}`,
                        '-c:v libx264',
                        '-c:a aac',
                        '-b:a 128k',
                        '-movflags +faststart'
                    ])
                    .output(outputPath);

                if (preset.resolution) {
                    command.size(preset.resolution);
                }

                command
                    .on('progress', (progress) => {
                        const percent = Math.round(progress.percent || 0);
                        if (onProgress) onProgress(percent);
                    })
                    .on('end', async () => {
                        try {
                            const compressedStats = await fs.stat(outputPath);
                            resolve({
                                outputPath,
                                originalSize: originalStats.size,
                                compressedSize: compressedStats.size,
                                compressionRatio: Math.round(((originalStats.size - compressedStats.size) / originalStats.size) * 100)
                            });
                        } catch (error) {
                            reject(error);
                        }
                    })
                    .on('error', reject)
                    .run();

            } catch (error) {
                reject(error);
            }
        });
    }

    /**
     * Trim video to specified duration or time range
     * @param {string} inputPath 
     * @param {Object} options - {start: number, duration: number} or {duration: number}
     * @param {Function} onProgress 
     * @returns {Promise<{outputPath: string}>}
     */
    async trimVideo(inputPath, options, onProgress) {
        const filename = this.generateFilename('trimmed', 'mp4');
        const outputPath = path.join(this.tempDir, filename);

        return new Promise(async (resolve, reject) => {
            try {
                await fs.mkdir(this.tempDir, { recursive: true });

                const command = ffmpeg(inputPath)
                    .outputOptions([
                        '-c copy', // Fast copy without re-encoding
                        '-avoid_negative_ts make_zero'
                    ])
                    .output(outputPath);

                // Set start time if specified
                if (options.start) {
                    command.seekInput(options.start);
                }

                // Set duration
                if (options.duration) {
                    command.duration(options.duration);
                }

                command
                    .on('progress', (progress) => {
                        const percent = Math.round(progress.percent || 0);
                        if (onProgress) onProgress(percent);
                    })
                    .on('end', () => resolve({ outputPath }))
                    .on('error', reject)
                    .run();

            } catch (error) {
                reject(error);
            }
        });
    }

    /**
     * Convert video to different format
     * @param {string} inputPath 
     * @param {string} outputFormat 
     * @param {Object} options 
     * @param {Function} onProgress 
     * @returns {Promise<{outputPath: string}>}
     */
    async convertFormat(inputPath, outputFormat, options = {}, onProgress) {
        if (!this.outputFormats.includes(outputFormat.toLowerCase())) {
            throw new Error(`Unsupported output format: ${outputFormat}`);
        }

        const filename = this.generateFilename('converted', outputFormat);
        const outputPath = path.join(this.tempDir, filename);

        return new Promise(async (resolve, reject) => {
            try {
                await fs.mkdir(this.tempDir, { recursive: true });

                const command = ffmpeg(inputPath)
                    .output(outputPath);

                // Set format-specific options
                switch (outputFormat.toLowerCase()) {
                    case 'mp4':
                        command.outputOptions([
                            '-c:v libx264',
                            '-c:a aac',
                            '-movflags +faststart'
                        ]);
                        break;
                    case 'webm':
                        command.outputOptions([
                            '-c:v libvpx-vp9',
                            '-c:a libopus',
                            '-crf 30'
                        ]);
                        break;
                    case 'avi':
                        command.outputOptions([
                            '-c:v libx264',
                            '-c:a mp3'
                        ]);
                        break;
                    case 'mov':
                        command.outputOptions([
                            '-c:v libx264',
                            '-c:a aac',
                            '-movflags +faststart'
                        ]);
                        break;
                    case 'mp3':
                        command.noVideo(); // sirf audio rakhega
                        command.outputOptions([
                            '-vn',
                            '-c:a libmp3lame',
                            '-q:a 2' // quality level (0 = best, 9 = worst)
                        ]);
                        break;
                }

                // Apply custom quality if specified
                if (options.quality) {
                    const preset = config.VIDEO.QUALITY_PRESETS[options.quality];
                    if (preset) {
                        command.outputOptions([
                            `-crf ${preset.crf}`,
                            `-preset ${preset.preset}`
                        ]);
                    }
                }

                command
                    .on('progress', (progress) => {
                        const percent = Math.round(progress.percent || 0);
                        if (onProgress) onProgress(percent);
                    })
                    .on('end', () => resolve({ outputPath }))
                    .on('error', reject)
                    .run();

            } catch (error) {
                reject(error);
            }
        });
    }

    /**
     * Merge multiple videos into one
     * @param {Array<string>} inputPaths 
     * @param {Function} onProgress 
     * @returns {Promise<{outputPath: string}>}
     */
    async mergeVideos(inputPaths, onProgress) {
        if (inputPaths.length < 2) {
            throw new Error('At least 2 videos are required for merging');
        }

        const filename = this.generateFilename('merged', 'mp4');
        const outputPath = path.join(this.tempDir, filename);
        const listFilePath = path.join(this.tempDir, `merge_list_${Date.now()}.txt`);

        try {
            await fs.mkdir(this.tempDir, { recursive: true });

            // Create file list for ffmpeg concat
            const fileList = inputPaths.map(path => `file '${path}'`).join('\n');
            await fs.writeFile(listFilePath, fileList);

            return new Promise((resolve, reject) => {
                ffmpeg()
                    .input(listFilePath)
                    .inputOptions(['-f concat', '-safe 0'])
                    .outputOptions([
                        '-c copy', // Fast merge without re-encoding
                        '-movflags +faststart'
                    ])
                    .output(outputPath)
                    .on('progress', (progress) => {
                        const percent = Math.round(progress.percent || 0);
                        if (onProgress) onProgress(percent);
                    })
                    .on('end', async () => {
                        try {
                            await fs.unlink(listFilePath); // Cleanup temp file
                            resolve({ outputPath });
                        } catch (error) {
                            resolve({ outputPath }); // Still return success even if cleanup fails
                        }
                    })
                    .on('error', async (error) => {
                        try {
                            await fs.unlink(listFilePath);
                        } catch (cleanupError) {
                            // Ignore cleanup error
                        }
                        reject(error);
                    })
                    .run();
            });

        } catch (error) {
            try {
                await fs.unlink(listFilePath);
            } catch (cleanupError) {
                // Ignore cleanup error
            }
            throw error;
        }
    }

    /**
     * Split video into multiple parts
     * @param {string} inputPath 
     * @param {Object} options - {parts: number} or {duration: number}
     * @param {Function} onProgress 
     * @returns {Promise<{outputPaths: Array<string>}>}
     */
    async splitVideo(inputPath, options, onProgress) {
        const metadata = await this.getVideoMetadata(inputPath);
        const totalDuration = metadata.duration;

        let segmentDuration;
        let numberOfParts;

        if (options.parts) {
            numberOfParts = options.parts;
            segmentDuration = totalDuration / numberOfParts;
        } else if (options.duration) {
            segmentDuration = options.duration;
            numberOfParts = Math.ceil(totalDuration / segmentDuration);
        } else {
            throw new Error('Either parts or duration must be specified');
        }

        const outputPaths = [];
        const baseFilename = this.generateFilename('split', '').replace('.', '');

        try {
            await fs.mkdir(this.tempDir, { recursive: true });

            for (let i = 0; i < numberOfParts; i++) {
                const startTime = i * segmentDuration;
                const filename = `${baseFilename}_part${i + 1}.mp4`;
                const outputPath = path.join(this.tempDir, filename);

                await new Promise((resolve, reject) => {
                    ffmpeg(inputPath)
                        .seekInput(startTime)
                        .duration(segmentDuration)
                        .outputOptions([
                            '-c:v libx264',  // Re-encode video to handle keyframes
                            '-c:a aac',      // Re-encode audio to ensure sync
                            '-preset faster', // Faster encoding
                            '-f mp4',         // Force MP4 format
                            '-movflags +faststart', // Web optimized
                            '-vsync 2',       // Avoid frame dropping
                            '-copyts',        // Preserve timestamps
                            '-avoid_negative_ts make_zero'
                        ])
                        .output(outputPath)
                        .on('progress', (progress) => {
                            const overallProgress = Math.round(((i + (progress.percent || 0) / 100) / numberOfParts) * 100);
                            if (onProgress) onProgress(overallProgress);
                        })
                        .on('end', () => {
                            outputPaths.push(outputPath);
                            resolve();
                        })
                        .on('error', reject)
                        .run();
                });
            }

            return { outputPaths };

        } catch (error) {
            // Cleanup any created files on error
            for (const path of outputPaths) {
                try {
                    await fs.unlink(path);
                } catch (cleanupError) {
                    // Ignore cleanup errors
                }
            }
            throw error;
        }
    }

    /**
     * Extract audio from video
     * @param {string} inputPath 
     * @param {string} format - 'mp3', 'aac', 'wav'
     * @param {Function} onProgress 
     * @returns {Promise<{outputPath: string}>}
     */
    async extractAudio(inputPath, format = 'mp3', onProgress) {
        const filename = this.generateFilename('audio', format);
        const outputPath = path.join(this.tempDir, filename);

        return new Promise(async (resolve, reject) => {
            try {
                await fs.mkdir(this.tempDir, { recursive: true });

                const command = ffmpeg(inputPath)
                    .output(outputPath)
                    .noVideo(); // Remove video stream

                // Set audio codec based on format
                switch (format.toLowerCase()) {
                    case 'mp3':
                        command.audioCodec('libmp3lame').audioBitrate('128k');
                        break;
                    case 'aac':
                        command.audioCodec('aac').audioBitrate('128k');
                        break;
                    case 'wav':
                        command.audioCodec('pcm_s16le');
                        break;
                    default:
                        throw new Error(`Unsupported audio format: ${format}`);
                }

                command
                    .on('progress', (progress) => {
                        const percent = Math.round(progress.percent || 0);
                        if (onProgress) onProgress(percent);
                    })
                    .on('end', () => resolve({ outputPath }))
                    .on('error', reject)
                    .run();

            } catch (error) {
                reject(error);
            }
        });
    }

    /**
     * Add watermark to video
     * @param {string} inputPath 
     * @param {string} watermarkPath - Path to watermark image
     * @param {Object} options - Position and opacity settings
     * @param {Function} onProgress 
     * @returns {Promise<{outputPath: string}>}
     */
    async addWatermark(inputPath, watermarkPath, options = {}, onProgress) {
        const filename = this.generateFilename('watermarked', 'mp4');
        const outputPath = path.join(this.tempDir, filename);

        const position = options.position || 'top-right';
        const opacity = options.opacity || 0.7;

        return new Promise(async (resolve, reject) => {
            try {
                await fs.mkdir(this.tempDir, { recursive: true });

                const positionMap = {
                    'top-left': '10:10',
                    'top-right': 'main_w-overlay_w-10:10',
                    'bottom-left': '10:main_h-overlay_h-10',
                    'bottom-right': 'main_w-overlay_w-10:main_h-overlay_h-10',
                    'center': '(main_w-overlay_w)/2:(main_h-overlay_h)/2'
                };

                const overlayPosition = positionMap[position] || positionMap['top-right'];

                ffmpeg(inputPath)
                    .input(watermarkPath)
                    .complexFilter([
                        `[1:v]format=rgba,colorchannelmixer=aa=${opacity}[watermark]`,
                        `[0:v][watermark]overlay=${overlayPosition}[v]`
                    ])
                    .outputOptions([
                        '-map [v]',
                        '-map 0:a',
                        '-c:a copy',
                        '-c:v libx264',
                        '-preset medium'
                    ])
                    .output(outputPath)
                    .on('progress', (progress) => {
                        const percent = Math.round(progress.percent || 0);
                        if (onProgress) onProgress(percent);
                    })
                    .on('end', () => resolve({ outputPath }))
                    .on('error', reject)
                    .run();

            } catch (error) {
                reject(error);
            }
        });
    }

    /**
     * Get video metadata
     * @param {string} filePath 
     * @returns {Promise<Object>}
     */
    async getVideoMetadata(filePath) {
        return new Promise((resolve, reject) => {
            ffmpeg.ffprobe(filePath, (err, metadata) => {
                if (err) {
                    reject(err);
                } else {
                    const videoStream = metadata.streams.find(s => s.codec_type === 'video');
                    const audioStream = metadata.streams.find(s => s.codec_type === 'audio');

                    resolve({
                        duration: parseFloat(metadata.format.duration) || 0,
                        size: parseInt(metadata.format.size) || 0,
                        bitRate: parseInt(metadata.format.bit_rate) || 0,
                        format: metadata.format.format_name,
                        video: videoStream ? {
                            codec: videoStream.codec_name,
                            width: videoStream.width,
                            height: videoStream.height,
                            fps: eval(videoStream.r_frame_rate) || 30
                        } : null,
                        audio: audioStream ? {
                            codec: audioStream.codec_name,
                            sampleRate: audioStream.sample_rate,
                            channels: audioStream.channels
                        } : null
                    });
                }
            });
        });
    }

    /**
     * Generate video thumbnail
     * @param {string} inputPath 
     * @param {Object} options 
     * @returns {Promise<{outputPath: string}>}
     */
    async generateThumbnail(inputPath, options = {}) {
        const filename = this.generateFilename('thumb', 'jpg');
        const outputPath = path.join(this.tempDir, filename);
        const timeOffset = options.timeOffset || 1; // 1 second by default
        const size = options.size || '320x240';

        return new Promise(async (resolve, reject) => {
            try {
                await fs.mkdir(this.tempDir, { recursive: true });

                ffmpeg(inputPath)
                    .screenshots({
                        timestamps: [timeOffset],
                        filename: filename,
                        folder: this.tempDir,
                        size: size
                    })
                    .on('end', () => resolve({ outputPath }))
                    .on('error', reject);

            } catch (error) {
                reject(error);
            }
        });
    }

    /**
     * Clean up temporary files
     * @param {Array<string>} filePaths 
     */
    async cleanup(filePaths) {
        for (const filePath of filePaths) {
            try {
                await fs.unlink(filePath);
                logger.info(`Cleaned up: ${filePath}`);
            } catch (error) {
                logger.warn(`Failed to cleanup ${filePath}: ${error.message}`);
            }
        }
    }

    /**
     * Check if file format is supported
     * @param {string} filePath 
     * @returns {boolean}
     */
    isFormatSupported(filePath) {
        const extension = path.extname(filePath).toLowerCase().slice(1);
        return this.supportedFormats.includes(extension);
    }

    /**
     * Estimate processing time based on file size and operation
     * @param {number} fileSize 
     * @param {string} operation 
     * @returns {number} Estimated time in seconds
     */
    estimateProcessingTime(fileSize, operation) {
        const sizeInMB = fileSize / (1024 * 1024);

        const multipliers = {
            compress: 2, // 2 seconds per MB
            trim: 0.1,   // Very fast with copy
            convert: 3,  // 3 seconds per MB
            merge: 0.5,  // 0.5 seconds per MB
            split: 0.3,  // 0.3 seconds per MB
            audio: 1     // 1 second per MB
        };

        return Math.round(sizeInMB * (multipliers[operation] || 2));
    }

    /**
     * Convert video to MP3 format
     * @param {string} inputPath 
     * @param {Function} onProgress 
     * @returns {Promise<{outputPath: string}>}
     */
    async convertToMp3(inputPath, onProgress) {
        const filename = this.generateFilename('audio', 'mp3');
        const outputPath = path.join(this.tempDir, filename);
        
        return new Promise(async (resolve, reject) => {
            try {
                await fs.mkdir(this.tempDir, { recursive: true });
                
                ffmpeg(inputPath)
                    .toFormat('mp3')
                    .outputOptions([
                        '-vn',  // Remove video stream
                        '-ab 192k',  // Audio bitrate
                        '-ar 44100',  // Sample rate
                        '-ac 2'  // Stereo
                    ])
                    .on('progress', (progress) => {
                        if (onProgress) {
                            onProgress(Math.round(progress.percent || 0));
                        }
                    })
                    .on('end', () => {
                        resolve({ outputPath });
                    })
                    .on('error', reject)
                    .save(outputPath);
            } catch (error) {
                reject(error);
            }
        });
    }
}

module.exports = VideoProcessor;