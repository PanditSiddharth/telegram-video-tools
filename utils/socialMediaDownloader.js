// utils/socialMediaDownloader.js
const { exec } = require('child_process');
const fs = require('fs').promises;
const path = require('path');
const crypto = require('crypto');
const config = require('../config');
const logger = require('./logger');
const { promisify } = require('util');
const execAsync = promisify(exec);

class SocialMediaDownloader {
    constructor() {
        this.tempDir = config.TEMP_DIR;
        this.supportedPlatforms = {
            youtube: ['youtube.com', 'youtu.be', 'm.youtube.com'],
            facebook: ['facebook.com', 'fb.watch', 'm.facebook.com'],
            instagram: ['instagram.com', 'instagr.am'],
            tiktok: ['tiktok.com', 'vm.tiktok.com'],
            twitter: ['twitter.com', 'x.com', 't.co']
        };
    }

    /**
     * Detect platform from URL
     * @param {string} url 
     * @returns {string}
     */
    detectPlatform(url) {
        const lowerUrl = url.toLowerCase();
        
        for (const [platform, domains] of Object.entries(this.supportedPlatforms)) {
            if (domains.some(domain => lowerUrl.includes(domain))) {
                return platform.charAt(0).toUpperCase() + platform.slice(1);
            }
        }
        
        return 'Unknown';
    }

    /**
     * Generate unique filename
     * @param {string} url 
     * @param {string} extension 
     * @returns {string}
     */
    generateFilename(url, extension) {
        const hash = crypto.createHash('md5').update(url).digest('hex').slice(0, 8);
        const timestamp = Date.now();
        return `download_${timestamp}_${hash}.${extension}`;
    }

    /**
     * Download video from social media platform
     * @param {string} url 
     * @returns {Promise<{filePath: string, title: string, duration: number}>}
     */
    async downloadVideo(url) {
        const filename = this.generateFilename(url, 'mp4');
        const outputPath = path.join(this.tempDir, filename);
        
        try {
            await fs.mkdir(this.tempDir, { recursive: true });
            
            // Use yt-dlp (more up-to-date than youtube-dl) with optimized settings
            const command = [
                'yt-dlp',
                '--no-warnings',
                '--no-playlist',
                '--format "best[height<=720][ext=mp4]/best[ext=mp4]/best"',
                '--output', `"${outputPath}"`,
                '--max-filesize', `${config.VIDEO.MAX_SIZE_MB}M`,
                '--socket-timeout', '30',
                '--retries', '3',
                `"${url}"`
            ].join(' ');

            logger.info(`Executing: ${command}`);
            
            const { stdout, stderr } = await execAsync(command, {
                timeout: 300000, // 5 minutes timeout
                maxBuffer: 1024 * 1024 * 10 // 10MB buffer
            });

            // Verify file exists and has content
            const stats = await fs.stat(outputPath);
            if (stats.size === 0) {
                throw new Error('Downloaded file is empty');
            }

            // Get video metadata
            const metadata = await this.getVideoMetadata(outputPath);
            
            return {
                filePath: outputPath,
                title: metadata.title || 'Downloaded Video',
                duration: metadata.duration || 0,
                size: stats.size
            };

        } catch (error) {
            // Cleanup on error
            try {
                await fs.unlink(outputPath);
            } catch (cleanupError) {
                // Ignore cleanup errors
            }
            
            logger.error('Video download error:', error);
            throw new Error(`Failed to download video: ${error.message}`);
        }
    }

    /**
     * Download audio (MP3) from social media platform
     * @param {string} url 
     * @returns {Promise<{filePath: string, title: string, duration: number}>}
     */
    async downloadAudio(url) {
        const filename = this.generateFilename(url, 'mp3');
        const outputPath = path.join(this.tempDir, filename);
        
        try {
            await fs.mkdir(this.tempDir, { recursive: true });
            
            const command = [
                'yt-dlp',
                '--no-warnings',
                '--no-playlist',
                '--extract-audio',
                '--audio-format mp3',
                '--audio-quality 128K',
                '--output', `"${outputPath.replace('.mp3', '.%(ext)s')}"`,
                '--max-filesize', `${config.VIDEO.MAX_SIZE_MB}M`,
                '--socket-timeout', '30',
                '--retries', '3',
                `"${url}"`
            ].join(' ');

            logger.info(`Executing: ${command}`);
            
            await execAsync(command, {
                timeout: 300000,
                maxBuffer: 1024 * 1024 * 10
            });

            // Verify file exists
            const stats = await fs.stat(outputPath);
            if (stats.size === 0) {
                throw new Error('Downloaded audio file is empty');
            }

            return {
                filePath: outputPath,
                title: 'Downloaded Audio',
                duration: 0,
                size: stats.size
            };

        } catch (error) {
            try {
                await fs.unlink(outputPath);
            } catch (cleanupError) {
                // Ignore cleanup errors
            }
            
            logger.error('Audio download error:', error);
            throw new Error(`Failed to download audio: ${error.message}`);
        }
    }

