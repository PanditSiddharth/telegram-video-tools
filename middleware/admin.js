// middleware/admin.js
const config = require('../config');
const logger = require('../utils/logger');

module.exports = async (ctx, next) => {
    try {
        if (!ctx.from) {
            return ctx.reply('❌ Unable to identify user.');
        }

        const isAdmin = config.ADMIN_IDS.includes(ctx.from.id);
        
        if (!isAdmin) {
            logger.warn(`Unauthorized admin command attempt by user ${ctx.from.id}`);
            return ctx.reply('❌ You are not authorized to use this command.');
        }

        ctx.state.isAdmin = true;
        await next();
    } catch (error) {
        logger.error('Admin middleware error:', error);
        ctx.reply('❌ An error occurred.');
    }
};






