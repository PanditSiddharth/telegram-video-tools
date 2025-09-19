// models/User.js
const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
    userId: {
        type: Number,
        required: true,
        unique: true,
        index: true
    },
    username: {
        type: String,
        sparse: true
    },
    firstName: String,
    lastName: String,
    
    // Stats
    videosCompressed: {
        type: Number,
        default: 0
    },
    totalSizeSaved: {
        type: Number,
        default: 0
    },
    averageCompression: {
        type: Number,
        default: 0
    },
    
    // Moderation
    isBanned: {
        type: Boolean,
        default: false
    },
    bannedAt: Date,
    banReason: String,
    warnings: {
        type: Number,
        default: 0
    },
    
    // Rate limiting
    lastVideoSent: Date,
    videosToday: {
        type: Number,
        default: 0
    },
    lastResetDate: {
        type: Date,
        default: Date.now
    },
    
    // Activity
    lastActive: {
        type: Date,
        default: Date.now
    },
    createdAt: {
        type: Date,
        default: Date.now
    },
    
    // Preferences
    language: {
        type: String,
        default: 'en'
    },
    defaultQuality: {
        type: String,
        default: 'medium'
    },
    notificationsEnabled: {
        type: Boolean,
        default: true
    }
}, {
    timestamps: true
});

// Indexes for performance
userSchema.index({ lastActive: -1 });
userSchema.index({ isBanned: 1 });
userSchema.index({ videosCompressed: -1 });

// Methods
userSchema.methods.canSendVideo = function(rateLimit) {
    if (this.isBanned) return false;
    
    const now = new Date();
    const timeSinceLastVideo = now - this.lastVideoSent;
    const minutesSinceLastVideo = timeSinceLastVideo / (1000 * 60);
    
    return minutesSinceLastVideo >= rateLimit;
};

userSchema.methods.incrementWarning = async function() {
    this.warnings += 1;
    await this.save();
    return this.warnings;
};

userSchema.methods.resetDailyLimit = function() {
    const now = new Date();
    const lastReset = new Date(this.lastResetDate);
    
    if (now.getDate() !== lastReset.getDate()) {
        this.videosToday = 0;
        this.lastResetDate = now;
    }
};

module.exports = mongoose.model('User', userSchema);


