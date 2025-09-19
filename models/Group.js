// models/Group.js
const mongoose = require('mongoose');

const groupSchema = new mongoose.Schema({
    groupId: {
        type: Number,
        required: true,
        unique: true,
        index: true
    },
    title: {
        type: String,
        required: true
    },
    type: {
        type: String,
        enum: ['group', 'supergroup', 'channel'],
        default: 'group'
    },
    
    // Stats
    totalVideosProcessed: {
        type: Number,
        default: 0
    },
    totalSizeSaved: {
        type: Number,
        default: 0
    },
    memberCount: {
        type: Number,
        default: 0
    },
    
    // Settings
    isActive: {
        type: Boolean,
        default: true
    },
    compressionEnabled: {
        type: Boolean,
        default: true
    },
    defaultQuality: {
        type: String,
        default: 'medium'
    },
    maxVideoSize: {
        type: Number,
        default: 50 // MB
    },
    
    // Moderation
    autoDeleteAfter: {
        type: Number,
        default: 0 // Minutes, 0 = disabled
    },
    moderatorIds: [Number],
    bannedUsers: [Number],
    
    // Activity
    lastActivity: {
        type: Date,
        default: Date.now
    },
    addedAt: {
        type: Date,
        default: Date.now
    },
    
    // Features
    features: {
        autoCompress: {
            type: Boolean,
            default: false
        },
        notifyOnComplete: {
            type: Boolean,
            default: true
        },
        showStats: {
            type: Boolean,
            default: true
        }
    }
}, {
    timestamps: true
});

// Indexes
groupSchema.index({ isActive: 1 });
groupSchema.index({ lastActivity: -1 });

module.exports = mongoose.model('Group', groupSchema);
