require("dotenv").config()

module.exports = {
    // Bot Configuration
    BOT_TOKEN: process.env.BOT_TOKEN || 'YOUR_BOT_TOKEN_HERE',
    BASE_URL: process.env.BASE_URL || 'http://localhost:8081',
    
    // Database
    MONGODB_URI: process.env.MONGODB_URI || 'mongodb://localhost:27017/telegram_video_bot',
    
    // Admin Configuration
    ADMIN_IDS: (process.env.ADMIN_IDS || '123456789,987654321').split(',').map(id => parseInt(id)),
    
    // Log Channel (optional)
    LOG_CHANNEL_ID: process.env.LOG_CHANNEL_ID || null,
    
    // Directories
    TEMP_DIR: process.env.TEMP_DIR || './temp',
    LOGS_DIR: process.env.LOGS_DIR || './logs',
    
    // Video Settings
    VIDEO: {
        MAX_SIZE_MB: parseInt(process.env.MAX_VIDEO_SIZE_MB || '500'),
        ALLOWED_FORMATS: ['mp4', 'avi', 'mov', 'mkv', 'webm', 'flv', 'wmv'],
        OUTPUT_FORMATS: ['mp4', 'avi', 'mov', 'webm', "mp3"], // Fixed: Added this
        
        // Quality presets for compression
        QUALITY_PRESETS: {
            medium: {
                label: 'Medium Quality',
                crf: 28,
                preset: 'medium',
                resolution: '1280x720',
                sizeFactor: 0.5
            },
            low: {
                label: 'Low Quality',
                crf: 35,
                preset: 'fast',
                resolution: '854x480',
                sizeFactor: 0.3
            },
            ultralow: {
                label: 'Ultra Low',
                crf: 40,
                preset: 'veryfast',
                resolution: '640x360',
                sizeFactor: 0.2
            }
        },

        // Processing limits
        MAX_MERGE_FILES: parseInt(process.env.MAX_MERGE_FILES || '11'),
        MAX_SPLIT_PARTS: parseInt(process.env.MAX_SPLIT_PARTS || '20'),
        MAX_TRIM_DURATION: parseInt(process.env.MAX_TRIM_DURATION || '3600'), // seconds
        
        // Video processing features
        FEATURES: {
            COMPRESSION: process.env.ENABLE_COMPRESSION !== 'false',
            TRIMMING: process.env.ENABLE_TRIMMING !== 'false',
            FORMAT_CONVERSION: process.env.ENABLE_FORMAT_CONVERSION !== 'false',
            VIDEO_MERGING: process.env.ENABLE_VIDEO_MERGING !== 'false',
            VIDEO_SPLITTING: process.env.ENABLE_VIDEO_SPLITTING !== 'false',
            AUDIO_EXTRACTION: process.env.ENABLE_AUDIO_EXTRACTION !== 'false',
            WATERMARKING: process.env.ENABLE_WATERMARKING === 'true',
            THUMBNAIL_GENERATION: process.env.ENABLE_THUMBNAILS !== 'false'
        }
    },
    
    // Social Media Download Settings
    SOCIAL_MEDIA: {
        ENABLED: process.env.SOCIAL_MEDIA_ENABLED !== 'false',
        MAX_DOWNLOAD_SIZE_MB: parseInt(process.env.MAX_DOWNLOAD_SIZE_MB || '600'),
        
        // Supported platforms
        PLATFORMS: {
            YOUTUBE: process.env.YOUTUBE_ENABLED !== 'false',
            FACEBOOK: process.env.FACEBOOK_ENABLED !== 'false',
            INSTAGRAM: process.env.INSTAGRAM_ENABLED !== 'false',
            TIKTOK: process.env.TIKTOK_ENABLED !== 'false',
            TWITTER: process.env.TWITTER_ENABLED !== 'false'
        },
        
        // Download options
        DOWNLOAD_OPTIONS: {
            VIDEO_FORMATS: ['mp4', 'webm'],
            AUDIO_FORMATS: ['mp3', 'aac', 'wav'],
            DEFAULT_VIDEO_QUALITY: process.env.DEFAULT_VIDEO_QUALITY || '720p',
            DEFAULT_AUDIO_QUALITY: process.env.DEFAULT_AUDIO_QUALITY || '128k',
            TRIM_DURATION: parseInt(process.env.SOCIAL_TRIM_DURATION || '60'), // seconds
            ENABLE_SHORT_URLS: process.env.ENABLE_SHORT_URLS === 'true'
        },
        
        // External tool paths
        TOOLS: {
            YT_DLP_PATH: process.env.YT_DLP_PATH || 'yt-dlp',
            YOUTUBE_DL_PATH: process.env.YOUTUBE_DL_PATH || 'youtube-dl'
        },
        
        // Rate limiting for downloads
        RATE_LIMITS: {
            DOWNLOADS_PER_USER_HOUR: parseInt(process.env.DOWNLOADS_PER_HOUR || '4'),
            DOWNLOADS_PER_USER_DAY: parseInt(process.env.DOWNLOADS_PER_DAY || '7')
        }
    },
    
    // Queue Settings
    QUEUE: {
        MAX_CONCURRENT: parseInt(process.env.MAX_CONCURRENT || '4'),
        MAX_PER_USER: parseInt(process.env.MAX_PER_USER || '30'),
        MAX_PROCESSING_TIME: parseInt(process.env.MAX_PROCESSING_TIME || '1800'), // 30 minutes
        TIMEOUT_MINUTES: parseInt(process.env.QUEUE_TIMEOUT || '30'),
        CLEANUP_INTERVAL: parseInt(process.env.QUEUE_CLEANUP_INTERVAL || '300'), // 5 minutes
        
        // Priority settings
        PRIORITY: {
            ADMIN: 10,
            PREMIUM: 5,
            REGULAR: 1
        }
    },
    
    // Rate Limiting
    RATE_LIMIT: {
        VIDEO_INTERVAL: parseInt(process.env.VIDEO_INTERVAL_MINUTES || '0'), // Minutes between videos
        MAX_VIDEOS_PER_DAY: parseInt(process.env.MAX_VIDEOS_DAY || '100'),
        MAX_DOWNLOADS_PER_DAY: parseInt(process.env.MAX_DOWNLOADS_DAY || '50'),
        
        // Anti-spam settings
        SPAM_THRESHOLD: parseInt(process.env.SPAM_THRESHOLD || '50'), // Messages per minute
        SPAM_BAN_DURATION: parseInt(process.env.SPAM_BAN_MINUTES || '60'), // Minutes
        WARNING_THRESHOLD: parseInt(process.env.WARNING_THRESHOLD || '30'),
        
        // Cooldown periods
        COMPRESSION_COOLDOWN: parseInt(process.env.COMPRESSION_COOLDOWN || '30'), // seconds
        DOWNLOAD_COOLDOWN: parseInt(process.env.DOWNLOAD_COOLDOWN || '1') // seconds
    },
    
    // Bot Features
    FEATURES: {
        BROADCAST_ENABLED: process.env.BROADCAST_ENABLED !== 'false',
        LOG_CHANNEL_ENABLED: process.env.LOG_CHANNEL_ENABLED === 'true',
        AUTO_DELETE_TEMP: process.env.AUTO_DELETE_TEMP !== 'false',
        PROGRESS_UPDATE_INTERVAL: parseInt(process.env.PROGRESS_INTERVAL || '5'), // Seconds
        WELCOME_MESSAGE_ENABLED: process.env.WELCOME_MESSAGE !== 'false',
        STATS_TRACKING: process.env.STATS_TRACKING !== 'false',
        
        // Advanced features
        GROUP_MANAGEMENT: process.env.GROUP_MANAGEMENT !== 'false',
        USER_PREFERENCES: process.env.USER_PREFERENCES !== 'false',
        PREMIUM_FEATURES: process.env.PREMIUM_FEATURES === 'true',
        ANALYTICS: process.env.ANALYTICS_ENABLED === 'true',
        FALLBACK_TO_MEMORY: process.env.FALLBACK_TO_MEMORY !== 'false'
    },
    
    // Group Settings
    GROUP: {
        DEFAULT_ALLOWED: process.env.GROUP_DEFAULT_ALLOWED === 'true',
        MAX_SIZE_OVERRIDE: parseInt(process.env.GROUP_MAX_SIZE_MB || '100'), // Smaller for groups
        ADMIN_ONLY_FEATURES: process.env.GROUP_ADMIN_ONLY === 'true',
        AUTO_DELETE_AFTER: parseInt(process.env.GROUP_AUTO_DELETE || '300'), // seconds
        
        // Group-specific restrictions
        DISABLE_SOCIAL_DOWNLOADS: process.env.GROUP_DISABLE_SOCIAL === 'true',
        DISABLE_VIDEO_PROCESSING: process.env.GROUP_DISABLE_PROCESSING === 'true'
    },
    
    // FFmpeg Settings
    FFMPEG: {
        PATH: process.env.FFMPEG_PATH || 'ffmpeg',
        FFPROBE_PATH: process.env.FFPROBE_PATH || 'ffprobe',
        THREADS: parseInt(process.env.FFMPEG_THREADS || '0'), // 0 = auto
        TIMEOUT: parseInt(process.env.FFMPEG_TIMEOUT || '3600'), // Seconds
        
        // Advanced encoding options
        ENCODING: {
            VIDEO_CODEC: process.env.VIDEO_CODEC || 'libx264',
            AUDIO_CODEC: process.env.AUDIO_CODEC || 'aac',
            AUDIO_BITRATE: process.env.AUDIO_BITRATE || '128k',
            PIXEL_FORMAT: process.env.PIXEL_FORMAT || 'yuv420p',
            EXTRA_OPTIONS: process.env.FFMPEG_EXTRA_OPTIONS || '',
            
            // Hardware acceleration (optional)
            HARDWARE_ACCEL: process.env.HARDWARE_ACCEL || '', // 'nvenc', 'vaapi', etc.
            HARDWARE_DEVICE: process.env.HARDWARE_DEVICE || ''
        },
        
        // Quality settings for different operations
        OPERATION_PRESETS: {
            FAST_COMPRESS: {
                preset: 'ultrafast',
                crf: 28
            },
            QUALITY_COMPRESS: {
                preset: 'slow',
                crf: 23
            },
            FAST_CONVERT: {
                preset: 'fast'
            }
        }
    },
    
    // Watermark Settings
    WATERMARK: {
        ENABLED: process.env.WATERMARK_ENABLED === 'true',
        DEFAULT_PATH: process.env.WATERMARK_PATH || './assets/watermark.png',
        DEFAULT_POSITION: process.env.WATERMARK_POSITION || 'bottom-right',
        DEFAULT_OPACITY: parseFloat(process.env.WATERMARK_OPACITY || '0.7'),
        POSITIONS: ['top-left', 'top-right', 'bottom-left', 'bottom-right', 'center']
    },
    
    // Logging
    LOGGING: {
        LEVEL: process.env.LOG_LEVEL || 'info',
        FILE_LOGGING: process.env.FILE_LOGGING !== 'false',
        CONSOLE_LOGGING: process.env.CONSOLE_LOGGING !== 'false',
        MAX_LOG_SIZE: process.env.MAX_LOG_SIZE || '10M',
        MAX_LOG_FILES: parseInt(process.env.MAX_LOG_FILES || '5'),
        
        // Additional logging options
        LOG_USER_ACTIONS: process.env.LOG_USER_ACTIONS !== 'false',
        LOG_ERRORS_TO_CHANNEL: process.env.LOG_ERRORS_TO_CHANNEL === 'true',
        DETAILED_PERFORMANCE_LOGS: process.env.DETAILED_PERF_LOGS === 'true'
    },
    
    // Messages (Customizable)
    MESSAGES: {
        WELCOME: process.env.WELCOME_MESSAGE || 'Welcome to Advanced Video Bot!',
        PROCESSING: process.env.PROCESSING_MESSAGE || 'Processing your request...',
        COMPLETE: process.env.COMPLETE_MESSAGE || 'Processing complete!',
        ERROR: process.env.ERROR_MESSAGE || 'An error occurred. Please try again.',
        BANNED: process.env.BANNED_MESSAGE || 'You are banned from using this bot.',
        RATE_LIMITED: process.env.RATE_LIMITED_MESSAGE || 'Please wait before sending another request.',
        QUEUE_FULL: process.env.QUEUE_FULL_MESSAGE || 'Queue is full. Please wait.',
        SIZE_EXCEEDED: process.env.SIZE_EXCEEDED_MESSAGE || 'File size exceeds limit.',
        UNSUPPORTED_FORMAT: process.env.UNSUPPORTED_FORMAT_MESSAGE || 'File format not supported.',
        DOWNLOAD_FAILED: process.env.DOWNLOAD_FAILED_MESSAGE || 'Failed to download from social media.',
        GROUP_NOT_ALLOWED: process.env.GROUP_NOT_ALLOWED_MESSAGE || 'Bot is not active in this group.',
        PRIVATE_ONLY: process.env.PRIVATE_ONLY_MESSAGE || 'This feature is only available in private chats.'
    },
    
    // Server Configuration
    SERVER: {
        PORT: parseInt(process.env.PORT || '3000'),
        HOST: process.env.HOST || '0.0.0.0',
        WEBHOOK_DOMAIN: process.env.WEBHOOK_DOMAIN || '',
        USE_WEBHOOK: process.env.USE_WEBHOOK === 'true',
        
        // API endpoints for short URLs
        SHORT_URL_BASE: process.env.SHORT_URL_BASE || 'https://yourdomain.com/s/',
        API_ENABLED: process.env.API_ENABLED === 'true'
    },
    
    // Performance
    PERFORMANCE: {
        MEMORY_LIMIT_MB: parseInt(process.env.MEMORY_LIMIT_MB || '1024'),
        CPU_LIMIT_PERCENT: parseInt(process.env.CPU_LIMIT_PERCENT || '80'),
        CLEANUP_INTERVAL_MINUTES: parseInt(process.env.CLEANUP_INTERVAL || '60'),
        TEMP_FILE_MAX_AGE_HOURS: parseInt(process.env.TEMP_FILE_MAX_AGE || '24'),
        
        // Performance monitoring
        MONITOR_PERFORMANCE: process.env.MONITOR_PERFORMANCE === 'true',
        ALERT_ON_HIGH_USAGE: process.env.ALERT_HIGH_USAGE === 'true',
        MAX_CONCURRENT_PER_USER: parseInt(process.env.MAX_CONCURRENT_PER_USER || '2')
    },
    
    // Security
    SECURITY: {
        ENABLE_CAPTCHA: process.env.ENABLE_CAPTCHA === 'true',
        MAX_FILE_SCAN: process.env.MAX_FILE_SCAN === 'true',
        VIRUS_SCANNING: process.env.VIRUS_SCANNING === 'true',
        IP_WHITELIST: process.env.IP_WHITELIST ? process.env.IP_WHITELIST.split(',') : [],
        
        // Content filtering
        CONTENT_FILTER: process.env.CONTENT_FILTER === 'true',
        BLOCKED_DOMAINS: process.env.BLOCKED_DOMAINS ? process.env.BLOCKED_DOMAINS.split(',') : [],
        ALLOWED_DOMAINS: process.env.ALLOWED_DOMAINS ? process.env.ALLOWED_DOMAINS.split(',') : []
    },
    
    // Premium Features (if enabled)
    PREMIUM: {
        ENABLED: process.env.PREMIUM_ENABLED === 'true',
        MAX_SIZE_MB: parseInt(process.env.PREMIUM_MAX_SIZE_MB || '1000'),
        PRIORITY_PROCESSING: process.env.PREMIUM_PRIORITY === 'true',
        UNLIMITED_DOWNLOADS: process.env.PREMIUM_UNLIMITED === 'true',
        ADVANCED_FEATURES: process.env.PREMIUM_ADVANCED === 'true',
        
        // Premium user IDs
        PREMIUM_USERS: process.env.PREMIUM_USERS ? process.env.PREMIUM_USERS.split(',').map(id => parseInt(id)) : []
    },
    
    // Notifications
    NOTIFICATIONS: {
        TELEGRAM_ALERTS: process.env.TELEGRAM_ALERTS === 'true',
        EMAIL_ALERTS: process.env.EMAIL_ALERTS === 'true',
        WEBHOOK_ALERTS: process.env.WEBHOOK_ALERTS === 'true',
        
        // Alert thresholds
        HIGH_QUEUE_THRESHOLD: parseInt(process.env.HIGH_QUEUE_THRESHOLD || '50'),
        ERROR_RATE_THRESHOLD: parseInt(process.env.ERROR_RATE_THRESHOLD || '20'), // percent
        DISK_USAGE_THRESHOLD: parseInt(process.env.DISK_USAGE_THRESHOLD || '80') // percent
    },
    
    // Development
    DEBUG: process.env.NODE_ENV === 'development',
    NODE_ENV: process.env.NODE_ENV || 'production',
    
    // Feature flags for gradual rollout
    FEATURE_FLAGS: {
        NEW_UI: process.env.FEATURE_NEW_UI === 'true',
        BATCH_PROCESSING: process.env.FEATURE_BATCH === 'true',
        CLOUD_STORAGE: process.env.FEATURE_CLOUD === 'true',
        AI_ENHANCEMENT: process.env.FEATURE_AI === 'true'
    }
};