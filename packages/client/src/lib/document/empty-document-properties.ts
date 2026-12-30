import type { DocumentProperties } from './backstage';

export function emptyDocumentProperties(): DocumentProperties {
  return {
    title: '',
    author: '',
    subject: '',
    keywords: '',
    comments: '',
    manager: '',
    company: '',
    category: '',
    status: '',
  };
}
