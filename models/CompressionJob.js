// Indexes
groupSchema.index({ isActive: 1 });
groupSchema.index({ lastActivity: -1 });

module.exports = mongoose.model('Group', groupSchema);

// models/CompressionJob.js
const mongoose = require('mongoose');

const compressionJobSchema = new mongoose.Schema({
    jobId: {
        type: String,
        required: true,
        unique: true
    },
    userId: {
        type: Number,
        required: true,
        index: true
    },
    chatId: {
        type: Number,
        required: true
    },
    
    // File info
    fileId: {
        type: String,
        required: true
    },
    fileName: String,
    originalSize: Number,
    compressedSize: Number,
    
    // Settings
    quality: {
        type: String,
        required: true
    },
    preset: {
        type: Object,
        required: true
    },
    
    // Status
    status: {
        type: String,
        enum: ['queued', 'processing', 'completed', 'failed', 'cancelled'],
        default: 'queued',
        index: true
    },
    progress: {
        type: Number,
        default: 0
    },
    error: String,
    
    // Timing
    queuedAt: {
        type: Date,
        default: Date.now
    },
    startedAt: Date,
    completedAt: Date,
    processingTime: Number, // Seconds
    
    // Results
    compressionRatio: Number,
    savedBytes: Number
}, {
    timestamps: true
});

// Indexes
compressionJobSchema.index({ status: 1, queuedAt: 1 });
compressionJobSchema.index({ userId: 1, status: 1 });

// TTL index to auto-delete old completed jobs
compressionJobSchema.index({ completedAt: 1 }, { expireAfterSeconds: 86400 }); // 24 hours

module.exports = mongoose.model('CompressionJob', compressionJobSchema);