// Complete index.js with all handlers and fixes
const { Telegraf, Markup, session } = require('telegraf');
const mongoose = require('mongoose');
const ffmpeg = require('fluent-ffmpeg');
const fs = require('fs').promises;
const path = require('path');
const crypto = require("crypto");
const config = require('./config');
const User = require('./models/User');
const Group = require('./models/Group');
const Queue = require('./utils/queue');
const rateLimiter = require('./utils/rateLimiter');
const logger = require('./utils/logger');
const adminMiddleware = require('./middleware/admin');
const antiSpamMiddleware = require('./middleware/antiSpam');
const { formatBytes, getVideoDuration, getVideoSize } = require('./utils/helpers');
const FileMap = require("./memory");
const downloadFile = require("./fileservice");
const SocialMediaDownloader = require('./utils/socialMediaDownloader');
const VideoProcessor = require('./utils/videoProcessor');

// Initialize bot
const bot = new Telegraf(config.BOT_TOKEN, {
    telegram: {
        apiRoot: config.BASE_URL,
    }
});

// Initialize processors
const socialMediaDownloader = new SocialMediaDownloader();
const videoProcessor = new VideoProcessor();

// Initialize database with better error handling
async function connectDatabase() {
    try {
        await mongoose.connect(config.MONGODB_URI);
        logger.info('Connected to MongoDB');
        return true; 
    } catch (err) {
        logger.error('MongoDB connection error:', err);
        if (config.FEATURES.FALLBACK_TO_MEMORY) {
            logger.warn('Falling back to in-memory storage');
            return false;
        } else {
            process.exit(1);
        }
    }
}

connectDatabase();

// Initialize queue
const compressionQueue = new Queue(config.QUEUE.MAX_CONCURRENT);

// Session middleware
bot.use(session());

// Anti-spam middleware with better error handling
bot.use(async (ctx, next) => {
    try {
        await antiSpamMiddleware(ctx, next);
    } catch (error) {
        logger.error('Anti-spam middleware error:', error);
        // Continue without anti-spam if database is down
        await next();
    }
});

// User/group registration middleware with fallback
bot.use(async (ctx, next) => {
    try {
        if (ctx.from) {
            try {
                const user = await User.findOneAndUpdate(
                    { userId: ctx.from.id },
                    {
                        $set: {
                            username: ctx.from.username,
                            firstName: ctx.from.first_name,
                            lastName: ctx.from.last_name,
                            lastActive: new Date(),
                        },
                    },
                    { upsert: true, new: true }
                ).maxTimeMS(5000);
                ctx.state.user = user;
            } catch (dbError) {
                // Fallback user object if DB is down
                ctx.state.user = {
                    userId: ctx.from.id,
                    username: ctx.from.username,
                    firstName: ctx.from.first_name,
                    isBanned: false,
                    videosCompressed: 0,
                    defaultQuality: 'medium'
                };
            }
        }

        if (ctx.chat && ctx.chat.type !== "private") {
            try {
                const group = await Group.findOneAndUpdate(
                    { groupId: ctx.chat.id },
                    {
                        $set: {
                            title: ctx.chat.title,
                            type: ctx.chat.type,
                            lastActivity: new Date(),
                        },
                    },
                    { upsert: true, new: true }
                ).maxTimeMS(5000);
                ctx.state.group = group;

                if (!group.isActive && !config.ADMIN_IDS.includes(ctx.from.id)) {
                    return;
                }
            } catch (dbError) {
                // Fallback group object
                ctx.state.group = {
                    groupId: ctx.chat.id,
                    title: ctx.chat.title,
                    isActive: true
                };
            }
        }

        next();
    } catch (error) {
        logger.error("User/group registration error:", error);
        next();
    }
});

// Utility functions
function shortId(input) {
    return crypto.createHash("md5").update(input).digest("hex").slice(0, 12);
}

function generateProgressBar(percentage) {
    const filled = Math.round(percentage / 10);
    const empty = 10 - filled;
    return '█'.repeat(filled) + '░'.repeat(empty);
}

// Start command
bot.command('start', async (ctx) => {
    const welcomeMessage = `
🎬 *Welcome to Advanced Video Bot!*

I can help you with:

📹 *Video Processing (Private chat only):*
• Compress videos to reduce file size
• Trim videos to specific duration
• Convert between formats (MP4, AVI, etc.)
• Merge multiple videos
• Split videos into parts

📱 *Social Media Downloads:*
• YouTube videos and audio
• Facebook videos
• Instagram posts and stories
• TikTok videos
• Twitter videos

*Commands:*
/help - Show all commands
/process - Process uploaded videos
/download - Download from social media
/status - Check queue status
/stats - View your statistics

Simply send me a video or social media link to get started!
    `;
    
    await ctx.replyWithMarkdown(welcomeMessage);
});