    /**
     * Download trimmed video (first 60 seconds)
     * @param {string} url 
     * @returns {Promise<{filePath: string, title: string, duration: number}>}
     */
    async downloadTrimmedVideo(url, duration = 60) {
        const tempVideoPath = await this.downloadVideo(url);
        const filename = this.generateFilename(url + '_trimmed', 'mp4');
        const outputPath = path.join(this.tempDir, filename);
        
        try {
            // Use FFmpeg to trim the video
            const ffmpegCommand = [
                'ffmpeg',
                '-i', `"${tempVideoPath.filePath}"`,
                '-t', duration.toString(),
                '-c', 'copy',
                '-avoid_negative_ts', 'make_zero',
                '-y', // Overwrite output file
                `"${outputPath}"`
            ].join(' ');

            logger.info(`Trimming video: ${ffmpegCommand}`);
            
            await execAsync(ffmpegCommand, {
                timeout: 120000, // 2 minutes timeout
                maxBuffer: 1024 * 1024 * 5
            });

            // Cleanup original file
            await fs.unlink(tempVideoPath.filePath);

            const stats = await fs.stat(outputPath);
            
            return {
                filePath: outputPath,
                title: `${tempVideoPath.title} (Trimmed)`,
                duration: duration,
                size: stats.size
            };

        } catch (error) {
            // Cleanup files on error
            try {
                await fs.unlink(tempVideoPath.filePath);
                await fs.unlink(outputPath);
            } catch (cleanupError) {
                // Ignore cleanup errors
            }
            
            logger.error('Video trim error:', error);
            throw new Error(`Failed to trim video: ${error.message}`);
        }
    }

    /**
     * Generate short URL using a URL shortener service
     * @param {string} url 
     * @returns {Promise<{url: string}>}
     */
    async generateShortUrl(url) {
        try {
            // Simple implementation - in production, use a proper URL shortener API
            const shortId = crypto.createHash('md5').update(url).digest('hex').slice(0, 8);
            
            // Store mapping in memory (in production, use database)
            const shortUrl = `${config.BASE_URL}/s/${shortId}`;
            
            // You would typically store this in a database
            logger.info(`Generated short URL: ${shortUrl} for ${url}`);
            
            return {
                url: shortUrl,
                originalUrl: url,
                clicks: 0
            };

        } catch (error) {
            logger.error('Short URL generation error:', error);
            throw new Error(`Failed to generate short URL: ${error.message}`);
        }
    }

    /**
     * Get video metadata using ffprobe
     * @param {string} filePath 
     * @returns {Promise<{duration: number, title: string, format: string}>}
     */
    async getVideoMetadata(filePath) {
        try {
            const command = [
                'ffprobe',
                '-v quiet',
                '-print_format json',
                '-show_format',
                '-show_streams',
                `"${filePath}"`
            ].join(' ');

            const { stdout } = await execAsync(command);
            const metadata = JSON.parse(stdout);
            
            return {
                duration: parseFloat(metadata.format.duration) || 0,
                title: metadata.format.tags?.title || 'Unknown',
                format: metadata.format.format_name || 'unknown',
                size: parseInt(metadata.format.size) || 0
            };

        } catch (error) {
            logger.error('Metadata extraction error:', error);
            return {
                duration: 0,
                title: 'Unknown',
                format: 'unknown',
                size: 0
            };
        }
    }

