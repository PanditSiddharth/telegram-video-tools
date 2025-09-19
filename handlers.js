// Enhanced handlers for the bot - handlers.js
const { Markup } = require('telegraf');
const fs = require('fs').promises;
const path = require('path');
const config = require('./config');
const logger = require('./utils/logger');
const FileMap = require('./memory');
const VideoProcessor = require('./utils/videoProcessor');
const { formatBytes } = require('./utils/helpers');

const videoProcessor = new VideoProcessor();

// Handle trim options selection
async function handleTrimOptions(ctx, shortFileId, fileId) {
    const buttons = [
        [Markup.button.callback('⏱️ Custom Duration', `trim_custom_${shortFileId}`)],
        [Markup.button.callback('🎬 First 30s', `trim_30_${shortFileId}`)],
        [Markup.button.callback('📱 First 60s', `trim_60_${shortFileId}`)],
        [Markup.button.callback('⏰ First 2min', `trim_120_${shortFileId}`)],
        [Markup.button.callback('🔄 Last 30s', `trim_last_30_${shortFileId}`)]
    ];

    await ctx.editMessageText(
        `✂️ *Trim Video Options:*\n\n` +
        `Select how you want to trim the video:`,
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
    // Store video in merge list
    const userId = ctx.from.id;
    const mergeKey = `merge_${userId}`;
    
    let mergeList = await FileMap.findOne({ shortId: mergeKey });
    if (!mergeList) {
        mergeList = { shortId: mergeKey, fileId: [], userId: userId, type: 'merge_list' };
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
        [Markup.button.callback('⏰ Split by duration', `split_duration_${shortFileId}`)],
        [Markup.button.callback('🎯 Custom split', `split_custom_${shortFileId}`)]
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

// Trim action handlers
function registerTrimHandlers(bot, compressionQueue) {
    // Handle trim duration selections
    bot.action(/trim_(30|60|120|last_30)_(.+)/, async (ctx) => {
        try {
            await ctx.answerCbQuery();
            
            const [duration, shortFileId] = ctx.match.slice(1);
            const mapping = await FileMap.findOne({ shortId: shortFileId });
            
            if (!mapping) {
                return ctx.answerCbQuery("❌ File expired or not found.");
            }

            let trimOptions = {};
            switch (duration) {
                case '30':
                    trimOptions = { duration: 30 };
                    break;
                case '60':
                    trimOptions = { duration: 60 };
                    break;
                case '120':
                    trimOptions = { duration: 120 };
                    break;
                case 'last_30':
                    // Will need to get video duration first
                    trimOptions = { duration: 30, fromEnd: true };
                    break;
            }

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

            processVideoQueue(ctx, compressionQueue);

        } catch (error) {
            logger.error('Trim handler error:', error);
            await ctx.reply('❌ Failed to process trim request.');
        }
    });

    // Handle custom trim duration
    bot.action(/trim_custom_(.+)/, async (ctx) => {
        await ctx.answerCbQuery();
        await ctx.reply(
            'Send me the trim duration in seconds (e.g., "45" for 45 seconds)\n' +
            'Or send start and duration separated by comma (e.g., "10,30" to trim from 10s to 40s)'
        );
        
        // Store the shortFileId for later use
        ctx.session.awaitingTrimInput = ctx.match[1];
    });
}

// Convert action handlers
function registerConvertHandlers(bot, compressionQueue) {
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

            processVideoQueue(ctx, compressionQueue);

        } catch (error) {
            logger.error('Convert handler error:', error);
            await ctx.reply('❌ Failed to process conversion request.');
        }
    });
}

// Split action handlers
function registerSplitHandlers(bot, compressionQueue) {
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

            processVideoQueue(ctx, compressionQueue);

        } catch (error) {
            logger.error('Split handler error:', error);
            await ctx.reply('❌ Failed to process split request.');
        }
    });

    bot.action(/split_duration_(.+)/, async (ctx) => {
        await ctx.answerCbQuery();
        await ctx.reply(
            'Send me the duration for each part in seconds (e.g., "120" for 2-minute parts)'
        );
        
        ctx.session.awaitingSplitInput = ctx.match[1];
    });
}

