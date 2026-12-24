/** Eigenschaften, die bestimmen, wo der Text im Feld umbricht */
const COPIED = [
  "boxSizing",
  "width",
  "paddingTop",
  "paddingRight",
  "paddingBottom",
  "paddingLeft",
  "borderTopWidth",
  "borderRightWidth",
  "borderBottomWidth",
  "borderLeftWidth",
  "borderStyle",
  "fontFamily",
  "fontSize",
  "fontWeight",
  "lineHeight",
  "letterSpacing",
  "tabSize",
] as const;

/**
 * Wo ein Zeichen im Textfeld steht, relativ zu dessen Ecke; `top` ist die Unterkante der Zeile. Das DOM sagt es nicht:
 * Ein unsichtbares Element bricht denselben Text genauso um, gemessen wird eine Marke darin.
 */
export function caretPosition(field: HTMLTextAreaElement, index: number): { top: number; left: number } {
  const mirror = document.createElement("div");
  const style = getComputedStyle(field);
  for (const property of COPIED) mirror.style[property] = style[property];
  Object.assign(mirror.style, {
    position: "absolute",
    visibility: "hidden",
    whiteSpace: "pre-wrap",
    overflowWrap: "break-word",
  });
  mirror.textContent = field.value.slice(0, index);
  const mark = document.createElement("span");
  mark.textContent = field.value.slice(index, index + 1) || ".";
  mirror.append(mark);
  document.body.append(mirror);
  const position = { top: mark.offsetTop + mark.offsetHeight - field.scrollTop, left: mark.offsetLeft };
  mirror.remove();
  return position;
}