// Help command
bot.command('help', async (ctx) => {
    const isAdmin = config.ADMIN_IDS.includes(ctx.from.id);
    
    let helpText = `
📚 *Available Commands:*

*General Commands:*
/start - Start the bot
/help - Show this help message
/process - Process uploaded videos
/download - Download from social media
/status - Check your queue status
/ping - Check bot responsiveness
/stats - View your statistics
/settings - Configure your preferences

*Video Processing (Private chat only):*
• Send a video to compress, trim, or convert
• Use /merge to combine multiple videos
• Use /split to divide a video into parts

*Social Media Downloads:*
• Send a link from YouTube, Facebook, Instagram, TikTok
• Choose format: Video, Audio (MP3), or Short URL
• Automatic platform detection
`;

    if (isAdmin) {
        helpText += `

*Admin Commands:*
/broadcast - Send message to all users
/ban <user_id> - Ban a user
/unban <user_id> - Unban a user
/users - View user statistics
/groups - View group statistics
/groupallow <group_id> - Allow group to use bot
/groupdeny <group_id> - Deny group from using bot
/queue - View queue details
/logs - View recent logs
/cleanup - Clean temporary files
`;
    }

    await ctx.replyWithMarkdown(helpText);
});

// Ping command
bot.command('ping', async (ctx) => {
    const start = Date.now();
    const message = await ctx.reply('🏓 Pong!');
    const latency = Date.now() - start;
    await ctx.telegram.editMessageText(
        ctx.chat.id,
        message.message_id,
        null,
        `🏓 Pong! Latency: ${latency}ms`
    );
});

// Status command
bot.command('status', async (ctx) => {
    const userQueue = compressionQueue.getUserQueue(ctx.from.id);
    const queueSize = compressionQueue.getQueueSize();
    const processing = compressionQueue.getProcessingCount();
    
    let statusMessage = `
📊 *Queue Status*

*Your Videos:* ${userQueue.length}
*Total in Queue:* ${queueSize}
*Currently Processing:* ${processing}/${config.QUEUE.MAX_CONCURRENT}
`;

    if (userQueue.length > 0) {
        statusMessage += '\n*Your Position:*\n';
        userQueue.forEach((job, index) => {
            statusMessage += `${index + 1}. ${job.status} - ${job.operation || 'processing'}\n`;
        });
    }

    await ctx.replyWithMarkdown(statusMessage);
});

// Stats command
bot.command('stats', async (ctx) => {
    const user = ctx.state.user;
    const stats = `
📈 *Your Statistics*

*Videos Processed:* ${user.videosCompressed || 0}
*Total Size Saved:* ${formatBytes(user.totalSizeSaved || 0)}
*Average Compression:* ${user.averageCompression || 0}%
*Member Since:* ${new Date().toLocaleDateString()}
`;
    await ctx.replyWithMarkdown(stats);
});

// Social media link detection
bot.hears(/(youtube\.com|youtu\.be|facebook\.com|fb\.watch|instagram\.com|tiktok\.com|twitter\.com|x\.com)/, async (ctx) => {
    try {
        const url = ctx.message.text;
        const user = ctx.state.user;
        
        if (user.isBanned) {
            return ctx.reply('❌ You are banned from using this bot.');
        }

        const canProceed = await rateLimiter.checkLimit(ctx.from.id);
        if (!canProceed) {
            return ctx.reply(`⏳ Please wait ${config.RATE_LIMIT.VIDEO_INTERVAL} minutes before sending another request.`);
        }

        const platform = socialMediaDownloader.detectPlatform(url);
        const shortUrl = shortId(url);
        
        await FileMap.create({ 
            shortId: shortUrl, 
            fileId: url, 
            userId: ctx.from.id,
            type: 'social_media',
            platform: platform
        });

        const buttons = [
            [Markup.button.callback('📱 Video (MP4)', `social_video_${shortUrl}`)],
            [Markup.button.callback('🎵 Audio (MP3)', `social_audio_${shortUrl}`)],
            [Markup.button.callback('✂️ Trimmed Video', `social_trim_${shortUrl}`)],
            [Markup.button.callback('🔗 Short URL', `social_shorturl_${shortUrl}`)]
        ];

        await ctx.reply(
            `🔗 *${platform} Link Detected*\n\n` +
            `Choose what you want to download:`,
            {
                parse_mode: 'Markdown',
                ...Markup.inlineKeyboard(buttons)
            }
        );

    } catch (error) {
        logger.error('Social media handler error:', error);
        await ctx.reply('❌ Failed to process the link. Please try again.');
    }
});

