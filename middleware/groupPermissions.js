// middleware/groupPermissions.js
const Group = require('../../VideoCompressorBot/models/Group');

module.exports = async (ctx, next) => {
    try {
        // Only apply to group messages
        if (ctx.chat && ctx.chat.type !== 'private') {
            const group = await Group.findOne({ groupId: ctx.chat.id });
            
            if (!group || !group.isActive) {
                return; // Bot is not active in this group
            }
            
            // Check if user is banned in group
            if (group.bannedUsers.includes(ctx.from.id)) {
                return ctx.reply('❌ You are banned from using bot commands in this group.');
            }
            
            ctx.state.groupSettings = group;
        }
        
        next();
    } catch (error) {
        console.error('Group permissions error:', error);
        next();
    }
};