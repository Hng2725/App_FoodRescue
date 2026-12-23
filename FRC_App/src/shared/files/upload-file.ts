import {keepLocalCopy, pick, types, errorCodes, isErrorWithCode} from '@react-native-documents/picker';
import ReactNativeBlobUtil from 'react-native-blob-util';
import {assertApiSession, currentApiSession, request} from '../api/client';
import {ApiError} from '../api/envelope';
import type {components} from '../api/generated';
import {env} from '../config/env';

type Schema = components['schemas'];
export type UploadedFile = Schema['UploadedFileDto'];
export type FileCategory = Schema['FileCategory'];
export type UploadFileInput = Pick<Schema['CreateUploadIntentDto'], 'category' | 'originalName' | 'mimeType' | 'sizeBytes'> & {uri: string};

const imageTypes = ['image/jpeg', 'image/png', 'image/webp'];
const imageCategories: FileCategory[] = ['AVATAR', 'MERCHANT_LOGO', 'STORE_COVER', 'OFFER_IMAGE'];

export async function uploadFile(input: UploadFileInput, owner = currentApiSession()): Promise<UploadedFile> {
  assertApiSession(owner);
  const {uri, ...file} = input;
  const imageOnly = imageCategories.includes(file.category);
  if (!imageTypes.includes(file.mimeType) && (imageOnly || file.mimeType !== 'application/pdf')) {
    throw new ApiError(400, 'FILE_TYPE_NOT_ALLOWED', 'Unsupported file type');
  }
  const maxMiB = file.category === 'AVATAR' ? 2 : imageOnly ? 5 : 10;
  if (file.sizeBytes < 1 || file.sizeBytes > maxMiB * 1024 ** 2) {
    throw new ApiError(400, 'FILE_TOO_LARGE', 'Invalid file size');
  }
  const path = decodeURIComponent(uri.replace(/^file:\/\//, ''));
  const checksum = 'sha256:' + await ReactNativeBlobUtil.fs.hash(path, 'sha256');
  const metadata = {...file, checksum};
  const intent = await request<Schema['UploadIntentDto']>('/files/upload-intents', {method: 'POST', body: metadata, sessionGeneration: owner});
  assertApiSession(owner);
  const allowedLocalDevUrl = __DEV__ && env.apiBaseUrl.startsWith('http://') && intent.url.startsWith(env.apiBaseUrl + '/');
  if (!intent.url.startsWith('https://') && !allowedLocalDevUrl) {
    throw new ApiError(503, 'INVALID_UPLOAD_URL', 'Expected an HTTPS storage URL');
  }
  const result = await ReactNativeBlobUtil.config({followRedirect: false})
    .fetch('PUT', intent.url, {'Content-Type': file.mimeType, 'x-upsert': 'false'}, ReactNativeBlobUtil.wrap(path));
  if (result.info().status >= 300 || result.info().status < 200) {
    throw new ApiError(result.info().status, 'FILE_UPLOAD_FAILED', 'Signed upload failed');
  }
  return request<UploadedFile>('/files/complete', {method: 'POST', body: {...metadata, objectKey: intent.objectKey}, sessionGeneration: owner});
}

export async function pickAndUpload(category: FileCategory) {
  const owner = currentApiSession();
  try {
    const [selection] = await pick({type: imageCategories.includes(category) ? [types.images] : [types.images, types.pdf]});
    assertApiSession(owner);
    const [copy] = await keepLocalCopy({
      destination: 'cachesDirectory',
      files: [{uri: selection.uri, fileName: selection.name ?? 'upload'}],
    });
    if (copy.status !== 'success') throw new Error('Could not read selected file');
    const path = decodeURIComponent(copy.localUri.replace(/^file:\/\//, ''));
    try {
      const size = selection.size ?? Number((await ReactNativeBlobUtil.fs.stat(path)).size);
      return await uploadFile({category, uri: copy.localUri, originalName: selection.name ?? 'upload', mimeType: selection.type ?? '', sizeBytes: size}, owner);
    } finally {
      await ReactNativeBlobUtil.fs.unlink(path).catch(() => undefined);
    }
  } catch (error) {
    if (isErrorWithCode(error) && error.code === errorCodes.OPERATION_CANCELED) return undefined;
    throw error;
  }
}