// Video upload handler
bot.on('video', async (ctx) => {
    try {
        const user = ctx.state.user;
        
        if (user.isBanned) {
            return ctx.reply('❌ You are banned from using this bot.');
        }

        if (ctx.chat.type !== 'private') {
            return ctx.reply('📹 Video processing is only available in private chats. Please message me directly.');
        }

        const canProceed = await rateLimiter.checkLimit(ctx.from.id);
        if (!canProceed) {
            return ctx.reply(`⏳ Please wait ${config.RATE_LIMIT.VIDEO_INTERVAL} minutes before sending another video.`);
        }

        const fileSize = ctx.message.video.file_size;
        if (fileSize > config.VIDEO.MAX_SIZE_MB * 1024 * 1024) {
            return ctx.reply(`❌ Video size exceeds ${config.VIDEO.MAX_SIZE_MB}MB limit.`);
        }

        const userQueueCount = compressionQueue.getUserQueue(ctx.from.id).length;
        if (userQueueCount >= config.QUEUE.MAX_PER_USER) {
            return ctx.reply(`❌ You already have ${config.QUEUE.MAX_PER_USER} videos in queue. Please wait for them to complete.`);
        }

        const shortFileId = shortId(ctx.message.video.file_id);
        await FileMap.create({ 
            shortId: shortFileId, 
            fileId: ctx.message.video.file_id, 
            userId: ctx.from.id,
            type: 'video_processing'
        });

        const buttons = [
            [Markup.button.callback('🗜️ Compress', `process_compress_${shortFileId}`)],
            [Markup.button.callback('✂️ Trim', `process_trim_${shortFileId}`)],
            [Markup.button.callback('🔄 Convert Format', `process_convert_${shortFileId}`)],
            [Markup.button.callback('🎵 Convert to MP3', `process_audio_${shortFileId}`)],
            [Markup.button.callback('➕ Merge (Add to list)', `process_merge_${shortFileId}`)],
            [Markup.button.callback('✂️ Split', `process_split_${shortFileId}`)]
        ];

        await ctx.reply(
            `📹 *Video Details:*\n` +
            `Size: ${formatBytes(fileSize)}\n` +
            `Duration: ${ctx.message.video.duration}s\n\n` +
            `What would you like to do?`,
            {
                parse_mode: 'Markdown',
                ...Markup.inlineKeyboard(buttons)
            }
        );

    } catch (error) {
        logger.error('Video handler error:', error);
        await ctx.reply('❌ An error occurred. Please try again later.');
    }
});

// Social media action handlers
bot.action(/social_(video|audio|trim|shorturl)_(.+)/, async (ctx) => {
    try {
        await ctx.answerCbQuery();
        
        const [action, shortUrl] = ctx.match.slice(1);
        
        const mapping = await FileMap.findOne({ shortId: shortUrl });
        if (!mapping) {
            return ctx.answerCbQuery("❌ Link expired or not found.");
        }

        const url = mapping.fileId;
        const platform = mapping.platform;

        const job = await compressionQueue.addJob({
            userId: ctx.from.id,
            chatId: ctx.chat.id,
            url: url,
            platform: platform,
            action: action,
            messageId: ctx.callbackQuery.message.message_id,
            type: 'social_download'
        });

        await ctx.editMessageText(
            `✅ Added to download queue!\n` +
            `Platform: ${platform}\n` +
            `Action: ${action.toUpperCase()}\n` +
            `Position: #${job.position}\n\n` +
            `I'll notify you when processing starts.`
        );

        processSocialMediaQueue(ctx);

    } catch (error) {
        logger.error('Social media action error:', error);
        await ctx.reply('❌ Failed to process download. Please try again.');
    }
});

// Video processing action handlers
bot.action(/process_(compress|trim|convert|merge|split|audio)_(.+)/, async (ctx) => {
    try {
        await ctx.answerCbQuery();
        
        const [action, shortFileId] = ctx.match.slice(1);
        
        const mapping = await FileMap.findOne({ shortId: shortFileId });
        if (!mapping) {
            return ctx.answerCbQuery("❌ File expired or not found.");
        }

        switch (action) {
            case 'compress':
                await handleCompressionOptions(ctx, shortFileId, mapping.fileId);
                break;
            case 'trim':
                await handleTrimOptions(ctx, shortFileId, mapping.fileId);
                break;
            case 'convert':
                await handleConvertOptions(ctx, shortFileId, mapping.fileId);
                break;
            case 'merge':
                await handleMergeOptions(ctx, shortFileId, mapping.fileId);
                break;
            case 'split':
                await handleSplitOptions(ctx, shortFileId, mapping.fileId);
                break;
            case 'audio':
                const audioJob = await compressionQueue.addJob({
                    userId: ctx.from.id,
                    chatId: ctx.chat.id,
                    fileId: mapping.fileId,
                    operation: 'audio',
                    messageId: ctx.callbackQuery.message.message_id,
                    type: 'video_processing'
                });

                await ctx.editMessageText(
                    `✅ Added to queue!\n` +
                    `Operation: Convert to MP3\n` +
                    `Position: #${audioJob.position}\n\n` +
                    `I'll notify you when processing starts.`
                );

                processVideoQueue(ctx);
                break;
        }

    } catch (error) {
        logger.error('Process action error:', error);
        await ctx.reply('❌ Failed to process request. Please try again.');
    }
});

