// fileMap.js
class FileMap {
  constructor() {
    this.map = new Map();
  }

  /**
   * Create new mapping
   * @param {Object} data
   * @returns {Promise<Object>}
   */
  async create(data) {
    this.map.set(data.shortId, { ...data, createdAt: new Date() });
    return data;
  }

  /**
   * Find one mapping
   * @param {Object} query
   * @returns {Promise<Object|null>}
   */
  async findOne(query) {
    if (query.shortId) {
      return this.map.get(query.shortId) || null;
    }
    if (query.fileId) {
      for (const value of this.map.values()) {
        if (value.fileId === query.fileId) return value;
      }
    }
    return null;
  }

  /**
   * Delete one mapping
   * @param {Object} query
   * @returns {Promise<boolean>}
   */
  async deleteOne(query) {
    if (query.shortId) {
      return this.map.delete(query.shortId);
    }
    if (query.fileId) {
      for (const [key, value] of this.map.entries()) {
        if (value.fileId === query.fileId) {
          this.map.delete(key);
          return true;
        }
      }
    }
    return false;
  }

  /**
   * Clear all mappings
   */
  async clear() {
    this.map.clear();
  }
}

module.exports = new FileMap();
