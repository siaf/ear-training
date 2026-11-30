// Keeps the app working while a browser translates the page.
//
// Chrome's built-in translation (and Google Translate, Edge, Safari) swaps each piece of
// text for a <font> element holding the translation. React still holds the original text
// nodes, so when it next removes one or inserts next to one, the browser throws
// "Failed to execute 'removeChild'/'insertBefore' on 'Node'" and the screen breaks.
// Sentry has had three of these on /practice (FIFTHS-WEB-20, 21, 24: Ukrainian, Spanish),
// all from learners whose browser translated the app.
//
// The fix most React apps use (facebook/react#11538): when React asks for something the
// page no longer matches, do the nearest safe thing instead of throwing. Nothing changes
// for pages that aren't translated, because the patched calls behave exactly as before
// whenever the node really is where React thinks it is.

let reported = false;

function noteConflict(report?: () => void) {
  if (reported) return;
  reported = true;
  report?.();
}

/** Installs the patch once. `report` is called the first time it saves the page. */
export function installTranslateSafeDom(report?: () => void): void {
  if (typeof Node !== 'function' || !Node.prototype) return;
  const proto = Node.prototype as Node & { __fifthsTranslateSafe?: boolean };
  if (proto.__fifthsTranslateSafe) return;
  proto.__fifthsTranslateSafe = true;

  const removeChild = Node.prototype.removeChild;
  Node.prototype.removeChild = function <T extends Node>(this: Node, child: T): T {
    if (child.parentNode !== this) {
      // The translator moved it into a <font>: remove it from wherever it is now.
      noteConflict(report);
      if (child.parentNode) removeChild.call(child.parentNode, child);
      return child;
    }
    return removeChild.call(this, child) as T;
  };

  const insertBefore = Node.prototype.insertBefore;
  Node.prototype.insertBefore = function <T extends Node>(this: Node, node: T, ref: Node | null): T {
    if (ref && ref.parentNode !== this) {
      // The node React wanted to insert next to has been replaced: add it at the end,
      // so the content still shows.
      noteConflict(report);
      return this.appendChild(node) as T;
    }
    return insertBefore.call(this, node, ref) as T;
  };
}
