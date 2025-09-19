# Advanced Telegram Video Bot Setup Guide

A comprehensive Telegram bot for video processing and social media downloading with advanced queue management.

## 🚀 Features

### Video Processing (Private Chats Only)
- **Compression**: Multiple quality presets with size prediction
- **Trimming**: Custom duration, first/last N seconds
- **Format Conversion**: MP4, AVI, MOV, WebM support
- **Video Merging**: Combine multiple videos seamlessly  
- **Video Splitting**: Split into parts or by duration
- **Audio Extraction**: Extract MP3, AAC, WAV from videos

### Social Media Downloads (All Chats)
- **YouTube**: Videos, audio, playlists
- **Facebook**: Video posts and stories
- **Instagram**: Posts, stories, reels
- **TikTok**: Videos without watermark
- **Twitter/X**: Videos, GIFs
- **Auto Platform Detection**: Smart URL recognition

### Advanced Features
- **Queue Management**: Concurrent processing with user limits
- **Progress Tracking**: Real-time progress bars
- **User Management**: Ban/unban, statistics tracking
- **Group Management**: Allow/deny groups, admin controls
- **Rate Limiting**: Anti-spam protection
- **Batch Processing**: Process multiple files with same settings
- **Flexible Storage**: MongoDB or in-memory fallback

## 📋 Prerequisites

### System Requirements
- Node.js 18.0.0 or higher
- npm 9.0.0 or higher
- FFmpeg with libx264, libvpx, aac support
- yt-dlp (recommended) or youtube-dl
- MongoDB (optional, falls back to memory)

### External Dependencies Installation

#### Ubuntu/Debian
```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install Node.js 18.x
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt install -y nodejs

# Install FFmpeg with all codecs
sudo apt install -y ffmpeg

# Install yt-dlp (recommended)
sudo apt install -y python3-pip
pip3 install -U yt-dlp

# Alternative: Install youtube-dl
# pip3 install -U youtube-dl

# Install MongoDB (optional)
wget -qO - https://www.mongodb.org/static/pgp/server-6.0.asc | sudo apt-key add -
echo "deb [ arch=amd64,arm64 ] https://repo.mongodb.org/apt/ubuntu focal/mongodb-org/6.0 multiverse" | sudo tee /etc/apt/sources.list.d/mongodb-org-6.0.list
sudo apt update
sudo apt install -y mongodb-org
sudo systemctl start mongod
sudo systemctl enable mongod
```

#### CentOS/RHEL/Rocky Linux
```bash
# Install Node.js
curl -fsSL https://rpm.nodesource.com/setup_18.x | sudo bash -
sudo dnf install -y nodejs

# Install FFmpeg (enable EPEL and RPM Fusion first)
sudo dnf install -y epel-release
sudo dnf install -y --nogpgcheck https://mirrors.rpmfusion.org/free/el/rpmfusion-free-release-$(rpm -E %rhel).noarch.rpm
sudo dnf install -y ffmpeg ffmpeg-devel

# Install yt-dlp
sudo dnf install -y python3-pip
pip3 install -U yt-dlp

# Install MongoDB
sudo tee /etc/yum.repos.d/mongodb-org-6.0.repo << EOF
[mongodb-org-6.0]
name=MongoDB Repository
baseurl=https://repo.mongodb.org/yum/redhat/\$releasever/mongodb-org/6.0/x86_64/
gpgcheck=1
enabled=1
gpgkey=https://www.mongodb.org/static/pgp/server-6.0.asc
EOF
sudo dnf install -y mongodb-org
sudo systemctl start mongod
sudo systemctl enable mongod
```

#### macOS
```bash
# Install Homebrew if not installed
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# Install Node.js
brew install node@18
brew link node@18 --force

# Install FFmpeg
brew install ffmpeg

# Install yt-dlp
brew install yt-dlp

# Install MongoDB (optional)
brew tap mongodb/brew
brew install mongodb-community@6.0
brew services start mongodb/brew/mongodb-community
```

#### Windows
```powershell
# Install Chocolatey if not installed
Set-ExecutionPolicy Bypass -Scope Process -Force; [System.Net.ServicePointManager]::SecurityProtocol = [System.Net.ServicePointManager]::SecurityProtocol -bor 3072; iex ((New-Object System.Net.WebClient).DownloadString('https://community.chocolatey.org/install.ps1'))

# Install Node.js
choco install nodejs --version=18.19.0

# Install FFmpeg
choco install ffmpeg

# Install Python and yt-dlp
choco install python3
pip install -U yt-dlp

# Install MongoDB (optional)
choco install mongodb
```

