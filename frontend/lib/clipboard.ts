// Copying text to the clipboard, shared by the apply kit's Copy buttons and
// Quick apply. The copy starts at once (nothing is awaited before it), so it
// still works from a click that is about to open the job's site in a new tab.

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers or no permission: fall back to a hidden text box.
    try {
      const box = document.createElement("textarea");
      box.value = text;
      box.setAttribute("readonly", "");
      box.style.position = "fixed";
      box.style.opacity = "0";
      document.body.appendChild(box);
      box.select();
      const done = document.execCommand("copy");
      box.remove();
      return done;
    } catch {
      return false;
    }
  }
}
