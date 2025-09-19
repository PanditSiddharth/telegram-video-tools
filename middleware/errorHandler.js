// middleware/errorHandler.js
const logger = require('../utils/logger');

module.exports = async (ctx, next) => {
    try {
        await next();
    } catch (error) {
        logger.error('Bot error:', {
            error: error.message,
            stack: error.stack,
            update: ctx.update,
            from: ctx.from
        });

        const errorMessage = '❌ An unexpected error occurred. Please try again later.';
        
        if (ctx.callbackQuery) {
            await ctx.answerCbQuery(errorMessage);
        } else {
            await ctx.reply(errorMessage);
        }

        // Notify admins
        if (config.LOG_CHANNEL_ID) {
            await ctx.telegram.sendMessage(
                config.LOG_CHANNEL_ID,
                `🚨 Error: ${error.message}\nUser: ${ctx.from?.id}`
            ).catch(() => {});
        }
    }
};