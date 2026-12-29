/** Download generated board/manufacturing files from the PCB editor. */
export function downloadBoardFiles(files: Array<{ filename: string; content: string }>) {
  for (const file of files) {
    const url = URL.createObjectURL(new Blob([file.content], { type: 'text/plain' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = file.filename;
    anchor.click();
    URL.revokeObjectURL(url);
  }
}
