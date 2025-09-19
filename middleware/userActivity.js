// middleware/userActivity.js
const User = require('../models/User');

module.exports = async (ctx, next) => {
    try {
        if (ctx.from) {
            await User.findOneAndUpdate(
                { userId: ctx.from.id },
                { 
                    lastActive: new Date(),
                    $inc: { messageCount: 1 }
                }
            );
        }
        
        await next();
    } catch (error) {
        console.error('Activity tracking error:', error);
        await next();
    }
};
