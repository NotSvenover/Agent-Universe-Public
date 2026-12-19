// Resolve app data paths from this installation, even when opened from another directory.
module.exports = require('node:path').resolve(__dirname, '../..');