## 🛠️ Bot Setup

### 1. Create Telegram Bot
1. Message [@BotFather](https://t.me/botfather) on Telegram
2. Send `/newbot` and follow instructions
3. Save your bot token
4. Send `/setcommands` to BotFather and paste:
```
start - Start the bot
help - Show help message
process - Process uploaded videos
download - Download from social media
status - Check queue status
stats - View your statistics
settings - Configure preferences
batch - Batch process videos
audio - Extract audio from video
info - Get video information
queue - View your queue
```

### 2. Clone and Install
```bash
# Clone the repository
git clone https://github.com/yourusername/telegram-video-bot.git
cd telegram-video-bot

# Install dependencies
npm install

# Make temp and logs directories
mkdir -p temp logs
```

### 3. Configuration
Create `.env` file in the project root:

```env
# Required Settings
BOT_TOKEN=your_bot_token_here
ADMIN_IDS=your_user_id,another_admin_id

# Database (Optional - falls back to memory)
MONGODB_URI=mongodb://localhost:27017/telegram_video_bot

# Basic Settings
BASE_URL=https://yourdomain.com
MAX_VIDEO_SIZE_MB=500
MAX_DOWNLOAD_SIZE_MB=200

# Queue Settings
MAX_CONCURRENT=2
MAX_PER_USER=30
QUEUE_TIMEOUT=30

# Social Media Settings
SOCIAL_MEDIA_ENABLED=true
YOUTUBE_ENABLED=true
FACEBOOK_ENABLED=true
INSTAGRAM_ENABLED=true
TIKTOK_ENABLED=true
TWITTER_ENABLED=true

# Rate Limiting
VIDEO_INTERVAL_MINUTES=0
MAX_VIDEOS_DAY=100
MAX_DOWNLOADS_DAY=50
SPAM_THRESHOLD=50

# Features
BROADCAST_ENABLED=true
LOG_CHANNEL_ENABLED=false
STATS_TRACKING=true
GROUP_MANAGEMENT=true

# Tool Paths (if not in PATH)
FFMPEG_PATH=ffmpeg
FFPROBE_PATH=ffprobe
YT_DLP_PATH=yt-dlp

# Logging
LOG_LEVEL=info
FILE_LOGGING=true
CONSOLE_LOGGING=true

# Optional: Log Channel
LOG_CHANNEL_ID=-1001234567890

# Optional: Premium Features
PREMIUM_ENABLED=false
PREMIUM_USERS=user_id_1,user_id_2

# Optional: Group Settings
GROUP_DEFAULT_ALLOWED=true
GROUP_MAX_SIZE_MB=100

# Optional: Performance
MEMORY_LIMIT_MB=1024
CPU_LIMIT_PERCENT=80
CLEANUP_INTERVAL=60

# Optional: Security
CONTENT_FILTER=false
BLOCKED_DOMAINS=
ALLOWED_DOMAINS=
```

### 4. Verify Dependencies
```bash
# Check if all tools are available
node -e "
console.log('Node.js:', process.version);
console.log('FFmpeg:', require('child_process').execSync('ffmpeg -version', {encoding: 'utf8'}).split('\\n')[0]);
console.log('yt-dlp:', require('child_process').execSync('yt-dlp --version', {encoding: 'utf8'}).trim());
"

# Test MongoDB connection (if using)
mongosh --eval "db.runCommand({connectionStatus: 1})"
```

## 🚀 Running the Bot

### Development Mode
```bash
npm run dev
```

### Production Mode
```bash
npm start
```

### Using PM2 (Recommended for Production)
```bash
# Install PM2 globally
npm install -g pm2

# Start bot with PM2
npm run pm2

# View logs
npm run pm2:logs

# Monitor resources
npm run pm2:monitor

# Restart bot
npm run pm2:restart

# Stop bot
npm run pm2:stop
```

### Using Docker
```bash
# Build image
npm run docker:build

# Run container
npm run docker:run

# Or use docker-compose
docker-compose up -d
```

## 📊 Usage Examples

### Video Processing (Private Chat Only)
1. Send a video to the bot
2. Choose processing option:
   - **Compress**: Select quality preset
   - **Trim**: Choose duration or custom range
   - **Convert**: Select output format
   - **Merge**: Add multiple videos to merge list
   - **Split**: Choose number of parts or duration

### Social Media Downloads (Any Chat)
1. Send a URL from supported platform
2. Choose download option:
   - **Video (MP4)**: Download video file
   - **Audio (MP3)**: Extract audio only
   - **Trimmed Video**: Download first 60 seconds
   - **Short URL**: Generate shortened link

### Advanced Features
```bash
# Batch processing
/batch
# Follow prompts to process multiple videos with same settings

# Audio extraction
/audio
# Send video to extract audio in MP3/AAC/WAV

# Video information
/info
# Send video to get detailed metadata

# Queue management
/queue
# View and manage your processing queue

# User settings
/settings
# Configure default quality, notifications, etc.
```

## 🔧 Admin Commands

### User Management
```bash
/ban <user_id>          # Ban a user
/unban <user_id>        # Unban a user
/users                  # View user statistics
```

### Group Management
```bash
/groupallow <group_id>  # Allow group to use bot
/groupdeny <group_id>   # Deny group access
/groups                 # View group statistics
```

### System Management
```bash
/broadcast <message>    # Send message to all users
/logs                   # View recent logs
/config                 # View current configuration
/cleanup               # Clean temporary files
```

## 🔍 Monitoring and Maintenance

### Health Check
```bash
npm run health-check
```

### Log Files
- `logs/combined.log` - All log messages
- `logs/error.log` - Error messages only

### Database Backup (if using MongoDB)
```bash
npm run backup
```

### Cleanup Temporary Files
```bash
npm run clean
```

## ⚠️ Troubleshooting

### Common Issues

1. **"yt-dlp not found"**
   - Install yt-dlp: `pip3 install -U yt-dlp`
   - Or set custom path in .env: `YT_DLP_PATH=/path/to/yt-dlp`

2. **"FFmpeg not found"**
   - Install FFmpeg with required codecs
   - Or set custom path in .env: `FFMPEG_PATH=/path/to/ffmpeg`

3. **"MongoDB connection failed"**
   - Either install MongoDB or let bot use memory storage
   - Remove MONGODB_URI from .env to use memory storage

4. **"Bot doesn't respond"**
   - Check bot token is correct
   - Ensure bot is started with `/start` command
   - Check firewall/network connectivity

5. **"Download fails"**
   - Update yt-dlp: `pip3 install -U yt-dlp`
   - Check if URL is supported
   - Some platforms may require authentication

### Performance Tuning

1. **High Memory Usage**
   - Reduce MAX_CONCURRENT
   - Lower video size limits
   - Enable more frequent cleanup

2. **Slow Processing**
   - Use hardware acceleration if available
   - Reduce video quality presets
   - Increase CPU_LIMIT_PERCENT

3. **Queue Buildup**
   - Increase MAX_CONCURRENT
   - Reduce MAX_PER_USER
   - Implement user rate limiting

## 📝 License

MIT License - see LICENSE file for details.

## 🤝 Contributing

1. Fork the repository
2. Create feature branch: `git checkout -b feature-name`
3. Commit changes: `git commit -am 'Add feature'`
4. Push to branch: `git push origin feature-name`
5. Submit pull request

## 📞 Support

- Create an issue on GitHub
- Join our Telegram support group
- Check the troubleshooting section above

---

## 🔒 Security Considerations

### Bot Security
- Keep your bot token secret and never commit it to version control
- Use environment variables for sensitive configuration
- Regularly update dependencies to patch security vulnerabilities
- Monitor bot usage and implement rate limiting

### Content Security
- The bot respects copyright and terms of service of platforms
- Users are responsible for their use of downloaded content
- Consider implementing content filtering for inappropriate material
- Log user actions for moderation purposes

### Server Security
- Run bot with limited user privileges (not root)
- Use firewall to restrict network access
- Regularly backup your database and configuration
- Monitor system resources and set appropriate limits

## 🎯 Advanced Configuration

### Custom Quality Presets
Add custom compression presets in config.js:
```javascript
QUALITY_PRESETS: {
    custom: {
        label: 'Custom Quality',
        crf: 25,
        preset: 'medium',
        resolution: '1920x1080',
        sizeFactor: 0.6
    }
}
```

### Hardware Acceleration
Enable hardware encoding for faster processing:
```env
# NVIDIA GPU acceleration
HARDWARE_ACCEL=nvenc
VIDEO_CODEC=h264_nvenc

# Intel Quick Sync
HARDWARE_ACCEL=qsv
VIDEO_CODEC=h264_qsv

# AMD GPU acceleration
HARDWARE_ACCEL=vaapi
```

### Custom Watermarks
Add watermarks to processed videos:
```env
WATERMARK_ENABLED=true
WATERMARK_PATH=./assets/logo.png
WATERMARK_POSITION=bottom-right
WATERMARK_OPACITY=0.7
```

### Redis Queue (Advanced)
For high-volume deployments, use Redis for queue management:
```javascript
// Install: npm install bull ioredis
const Queue = require('bull');
const compressionQueue = new Queue('video compression', {
    redis: { host: 'localhost', port: 6379 }
});
```

## 📈 Scaling and Deployment

### Horizontal Scaling
For high-traffic bots, consider:
- Multiple bot instances behind a load balancer
- Shared Redis queue for job distribution
- Centralized MongoDB for persistent data
- CDN for file delivery

### Cloud Deployment

#### AWS Deployment
```bash
# Use AWS EC2 with EBS storage
# Configure Auto Scaling Groups
# Use ElastiCache for Redis
# Use DocumentDB for MongoDB compatibility
```

#### Google Cloud Platform
```bash
# Use Compute Engine or Cloud Run
# Cloud Storage for temporary files
# Cloud Firestore for database
# Cloud CDN for file delivery
```

#### Docker Compose Example
```yaml
version: '3.8'
services:
  bot:
    build: .
    environment:
      - BOT_TOKEN=${BOT_TOKEN}
      - MONGODB_URI=mongodb://mongo:27017/telegram_bot
      - REDIS_URL=redis://redis:6379
    depends_on:
      - mongo
      - redis
    volumes:
      - ./temp:/app/temp
      - ./logs:/app/logs

  mongo:
    image: mongo:6.0
    volumes:
      - mongo_data:/data/db

  redis:
    image: redis:7-alpine
    volumes:
      - redis_data:/data

volumes:
  mongo_data:
  redis_data:
```

## 🧪 Testing

### Unit Tests
```bash
npm test
```

### Integration Tests
```bash
# Test with real Telegram API
npm run test:integration
```

### Load Testing
```bash
# Simulate multiple concurrent users
npm run test:load
```

## 🔄 Updates and Maintenance

### Keeping Dependencies Updated
```bash
# Check for outdated packages
npm outdated

# Update all dependencies
npm update

# Update yt-dlp regularly
pip3 install -U yt-dlp

# Update system packages
sudo apt update && sudo apt upgrade -y  # Ubuntu/Debian
```

### Database Migrations
```bash
# Run database migrations
npm run migrate

# Backup before major updates
npm run backup
```

### Monitoring
Set up monitoring for production deployments:
- Use PM2 monitoring: `pm2 install pm2-server-monit`
- Set up log rotation: `logrotate` configuration
- Monitor disk space for temp files
- Set up alerts for high error rates

## 🚨 Emergency Procedures

### Bot Stopped Responding
1. Check PM2 status: `pm2 status`
2. Restart bot: `pm2 restart telegram-video-bot`
3. Check logs: `pm2 logs telegram-video-bot`
4. Check system resources: `htop`, `df -h`

### Database Issues
1. Check MongoDB status: `sudo systemctl status mongod`
2. Restart MongoDB: `sudo systemctl restart mongod`
3. Check disk space: `df -h`
4. Restore from backup if needed

### High Resource Usage
1. Check queue size: Send `/queue` to bot
2. Clear queue if needed: Restart bot or clear Redis
3. Reduce MAX_CONCURRENT in configuration
4. Clean temporary files: `npm run clean`

## 📋 Changelog

### Version 2.0.0
- Added social media downloading support
- Enhanced video processing with merge/split
- Improved queue management system
- Added user settings and preferences
- Better error handling and logging
- Docker support and deployment guides

### Version 1.0.0
- Basic video compression functionality
- User and group management
- Simple queue system
- MongoDB integration

**Note**: This bot processes videos and downloads content from various social media platforms. Please ensure compliance with the terms of service of respective platforms and applicable copyright laws. Users are responsible for their use of downloaded content. The bot is for personal and educational use only.