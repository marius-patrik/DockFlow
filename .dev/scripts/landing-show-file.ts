import { git } from './git';

export async function showFile(dir: string, ref: string, file: string): Promise<string | null> {
  const result = await git(['show', `${ref}:${file}`], dir);
  return result.code === 0 ? result.out : null;
}