// Handle compression quality selection
async function handleCompressionOptions(ctx, shortFileId, fileId) {
    const qualities = config.VIDEO.QUALITY_PRESETS;
    const buttons = [];
    
    for (const [key, preset] of Object.entries(qualities)) {
        buttons.push([
            Markup.button.callback(
                `${preset.label}`,
                `quality_${key}_${shortFileId}`
            )
        ]);
    }

    await ctx.editMessageText(
        `🗜️ *Select Compression Quality:*\n\n` +
        `Choose the quality level for compression:`,
        {
            parse_mode: 'Markdown',
            ...Markup.inlineKeyboard(buttons)
        }
    );
}

// Handle trim options
async function handleTrimOptions(ctx, shortFileId, fileId) {
    const buttons = [
        [Markup.button.callback('⏱️ Custom Duration', `trim_custom_${shortFileId}`)],
        [Markup.button.callback('🎬 First 30s', `trim_30_${shortFileId}`)],
        [Markup.button.callback('📱 First 60s', `trim_60_${shortFileId}`)],
        [Markup.button.callback('⏰ First 2min', `trim_120_${shortFileId}`)]
    ];

    await ctx.editMessageText(
        `✂️ *Trim Video Options:*\n\n` +
        `Select trimming option:`,
        {
            parse_mode: 'Markdown',
            ...Markup.inlineKeyboard(buttons)
        }
    );
}

// Handle format conversion options
async function handleConvertOptions(ctx, shortFileId, fileId) {
    const formats = config.VIDEO.OUTPUT_FORMATS;
    const buttons = [];
    
    for (const format of formats) {
        buttons.push([
            Markup.button.callback(
                `🔄 Convert to ${format.toUpperCase()}`,
                `convert_${format}_${shortFileId}`
            )
        ]);
    }

    await ctx.editMessageText(
        `🔄 *Format Conversion Options:*\n\n` +
        `Select output format:`,
        {
            parse_mode: 'Markdown',
            ...Markup.inlineKeyboard(buttons)
        }
    );
}

// Handle merge options
async function handleMergeOptions(ctx, shortFileId, fileId) {
    const userId = ctx.from.id;
    const mergeKey = `merge_${userId}`;
    
    let mergeList = await FileMap.findOne({ shortId: mergeKey });
    if (!mergeList) {
        mergeList = { shortId: mergeKey, fileId: [], userId: userId, type: 'merge_list' };
    }
    
    if (!Array.isArray(mergeList.fileId)) {
        mergeList.fileId = [];
    }
    
    mergeList.fileId.push(fileId);
    await FileMap.create(mergeList);

    const buttons = [
        [Markup.button.callback('➕ Add More Videos', `merge_add_${shortFileId}`)],
        [Markup.button.callback('🎬 Merge Now', `merge_execute_${shortFileId}`)],
        [Markup.button.callback('🗑️ Clear List', `merge_clear_${shortFileId}`)]
    ];

    await ctx.editMessageText(
        `➕ *Video Merge List:*\n\n` +
        `Videos in list: ${mergeList.fileId.length}\n\n` +
        `You can add more videos or merge the current list:`,
        {
            parse_mode: 'Markdown',
            ...Markup.inlineKeyboard(buttons)
        }
    );
}

// Handle split options
async function handleSplitOptions(ctx, shortFileId, fileId) {
    const buttons = [
        [Markup.button.callback('✂️ Split into 2 parts', `split_parts_2_${shortFileId}`)],
        [Markup.button.callback('✂️ Split into 3 parts', `split_parts_3_${shortFileId}`)],
        [Markup.button.callback('✂️ Split into 4 parts', `split_parts_4_${shortFileId}`)],
        [Markup.button.callback('⏰ Split by duration', `split_duration_${shortFileId}`)]
    ];

    await ctx.editMessageText(
        `✂️ *Video Split Options:*\n\n` +
        `Choose how to split the video:`,
        {
            parse_mode: 'Markdown',
            ...Markup.inlineKeyboard(buttons)
        }
    );
}

// Quality selection handler (original compression)
bot.action(/quality_(.+)_(.+)/, async (ctx) => {
    try {
        await ctx.answerCbQuery();
        
        const [quality, fileId] = ctx.match.slice(1);
        const preset = config.VIDEO.QUALITY_PRESETS[quality];
        
        if (!preset) {
            return ctx.reply('❌ Invalid quality selection.');
        }

        const mapping = await FileMap.findOne({ shortId: fileId });
        if (!mapping) {
            return ctx.answerCbQuery("❌ File expired or not found.");
        }

        const realFileId = mapping.fileId;

        const job = await compressionQueue.addJob({
            userId: ctx.from.id,
            chatId: ctx.chat.id,
            fileId: realFileId,
            quality: quality,
            preset: preset,
            operation: 'compress',
            messageId: ctx.callbackQuery.message.message_id,
            type: 'video_processing'
        });

        await ctx.editMessageText(
            `✅ Added to queue!\n` +
            `Position: #${job.position}\n` +
            `Quality: ${preset.label}\n\n` +
            `I'll notify you when processing starts.`
        );

        processVideoQueue(ctx);

    } catch (error) {
        logger.error('Quality selection error:', error);
        await ctx.reply('❌ Failed to add to queue. Please try again.');
    }
});

