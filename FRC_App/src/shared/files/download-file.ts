import {request} from '../api/client';
import type {components} from '../api/generated';

export type SignedDownload = components['schemas']['SignedDownloadDto'];
export const getDownloadUrl = (fileId: string) =>
  request<SignedDownload>('/files/' + encodeURIComponent(fileId) + '/download');
