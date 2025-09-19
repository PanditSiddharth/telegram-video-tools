// utils/rateLimiter.js
const NodeCache = require('node-cache');

class RateLimiter {
    constructor() {
        this.videoLimits = new NodeCache({ stdTTL: 1800 }); // 30 minutes
        this.spamCounts = new NodeCache({ stdTTL: 60 }); // 1 minute
        this.dailyLimits = new NodeCache({ stdTTL: 86400 }); // 24 hours
    }

    async checkLimit(userId, intervalMinutes = 30) {
        const key = `video_${userId}`;
        const lastSent = this.videoLimits.get(key);
        
        if (lastSent) {
            const timePassed = Date.now() - lastSent;
            const minutesPassed = timePassed / (1000 * 60);
            
            if (minutesPassed < intervalMinutes) {
                return false;
            }
        }
        
        this.videoLimits.set(key, Date.now());
        return true;
    }

    incrementSpamCount(userId) {
        const key = `spam_${userId}`;
        const count = this.spamCounts.get(key) || 0;
        this.spamCounts.set(key, count + 1);
        return count + 1;
    }

    getSpamCount(userId) {
        return this.spamCounts.get(`spam_${userId}`) || 0;
    }

    checkDailyLimit(userId, maxPerDay = 10) {
        const key = `daily_${userId}`;
        const count = this.dailyLimits.get(key) || 0;
        
        if (count >= maxPerDay) {
            return false;
        }
        
        this.dailyLimits.set(key, count + 1);
        return true;
    }

    resetUserLimits(userId) {
        this.videoLimits.del(`video_${userId}`);
        this.spamCounts.del(`spam_${userId}`);
        this.dailyLimits.del(`daily_${userId}`);
    }
}

module.exports = new RateLimiter();