// Merge action handlers
function registerMergeHandlers(bot, compressionQueue) {
    bot.action(/merge_execute_(.+)/, async (ctx) => {
        try {
            await ctx.answerCbQuery();
            
            const userId = ctx.from.id;
            const mergeKey = `merge_${userId}`;
            const mergeList = await FileMap.findOne({ shortId: mergeKey });
            
            if (!mergeList || mergeList.fileId.length < 2) {
                return ctx.reply('❌ You need at least 2 videos to merge.');
            }

            const job = await compressionQueue.addJob({
                userId: ctx.from.id,
                chatId: ctx.chat.id,
                fileId: mergeList.fileId, // Array of file IDs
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

            // Clear merge list
            await FileMap.deleteOne({ shortId: mergeKey });

            processVideoQueue(ctx, compressionQueue);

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
}

// Enhanced video processing queue
async function processVideoQueue(ctx, compressionQueue) {
    compressionQueue.process(async (job) => {
        if (job.type !== 'video_processing') return;

        const progressMessage = await ctx.telegram.sendMessage(
            job.chatId,
            `🔄 Starting ${job.operation}...`
        );

        try {
            let result;
            const inputPath = path.join(config.TEMP_DIR, `${job.id}_input`);
            
            // Download the video file(s)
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
                        result = await videoProcessor.compressVideo(inputPath + '.mp4', job.preset, (progress) => {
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

            await ctx.telegram.sendVideo(job.chatId, {
                source: result.outputPath,
                caption: caption
            });

            await fs.unlink(result.outputPath);
            
            await ctx.telegram.editMessageText(
                job.chatId,
                progressMessageId,
                null,
                `✅ ${job.operation} completed successfully!`
            );
        }

    } catch (error) {
        logger.error('Send processed video error:', error);
        throw error;
    }
}

// Helper function to generate progress bar
function generateProgressBar(percentage) {
    const filled = Math.round(percentage / 10);
    const empty = 10 - filled;
    return '█'.repeat(filled) + '░'.repeat(empty);
}

// Text input handlers for custom operations
function registerTextHandlers(bot, compressionQueue) {
    bot.on('text', async (ctx) => {
        // Handle custom trim input
        if (ctx.session.awaitingTrimInput) {
            const shortFileId = ctx.session.awaitingTrimInput;
            const input = ctx.message.text.trim();
            
            let trimOptions = {};
            
            try {
                if (input.includes(',')) {
                    // Start and duration format: "10,30"
                    const [start, duration] = input.split(',').map(s => parseInt(s.trim()));
                    if (isNaN(start) || isNaN(duration) || start < 0 || duration <= 0) {
                        throw new Error('Invalid format');
                    }
                    trimOptions = { start, duration };
                } else {
                    // Duration only format: "45"
                    const duration = parseInt(input);
                    if (isNaN(duration) || duration <= 0 || duration > config.VIDEO.MAX_TRIM_DURATION) {
                        throw new Error('Invalid duration');
                    }
                    trimOptions = { duration };
                }

                const mapping = await FileMap.findOne({ shortId: shortFileId });
                if (!mapping) {
                    return ctx.reply('❌ File expired. Please send the video again.');
                }

                const job = await compressionQueue.addJob({
                    userId: ctx.from.id,
                    chatId: ctx.chat.id,
                    fileId: mapping.fileId,
                    operation: 'trim',
                    options: trimOptions,
                    type: 'video_processing'
                });

                await ctx.reply(
                    `✅ Added custom trim job to queue!\n` +
                    `Settings: ${JSON.stringify(trimOptions)}\n` +
                    `Position: #${job.position}`
                );

                processVideoQueue(ctx, compressionQueue);
                delete ctx.session.awaitingTrimInput;

            } catch (error) {
                await ctx.reply(
                    '❌ Invalid input format.\n' +
                    'Examples:\n' +
                    '• "30" - First 30 seconds\n' +
                    '• "10,45" - From 10s to 55s (45 seconds duration)'
                );
            }
            return;
        }

        // Handle custom split input
        if (ctx.session.awaitingSplitInput) {
            const shortFileId = ctx.session.awaitingSplitInput;
            const input = ctx.message.text.trim();
            
            try {
                const duration = parseInt(input);
                if (isNaN(duration) || duration <= 0 || duration > 3600) {
                    throw new Error('Invalid duration');
                }

                const mapping = await FileMap.findOne({ shortId: shortFileId });
                if (!mapping) {
                    return ctx.reply('❌ File expired. Please send the video again.');
                }

                const job = await compressionQueue.addJob({
                    userId: ctx.from.id,
                    chatId: ctx.chat.id,
                    fileId: mapping.fileId,
                    operation: 'split',
                    options: { duration },
                    type: 'video_processing'
                });

                await ctx.reply(
                    `✅ Added split job to queue!\n` +
                    `Part duration: ${duration}s\n` +
                    `Position: #${job.position}`
                );

                processVideoQueue(ctx, compressionQueue);
                delete ctx.session.awaitingSplitInput;

            } catch (error) {
                await ctx.reply(
                    '❌ Invalid duration. Please enter a number between 1 and 3600 seconds.'
                );
            }
            return;
        }

        // Handle batch operation input
        if (ctx.session.awaitingBatchInput) {
            const input = ctx.message.text.trim().toLowerCase();
            const validOperations = ['compress', 'convert', 'trim'];
            
            if (validOperations.includes(input)) {
                ctx.session.batchOperation = input;
                await ctx.reply(
                    `✅ Batch operation set to: ${input}\n\n` +
                    'Now send me videos one by one. They will be processed with the same settings.\n' +
                    'Send /done when finished, or /cancel to stop.'
                );
                delete ctx.session.awaitingBatchInput;
            } else {
                await ctx.reply(
                    '❌ Invalid operation. Please choose:\n' +
                    '• compress\n• convert\n• trim'
                );
            }
            return;
        }
    });

    // Handle batch operation completion
    bot.command('done', async (ctx) => {
        if (ctx.session.batchOperation && ctx.session.batchFiles) {
            const operation = ctx.session.batchOperation;
            const files = ctx.session.batchFiles;
            
            await ctx.reply(
                `🎬 Processing ${files.length} videos with operation: ${operation}\n` +
                `This may take a while...`
            );

            // Process all files with the same operation
            for (const fileId of files) {
                const job = await compressionQueue.addJob({
                    userId: ctx.from.id,
                    chatId: ctx.chat.id,
                    fileId: fileId,
                    operation: operation,
                    options: ctx.session.batchOptions || {},
                    type: 'video_processing'
                });
            }

            processVideoQueue(ctx, compressionQueue);
            
            // Clear batch session
            delete ctx.session.batchOperation;
            delete ctx.session.batchFiles;
            delete ctx.session.batchOptions;
        } else {
            await ctx.reply('❌ No batch operation in progress.');
        }
    });

    bot.command('cancel', async (ctx) => {
        // Clear any pending sessions
        delete ctx.session.awaitingTrimInput;
        delete ctx.session.awaitingSplitInput;
        delete ctx.session.awaitingBatchInput;
        delete ctx.session.batchOperation;
        delete ctx.session.batchFiles;
        delete ctx.session.batchOptions;
        
        await ctx.reply('✅ Operation cancelled.');
    });
}

// Advanced commands
function registerAdvancedCommands(bot, compressionQueue) {
    // Batch processing command
    bot.command('batch', async (ctx) => {
        if (ctx.chat.type !== 'private') {
            return ctx.reply('📹 Batch processing is only available in private chats.');
        }

        await ctx.reply(
            '🎬 *Batch Processing Mode*\n\n' +
            'This allows you to process multiple videos with the same operation.\n\n' +
            'Choose operation type:\n' +
            '• compress - Compress all videos\n' +
            '• convert - Convert all videos to same format\n' +
            '• trim - Trim all videos to same duration',
            { parse_mode: 'Markdown' }
        );

        ctx.session.awaitingBatchInput = true;
        ctx.session.batchFiles = [];
    });

    // Audio extraction command
    bot.command('audio', async (ctx) => {
        await ctx.reply(
            '🎵 *Audio Extraction*\n\n' +
            'Send me a video to extract audio from it.\n' +
            'Supported formats: MP3, AAC, WAV',
            { parse_mode: 'Markdown' }
        );
    });

    // Video info command
    bot.command('info', async (ctx) => {
        await ctx.reply(
            '📋 *Video Information*\n\n' +
            'Send me a video to get detailed information about it.',
            { parse_mode: 'Markdown' }
        );
        ctx.session.awaitingVideoInfo = true;
    });

    // Settings command
    bot.command('settings', async (ctx) => {
        const user = ctx.state.user;
        const buttons = [
            [Markup.button.callback('🎚️ Default Quality', 'settings_quality')],
            [Markup.button.callback('🔔 Notifications', 'settings_notifications')],
            [Markup.button.callback('🌐 Language', 'settings_language')],
            [Markup.button.callback('🗑️ Auto-delete', 'settings_autodelete')]
        ];

        await ctx.reply(
            `⚙️ *Your Settings*\n\n` +
            `Default Quality: ${user.defaultQuality || 'medium'}\n` +
            `Notifications: ${user.notificationsEnabled ? 'ON' : 'OFF'}\n` +
            `Language: ${user.language || 'en'}\n\n` +
            `Choose setting to change:`,
            {
                parse_mode: 'Markdown',
                ...Markup.inlineKeyboard(buttons)
            }
        );
    });

    // Queue management for users
    bot.command('queue', async (ctx) => {
        const userQueue = compressionQueue.getUserQueue(ctx.from.id);
        const totalQueue = compressionQueue.getQueueSize();
        const processing = compressionQueue.getProcessingCount();

        if (userQueue.length === 0) {
            return ctx.reply('📭 You have no videos in the queue.');
        }

        let queueText = `📊 *Queue Status*\n\n`;
        queueText += `*Your Videos:* ${userQueue.length}\n`;
        queueText += `*Total Queue:* ${totalQueue}\n`;
        queueText += `*Processing:* ${processing}/${config.QUEUE.MAX_CONCURRENT}\n\n`;
        queueText += `*Your Queue:*\n`;

        userQueue.forEach((job, index) => {
            const status = job.status === 'processing' ? '🔄' : '⏳';
            queueText += `${index + 1}. ${status} ${job.operation || 'processing'}\n`;
        });

        const buttons = [
            [Markup.button.callback('🔄 Refresh', 'queue_refresh')],
            [Markup.button.callback('❌ Clear Queue', 'queue_clear')]
        ];

        await ctx.reply(queueText, {
            parse_mode: 'Markdown',
            ...Markup.inlineKeyboard(buttons)
        });
    });
}

// Settings handlers
function registerSettingsHandlers(bot) {
    bot.action('settings_quality', async (ctx) => {
        await ctx.answerCbQuery();
        const qualities = Object.keys(config.VIDEO.QUALITY_PRESETS);
        const buttons = qualities.map(q => [
            Markup.button.callback(
                config.VIDEO.QUALITY_PRESETS[q].label,
                `set_quality_${q}`
            )
        ]);

        await ctx.editMessageText(
            '🎚️ *Select Default Quality:*\n\nThis will be used for quick compression.',
            {
                parse_mode: 'Markdown',
                ...Markup.inlineKeyboard(buttons)
            }
        );
    });

    bot.action(/set_quality_(.+)/, async (ctx) => {
        await ctx.answerCbQuery();
        const quality = ctx.match[1];
        
        await User.findOneAndUpdate(
            { userId: ctx.from.id },
            { defaultQuality: quality }
        );

        await ctx.editMessageText(
            `✅ Default quality set to: ${config.VIDEO.QUALITY_PRESETS[quality].label}`
        );
    });

    bot.action('settings_notifications', async (ctx) => {
        await ctx.answerCbQuery();
        const user = ctx.state.user;
        const newState = !user.notificationsEnabled;
        
        await User.findOneAndUpdate(
            { userId: ctx.from.id },
            { notificationsEnabled: newState }
        );

        await ctx.editMessageText(
            `🔔 Notifications: ${newState ? 'ON' : 'OFF'}`
        );
    });

    bot.action('queue_clear', async (ctx) => {
        await ctx.answerCbQuery();
        compressionQueue.removeUserJobs(ctx.from.id);
        await ctx.editMessageText('✅ Your queue has been cleared.');
    });

    bot.action('queue_refresh', async (ctx) => {
        await ctx.answerCbQuery();
        // Re-send queue status
        ctx.scene.reenter();
    });
}

// Export all handler registration functions
module.exports = {
    handleTrimOptions,
    handleConvertOptions,
    handleMergeOptions,
    handleSplitOptions,
    registerTrimHandlers,
    registerConvertHandlers,
    registerSplitHandlers,
    registerMergeHandlers,
    registerTextHandlers,
    registerAdvancedCommands,
    registerSettingsHandlers,
    processVideoQueue
};