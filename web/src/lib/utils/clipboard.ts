/**
 * Copies text to the clipboard.
 * @param text The text to copy
 * @returns Whether it succeeded
 */
export async function copyToClipboard(text?: string): Promise<boolean> {
  try {
    if (!text) return false;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const succeeded = document.execCommand("copy");
    document.body.removeChild(textarea);
    if (succeeded) return true;
    window.prompt("", text);
    return true;
  } catch {
    try {
      window.prompt("", text || "");
      return true;
    } catch {
      return false;
    }
  }
}
