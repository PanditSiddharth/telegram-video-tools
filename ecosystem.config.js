// ecosystem.config.js
module.exports = {
    apps: [{
        name: 'telegram-video-bot',
        script: './index.js',
        instances: 1,
        autorestart: true,
        watch: false,
        max_memory_restart: '1G',
        
        // Environment variables
        env: {
            NODE_ENV: 'production',
            PORT: 3000
        },
        
        // Logging
        error_file: './logs/pm2-error.log',
        out_file: './logs/pm2-out.log',
        merge_logs: true,
        time: true,
        
        // Advanced PM2 configuration
        min_uptime: '10s',
        max_restarts: 10,
        restart_delay: 4000,
        
        // Graceful shutdown
        kill_timeout: 5000,
        wait_ready: true,
        listen_timeout: 3000,
        
        // Monitoring
        instance_var: 'INSTANCE_ID',
        
        // Node.js arguments
        node_args: '--max-old-space-size=1024',
        
        // Cron restart (optional - restart daily at 3 AM)
        cron_restart: '0 3 * * *',
        
        // Source maps
        source_map_support: true,
        
        // Process title
        exec_interpreter: 'node',
        exec_mode: 'fork'
    }]
}
        