const fs = require('fs');
const path = require('path');

// Reusable interface for storage providers
class StorageProvider {
  async saveFile(fileId, buffer, filename, mimeType) {
    throw new Error('Not implemented');
  }
  async getFile(fileId, storagePath) {
    throw new Error('Not implemented');
  }
  async deleteFile(fileId, storagePath) {
    throw new Error('Not implemented');
  }
}

// Local File System Provider (Development)
class LocalStorageProvider extends StorageProvider {
  constructor(uploadDir) {
    super();
    this.uploadDir = uploadDir || path.join(__dirname, '../../uploads');
    if (!fs.existsSync(this.uploadDir)) {
      fs.mkdirSync(this.uploadDir, { recursive: true });
    }
  }

  async saveFile(fileId, buffer, filename, mimeType) {
    // Generate a unique filename on disk using fileId and extension
    const ext = path.extname(filename) || '';
    const storedName = `${fileId}${ext}`;
    const filePath = path.join(this.uploadDir, storedName);
    
    await fs.promises.writeFile(filePath, buffer);
    
    // Return relative path or URI as reference
    return storedName;
  }

  async getFile(fileId, storagePath) {
    const filePath = path.join(this.uploadDir, storagePath);
    if (!fs.existsSync(filePath)) {
      throw new Error(`File not found at: ${filePath}`);
    }
    return fs.promises.readFile(filePath);
  }

  async deleteFile(fileId, storagePath) {
    const filePath = path.join(this.uploadDir, storagePath);
    if (fs.existsSync(filePath)) {
      await fs.promises.unlink(filePath);
    }
  }
}

// Storage Manager Factory
class StorageManager {
  static getProvider() {
    // Easily switch provider via environment variable or default to Local
    const providerType = process.env.STORAGE_PROVIDER || 'LOCAL';
    
    switch (providerType.toUpperCase()) {
      case 'LOCAL':
      default:
        return new LocalStorageProvider();
    }
  }
}

module.exports = {
  StorageManager,
  StorageProvider,
  LocalStorageProvider
};
