import type { BlobStore } from './blob-store';
import { BlobUploadError } from './blob-upload';

export function requireMultipartStore(
  store: BlobStore,
): Required<
  Pick<
    BlobStore,
    | 'createMultipartUpload'
    | 'presignUploadPart'
    | 'completeMultipartUpload'
    | 'abortMultipartUpload'
    | 'hashObject'
  >
> {
  const {
    createMultipartUpload,
    presignUploadPart,
    completeMultipartUpload,
    abortMultipartUpload,
    hashObject,
  } = store;
  if (
    !createMultipartUpload ||
    !presignUploadPart ||
    !completeMultipartUpload ||
    !abortMultipartUpload ||
    !hashObject
  ) {
    throw new BlobUploadError(
      'BAD_REQUEST',
      'presigned multipart upload needs object storage (DOCKFLOW_S3_*); use the capped in-band upload on the local store',
    );
  }
  return {
    createMultipartUpload: createMultipartUpload.bind(store),
    presignUploadPart: presignUploadPart.bind(store),
    completeMultipartUpload: completeMultipartUpload.bind(store),
    abortMultipartUpload: abortMultipartUpload.bind(store),
    hashObject: hashObject.bind(store),
  };
}
