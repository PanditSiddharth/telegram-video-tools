// utils/queue.js
const EventEmitter = require('events');
const { v4: uuidv4 } = require('uuid');

class Queue extends EventEmitter {
    constructor(maxConcurrent = 2) {
        super();
        this.maxConcurrent = maxConcurrent;
        this.queue = [];
        this.processing = new Map();
        this.userQueues = new Map();
    }

    addJob(jobData) {
        const job = {
            id: uuidv4(),
            ...jobData,
            status: 'queued',
            addedAt: Date.now()
        };

        this.queue.push(job);
        
        // Track user queue
        if (!this.userQueues.has(jobData.userId)) {
            this.userQueues.set(jobData.userId, []);
        }
        this.userQueues.get(jobData.userId).push(job.id);

        job.position = this.queue.length;
        this.emit('job-added', job);
        
        return job;
    }

    async process(handler) {
        if (this.processing.size >= this.maxConcurrent || this.queue.length === 0) {
            return;
        }

        const job = this.queue.shift();
        if (!job) return;

        job.status = 'processing';
        job.startedAt = Date.now();
        this.processing.set(job.id, job);
        this.emit('job-started', job);

        try {
            await handler(job);
            job.status = 'completed';
            job.completedAt = Date.now();
            this.emit('job-completed', job);
        } catch (error) {
            job.status = 'failed';
            job.error = error.message;
            this.emit('job-failed', job);
        } finally {
            this.processing.delete(job.id);
            
            // Remove from user queue
            const userQueue = this.userQueues.get(job.userId);
            if (userQueue) {
                const index = userQueue.indexOf(job.id);
                if (index > -1) userQueue.splice(index, 1);
            }
            
            // Process next job
            this.process(handler);
        }
    }

    getUserQueue(userId) {
        const userJobIds = this.userQueues.get(userId) || [];
        return userJobIds.map(id => {
            const queuedJob = this.queue.find(j => j.id === id);
            const processingJob = this.processing.get(id);
            return queuedJob || processingJob;
        }).filter(Boolean);
    }

    getQueueSize() {
        return this.queue.length;
    }

    getProcessingCount() {
        return this.processing.size;
    }

    removeUserJobs(userId) {
        this.queue = this.queue.filter(job => job.userId !== userId);
        this.userQueues.delete(userId);
    }

    clearQueue() {
        this.queue = [];
        this.userQueues.clear();
    }

    getPosition(jobId) {
        const index = this.queue.findIndex(job => job.id === jobId);
        return index === -1 ? null : index + 1;
    }
}

module.exports = Queue;