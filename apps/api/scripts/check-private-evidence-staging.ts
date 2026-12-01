import { v2 as cloudinary } from 'cloudinary';
import { CloudinaryMediaStorage } from '../src/studio/cloudinary-media.storage';
import { PrivateEvidenceStore } from '../src/studio/private-evidence.store';

async function main() {
  if (process.env.DEPLOYMENT_ENV !== 'staging') {
    console.log(
      'Private evidence readiness requires an explicit staging environment.',
    );
    process.exitCode = 1;
    return;
  }
  const cloud = new CloudinaryMediaStorage();
  const scannerReady = await new PrivateEvidenceStore(cloud).reviewAvailable(
    'evidence',
  );
  if (!scannerReady) {
    console.log(
      'Private evidence is not ready. Check opt-in, provider and encryption settings, scanner executable and current signature database.',
    );
    process.exitCode = 1;
    return;
  }
  try {
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
      secure: true,
      timeout: 10_000,
    });
    if ((await cloudinary.api.ping()).status !== 'ok') throw new Error();
    console.log(
      'ClamAV readiness and Cloudinary authentication passed. End-to-end approval acceptance is still required.',
    );
  } catch {
    console.log(
      'ClamAV readiness passed. Staging Cloudinary authentication failed.',
    );
    process.exitCode = 1;
  }
}

void main().catch(() => {
  console.log('Private evidence readiness could not be checked.');
  process.exitCode = 1;
});