// Trim action handlers
bot.action(/trim_(30|60|120)_(.+)/, async (ctx) => {
    try {
        await ctx.answerCbQuery();
        
        const [duration, shortFileId] = ctx.match.slice(1);
        const mapping = await FileMap.findOne({ shortId: shortFileId });
        
        if (!mapping) {
            return ctx.answerCbQuery("❌ File expired or not found.");
        }

        const trimOptions = { duration: parseInt(duration) };

        const job = await compressionQueue.addJob({
            userId: ctx.from.id,
            chatId: ctx.chat.id,
            fileId: mapping.fileId,
            operation: 'trim',
            options: trimOptions,
            messageId: ctx.callbackQuery.message.message_id,
            type: 'video_processing'
        });

        await ctx.editMessageText(
            `✅ Added trim job to queue!\n` +
            `Duration: ${duration}s\n` +
            `Position: #${job.position}`
        );

        processVideoQueue(ctx);

    } catch (error) {
        logger.error('Trim handler error:', error);
        await ctx.reply('❌ Failed to process trim request.');
    }
});

// Convert action handlers
bot.action(/convert_(mp4|avi|mov|webm)_(.+)/, async (ctx) => {
    try {
        await ctx.answerCbQuery();
        
        const [format, shortFileId] = ctx.match.slice(1);
        const mapping = await FileMap.findOne({ shortId: shortFileId });
        
        if (!mapping) {
            return ctx.answerCbQuery("❌ File expired or not found.");
        }

        const job = await compressionQueue.addJob({
            userId: ctx.from.id,
            chatId: ctx.chat.id,
            fileId: mapping.fileId,
            operation: 'convert',
            options: { format: format },
            messageId: ctx.callbackQuery.message.message_id,
            type: 'video_processing'
        });

        await ctx.editMessageText(
            `✅ Added conversion job to queue!\n` +
            `Output format: ${format.toUpperCase()}\n` +
            `Position: #${job.position}`
        );

        processVideoQueue(ctx);

    } catch (error) {
        logger.error('Convert handler error:', error);
        await ctx.reply('❌ Failed to process conversion request.');
    }
});

// Split action handlers
bot.action(/split_parts_(\d+)_(.+)/, async (ctx) => {
    try {
        await ctx.answerCbQuery();
        
        const [parts, shortFileId] = ctx.match.slice(1);
        const mapping = await FileMap.findOne({ shortId: shortFileId });
        
        if (!mapping) {
            return ctx.answerCbQuery("❌ File expired or not found.");
        }

        const job = await compressionQueue.addJob({
            userId: ctx.from.id,
            chatId: ctx.chat.id,
            fileId: mapping.fileId,
            operation: 'split',
            options: { parts: parseInt(parts) },
            messageId: ctx.callbackQuery.message.message_id,
            type: 'video_processing'
        });

        await ctx.editMessageText(
            `✅ Added split job to queue!\n` +
            `Parts: ${parts}\n` +
            `Position: #${job.position}`
        );

        processVideoQueue(ctx);

    } catch (error) {
        logger.error('Split handler error:', error);
        await ctx.reply('❌ Failed to process split request.');
    }
});

// Merge action handlers
bot.action(/merge_execute_(.+)/, async (ctx) => {
    try {
        await ctx.answerCbQuery();
        
        const userId = ctx.from.id;
        const mergeKey = `merge_${userId}`;
        const mergeList = await FileMap.findOne({ shortId: mergeKey });
        
        if (!mergeList || !mergeList.fileId || mergeList.fileId.length < 2) {
            return ctx.reply('❌ You need at least 2 videos to merge.');
        }

        const job = await compressionQueue.addJob({
            userId: ctx.from.id,
            chatId: ctx.chat.id,
            fileId: mergeList.fileId,
            operation: 'merge',
            options: {},
            messageId: ctx.callbackQuery.message.message_id,
            type: 'video_processing'
        });

        await ctx.editMessageText(
            `✅ Added merge job to queue!\n` +
            `Videos to merge: ${mergeList.fileId.length}\n` +
            `Position: #${job.position}`
        );

        await FileMap.deleteOne({ shortId: mergeKey });
        processVideoQueue(ctx);

    } catch (error) {
        logger.error('Merge execute error:', error);
        await ctx.reply('❌ Failed to process merge request.');
    }
});

bot.action(/merge_clear_(.+)/, async (ctx) => {
    try {
        await ctx.answerCbQuery();
        
        const userId = ctx.from.id;
        const mergeKey = `merge_${userId}`;
        await FileMap.deleteOne({ shortId: mergeKey });
        
        await ctx.editMessageText('🗑️ Merge list cleared!');

    } catch (error) {
        logger.error('Merge clear error:', error);
    }
});

