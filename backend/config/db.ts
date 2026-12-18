import fs from 'fs';
import os from 'os';
import path from 'path';
import mongoose from 'mongoose';

interface MemoryServerLike {
  getUri: () => string;
  stop: () => Promise<unknown>;
}

let memoryServer: MemoryServerLike | null = null;
let isConnected = false;

function resolveMemoryBinaryConfig(): { downloadDir?: string } {
  if (process.env.MONGOMS_DOWNLOAD_DIR?.trim()) {
    return { downloadDir: process.env.MONGOMS_DOWNLOAD_DIR.trim() };
  }

  const defaultCacheDir = path.resolve(process.cwd(), 'node_modules', '.cache', 'mongodb-memory-server');
  try {
    if (fs.existsSync(defaultCacheDir)) {
      const files = fs.readdirSync(defaultCacheDir);
      if (files.some((f) => f.startsWith('mongod-'))) {
        return {};
      }
    }
    const nmCacheParent = path.resolve(process.cwd(), 'node_modules');
    fs.accessSync(nmCacheParent, fs.constants.W_OK);
    return {};
  } catch {
    const tmpDir = path.join(os.tmpdir(), 'mongodb-binaries');
    fs.mkdirSync(tmpDir, { recursive: true });
    return { downloadDir: tmpDir };
  }
}

export async function connectDB(): Promise<typeof mongoose> {
  if (isConnected && mongoose.connection.readyState === 1) {
    return mongoose;
  }

  const configuredUri = process.env.MONGODB_URI?.trim();

  if (configuredUri) {
    await mongoose.connect(configuredUri);
    isConnected = true;
    console.log('Connected to MongoDB via MONGODB_URI');
    return mongoose;
  }

  if (!memoryServer) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    const binaryConfig = resolveMemoryBinaryConfig();
    memoryServer = await MongoMemoryServer.create({
      instance: {
        dbName: 'smartsociety',
        args: ['--wiredTigerCacheSizeGB', '0.25'],
      },
      ...(binaryConfig.downloadDir ? { binary: { downloadDir: binaryConfig.downloadDir } } : {}),
    });
  }

  const uri = memoryServer.getUri();
  await mongoose.connect(uri);
  isConnected = true;
  console.log('Connected to in-memory MongoDB (SmartSociety demo mode)');
  return mongoose;
}

export async function disconnectDB(): Promise<void> {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
  isConnected = false;
}
