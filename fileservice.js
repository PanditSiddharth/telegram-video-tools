const axios = require("axios");
const fs = require("fs/promises");
const path = require("path");
const config = require('./config');
const { execSync } = require('child_process');

/**
 * Download a Telegram file by file_id
 * @param {object} telegram - ctx.telegram
 * @param {string} fileId - Telegram file_id
 * @param {string} downloadPath - Local path to save
 */
async function downloadFile(telegram, fileId, downloadPath) {
  console.log("Downloading file to " + downloadPath);
  const file = await telegram.getFile(fileId);
  await fs.mkdir(path.dirname(downloadPath), { recursive: true });
  execSync("mv "+ file.file_path + " " + downloadPath)
}

module.exports = downloadFile;