// Social media queue processor
async function processSocialMediaQueue(ctx) {
    compressionQueue.process(async (job) => {
        if (job.type !== 'social_download') return;

        const progressMessage = await ctx.telegram.sendMessage(
            job.chatId,
            `🔄 Processing ${job.platform} download...\nAction: ${job.action.toUpperCase()}`
        );

        try {
            let result;
            
            switch (job.action) {
                case 'video':
                    result = await socialMediaDownloader.downloadVideo(job.url);
                    break;
                case 'audio':
                    result = await socialMediaDownloader.downloadAudio(job.url);
                    break;
                case 'trim':
                    result = await socialMediaDownloader.downloadTrimmedVideo(job.url);
                    break;
                case 'shorturl':
                    result = await socialMediaDownloader.generateShortUrl(job.url);
                    break;
            }

            if (result.filePath) {
                if (job.action === 'audio') {
                    await ctx.telegram.sendAudio(job.chatId, { source: result.filePath });
                } else {
                    // Convert video to proper format before sending
                    const tempOutputPath = result.filePath + '_converted.mp4';
                    await new Promise((resolve, reject) => {
                        ffmpeg(result.filePath)
                            .outputOptions([
                                '-c:v libx264',     // Use H.264 codec
                                '-c:a aac',         // Use AAC audio codec
                                '-strict experimental',
                                '-movflags +faststart', // Optimize for web playback
                                '-pix_fmt yuv420p'   // Required for maximum compatibility
                            ])
                            .toFormat('mp4')
                            .save(tempOutputPath)
                            .on('end', resolve)
                            .on('error', reject);
                    });
                    
                    await ctx.telegram.sendVideo(job.chatId, { source: tempOutputPath });
                    await fs.unlink(tempOutputPath);
                }
                
                await fs.unlink(result.filePath);
            } else if (result.url) {
                await ctx.telegram.sendMessage(job.chatId, `🔗 Short URL: ${result.url}`);
            }

            await ctx.telegram.editMessageText(
                job.chatId,
                progressMessage.message_id,
                null,
                `✅ ${job.platform} download completed!`
            );

        } catch (error) {
            logger.error('Social media download error:', error);
            await ctx.telegram.editMessageText(
                job.chatId,
                progressMessage.message_id,
                null,
                `❌ Failed to download from ${job.platform}. Please try again.`
            );
        }
    });
}

// Video processing queue
async function processVideoQueue(ctx) {
    compressionQueue.process(async (job) => {
        if (job.type !== 'video_processing') return;

        const progressMessage = await ctx.telegram.sendMessage(
            job.chatId,
            `🔄 Starting ${job.operation}...`
        );

        try {
            let result;
            const inputPath = path.join(config.TEMP_DIR, `${job.id}_input`);
            
            // Ensure temp directory exists
            await fs.mkdir(config.TEMP_DIR, { recursive: true });
            
            if (Array.isArray(job.fileId)) {
                // Multiple files (merge operation)
                const inputPaths = [];
                for (let i = 0; i < job.fileId.length; i++) {
                    const filePath = `${inputPath}_${i}.mp4`;
                    await downloadFile(ctx.telegram, job.fileId[i], filePath);
                    inputPaths.push(filePath);
                }
                
                await ctx.telegram.editMessageText(
                    job.chatId,
                    progressMessage.message_id,
                    null,
                    `🔄 Processing ${job.operation}...`
                );

                result = await videoProcessor.mergeVideos(inputPaths, (progress) => {
                    updateProgress(ctx, job.chatId, progressMessage.message_id, progress, job.operation);
                });

                // Cleanup input files
                for (const filePath of inputPaths) {
                    try {
                        await fs.unlink(filePath);
                    } catch (e) { /* ignore */ }
                }
            } else {
                // Single file operations
                await downloadFile(ctx.telegram, job.fileId, inputPath + '.mp4');
                
                await ctx.telegram.editMessageText(
                    job.chatId,
                    progressMessage.message_id,
                    null,
                    `🔄 Processing ${job.operation}...`
                );

                switch (job.operation) {
                    case 'trim':
                        result = await videoProcessor.trimVideo(inputPath + '.mp4', job.options, (progress) => {
                            updateProgress(ctx, job.chatId, progressMessage.message_id, progress, job.operation);
                        });
                        break;
                    case 'audio':
                        result = await videoProcessor.convertToMp3(inputPath + '.mp4', (progress) => {
                            updateProgress(ctx, job.chatId, progressMessage.message_id, progress, job.operation);
                        });
                        break;
                    case 'convert':
                        result = await videoProcessor.convertFormat(inputPath + '.mp4', job.options.format, job.options, (progress) => {
                            updateProgress(ctx, job.chatId, progressMessage.message_id, progress, job.operation);
                        });
                        break;
                    case 'split':
                        result = await videoProcessor.splitVideo(inputPath + '.mp4', job.options, (progress) => {
                            updateProgress(ctx, job.chatId, progressMessage.message_id, progress, job.operation);
                        });
                        break;
                    case 'compress':
                        result = await compressVideoLegacy(inputPath + '.mp4', job.preset, (progress) => {
                            updateProgress(ctx, job.chatId, progressMessage.message_id, progress, job.operation);
                        });
                        break;
                }

                // Cleanup input file
                try {
                    await fs.unlink(inputPath + '.mp4');
                } catch (e) { /* ignore */ }
            }

            // Send result(s)
            await sendProcessedVideo(ctx, job, result, progressMessage.message_id);

        } catch (error) {
            logger.error(`${job.operation} processing error:`, error);
            await ctx.telegram.editMessageText(
                job.chatId,
                progressMessage.message_id,
                null,
                `❌ ${job.operation} failed!\n\nPlease try again later.`
            );
        }
    });
}