    /**
     * Get information about a URL without downloading
     * @param {string} url 
     * @returns {Promise<{title: string, duration: number, thumbnail: string}>}
     */
    async getVideoInfo(url) {
        try {
            const command = [
                'yt-dlp',
                '--no-warnings',
                '--no-download',
                '--print-json',
                '--socket-timeout', '30',
                `"${url}"`
            ].join(' ');

            const { stdout } = await execAsync(command, {
                timeout: 30000 // 30 seconds timeout
            });

            const info = JSON.parse(stdout);
            
            return {
                title: info.title || 'Unknown Title',
                duration: info.duration || 0,
                thumbnail: info.thumbnail || null,
                uploader: info.uploader || 'Unknown',
                viewCount: info.view_count || 0
            };

        } catch (error) {
            logger.error('Video info error:', error);
            return {
                title: 'Unknown Title',
                duration: 0,
                thumbnail: null,
                uploader: 'Unknown',
                viewCount: 0
            };
        }
    }

    /**
     * Check if URL is supported
     * @param {string} url 
     * @returns {boolean}
     */
    isSupported(url) {
        const platform = this.detectPlatform(url);
        return platform !== 'Unknown';
    }

    /**
     * Get supported formats for a URL
     * @param {string} url 
     * @returns {Promise<Array>}
     */
    async getAvailableFormats(url) {
        try {
            const command = [
                'yt-dlp',
                '--no-warnings',
                '--list-formats',
                '--socket-timeout', '30',
                `"${url}"`
            ].join(' ');

            const { stdout } = await execAsync(command, {
                timeout: 30000
            });

            // Parse format list (simplified)
            const formats = [];
            const lines = stdout.split('\n');
            
            for (const line of lines) {
                if (line.includes('mp4') || line.includes('webm')) {
                    formats.push({
                        format_id: line.split(' ')[0],
                        ext: line.includes('mp4') ? 'mp4' : 'webm',
                        quality: line.includes('720p') ? '720p' : 
                               line.includes('480p') ? '480p' : 
                               line.includes('360p') ? '360p' : 'unknown'
                    });
                }
            }

            return formats.slice(0, 5); // Return top 5 formats

        } catch (error) {
            logger.error('Format listing error:', error);
            return [];
        }
    }

    /**
     * Download with custom format
     * @param {string} url 
     * @param {string} formatId 
     * @returns {Promise<{filePath: string}>}
     */
    async downloadWithFormat(url, formatId) {
        const filename = this.generateFilename(url + formatId, 'mp4');
        const outputPath = path.join(this.tempDir, filename);
        
        try {
            await fs.mkdir(this.tempDir, { recursive: true });
            
            const command = [
                'yt-dlp',
                '--no-warnings',
                '--format', formatId,
                '--output', `"${outputPath}"`,
                '--socket-timeout', '30',
                '--retries', '3',
                `"${url}"`
            ].join(' ');

            await execAsync(command, {
                timeout: 300000,
                maxBuffer: 1024 * 1024 * 10
            });

            return {
                filePath: outputPath
            };

        } catch (error) {
            logger.error('Custom format download error:', error);
            throw new Error(`Failed to download with format ${formatId}: ${error.message}`);
        }
    }

    /**
     * Clean up temporary files older than specified age
     * @param {number} maxAgeHours 
     */
    async cleanup(maxAgeHours = 1) {
        try {
            const files = await fs.readdir(this.tempDir);
            const now = Date.now();
            const maxAge = maxAgeHours * 60 * 60 * 1000;

            for (const file of files) {
                const filePath = path.join(this.tempDir, file);
                const stats = await fs.stat(filePath);
                
                if (now - stats.mtime.getTime() > maxAge) {
                    await fs.unlink(filePath);
                    logger.info(`Cleaned up old file: ${file}`);
                }
            }

        } catch (error) {
            logger.error('Cleanup error:', error);
        }
    }

    /**
     * Get platform-specific download options
     * @param {string} platform 
     * @returns {Object}
     */
    getPlatformOptions(platform) {
        const options = {
            youtube: {
                formats: ['mp4', 'webm', 'mp3'],
                maxSize: '500M',
                qualities: ['720p', '480p', '360p']
            },
            facebook: {
                formats: ['mp4'],
                maxSize: '200M',
                qualities: ['720p', '480p']
            },
            instagram: {
                formats: ['mp4', 'jpg'],
                maxSize: '100M',
                qualities: ['original']
            },
            tiktok: {
                formats: ['mp4', 'mp3'],
                maxSize: '100M',
                qualities: ['original']
            },
            twitter: {
                formats: ['mp4', 'jpg', 'gif'],
                maxSize: '100M',
                qualities: ['original']
            }
        };

        return options[platform.toLowerCase()] || options.youtube;
    }
}

module.exports = SocialMediaDownloader;