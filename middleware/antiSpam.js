// middleware/antiSpam.js
const rateLimiter = require('../utils/rateLimiter');
const User = require('../models/User');
const config = require('../config');
const logger = require('../utils/logger');

module.exports = async (ctx, next) => {
    try {
        if (!ctx.from) {
            return next();
        }

        const userId = ctx.from.id;
        const spamCount = rateLimiter.incrementSpamCount(userId);
        
        // Check spam threshold
        if (spamCount > config.RATE_LIMIT.SPAM_THRESHOLD) {
            const user = await User.findOne({ userId });
            
            if (user) {
                const warnings = await user.incrementWarning();
                
                if (warnings >= config.RATE_LIMIT.WARNING_THRESHOLD) {
                    // Auto-ban user
                    user.isBanned = true;
                    user.bannedAt = new Date();
                    user.banReason = 'Automated ban: Spam detection';
                    await user.save();
                    
                    logger.warn(`User ${userId} auto-banned for spam`);
                    
                    // Notify admins in log channel
                    if (config.LOG_CHANNEL_ID) {
                        await ctx.telegram.sendMessage(
                            config.LOG_CHANNEL_ID,
                            `⚠️ User ${userId} (@${ctx.from.username || 'unknown'}) auto-banned for spam`
                        );
                    }
                    
                    return ctx.reply('❌ You have been banned for spamming.');
                } else {
                    if(ctx.chat.type == "private")
                    return ctx.reply(
                        `⚠️ Warning ${warnings}/${config.RATE_LIMIT.WARNING_THRESHOLD}: ` +
                        `Please slow down. Continued spam will result in a ban.`
                    );
                }
            }
        }

        await next();
    } catch (error) {
        logger.error('Anti-spam middleware error:', error);
        await next();
    }
};