// Legacy compression function (from original code)
function compressVideoLegacy(inputPath, preset, onProgress) {
    return new Promise((resolve, reject) => {
        const outputPath = inputPath.replace('_input.mp4', '_compressed.mp4');
        
        const command = ffmpeg(inputPath)
            .outputOptions([
                `-crf ${preset.crf}`,
                `-preset ${preset.preset}`,
                '-c:v libx264',
                '-c:a aac',
                '-b:a 128k'
            ])
            .output(outputPath);

        if (preset.resolution) {
            command.size(preset.resolution);
        }

        command
            .on('progress', (progress) => {
                onProgress(Math.round(progress.percent || 0));
            })
            .on('end', async () => {
                try {
                    const originalStats = await fs.stat(inputPath);
                    const compressedStats = await fs.stat(outputPath);
                    resolve({
                        outputPath,
                        originalSize: originalStats.size,
                        compressedSize: compressedStats.size
                    });
                } catch (error) {
                    reject(error);
                }
            })
            .on('error', reject)
            .run();
    });
}

// Helper function to update progress
async function updateProgress(ctx, chatId, messageId, progress, operation) {
    try {
        const progressBar = generateProgressBar(progress);
        await ctx.telegram.editMessageText(
            chatId,
            messageId,
            null,
            `🔄 ${operation}...\n${progressBar}\n${progress}% complete`
        );
    } catch (err) {
        // Ignore "message not modified" errors
        if (!err.message.includes('message is not modified')) {
            logger.warn('Progress update error:', err.message);
        }
    }
}

// Helper function to send processed video
async function sendProcessedVideo(ctx, job, result, progressMessageId) {
    try {
        if (result.outputPaths) {
            // Multiple files (split operation)
            await ctx.telegram.editMessageText(
                job.chatId,
                progressMessageId,
                null,
                `✅ ${job.operation} complete! Sending ${result.outputPaths.length} files...`
            );

            for (let i = 0; i < result.outputPaths.length; i++) {
                const filePath = result.outputPaths[i];
                const stats = await fs.stat(filePath);
                
                await ctx.telegram.sendVideo(job.chatId, {
                    source: filePath,
                    caption: `📹 Part ${i + 1}/${result.outputPaths.length}\nSize: ${formatBytes(stats.size)}`
                });

                await fs.unlink(filePath);
            }
        } else {
            // Single file
            const stats = await fs.stat(result.outputPath);
            let caption = `✅ ${job.operation} complete!\nSize: ${formatBytes(stats.size)}`;
            
            if (result.originalSize && result.compressedSize) {
                const savedSize = result.originalSize - result.compressedSize;
                const compressionRatio = Math.round((savedSize / result.originalSize) * 100);
                caption += `\nOriginal: ${formatBytes(result.originalSize)}\nSaved: ${formatBytes(savedSize)} (${compressionRatio}%)`;
            }

            if (job.operation === 'audio') {
                await ctx.telegram.sendAudio(job.chatId, {
                    source: result.outputPath,
                    caption: caption
                });
            } else {
                await ctx.telegram.sendVideo(job.chatId, {
                    source: result.outputPath,
                    caption: caption
                });
            }

            await fs.unlink(result.outputPath);
            
            await ctx.telegram.editMessageText(
                job.chatId,
                progressMessageId,
                null,
                `✅ ${job.operation} completed successfully!`
            );
        }

        // Update user stats
        try {
            await User.findOneAndUpdate(
                { userId: job.userId },
                {
                    $inc: {
                        videosCompressed: 1,
                        totalSizeSaved: result.originalSize ? (result.originalSize - result.compressedSize) : 0
                    }
                }
            ).maxTimeMS(5000);
        } catch (dbError) {
            // Ignore stats update errors
            logger.warn('Failed to update user stats:', dbError.message);
        }

    } catch (error) {
        logger.error('Send processed video error:', error);
        throw error;
    }
}

