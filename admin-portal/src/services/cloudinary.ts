/**
 * Cloudinary image upload — same unsigned preset the mobile app uses
 * (src/services/cloudinary.ts in the RN app).
 */
export const CLOUDINARY_CLOUD_NAME = 'fymkvymu';
export const CLOUDINARY_UPLOAD_PRESET = 'doorStore';

export const CLOUDINARY_URL = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`;

export async function uploadImageToCloudinary(base64OrFile: string | File): Promise<string | null> {
  const data = new FormData();
  if (typeof base64OrFile === 'string') {
    data.append('file', `data:image/jpeg;base64,${base64OrFile}`);
  } else {
    data.append('file', base64OrFile);
  }
  data.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);

  try {
    const response = await fetch(CLOUDINARY_URL, {
      method: 'POST',
      body: data,
    });
    const json = await response.json();
    return json.secure_url ?? json.url ?? null;
  } catch (e) {
    console.error('Cloudinary upload failed', e);
    return null;
  }
}
