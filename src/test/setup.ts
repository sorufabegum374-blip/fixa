import "@testing-library/jest-dom/vitest";

if (typeof window !== "undefined") {
Object.defineProperty(window, "scrollTo", {
  writable: true,
  value: () => {},
});

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});

}

// jsdom's Blob lacks text()/arrayBuffer(); polyfill via FileReader so archive and saved-project code can be tested.
function readBlob(blob: Blob, as: "text" | "buffer") {
  return new Promise<any>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    if (as === "text") r.readAsText(blob); else r.readAsArrayBuffer(blob);
  });
}
if (typeof FileReader !== "undefined" && !Blob.prototype.text) Blob.prototype.text = function () { return readBlob(this, "text"); };
if (typeof FileReader !== "undefined" && !Blob.prototype.arrayBuffer) Blob.prototype.arrayBuffer = function () { return readBlob(this, "buffer"); };