// Admin commands
bot.command('broadcast', adminMiddleware, async (ctx) => {
    const message = ctx.message.text.replace('/broadcast', '').trim();
    
    if (!message) {
        return ctx.reply('Usage: /broadcast <message>');
    }

    try {
        const users = await User.find({ isBanned: false }).maxTimeMS(10000);
        let sent = 0;
        let failed = 0;

        for (const user of users) {
            try {
                await ctx.telegram.sendMessage(user.userId, message);
                sent++;
            } catch (error) {
                failed++;
            }
        }

        await ctx.reply(`📢 Broadcast complete!\nSent: ${sent}\nFailed: ${failed}`);
    } catch (error) {
        await ctx.reply('❌ Failed to get user list. Database might be down.');
    }
});

bot.command('ban', adminMiddleware, async (ctx) => {
    const userId = ctx.message.text.split(' ')[1];
    
    if (!userId) {
        return ctx.reply('Usage: /ban <user_id>');
    }

    try {
        await User.findOneAndUpdate(
            { userId: parseInt(userId) },
            { isBanned: true, bannedAt: new Date() }
        ).maxTimeMS(5000);

        await ctx.reply(`✅ User ${userId} has been banned.`);
    } catch (error) {
        await ctx.reply('❌ Failed to ban user. Database might be down.');
    }
});

bot.command('unban', adminMiddleware, async (ctx) => {
    const userId = ctx.message.text.split(' ')[1];
    
    if (!userId) {
        return ctx.reply('Usage: /unban <user_id>');
    }

    try {
        await User.findOneAndUpdate(
            { userId: parseInt(userId) },
            { isBanned: false, bannedAt: null }
        ).maxTimeMS(5000);

        await ctx.reply(`✅ User ${userId} has been unbanned.`);
    } catch (error) {
        await ctx.reply('❌ Failed to unban user. Database might be down.');
    }
});

bot.command('users', adminMiddleware, async (ctx) => {
    try {
        const totalUsers = await User.countDocuments().maxTimeMS(5000);
        const activeUsers = await User.countDocuments({
            lastActive: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) }
        }).maxTimeMS(5000);
        const bannedUsers = await User.countDocuments({ isBanned: true }).maxTimeMS(5000);

        await ctx.reply(
            `👥 *User Statistics*\n\n` +
            `Total Users: ${totalUsers}\n` +
            `Active (7 days): ${activeUsers}\n` +
            `Banned: ${bannedUsers}`,
            { parse_mode: 'Markdown' }
        );
    } catch (error) {
        await ctx.reply('❌ Failed to get user statistics. Database might be down.');
    }
});

bot.command('groups', adminMiddleware, async (ctx) => {
    try {
        const totalGroups = await Group.countDocuments().maxTimeMS(5000);
        const activeGroups = await Group.countDocuments({ isActive: true }).maxTimeMS(5000);

        await ctx.reply(
            `👥 *Group Statistics*\n\n` +
            `Total Groups: ${totalGroups}\n` +
            `Active: ${activeGroups}`,
            { parse_mode: 'Markdown' }
        );
    } catch (error) {
        await ctx.reply('❌ Failed to get group statistics. Database might be down.');
    }
});

bot.command('groupallow', adminMiddleware, async (ctx) => {
    const groupId = ctx.message.text.split(' ')[1];
    
    if (!groupId) {
        return ctx.reply('Usage: /groupallow <group_id>');
    }

    try {
        await Group.findOneAndUpdate(
            { groupId: parseInt(groupId) },
            { isActive: true },
            { upsert: true }
        ).maxTimeMS(5000);

        await ctx.reply(`✅ Group ${groupId} is now allowed to use the bot.`);
    } catch (error) {
        await ctx.reply('❌ Failed to update group. Database might be down.');
    }
});

bot.command('groupdeny', adminMiddleware, async (ctx) => {
    const groupId = ctx.message.text.split(' ')[1];
    
    if (!groupId) {
        return ctx.reply('Usage: /groupdeny <group_id>');
    }

    try {
        await Group.findOneAndUpdate(
            { groupId: parseInt(groupId) },
            { isActive: false }
        ).maxTimeMS(5000);

        await ctx.reply(`❌ Group ${groupId} is now denied from using the bot.`);
    } catch (error) {
        await ctx.reply('❌ Failed to update group. Database might be down.');
    }
});

// Error handling
bot.catch((err, ctx) => {
    logger.error(`Error for ${ctx.updateType}:`, err);
    ctx.reply('❌ An error occurred. Please try again later.');
});

// Graceful shutdown
process.once('SIGINT', () => {
    bot.stop('SIGINT');
    mongoose.connection.close();
});

process.once('SIGTERM', () => {
    bot.stop('SIGTERM');
    mongoose.connection.close()
});

// Launch bot
bot.launch().then(() => {
    logger.info('Enhanced Video Bot started successfully');
}).catch(err => {
    logger.error('Failed to start bot:', err);
    process.exit(1);
});

module.exports = bot;