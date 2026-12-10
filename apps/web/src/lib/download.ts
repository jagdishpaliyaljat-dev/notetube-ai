/**
 * Start a server download without a popup window. The `pdf` function returns a
 * signed URL with `Content-Disposition: attachment`, so the browser downloads
 * the file and stays on the current page.
 */
export function openDownload(url: string): void {
  const link = document.createElement('a')
  link.href = url
  link.rel = 'noopener'
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  link.remove()
}
