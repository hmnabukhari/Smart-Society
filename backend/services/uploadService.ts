import { v2 as cloudinary } from 'cloudinary';
import { isSafeImageUrl } from '../utils/validationRules';

let configured = false;

function ensureCloudinaryConfigured(): boolean {
  if (configured) return true;
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (!cloudName || !apiKey || !apiSecret) {
    return false;
  }
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
  });
  configured = true;
  return true;
}

export async function processImageUpload(imageInput?: string, folder = 'smartsociety'): Promise<string> {
  if (!imageInput || !imageInput.trim()) {
    return '';
  }
  const trimmed = imageInput.trim();
  if (!isSafeImageUrl(trimmed)) {
    throw new Error('Invalid image URL or unsupported image format.');
  }

  // Only upload base64 data URIs to Cloudinary when credentials are configured
  if (trimmed.startsWith('data:image/') && ensureCloudinaryConfigured()) {
    const result = await cloudinary.uploader.upload(trimmed, {
      folder,
      resource_type: 'image',
    });
    return result.secure_url;
  }

  return trimmed;
}
